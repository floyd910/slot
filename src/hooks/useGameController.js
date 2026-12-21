import { getJackpotPlayerScope } from "../api/frameJackpotsApi.js";
import { getPrimaryGameAction, isSpinBlockedByFunds } from "../viewModels/primaryGameAction.js";
import { hasPendingExitRecovery, createDoubleExitHandler, registerDoubleExit, requestDoubleExit, resolveExitPaidBalance } from "../services/doubleExitService.js";
import { isStandaloneDemo, requestDemoLaunch, usesStandaloneDemoWallet } from "../api/demoLaunch.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { frameApi } from "../api/frameApi.js";
import { freeSpinSeries } from "../services/freeSpinSeries.js";
import {
  CARPET_ANIMATION_HALF_MS,
  CARPET_SOUND_SRC,
  LOTTERY_REVEAL_AUDIO_STOP_MS,
  LOTTERY_REVEAL_COLUMNS,
  LOTTERY_REVEAL_STEP_MS,
  createDoubleState,
  createEmptyDoublingState,
  getCarpetAnimationHalfMs,
} from "../config/gameSettings.js";
import { createDoubleActions } from "../controllers/doubleActions.js";
import { useFrameJackpotWin } from "./useFrameJackpotWin.js";
import { createSpinActions } from "../controllers/spinActions.js";
import { ROUND_OPERATION_STATUS, stateRecoveryService } from "../services/stateRecoveryService.js";
import { partnerApi } from "../services/partnerApi.js";
import {
  games as displayGames,
  combinations as displayCombinations,
  getInitialGrid,
  stakeOptions,
} from "../data/mockData.js";
import { getNotificationKey, PARTNER_LANGUAGE_EVENT, useLanguage } from "../i18n.jsx";
import { wait, withTimeout } from "../utils/async.js";
import { isEnabled } from "../utils/featureFlags.js";
import {
  getTicketWinAmount,
  hasTicketWin,
  shouldOfferDouble,
} from "../utils/gameResult.js";
import {
  loadAudioDurationMs,
  preloadDoubleSceneAssets,
  preloadGameAssets,
  preloadGameView2GridAssets,
  preloadSpinReadyAssets,
  preloadStartupAssets,
  shouldBlockSpinOnOptionalAssets,
} from "../utils/mediaPreload.js";
import { getOperationErrorStatus, normalizeRuntimeStatus, shouldShowRuntimeState } from "../utils/runtimeStatus.js";
import { logGameError } from "../utils/gameErrorDiagnostics.js";
import { useGameAudio } from "./useGameAudio.js";
import {
  buildRequestId,
  getMissingRequiredContext,
  persistInitContext,
  readFrameParams,
  useFrameBridge,
} from "./useFrameBridge.js";

const initialContext = readFrameParams();
const UI_PREFERENCES_KEY = "hiranmandi-frame:ui-preferences:v1";
const SOUND_PREFERENCE_KEY = "hiranmandi-frame:sound-enabled:v1";
const STANDALONE_INITIAL_BALANCE = 1000;

// Module memory survives game unmounts/navigation inside the SPA, but is reset
// when the browser reloads the page and evaluates this module again.
let standalonePageBalance = STANDALONE_INITIAL_BALANCE;

const readSoundPreference = () => {
  try {
    const storedValue = window.localStorage.getItem(SOUND_PREFERENCE_KEY);
    return storedValue === null ? null : storedValue === "true";
  } catch {
    return null;
  }
};

const saveSoundPreference = (soundEnabled) => {
  try {
    window.localStorage.setItem(SOUND_PREFERENCE_KEY, String(soundEnabled));
  } catch {
    // Storage can be blocked in partner iframes.
  }
};

const readUiPreferences = (gameId) => {
  try {
    const allPreferences = JSON.parse(
      window.localStorage.getItem(UI_PREFERENCES_KEY) ?? "{}",
    );
    return allPreferences?.[gameId] ?? {};
  } catch {
    return {};
  }
};

const saveUiPreferences = (gameId, preferences) => {
  if (!gameId) return;
  try {
    const allPreferences = JSON.parse(
      window.localStorage.getItem(UI_PREFERENCES_KEY) ?? "{}",
    );
    window.localStorage.setItem(
      UI_PREFERENCES_KEY,
      JSON.stringify({
        ...allPreferences,
        [gameId]: { ...(allPreferences?.[gameId] ?? {}), ...preferences },
      }),
    );
  } catch {
    // Storage can be blocked in partner iframes.
  }
};

const getSupportedCombinations = (gameId, sourceCombinations) =>
  gameId === "fruits"
    ? sourceCombinations.filter(({ id }) => Number(id) === 5)
    : sourceCombinations;

const setSupportedCombinations = (setCombinations, setSelectedCombinationId, gameId, sourceCombinations) => {
  const supportedCombinations = getSupportedCombinations(gameId, sourceCombinations);
  setCombinations(supportedCombinations);
  setSelectedCombinationId((currentId) =>
    supportedCombinations.some(({ id }) => String(id) === String(currentId))
      ? currentId
      : (supportedCombinations[0]?.id ?? 1),
  );
};

const normalizeStakeOption = (value, fallback = stakeOptions[0]) => {
  const numericValue = Number(value);
  return stakeOptions.includes(numericValue) ? numericValue : fallback;
};

const findAffordableWager = ({ balance, combinations, currentCombination, currentStake, allowedStakesFor }) => {
  const availableBalance = Number(balance);
  const currentLines = Number(currentCombination?.groups?.length ?? 0);
  if (!Number.isFinite(availableBalance) || availableBalance < 0 || !currentLines) return null;

  const candidates = combinations.flatMap((combination) => {
    const lines = Number(combination?.groups?.length ?? 0);
    if (!lines || lines > currentLines) return [];
    return allowedStakesFor(combination)
      .filter((option) => option <= currentStake)
      .map((option) => ({
        combination,
        stake: option,
        total: Number((option * lines).toFixed(2)),
      }))
      .filter(({ total }) => total <= availableBalance + 0.000001);
  });

  return candidates.sort((left, right) => {
    const leftKeepsCombination = String(left.combination.id) === String(currentCombination.id);
    const rightKeepsCombination = String(right.combination.id) === String(currentCombination.id);
    return Number(rightKeepsCombination) - Number(leftKeepsCombination) ||
      right.combination.groups.length - left.combination.groups.length ||
      right.stake - left.stake ||
      right.total - left.total;
  })[0] ?? null;
};

export function useGameController(selectedGameId, gameDefinition = null) {
  const { t } = useLanguage();
  const [spinAssetsReady, setSpinAssetsReady] = useState(false);

  useEffect(() => {
    let active = true;
    setSpinAssetsReady(false);
    if (!gameDefinition || !shouldBlockSpinOnOptionalAssets(gameDefinition)) {
      // Optional audio and every possible win animation are not a
      // prerequisite for Participate or Auto Express.
      setSpinAssetsReady(true);
      return () => {
        active = false;
      };
    }

    preloadSpinReadyAssets(gameDefinition)
      .catch((error) => console.error(error))
      .finally(() => {
        if (active) setSpinAssetsReady(true);
      });

    return () => {
      active = false;
    };
  }, [gameDefinition]);
  const tRef = useRef(t);
  const initializedSessionIdRef = useRef(null);
  const initializationInFlightRef = useRef(false);
  const bootGameId = gameDefinition?.id ?? selectedGameId ?? initialContext.gameId ?? null;
  const [context, setContext] = useState(() => ({
    ...initialContext,
    ...(bootGameId ? { gameId: bootGameId } : {}),
    recoveryGameId: gameDefinition?.id ?? bootGameId ?? initialContext.gameId,
  }));
  const uiPreferences = useMemo(
    () => readUiPreferences(gameDefinition?.id ?? bootGameId),
    [bootGameId, gameDefinition?.id],
  );
  const [status, setStatus] = useState("initial-loading");
  const [recoveringRound] = useState(() =>
    Boolean(
      frameApi.recoverState(context) ||
        frameApi.getPendingRequest(context),
    ),
  );
  const [errorKey, setErrorKey] = useState("");
  const setError = useCallback((value) => setErrorKey(getNotificationKey(value)), []);
  const error = errorKey ? t(errorKey) : "";
  const [lastKnownState, setLastKnownState] = useState(null);
  const [roundRecoveryStatus, setRoundRecoveryStatus] = useState(null);
  const [pendingRecoveryActive, setPendingRecoveryActive] = useState(
    () => frameApi.getPendingRequest(context)?.status === "recovery-required",
  );
  useEffect(() => {
    const syncPendingRecovery = () => {
      setPendingRecoveryActive(
        frameApi.getPendingRequest(context)?.status === "recovery-required",
      );
    };
    window.addEventListener("hiranmandi:recovery-state-changed", syncPendingRecovery);
    syncPendingRecovery();
    return () => window.removeEventListener("hiranmandi:recovery-state-changed", syncPendingRecovery);
  }, [context]);
  const [restoredDoubleAvailable, setRestoredDoubleAvailable] = useState(null);
  const [player, setPlayer] = useState(null);
  const [games, setGames] = useState([]);
  const [currentGame, setCurrentGame] = useState(bootGameId);
  const [combinations, setCombinations] = useState(() => getSupportedCombinations(gameDefinition?.id ?? bootGameId, displayCombinations));
  const [selectedCombinationId, setSelectedCombinationId] = useState(() => uiPreferences.selectedCombinationId ?? 1);
  const [grid, setGrid] = useState(() => getInitialGrid(gameDefinition?.id ?? bootGameId));
  const [gridRevealKey, setGridRevealKey] = useState(0);
  const [gridAnimation, setGridAnimation] = useState("idle");
  const [jackpotRefresh, setJackpotRefresh] = useState(null);
  const { jackpotWin, queueJackpotWin, restoreJackpotWin, isJackpotPending, waitForJackpotDismissal, dismissJackpotWin } = useFrameJackpotWin();
  const [hasRecoveredGrid, setHasRecoveredGrid] = useState(false);
  const [hasSessionSpin, setHasSessionSpin] = useState(false);
  const [stake, setStake] = useState(() => normalizeStakeOption(uiPreferences.stake));
  const [visualMode, setVisualMode] = useState(() => uiPreferences.visualMode === true);
  const [view2AssetsReady, setView2AssetsReady] = useState(false);
  const [view2AssetsLoading, setView2AssetsLoading] = useState(false);
  useEffect(() => {
    if (!visualMode || view2AssetsReady) return undefined;
    let active = true;
    setView2AssetsLoading(true);
    preloadGameView2GridAssets(gameDefinition)
      .then(() => {
        if (active) setView2AssetsReady(true);
      })
      .catch((error) => {
        console.error(error);
        if (!active) return;
        setVisualMode(false);
        setExpandedBoard(false);
      })
      .finally(() => {
        if (active) setView2AssetsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameDefinition, view2AssetsReady, visualMode]);
  const [carpetCloseMs, setCarpetCloseMs] = useState(CARPET_ANIMATION_HALF_MS);
  const [carpetOpenMs, setCarpetOpenMs] = useState(CARPET_ANIMATION_HALF_MS);
  const [expandedBoard, setExpandedBoard] = useState(() => uiPreferences.visualMode === true);
  const [spinResult, setSpinResult] = useState(null);
  const [freeSpinsTotal, setFreeSpinsTotal] = useState(0);
  const [freeSpinsWinTotal, setFreeSpinsWinTotal] = useState(null);
  const [freeSpinsPaidTotal, setFreeSpinsPaidTotal] = useState(0);
  const [freeSpinHistoryMissing, setFreeSpinHistoryMissing] = useState(false);
  const [freeSpinsLeft, setFreeSpinsLeft] = useState(0);
  const [freeSpinRoundStarted, setFreeSpinRoundStarted] = useState(false);
  const [showFreeSpinPrompt, setShowFreeSpinPrompt] = useState(false);
  const [freeSpinSummary, setFreeSpinSummary] = useState(null);
  const [showPaytable, setShowPaytable] = useState(false);
  const [paytableRows, setPaytableRows] = useState([]);
  const [paytableStatus, setPaytableStatus] = useState("idle");
  const [doubleState, setDoubleState] = useState(createDoubleState);
  const [doublingState, setDoublingState] = useState(createEmptyDoublingState);
  const [autoPlayOn, setAutoPlayOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(
    () => readSoundPreference() ?? uiPreferences.soundEnabled !== false,
  );
  const soundEnabledRef = useRef(soundEnabled);
  const [showGameMenu, setShowGameMenu] = useState(false);
  const [spinHistory, setSpinHistory] = useState([]);
  const [spinFeedbackActive, setSpinFeedbackActive] = useState(false);
  const [startupAssetsReady, setStartupAssetsReady] = useState(false);
  const [startupLoaderVisible, setStartupLoaderVisible] = useState(true);
  const [startupLoaderLeaving, setStartupLoaderLeaving] = useState(false);
  useEffect(() => {
    if (!startupAssetsReady || visualMode || view2AssetsReady || !gameDefinition) {
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      preloadGameView2GridAssets(gameDefinition)
        .then(() => {
          if (active) setView2AssetsReady(true);
        })
        .catch((assetError) => {
          console.error(assetError);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [gameDefinition, startupAssetsReady, view2AssetsReady, visualMode]);

  useEffect(() => {
    if (!visualMode || !view2AssetsReady || !gameDefinition) return undefined;

    let active = true;
    const timer = window.setTimeout(() => {
      preloadDoubleSceneAssets(gameDefinition).catch((assetError) => {
        if (active) console.error(assetError);
      });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [gameDefinition, view2AssetsReady, visualMode]);

  useEffect(() => {
    if (!usesStandaloneDemoWallet(context)) return;
    const balance = Number(player?.balance);
    if (Number.isFinite(balance)) standalonePageBalance = balance;
  }, [context, player?.balance]);

  useEffect(() => {
    if (gameDefinition?.id !== "fruits") return;

    const onlyFiveLineCombination = combinations.filter(
      ({ id }) => Number(id) === 5,
    );
    if (onlyFiveLineCombination.length !== combinations.length) {
      setCombinations(onlyFiveLineCombination);
    }
    if (String(selectedCombinationId) !== "5") {
      setSelectedCombinationId(5);
    }
  }, [combinations, gameDefinition?.id, selectedCombinationId]);
  const spinFeedbackTimerRef = useRef(null);
  const autoPlayOnRef = useRef(autoPlayOn);
  const freeSpinRunRef = useRef(false);
  const resumeAutoPlayAfterFreeSpinsRef = useRef(false);
  const automaticReturnPaymentRef = useRef(null);
  const definitelyOfflineActionRef = useRef(false);
  const automaticInsufficientFundsRef = useRef(false);
  const liveSpinStateRef = useRef({
    carpetCloseMs,
    carpetOpenMs,
    context,
    doubleState,
    doublingState,
    freeSpinsLeft,
    freeSpinsTotal,
    freeSpinsWinTotal,
    freeSpinsPaidTotal,
    freeSpinHistoryMissing,
    player,
    selectedCombination: null,
    spinResult,
    stake,
    status,
    visualMode,
  });

  const playSound = useGameAudio(gameDefinition?.id);
  const visibleJackpotWin = status === "ready" && (gridAnimation === "idle" || gridAnimation === "settled")
    ? jackpotWin : null;
  const lastSoundedJackpotRef = useRef(null);
  const jackpotPlaybackRef = useRef(null);
  const emitSound = useCallback(
    (event, payload) => {
      if (visualMode && !["carpet", "win"].includes(event)) return;
      if (visualMode && event === "carpet") {
        playSound(event, payload);
        return;
      }
      if (!["reveal", "stopReveal", "win"].includes(event)) return;
      playSound(event, payload);
    },
    [playSound, visualMode],
  );

  useEffect(() => {
    playSound("setMuted", !soundEnabled);
  }, [playSound, soundEnabled]);

  useEffect(() => {
    if (jackpotWin) void playSound("prepareJackpotWin");
  }, [jackpotWin, playSound]);

  useEffect(() => {
    if (!visibleJackpotWin || lastSoundedJackpotRef.current === visibleJackpotWin) return;
    lastSoundedJackpotRef.current = visibleJackpotWin;
    jackpotPlaybackRef.current = playSound("jackpotWin");
  }, [visibleJackpotWin, playSound]);

  useEffect(() => {
    saveSoundPreference(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    saveUiPreferences(gameDefinition?.id ?? bootGameId, {
      selectedCombinationId,
      soundEnabled,
      stake,
      visualMode,
    });
  }, [
    bootGameId,
    gameDefinition?.id,
    selectedCombinationId,
    soundEnabled,
    stake,
    visualMode,
    roundRecoveryStatus,
  ]);

  useEffect(
    () => () => {
      autoPlayOnRef.current = false;
      freeSpinRunRef.current = false;
      resumeAutoPlayAfterFreeSpinsRef.current = false;
      if (spinFeedbackTimerRef.current) {
        window.clearTimeout(spinFeedbackTimerRef.current);
        spinFeedbackTimerRef.current = null;
      }
      playSound("stopAll");
    },
    [playSound],
  );

  useEffect(() => {
    const getEnabledControl = (event) => {
      const control = event.target instanceof Element
        ? event.target.closest('button, [role="button"]')
        : null;
      if (!control) return null;
      if (control.matches(':disabled, [aria-disabled="true"], .--disabled')) return null;
      return control;
    };

    const playControlClick = (event) => {
      if (getEnabledControl(event)) playSound("controlClick");
    };

    const playKeyboardControlClick = (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const control = getEnabledControl(event);
      if (control?.tagName !== "BUTTON") playSound("controlClick");
    };

    document.addEventListener("click", playControlClick, true);
    document.addEventListener("keydown", playKeyboardControlClick, true);
    return () => {
      document.removeEventListener("click", playControlClick, true);
      document.removeEventListener("keydown", playKeyboardControlClick, true);
    };
  }, [playSound]);

  const emitLotteryRevealSounds = useCallback(() => {
    window.requestAnimationFrame(() => {
      Array.from({ length: LOTTERY_REVEAL_COLUMNS }, (_, index) => {
        window.setTimeout(() => emitSound("reveal"), index * LOTTERY_REVEAL_STEP_MS);
      });
      window.setTimeout(() => emitSound("stopReveal"), LOTTERY_REVEAL_AUDIO_STOP_MS);
    });
  }, [emitSound]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    playSound("stopBackground");
  }, [playSound]);

  useEffect(() => {
    let active = true;
    loadAudioDurationMs(CARPET_SOUND_SRC).then((durationMs) => {
      if (!active) return;
      const halfDurationMs = getCarpetAnimationHalfMs(durationMs);
      setCarpetCloseMs(halfDurationMs);
      setCarpetOpenMs(halfDurationMs);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => playSound("stopBackground"), [playSound]);

  const clearSpinFeedbackTimer = useCallback(() => {
    if (!spinFeedbackTimerRef.current) return;
    window.clearTimeout(spinFeedbackTimerRef.current);
    spinFeedbackTimerRef.current = null;
  }, []);

  useEffect(() => () => clearSpinFeedbackTimer(), [clearSpinFeedbackTimer]);

  const playSpinFeedback = useCallback(() => {
    emitSound("buttonPress");
    emitSound("spin");
    clearSpinFeedbackTimer();
    setSpinFeedbackActive(true);
    spinFeedbackTimerRef.current = window.setTimeout(() => {
      spinFeedbackTimerRef.current = null;
      setSpinFeedbackActive(false);
    }, 180);
  }, [clearSpinFeedbackTimer, emitSound]);

  useEffect(() => {
    let active = true;
    (gameDefinition ? preloadGameAssets(gameDefinition) : preloadStartupAssets())
      .then(() => {
        if (active) setStartupAssetsReady(true);
      })
      .catch((assetError) => {
        console.error(assetError);
        if (active) setError("assetsLoadError");
      });
    return () => {
      active = false;
    };
  }, []);
  const diagnostics = useMemo(
    () => ({
      initSource: context.initSource,
      lastKnownState,
      online: navigator.onLine,
    }),
    [context.initSource, lastKnownState],
  );

  const isFruitsGame = gameDefinition?.id === "fruits";
  const effectiveSelectedCombinationId = isFruitsGame ? 5 : selectedCombinationId;
  const selectedCombination = useMemo(
    () =>
      combinations.find(
        (item) => String(item.id) === String(effectiveSelectedCombinationId),
      ) ?? combinations[0],
    [combinations, effectiveSelectedCombinationId],
  );

  useEffect(() => {
    liveSpinStateRef.current = {
      ...liveSpinStateRef.current,
      carpetCloseMs,
      carpetOpenMs,
      context,
      doubleState,
      doublingState,
      freeSpinsLeft,
      freeSpinRoundStarted,
      freeSpinsTotal,
    freeSpinsWinTotal,
    freeSpinsPaidTotal,
      freeSpinHistoryMissing,
      player,
      selectedCombination,
      spinResult,
      soundEnabled,
      stake,
      status,
      visualMode,
      roundRecoveryBlocked: roundRecoveryStatus === ROUND_OPERATION_STATUS.RECOVERY_REQUIRED,
    };
  }, [
    carpetCloseMs,
    carpetOpenMs,
    context,
    doubleState,
    doublingState,
    freeSpinsLeft,
    freeSpinsTotal,
    freeSpinsWinTotal,
    freeSpinsPaidTotal,
    freeSpinHistoryMissing,
    player,
    selectedCombination,
    spinResult,
    stake,
    status,
    visualMode,
  ]);

  const mergeInitContext = useCallback((nextContext) => {
    setContext((current) => {
      if (current.token === nextContext.token && current.playerId === nextContext.playerId && current.initSource === "postMessage") return current;
      initializedSessionIdRef.current = null;
      const nextOrigins = Array.isArray(nextContext.allowedOrigins)
        ? nextContext.allowedOrigins
        : nextContext.allowedOrigins
          ? [nextContext.allowedOrigins]
          : [];
      const startsNewSession =
        Boolean(nextContext.token) &&
        !Object.prototype.hasOwnProperty.call(nextContext, "sessionId");
      const merged = {
        ...current,
        ...nextContext,
        ...(startsNewSession ? { sessionId: null } : {}),
        featureFlags: {
          ...(current.featureFlags ?? {}),
          ...(nextContext.featureFlags ?? {}),
        },
        allowedOrigins: Array.from(
          new Set([...(current.allowedOrigins ?? []), ...nextOrigins]),
        ),
      };
      persistInitContext(merged);
      return merged;
    });
    if (nextContext.gameId) setCurrentGame(nextContext.gameId);
  }, []);

  const handleCommand = useCallback(
    async (command, payload) => {
      if (command === "FORCE_RELOAD") { const exit = await requestDoubleExit(); if(exit.allowExit) window.location.reload(); return; }
      if (command === "UPDATE_THEME")
        mergeInitContext({
          theme: payload.theme ?? "dark",
          initSource: "postMessage",
        });
      if (command === "UPDATE_LOCALE")
        mergeInitContext({
          locale: payload.locale ?? payload.language ?? "en",
          initSource: "postMessage",
        });
      if (command === "UPDATE_BALANCE") {
        const activeContext=liveSpinStateRef.current.context;
        if(payload.balance != null)freeSpinSeries.rememberConfirmedBalance(activeContext,Number(payload.balance));
        setPlayer((current) => ({
          ...current,
          balance: freeSpinSeries.getHeldDisplayBalance(activeContext) ?? payload.balance ?? current?.balance,
        }));
        setLastKnownState("balance-updated");
      }
      if (command === "OPEN_MODAL" && payload.modal === "paytable")
        setShowPaytable(true);
      if (command === "CLOSE_MODULE") {
        const exit = await requestDoubleExit();
        if (!exit.allowExit) return;
        setStatus("session-expired");
        setError("hostClosed");
      }
    },
    [mergeInitContext],
  );

  const { postEvent } = useFrameBridge({
    context,
    diagnostics,
    onCommand: handleCommand,
    onInitContext: mergeInitContext,
  });

  const reportError = useCallback(
    (runtimeError, fallbackMessage = "Request failed") => {
      const nextStatus = normalizeRuntimeStatus(runtimeError);
      const message = runtimeError?.message || fallbackMessage;
      const pending = frameApi.getPendingRequest(context);
      logGameError({
        error: runtimeError,
        operation: runtimeError?.operation ?? runtimeError?.methodName ?? pending?.methodName ?? "INIT",
        context,
        requestId: runtimeError?.requestId ?? pending?.requestId,
        idCard: runtimeError?.idCard ?? pending?.idCard ?? liveSpinStateRef.current.spinResult?.idCard,
      });
      setError(getNotificationKey(runtimeError, getNotificationKey(fallbackMessage)));
      setStatus(nextStatus);
      setLastKnownState(nextStatus);
      postEvent(
        nextStatus === "session-expired"
          ? "SESSION_EXPIRED"
          : nextStatus === "access-denied"
            ? "AUTH_REQUIRED"
            : "ERROR",
        {
          code: runtimeError?.code ?? "UNKNOWN",
          message,
        },
      );
    },
    [context, postEvent],
  );

  const reportOperationError = useCallback(
    (runtimeError, fallbackMessage = "Request failed") => {
      const nextStatus = normalizeRuntimeStatus(runtimeError);
      const presentationStatus = getOperationErrorStatus(
        runtimeError,
        Boolean(liveSpinStateRef.current.spinResult?.idCard),
      );
      const message = runtimeError?.message || fallbackMessage;
      const pending = frameApi.getPendingRequest(context);
      logGameError({
        error: runtimeError,
        operation: runtimeError?.operation ?? runtimeError?.methodName ?? pending?.methodName,
        context,
        requestId: runtimeError?.requestId ?? pending?.requestId,
        idCard: runtimeError?.idCard ?? pending?.idCard ?? liveSpinStateRef.current.spinResult?.idCard,
      });
      setError(getNotificationKey(runtimeError, getNotificationKey(fallbackMessage)));
      setStatus(presentationStatus);
      setLastKnownState(nextStatus);
      postEvent(nextStatus === "access-denied" ? "AUTH_REQUIRED" : "ERROR", {
        code: runtimeError?.code ?? "UNKNOWN",
        message,
      });
    },
    [context, postEvent],
  );

  useEffect(() => {
    if (context.initSource !== 'missing' || !isStandaloneDemo()) return;
    let active = true;
    requestDemoLaunch().then(launch => {
      if (active && isStandaloneDemo()) mergeInitContext(launch);
    }).catch(error => { if (active) reportError(error); });
    return () => { active = false; };
  }, [context.initSource, mergeInitContext, reportError]);

  useEffect(() => {
    const exit = createDoubleExitHandler({
      getState:()=>liveSpinStateRef.current, recovery:stateRecoveryService, pay:params=>frameApi.pay(params),
      requestId:()=>buildRequestId('exit-pay'),
      onStart:()=>{liveSpinStateRef.current={...liveSpinStateRef.current,status:'processing'};setStatus('processing');},
      onPaid:(result, snapshot)=>{
        const frontendWallet=usesStandaloneDemoWallet(snapshot.context);
        const paidBalance=resolveExitPaidBalance({
          frontendWallet,
          currentBalance:snapshot.player?.balance,
          payout:getTicketWinAmount(snapshot.spinResult,snapshot.doublingState),
          serverBalance:result.balance,
        });
        const nextPlayer=snapshot.player ? {...snapshot.player,balance:paidBalance} : null;
        // Demo stand keeps its display wallet entirely in page memory. The real
        // /pay still closes the card, but its server wallet must not replace the
        // local 1000 - bet + win calculation.
        if (frontendWallet && Number.isFinite(paidBalance)) {
          standalonePageBalance = paidBalance;
        }
        liveSpinStateRef.current={...liveSpinStateRef.current,spinResult:null,doublingState:createEmptyDoublingState(),doubleState:createDoubleState(),player:nextPlayer,status:"ready"};
        setStatus("ready");
        setSpinResult(null);setDoublingState(createEmptyDoublingState());setDoubleState(createDoubleState());
        if(nextPlayer)setPlayer(nextPlayer);
        postEvent('UPDATE_BALANCE',{balance:paidBalance,currency:snapshot.player?.currency});
      },
      onError:error=>{
        const pending=stateRecoveryService.getPendingRequest(liveSpinStateRef.current.context);
        liveSpinStateRef.current={...liveSpinStateRef.current,status:'ready',roundRecoveryBlocked:Boolean(pending)};
        if(pending)setRoundRecoveryStatus(ROUND_OPERATION_STATUS.RECOVERY_REQUIRED);
        reportOperationError(error,tRef.current('paymentUnknown'));
      },
    });
    const exitGame=async (options={})=>{
      // Stop Auto Express synchronously before deciding how to settle the
      // current round, so its delayed collect cannot race the exit payment.
      autoPlayOnRef.current=false;
      setAutoPlayOn(false);
      if(hasPendingExitRecovery(liveSpinStateRef.current, stateRecoveryService)) {
        freeSpinRunRef.current=false;
        return {handled:true,allowExit:true,pending:true};
      }
      if(liveSpinStateRef.current.freeSpinsLeft>0 || liveSpinStateRef.current.spinResult?.freeSpinDeferred) {
        freeSpinRunRef.current=false;
        autoPlayOnRef.current=false;
        setAutoPlayOn(false);
        if(!options.keepalive) {
          const deadline=Date.now()+10000;
          while(liveSpinStateRef.current.status==="processing" && Date.now()<deadline) await wait(50);
        }
        // The operation may have become uncertain while waiting for it to finish.
        if(hasPendingExitRecovery(liveSpinStateRef.current, stateRecoveryService))
          return {handled:true,allowExit:true,pending:true};
        // Leaving pauses the remaining spins; completed cards have already paid.
        if (liveSpinStateRef.current.freeSpinsLeft > 0 || liveSpinStateRef.current.freeSpinCountUnknown)
          return {handled:true,allowExit:true};
        const paid=await liveSpinStateRef.current.settleFreeSpinWins?.(options);
        return {handled:true,allowExit:paid===true};
      }
      return exit(options);
    };
    const unregister=registerDoubleExit(exitGame);
    const pageHide=()=>{void exitGame({keepalive:true});};
    window.addEventListener('pagehide',pageHide);
    return ()=>{unregister();window.removeEventListener('pagehide',pageHide);};
  }, [postEvent, reportOperationError]);

  const init = useCallback(async ({ force = false } = {}) => {
    if (initializationInFlightRef.current) return;
    if (!force && initializedSessionIdRef.current && context.sessionId === initializedSessionIdRef.current) return;
    const missing = getMissingRequiredContext(context);
    if (missing.length) {
      // A standalone demo resolves its credentials asynchronously, so keep its
      // loader visible during that handshake. An embedded game without player
      // context renders as a guest preview with spin disabled until INIT_CONTEXT.
      if (context.initSource === "missing" && isStandaloneDemo()) {
        setStatus("initial-loading");
        setError("");
        return;
      }
      setGames(displayGames);
      setSupportedCombinations(setCombinations, setSelectedCombinationId, gameDefinition?.id ?? context.gameId, displayCombinations);
      setGrid(getInitialGrid(gameDefinition?.id ?? context.recoveryGameId ?? context.gameId));
      setCurrentGame(gameDefinition?.id ?? context.gameId);
      setGridAnimation("settled");
      setStatus("guest");
      setError("");
      return;
    }

    initializationInFlightRef.current = true;
    try {
      setStatus("bootstrap-loading");
      setError("");
      partnerApi.configure(context);
      persistInitContext(context);
      // Each HTTP request has its own aborting timeout. A shared timeout would
      // reject a healthy multi-request bootstrap and leave it running behind Retry.
      const session = await frameApi.initSession(context);
      if (session.language) {
        window.dispatchEvent(new CustomEvent(PARTNER_LANGUAGE_EVENT, { detail: session.language }));
      }
      if (session.recoveredDisplayPayment) {
        const { payout, balanceBeforePay } = session.recoveredDisplayPayment;
        standalonePageBalance = resolveExitPaidBalance({
          frontendWallet: true,
          currentBalance: balanceBeforePay ?? standalonePageBalance,
          payout,
        });
      }
      const sessionPlayer = {
        ...session.player,
        balance:session.freeSpinDisplayBalance ?? (usesStandaloneDemoWallet(context)
          ? standalonePageBalance : session.player.balance),
      };
      const paymentRows = await withTimeout(frameApi.getPaytable(), "Paytable");
      if (session.sessionId && (session.sessionId !== context.sessionId ||
          (session.idPartner != null && session.idPartner !== context.idPartner) ||
          (session.idValute != null && session.idValute !== context.idValute))) {
        const initializedContext = {
          ...context,
          sessionId: session.sessionId,
          backendGameId: session.backendGameId ?? context.backendGameId,
          idPartner: session.idPartner ?? context.idPartner,
          idValute: session.idValute ?? context.idValute,
          unfinishedRound: session.unfinishedRound ?? null,
          userId: sessionPlayer?.id ?? context.userId,
          idUser: sessionPlayer?.id ?? context.idUser,
          balance: sessionPlayer?.balance ?? context.balance,
          currency: sessionPlayer?.currency ?? context.currency,
          name: session.name || sessionPlayer?.name || context.name,
          language: session.language || context.language,
          locale: session.language || context.locale,
          NameValute: session.nameValute ?? sessionPlayer?.currency ?? context.NameValute,
          nameValute: session.nameValute ?? sessionPlayer?.currency ?? context.nameValute,
        };
        initializedSessionIdRef.current = session.sessionId;
        partnerApi.configure(initializedContext);
        persistInitContext(initializedContext);
        setContext(initializedContext);
      }
      initializedSessionIdRef.current = session.sessionId ?? context.sessionId;
      const recoveredJackpotSpin = session.gameState?.spinResult;
      restoreJackpotWin(getJackpotPlayerScope(context), recoveredJackpotSpin?.isDemo ? null : recoveredJackpotSpin);
      if (session.paymentRecovered) {
        liveSpinStateRef.current = {...liveSpinStateRef.current, roundRecoveryBlocked:false, freeSpinsWinTotal:0};
        setRoundRecoveryStatus(null);
        setRestoredDoubleAvailable(false);
      }
      // Builds before recoveryVersion=2 persisted definitely-offline attempts as
      // unknown operations. Once /init succeeds online, discard only those legacy
      // NETWORK_UNREACHABLE locks; versioned in-flight failures remain protected.
      stateRecoveryService.clearLegacyOfflinePending(context);
      const pendingRecovery = frameApi.getPendingRequest(context);
      const locallyRecoveredState = frameApi.recoverState(context);
      // While PAY is unresolved, render only the local result for that card.
      const pendingPaymentSnapshot = pendingRecovery?.methodName === "/pay"
        ? stateRecoveryService.getLastSpin(context) : null;
      const matchingPaymentSnapshot = pendingPaymentSnapshot &&
        String(pendingPaymentSnapshot.spinResult?.idCard) === String(pendingRecovery.idCard)
        ? pendingPaymentSnapshot : null;
      const recoveredState = session.gameState
        ? null
        : pendingRecovery?.methodName === "/double" && pendingRecovery.recoveryState
          ? pendingRecovery.recoveryState
          : locallyRecoveredState ?? matchingPaymentSnapshot;
      const lastSpinSnapshot = session.gameState ?? stateRecoveryService.getLastSpin(context);
      const confirmedSpinResult = recoveredState?.spinResult ?? recoveredState?.lastConfirmedSpinResult ?? lastSpinSnapshot?.spinResult;
      if (
        !session.gameState &&
        !recoveredState &&
        lastSpinSnapshot?.recoveredAfterPayment === true &&
        lastSpinSnapshot.spinResult?.idCard
      ) {
        setSpinResult(lastSpinSnapshot.spinResult);
        setGrid(lastSpinSnapshot.grid ?? lastSpinSnapshot.spinResult.grid);
        setHasSessionSpin(true);
        setHasRecoveredGrid(true);
        setDoublingState(createEmptyDoublingState());
        setDoubleState(createDoubleState());
      }
      const needsRecovery = Boolean(pendingRecovery) || session.gameState?.requiresReconciliation || [ROUND_OPERATION_STATUS.SPIN_PROCESSING, ROUND_OPERATION_STATUS.DOUBLE_PROCESSING].includes(recoveredState?.operationStatus);
      const restoredRound = recoveredState ?? locallyRecoveredState;
      const restoredResult = session.gameState?.spinResult ?? confirmedSpinResult;
      const restoredFreeSpinsLeft = Number(session.freeSpinsLeft ?? session.gameState?.freeSpinsLeft ?? restoredRound?.freeSpinsLeft ?? 0);
      const hasUnpaidRestoredWin = Boolean(restoredResult?.idCard && restoredResult.creditedToBalance !== true &&
        (Number(restoredResult.WinSum ?? 0) > 0 || restoredResult.freeSpinDeferred === true));
      const shouldAutoPayReturnedFreeSpin = Boolean(restoredFreeSpinsLeft > 0 || restoredRound?.freeSpinsActive === true || restoredResult?.freeSpinDeferred === true || restoredResult?.isFreeSpin === true);
      automaticReturnPaymentRef.current = !session.recoveringPayment && !needsRecovery && hasUnpaidRestoredWin && (shouldAutoPayReturnedFreeSpin || restoredRound?.autoExpressActive === true)
        ? { idCard: restoredResult.idCard, resumeAutoExpress: restoredRound?.autoExpressActive === true, hasFreeSpins: shouldAutoPayReturnedFreeSpin }
        : null;
      if (needsRecovery) {
        // Keep the last confirmed Free Spin result visible while the next
        // request remains unknown and therefore safely blocked.
        if (confirmedSpinResult && recoveredState) {
          setSpinResult(confirmedSpinResult);
          setDoublingState(recoveredState.doublingState ? { ...recoveredState.doublingState, loading: false, lastPick: "", lastStatus: "" } : createEmptyDoublingState());
          setDoubleState(recoveredState.doubleState ? { ...recoveredState.doubleState, loading: false } : createDoubleState());
          setGrid(recoveredState.lastConfirmedGrid ?? recoveredState.grid ?? confirmedSpinResult.grid ?? session.grid);
          setHasRecoveredGrid(true);
          setGridRevealKey((key) => key + 1);
          setGridAnimation("settled");
          if (recoveredState.stake != null) setStake(normalizeStakeOption(recoveredState.stake, normalizeStakeOption(liveSpinStateRef.current.stake)));
          if (recoveredState.selectedCombinationId != null) setSelectedCombinationId(recoveredState.selectedCombinationId);
          setFreeSpinsLeft(Number(recoveredState.freeSpinsLeft ?? 0));
          setFreeSpinsTotal(Number(recoveredState.freeSpinsTotal ?? recoveredState.freeSpinsLeft ?? 0));
          if (recoveredState.freeSpinsActive === true && Number(recoveredState.freeSpinsLeft ?? 0) > 0) setFreeSpinRoundStarted(true);
        }
        // The server result is unknown. Keep this round blocked until a
        // recovery response resolves it; never clear or blindly retry it.
        setRoundRecoveryStatus(ROUND_OPERATION_STATUS.RECOVERY_REQUIRED);
        setError(({
          "/spin": "spinUnknown",
          "/double": "doubleUnknown",
          "/pay": "paymentUnknown",
        })[pendingRecovery?.methodName] ?? "operationPendingRecovery");
      } else if (recoveredState?.spinResult) {
        setSpinResult(confirmedSpinResult);
        setDoublingState(recoveredState.doublingState ? { ...recoveredState.doublingState, loading: false, lastPick: "", lastStatus: "" } : createEmptyDoublingState());
        setDoubleState(recoveredState.doubleState ? { ...recoveredState.doubleState, loading: false } : createDoubleState());
        setGrid(recoveredState.lastConfirmedGrid ?? recoveredState.grid ?? confirmedSpinResult.grid ?? session.grid);
        setHasRecoveredGrid(true);
          setGridRevealKey((key) => key + 1);
        setGridAnimation("settled");
        if (recoveredState.stake != null) setStake(normalizeStakeOption(recoveredState.stake, normalizeStakeOption(liveSpinStateRef.current.stake)));
        if (recoveredState.selectedCombinationId != null) setSelectedCombinationId(recoveredState.selectedCombinationId);
        setRoundRecoveryStatus(recoveredState.operationStatus === ROUND_OPERATION_STATUS.RECOVERY_REQUIRED ? null : (recoveredState.operationStatus ?? ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION));
        setRestoredDoubleAvailable(recoveredState.doubleAvailable === true);
        setFreeSpinsLeft(Number(recoveredState.freeSpinsLeft ?? 0));
        setFreeSpinsTotal(Number(recoveredState.freeSpinsTotal ?? recoveredState.freeSpinsLeft ?? 0));
        if (recoveredState.freeSpinsActive === true && Number(recoveredState.freeSpinsLeft ?? 0) > 0) {
          setFreeSpinRoundStarted(false);
          setShowFreeSpinPrompt(true);
        }
      }
      if (session.gameState) {
        if (!needsRecovery) stateRecoveryService.registerRestoredUnpaidWin(session.gameState, {...context, sessionId:session.sessionId ?? context.sessionId});
        // Show the confirmed result while any separate pending request remains blocked.
        setSpinResult(session.gameState.spinResult);
        setGridAnimation("settled");
        const remaining = session.gameState.freeSpinsLeft;
        setFreeSpinsLeft(remaining);
        // The server supplies remaining spins, not the original award total.
        setFreeSpinsTotal(remaining);
        setFreeSpinRoundStarted(false);
        setShowFreeSpinPrompt(remaining > 0 && !needsRecovery);
        if (!needsRecovery) {
          setSpinResult(session.gameState.spinResult);
          setDoublingState(session.gameState.doublingState ?? createEmptyDoublingState());
          setDoubleState(session.gameState.doubleState ?? createDoubleState());
          if (session.gameState.doublingState?.step > 0) setHasSessionSpin(true);
          setRoundRecoveryStatus(null);
        }
      }
      setFreeSpinsPaidTotal(session.freeSpinsPaidTotal ?? 0);
      setFreeSpinsWinTotal(session.freeSpinsLeft > 0 || session.gameState?.spinResult?.isFreeSpin
        ? session.freeSpinsWinTotal ?? null : session.paymentRecovered ? 0 : null);
      setFreeSpinHistoryMissing(session.freeSpinHistoryMissing === true);
      liveSpinStateRef.current = {...liveSpinStateRef.current, freeSpinHistoryMissing:session.freeSpinHistoryMissing === true};
      if (session.freeSpinsLeft != null) {
        const restoredFreeSpinsLeft = Math.max(0, Number(session.freeSpinsLeft) || 0);
        // Completed server snapshots must not revive an already acknowledged
        // Free Spins series and show a second zero-value completion summary.
        const restoredFreeSpinsTotal = restoredFreeSpinsLeft > 0
          ? Math.max(restoredFreeSpinsLeft, Number(session.freeSpinsTotal) || restoredFreeSpinsLeft)
          : 0;
        setFreeSpinsLeft(restoredFreeSpinsLeft);
        setFreeSpinsTotal(restoredFreeSpinsTotal);
        setFreeSpinRoundStarted(false);
        setShowFreeSpinPrompt(restoredFreeSpinsLeft > 0 && !needsRecovery);
        liveSpinStateRef.current = {...liveSpinStateRef.current, freeSpinsLeft:restoredFreeSpinsLeft, freeSpinsTotal:restoredFreeSpinsTotal, freeSpinCountUnknown:false};
      }
      setPlayer(sessionPlayer);
      setGames(session.games);
      setSupportedCombinations(setCombinations, setSelectedCombinationId, gameDefinition?.id ?? context.gameId, session.combinations);
      if (session.gameState) {
        // Zero is used in empty/test snapshots; keep the playable stake in that case.
        if (session.gameState.stake > 0) setStake(normalizeStakeOption(session.gameState.stake, normalizeStakeOption(liveSpinStateRef.current.stake)));
        const restoredCombination = getSupportedCombinations(gameDefinition?.id ?? context.gameId, session.combinations)
          .find(item => item.groups.length === session.gameState.lines);
        if (restoredCombination) setSelectedCombinationId(restoredCombination.id);
      }
      const startupGrid = recoveredState?.lastConfirmedGrid ?? recoveredState?.grid ?? lastSpinSnapshot?.grid ?? confirmedSpinResult?.grid ?? session.grid;
      setGrid(startupGrid);
      setHasRecoveredGrid(Boolean(recoveredState?.spinResult || recoveredState?.lastConfirmedSpinResult || lastSpinSnapshot?.grid));
      setGridRevealKey((key) => key + 1);
      setPaytableRows(paymentRows);
      setPaytableStatus("ready");
      setCurrentGame((current) => current ?? context.gameId ?? null);
      setStatus(session.games.length ? "ready" : "empty");      setLastKnownState("ready");
      // View 1 begins with an empty board. Reapply the saved board after all
      // bootstrap state has been set, so the default session grid cannot win.
      if (recoveredState?.spinResult || recoveredState?.lastConfirmedSpinResult || lastSpinSnapshot?.grid) {
        window.requestAnimationFrame(() => {
          setGrid(startupGrid);
          setGridAnimation("settled");
          setHasRecoveredGrid(true);
          setGridRevealKey((key) => key + 1);
        });
      }
      postEvent("UPDATE_BALANCE", { balance: sessionPlayer.balance, currency: sessionPlayer.currency });
      postEvent("LOADED", {
        gameId: context.gameId,
        userId: sessionPlayer.id,
      });
    } catch (initError) {
      initializedSessionIdRef.current = null;
      reportError(initError, tRef.current("initError"));
    } finally {
      initializationInFlightRef.current = false;
    }
  }, [context, postEvent, reportError, restoreJackpotWin]);

  const retryInitialization = useCallback(async () => {
    if (globalThis.navigator?.onLine === false) {
      setError(tRef.current("networkError"));
      setStatus("network-error");
      return false;
    }
    if (definitelyOfflineActionRef.current) {
      definitelyOfflineActionRef.current = false;
      setError("");
      setStatus("ready");
      setLastKnownState("ready");
      return true;
    }
    const pending = frameApi.getPendingRequest(context);
    if (pending?.methodName === "/double" && ["NETWORK_ERROR", "NETWORK_UNREACHABLE", "OFFLINE"].includes(pending.errorCode)) {
      stateRecoveryService.clearConnectivityRecovery(context);
      const recovered = frameApi.recoverState(context);
      if (!recovered?.spinResult) return init({ force: true });
      const restoredSpin = recovered.lastConfirmedSpinResult ?? recovered.spinResult;
      const restoredGrid = recovered.lastConfirmedGrid ?? recovered.grid ?? restoredSpin.grid;
      const restoredDoublingState = recovered.doublingState
        ? { ...recovered.doublingState, loading: false, lastPick: "", lastStatus: "" }
        : createEmptyDoublingState();
      const restoredDoubleState = recovered.doubleState
        ? { ...recovered.doubleState, loading: false, status: "" }
        : createDoubleState();
      setSpinResult(restoredSpin);
      setGrid(restoredGrid);
      setHasSessionSpin(true);
      setHasRecoveredGrid(true);
      setGridRevealKey((key) => key + 1);
      setGridAnimation("settled");
      setDoublingState(restoredDoublingState);
      setDoubleState(restoredDoubleState);
      setRoundRecoveryStatus(recovered.operationStatus ?? ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION);
      setRestoredDoubleAvailable(true);
      setError("");
      setStatus("ready");
      setLastKnownState("ready");
      liveSpinStateRef.current = {
        ...liveSpinStateRef.current,
        spinResult: restoredSpin,
        grid: restoredGrid,
        doublingState: restoredDoublingState,
        doubleState: restoredDoubleState,
        roundRecoveryBlocked: false,
        status: "ready",
      };
      return true;
    }
    if (pending && !["/double", "/spin"].includes(pending.methodName) && ["NETWORK_ERROR", "NETWORK_UNREACHABLE", "OFFLINE"].includes(pending.errorCode)) {
      try {
        setStatus("bootstrap-loading");
        setError("");
        await frameApi.retryPendingNetworkRequest(context);
        return init({ force: true });
      } catch (retryError) {
        reportError(retryError);
        return false;
      }
    }
    if (pending?.methodName === '/spin') {
      // Never remove an uncertain Spin merely because navigator.onLine says
      // connectivity is back. /init must first prove that the server advanced
      // to a new card; a failed retry must leave both the lock and Retry UI.
      return init({ force: true });
    }
    if (pending?.methodName !== '/double') return init({ force: true });
    if (initializationInFlightRef.current) return;
    initializationInFlightRef.current = true;
    setStatus("bootstrap-loading");
    try {
      const recovered = await frameApi.recoverDouble(context);
      setSpinResult(recovered.spinResult);
      setDoublingState(recovered.doublingState);
      setDoubleState(recovered.doubleState);
      const restoredGrid = recovered.lastConfirmedGrid ?? recovered.grid ?? recovered.spinResult.grid;
      if (restoredGrid) setGrid(restoredGrid);
      setHasRecoveredGrid(true);
      setGridAnimation("settled");
      setRoundRecoveryStatus(null);
      setRestoredDoubleAvailable(false);
      liveSpinStateRef.current = {...liveSpinStateRef.current, spinResult:recovered.spinResult, doublingState:recovered.doublingState, doubleState:recovered.doubleState, roundRecoveryBlocked:false, status:"ready"};
      setError("");
      setLastKnownState("ready");
      setStatus("ready");
    } catch (error) {
      setRoundRecoveryStatus(ROUND_OPERATION_STATUS.RECOVERY_REQUIRED);
      reportError(error);
    } finally {
      initializationInFlightRef.current = false;
    }
  }, [context, init, reportError, setError]);

  const retryInitializationRef = useRef(retryInitialization);
  useEffect(() => {
    retryInitializationRef.current = retryInitialization;
  }, [retryInitialization]);

  useEffect(() => {
    if (!pendingRecoveryActive && roundRecoveryStatus !== ROUND_OPERATION_STATUS.RECOVERY_REQUIRED) return undefined;

    const delays = [1000, 2000, 5000, 10000, 15000];
    let attempt = 0;
    let stopped = false;
    let timer = null;

    const schedule = () => {
      if (stopped || attempt >= delays.length) return;
      const delay = delays[attempt];
      attempt += 1;
      timer = window.setTimeout(run, delay);
    };

    const run = async () => {
      timer = null;
      if (stopped) return;
      await retryInitializationRef.current();
      if (!stopped) schedule();
    };

    schedule();
    return () => {
      stopped = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [pendingRecoveryActive, roundRecoveryStatus]);

  const restartRecoveryUI = useCallback(async () => {
    autoPlayOnRef.current = false;
    freeSpinRunRef.current = false;
    resumeAutoPlayAfterFreeSpinsRef.current = false;
    if (spinFeedbackTimerRef.current) {
      window.clearTimeout(spinFeedbackTimerRef.current);
      spinFeedbackTimerRef.current = null;
    }
    setAutoPlayOn(false);
    setSpinFeedbackActive(false);
    setShowPaytable(false);
    setShowGameMenu(false);
    setGridRevealKey((key) => key + 1);
    setGridAnimation(liveSpinStateRef.current.grid ? "settled" : "idle");
    setError("");
    return retryInitialization();
  }, [retryInitialization]);
  useEffect(() => {
    if (roundRecoveryStatus !== ROUND_OPERATION_STATUS.RECOVERY_REQUIRED) return undefined;

    const restoreResolvedRound = () => {
      if (frameApi.getPendingRequest(context)) return;
      const recovered = frameApi.recoverState(context);
      if (!recovered?.spinResult || ![ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION, ROUND_OPERATION_STATUS.WAITING_FOR_COLLECT].includes(recovered.operationStatus)) return;
      setSpinResult(recovered.spinResult);
      setDoublingState(recovered.doublingState ? { ...recovered.doublingState, loading: false, lastPick: "", lastStatus: "" } : createEmptyDoublingState());
      setDoubleState(recovered.doubleState ? { ...recovered.doubleState, loading: false } : createDoubleState());
      setGrid(recovered.lastConfirmedGrid ?? recovered.grid ?? recovered.spinResult.grid ?? getInitialGrid(gameDefinition?.id ?? context.recoveryGameId ?? context.gameId));
      setHasRecoveredGrid(true);
      setGridRevealKey((key) => key + 1);
      setGridAnimation("settled");
      if (recovered.stake != null) setStake(normalizeStakeOption(recovered.stake, normalizeStakeOption(liveSpinStateRef.current.stake)));
      if (recovered.selectedCombinationId != null) setSelectedCombinationId(recovered.selectedCombinationId);
      setRoundRecoveryStatus(recovered.operationStatus);
      setRestoredDoubleAvailable(recovered.doubleAvailable === true);
      setError("");
      setStatus("ready");
    };
    restoreResolvedRound();
    const timer = window.setInterval(restoreResolvedRound, 300);
    return () => window.clearInterval(timer);
  }, [context, roundRecoveryStatus]);


  useEffect(() => {
    if (!window.ResizeObserver || !window.Promise) {
      setStatus("unsupported-environment");
      setError("unsupported");
      return;
    }
    init();
  }, [context, init]);

  useEffect(() => {
    const reconnect = () => {
      const pending = frameApi.getPendingRequest(context);
      if (pending?.methodName === "/spin") {
        retryInitialization();
        return;
      }
      if (["/double", "/pay"].includes(pending?.methodName) || status === "network-error" || lastKnownState === "network-error") retryInitialization();
    };
    const disconnect = () => {
      stateRecoveryService.markConnectivityInterrupted(context);
      if (lastKnownState === "spin-submitted") {
        setError(tRef.current("connectionLostRecovering"));
        setRoundRecoveryStatus(ROUND_OPERATION_STATUS.RECOVERY_REQUIRED);
      } else {
        setError(tRef.current("networkError"));
      }
      setStatus("network-error");
      setLastKnownState("network-error");
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, [retryInitialization, lastKnownState, status, context]);

  const effectiveStartupAssetsReady =
    startupAssetsReady && (!visualMode || view2AssetsReady);

  useEffect(() => {
    if (
      !startupLoaderVisible ||
      !effectiveStartupAssetsReady ||
      ["initial-loading", "bootstrap-loading"].includes(status)
    ) {
      return;
    }

    setStartupLoaderLeaving(true);
    setStartupLoaderVisible(false);
    return undefined;
  }, [effectiveStartupAssetsReady, startupLoaderVisible, status]);

  const loadPaytable = async () => {
    setShowPaytable((current) => !current);
    setPaytableStatus("ready");
  };

  useEffect(() => {
    if (!spinResult) setRestoredDoubleAvailable(null);
  }, [spinResult]);

  const freeSpinsActive =
    freeSpinsLeft > 0 || showFreeSpinPrompt || freeSpinSummary || freeSpinRunRef.current;
  const paytableControlsLocked = showPaytable || autoPlayOn || freeSpinsActive;

  const { collectWin, handleSpin, onAutoPlay, startFreeSpinRun, refreshBalance, settleFreeSpinWins, showFreeSpinCompletion, continueAfterFreeSpins } =
    createSpinActions({
      gameDefinition,
      onRecoveryRequired: () => setRoundRecoveryStatus(ROUND_OPERATION_STATUS.RECOVERY_REQUIRED),
      autoPlayOnRef,
      setAutoPlayOn,
      emitLotteryRevealSounds,
      emitSound,
      freeSpinRunRef,
      resumeAutoPlayAfterFreeSpinsRef,
      liveSpinStateRef,
      playSpinFeedback,
      postEvent,
      markDefinitelyOfflineAction: () => {
        definitelyOfflineActionRef.current = true;
      },
      reportOperationError,
      setDoubleState,
      setDoublingState,
      setError,
      setFreeSpinsLeft,
      setFreeSpinRoundStarted,
      setFreeSpinsTotal,
      setFreeSpinsWinTotal,
      setFreeSpinsPaidTotal,
      setFreeSpinSummary,
      setGrid,
      setGridAnimation,
      setGridRevealKey,
      onSpinConfirmed: (result, spinContext) => {
        if (!result.isDemo) queueJackpotWin(getJackpotPlayerScope(spinContext), result);
      },
      onSpinSettled: (funds) => setJackpotRefresh({ funds }),
      isJackpotPending,
      waitForJackpotDismissal,
      setHasRecoveredGrid,
      setHasSessionSpin,
      setLastKnownState,
      setPlayer,
      setShowFreeSpinPrompt,
      setSpinHistory,
      setSpinResult,
      setStake,
      setStatus,
      showFreeSpinPrompt,
      t,
    });

  const continueAfterJackpot = () => {
    jackpotPlaybackRef.current?.stop?.();
    jackpotPlaybackRef.current = null;
    return dismissJackpotWin(() => {
      setJackpotRefresh({});
      return refreshBalance({ duringOperation: true, preserveFreeSpinDisplay: true }).catch((error) => reportOperationError(error));
    });
  };

  liveSpinStateRef.current.settleFreeSpinWins = settleFreeSpinWins;
  useEffect(() => {
    const pending = automaticReturnPaymentRef.current;
    if (!pending || status !== 'ready' || roundRecoveryStatus === ROUND_OPERATION_STATUS.RECOVERY_REQUIRED) return;
    if (String(spinResult?.idCard ?? '') !== String(pending.idCard ?? '') || stateRecoveryService.getPendingRequest(context)) return;
    automaticReturnPaymentRef.current = null;
    void (async () => {
      const paid = await collectWin();
      if (!paid || !pending.resumeAutoExpress) return;
      if (pending.hasFreeSpins && liveSpinStateRef.current.freeSpinsLeft > 0) {
        resumeAutoPlayAfterFreeSpinsRef.current = true;
        return;
      }
      autoPlayOnRef.current = true;
      setAutoPlayOn(true);
    })();
  }, [collectWin, context, roundRecoveryStatus, spinResult?.idCard, status]);
  useEffect(() => {
    liveSpinStateRef.current.freeSpinSummary = null;
    liveSpinStateRef.current.freeSpinSummaryChecking = false;
    setFreeSpinSummary(null);
  }, [context.playerId, context.userId, context.idUser, context.gameId, context.sessionId]);
  useEffect(() => {
    if (status === 'ready' && freeSpinsLeft === 0 && freeSpinsTotal > 0 && spinResult?.isFreeSpin) {
      void showFreeSpinCompletion();
    }
  }, [status, freeSpinsLeft, freeSpinsTotal, spinResult?.idCard, context]);

  useEffect(() => {
    if (!freeSpinSummary?.resumeAutoExpress) return undefined;
    const timer = window.setTimeout(() => {
      void continueAfterFreeSpins();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [freeSpinSummary]);

  const canIncreaseWager = (nextStake, lines) =>
    !player || testMode ||
    Number((nextStake * lines).toFixed(2)) <= Number(player.balance);

  const cycleStake = (direction) => {
    if (paytableControlsLocked) return;
    const allowedStakes = stakeOptions;
    const lines = selectedCombination?.groups.length ?? 0;
    const nextStake = direction < 0
      ? allowedStakes.filter((option) => option < stake).pop()
        ?? allowedStakes.filter((option) => canIncreaseWager(option, lines)).pop()
      : allowedStakes.find((option) => option > stake && canIncreaseWager(option, lines))
        ?? allowedStakes[0];
    if (nextStake == null || nextStake === stake) return;
    if (nextStake > stake && !canIncreaseWager(nextStake, lines)) return;
    emitSound("amount");
    setStake(nextStake);
  };

  const cycleCombination = (direction) => {
    if (isFruitsGame || paytableControlsLocked || !combinations.length) return;
    const index = combinations.findIndex(
      (item) => String(item.id) === String(selectedCombinationId),
    );
    const currentCombination = combinations[index];
    const nextCombination = direction < 0
      ? combinations[index - 1]
        ?? combinations.filter((item) => canIncreaseWager(stake, item.groups.length)).pop()
      : combinations.slice(index + 1).find((item) => canIncreaseWager(stake, item.groups.length))
        ?? combinations[0];
    if (!nextCombination || nextCombination === currentCombination) return;
    if (nextCombination.groups.length > (currentCombination?.groups.length ?? 0) &&
        !canIncreaseWager(stake, nextCombination.groups.length)) return;
    emitSound("buttonPress");
    setSelectedCombinationId(nextCombination.id);
  };

  const selectCombination = (comboId) => {
    if (paytableControlsLocked || (isFruitsGame && Number(comboId) !== 5)) return;
    emitSound("buttonPress");
    setSelectedCombinationId(comboId);
  };

  useEffect(() => {
    if (
      !autoPlayOn ||
      showFreeSpinPrompt ||
      status !== "ready" ||
      freeSpinsLeft <= 0 ||
      freeSpinRunRef.current
    ) {
      return;
    }

    void startFreeSpinRun();
  }, [autoPlayOn, freeSpinsLeft, status, showFreeSpinPrompt]);


  useEffect(() => {
    autoPlayOnRef.current = autoPlayOn;
    if (!autoPlayOn) return undefined;

    let cancelled = false;
    const runAutoPlay = async () => {
      while (!cancelled && autoPlayOnRef.current) {
        await onAutoPlay();
        await wait(100);
      }
    };

    runAutoPlay();
    return () => {
      cancelled = true;
      autoPlayOnRef.current = false;
    };
  }, [autoPlayOn]);

  const toggleAutoPlay = () => {
    if (isJackpotPending()) return;
    if (!autoPlayOn && !spinAssetsReady) return;
    if (freeSpinHistoryMissing || freeSpinSummary || liveSpinStateRef.current.freeSpinSummaryChecking) return;
    resumeAutoPlayAfterFreeSpinsRef.current = false;
    setAutoPlayOn((current) => !current);
  };

  const { enterDoubleScene, enterVisualDouble, pickDouble, playFooterDouble } =
    createDoubleActions({
      doubleState,
      doublingState,
      emitSound,
      liveSpinStateRef,
      postEvent,
      prepareDoubleScene: () => preloadDoubleSceneAssets(gameDefinition),
      markDefinitelyOfflineAction: () => {
        definitelyOfflineActionRef.current = true;
      },
      reportError,
      setDoubleState,
      setDoublingState,
      setGridAnimation,
      setLastKnownState,
      setPlayer,
      setSpinResult,
      setStatus,
      spinResult,
      status,
      t,
      visualMode,
    });
  const toggleSound = () => {
    const nextSoundEnabled = !soundEnabledRef.current;
    soundEnabledRef.current = nextSoundEnabled;

    playSound("setMuted", !nextSoundEnabled);
    if (nextSoundEnabled) playSound("controlClick");
    setSoundEnabled(nextSoundEnabled);
  };

  const toggleVisualMode = () => {
    if (viewSwitchDisabled) return;
    const nextValue = !visualMode;
    setExpandedBoard(nextValue);
    liveSpinStateRef.current = { ...liveSpinStateRef.current, visualMode: nextValue };
    setVisualMode(nextValue);
  };

  const totalPurchase = Number(
    (stake * (selectedCombination?.groups.length ?? 0)).toFixed(2),
  );
  const isRoundRecoveryBlocked = pendingRecoveryActive || roundRecoveryStatus === ROUND_OPERATION_STATUS.RECOVERY_REQUIRED;
  const isBusy =
    !["ready", "guest"].includes(status) ||
    isRoundRecoveryBlocked ||
    status === "initial-loading" ||
    status === "bootstrap-loading" ||
    status === "processing";
  const ticketWinAmount = getTicketWinAmount(spinResult, doublingState);
  const uncollectedWin =
    spinResult?.creditedToBalance !== true &&
    Boolean(spinResult?.idCard) &&
    ticketWinAmount > 0;
  const pendingTicketWin = !spinResult?.freeSpinDeferred && hasTicketWin(spinResult, doublingState);
  const visualDoubleSceneActive =
    visualMode &&
    Boolean(
      doublingState.entered &&
        (doublingState.active ||
          doublingState.loading ||
          doublingState.lastStatus ||
          (pendingTicketWin && doublingState.step > 0)),
    );
  const viewSwitchDisabled =
    Boolean(freeSpinSummary) ||
    status === "processing" ||
    autoPlayOn ||
    freeSpinRunRef.current ||
    visualDoubleSceneActive;
  const doubleOfferAvailable = restoredDoubleAvailable === true || shouldOfferDouble({
    autoPlayOn,
    doublingState,
    freeSpinsLeft,
    freeSpinRunActive: freeSpinRunRef.current,
    showFreeSpinPrompt,
    spinResult,
  });
  const isDoublingLocked =
    pendingTicketWin || Boolean(doublingState.active || doublingState.loading);
  const testMode = isEnabled(context.testMode ?? context.demoMode);
  const canAffordSpin =
    testMode ||
    freeSpinsLeft > 0 ||
    Number(player?.balance ?? 0) >= totalPurchase;

  useEffect(() => {
    if (
      testMode ||
      status !== "ready" ||
      freeSpinsLeft > 0 ||
      showFreeSpinPrompt ||
      freeSpinSummary ||
      pendingTicketWin ||
      doublingState.active ||
      doublingState.loading ||
      doubleState.loading ||
      isRoundRecoveryBlocked
    ) return;

    const balance = Number(player?.balance);
    if (!Number.isFinite(balance) || !selectedCombination || totalPurchase <= balance) {
      if (automaticInsufficientFundsRef.current && totalPurchase <= balance) {
        automaticInsufficientFundsRef.current = false;
        setError("");
      }
      return;
    }

    const affordable = findAffordableWager({
      balance,
      combinations,
      currentCombination: selectedCombination,
      currentStake: stake,
      allowedStakesFor: () => stakeOptions,
    });
    if (affordable) {
      if (affordable.stake !== stake) setStake(affordable.stake);
      if (String(affordable.combination.id) !== String(selectedCombinationId)) {
        setSelectedCombinationId(affordable.combination.id);
      }
      if (automaticInsufficientFundsRef.current) {
        automaticInsufficientFundsRef.current = false;
        setError("");
      }
      return;
    }

    automaticInsufficientFundsRef.current = true;
    setError("insufficientBalance");
  }, [
    combinations,
    doubleState.loading,
    doublingState.active,
    doublingState.loading,
    freeSpinSummary,
    freeSpinsLeft,
    isRoundRecoveryBlocked,
    pendingTicketWin,
    player?.balance,
    selectedCombination,
    selectedCombinationId,
    showFreeSpinPrompt,
    stake,
    status,
    t,
    testMode,
    totalPurchase,
  ]);
  const hasFreeSpinsPending = freeSpinsLeft > 0;
  const isVisualDoubling =
    visualMode &&
    Boolean(
      doublingState.entered &&
        (doublingState.active ||
          doublingState.loading ||
          doublingState.lastStatus ||
          (pendingTicketWin && doublingState.step > 0)),
    );
  const hasPlayableSession = Boolean(context.token && context.sessionId);
  const spinButtonDisabled =
    Boolean(jackpotWin) ||
    Boolean(freeSpinSummary) ||
    status !== "ready" ||
    !hasPlayableSession ||
    !spinAssetsReady ||
    isRoundRecoveryBlocked ||
    status === "initial-loading" ||
    status === "bootstrap-loading" ||
    Boolean(doublingState.loading) ||
    freeSpinHistoryMissing ||
    isSpinBlockedByFunds({
      canAffordSpin,
      freeSpinsLeft,
      pendingTicketWin,
      showFreeSpinPrompt,
    });
  const hideHeader =
    context.mode === "embedded" && context.featureFlags?.hiddenHeader !== false;
  const primaryGameAction = (freeSpinsLeft <= 0 && freeSpinsWinTotal > freeSpinsPaidTotal) ? 'collect' : getPrimaryGameAction({isVisualDoubling, pendingTicketWin, hasRecoveredGrid, showFreeSpinPrompt, hasFreeSpinsPending});
  const primaryActionCollectsWin = primaryGameAction === 'collect';
  const shellClass = `frame-app mode-${context.mode} theme-${context.theme}${hideHeader ? " headerless" : ""}${expandedBoard || visualMode ? " expanded-board" : ""}${visualMode ? " view-2" : " view-1"}${isVisualDoubling ? " doubling-active" : ""}`;
  const runtimeStateVisible = shouldShowRuntimeState(status, isRoundRecoveryBlocked);

  const pressSpinButton = () => {
    if (!spinAssetsReady) return;
    if (primaryGameAction === 'collect') return collectWin();
    if (primaryGameAction === 'free-spins') return startFreeSpinRun();
    return handleSpin();
  };

  const playView2WinLine = useCallback(
    (lineIndex) => {
      if (
        !["egypt", "kadima-drevnii", "babylon"].includes(gameDefinition?.id) ||
        !visualMode
      ) {
        return;
      }
      playSound("winLine", { lineIndex });
    },
    [gameDefinition?.id, playSound, visualMode],
  );

  return {
    actions: {
      continueAfterFreeSpins,
      refreshBalance,
      continueAfterJackpot,
      collectWin,
      cycleCombination,
      cycleStake,
      handleSpin,
      init,
      retryInitialization,
      restartRecoveryUI,
      loadPaytable,
      pickDouble,
      playFooterDouble,
      playView2WinLine,
      pressSpinButton,
      selectCombination,
      setCurrentGame,
      setShowGameMenu,
      setShowPaytable,
      startFreeSpinRun,
      toggleAutoPlay,
      toggleSound,
      toggleVisualMode,
      enterDoubleScene,
      enterVisualDouble,
    },
    state: {
      jackpotWin: visibleJackpotWin,
      jackpotRefresh,
      freeSpinSummary,
      autoPlayOn,
      carpetCloseMs,
      carpetOpenMs,
      combinations,
      context,
      currentGame,
      doubleState,
      doublingState,
      error,
      freeSpinsLeft,
      freeSpinRoundStarted,
      freeSpinsTotal,
    freeSpinsWinTotal,
    freeSpinsPaidTotal,
      freeSpinHistoryMissing,
      games,
      grid,
      gridAnimation,
      gridRevealKey,
      hasRecoveredGrid,
      hasSessionSpin,
      paytableRows,
      paytableStatus,
      recoveringRound,
      player,
      selectedCombinationId: effectiveSelectedCombinationId,
      showFreeSpinPrompt,
      showGameMenu,
      showPaytable,
      spinFeedbackActive,
      spinHistory,
      spinResult,
      soundEnabled,
      stake,
      startupAssetsReady: effectiveStartupAssetsReady,
      startupLoaderLeaving,
      startupLoaderVisible,
      status,
      visualMode,
    },
    derived: {
      canRetryPaymentRecovery: isRoundRecoveryBlocked && ["/spin", "/double", "/pay"].includes(frameApi.getPendingRequest(context)?.methodName),
      canAffordSpin,
      doubleOfferAvailable,
      isBusy,
      isDoublingLocked,
      isRoundRecoveryBlocked,
      isVisualDoubling,
      loginRequired: !hasPlayableSession,
      pendingTicketWin,
      primaryActionCollectsWin,
      paytableControlsLocked,
      runtimeStateVisible,
      selectedCombination,
      shellClass,
      spinAssetsLoading: !spinAssetsReady,
      spinButtonDisabled,
      testMode,
      ticketWinAmount,
      totalPurchase,
      uncollectedWin,
      viewSwitchDisabled,
    },
  };
}



