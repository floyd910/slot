import { settleFreeSpinSeries } from "../services/freeSpinSettlementService.js";
import { freeSpinSeries } from "../services/freeSpinSeries.js";
import { claimFreeSpinCompletion } from "../services/freeSpinCompletionService.js";
import { requestFreeSpins } from "../api/freeSpinsApiClient.js";
import { requestBalance } from "../api/balanceApiClient.js";
import { useSoapBackend } from "../api/runtimeConfig.js";
import { usesStandaloneDemoWallet } from "../api/demoLaunch.js";

import { flushSync } from "react-dom";
import { frameApi } from "../api/frameApi.js";
import {
  LOTTERY_REVEAL_SETTLE_MS,
  createDoubleState,
  createEmptyDoublingState,
  createWinningDoublingState,
} from "../config/gameSettings.js";
import { buildRequestId } from "../hooks/useFrameBridge.js";
import { wait, withTimeout } from "../utils/async.js";
import { getAwardedFreeSpinCount } from "../utils/freeSpins.js";
import { getTicketWinAmount } from "../utils/gameResult.js";
import { ROUND_OPERATION_STATUS, stateRecoveryService } from "../services/stateRecoveryService.js";
import { partnerApi } from "../services/partnerApi.js";
import { getNextSpinDelayMs } from "../utils/spinTiming.js";
import { asNumber } from "../utils/number.js";
import { createOfflineError, isBrowserOffline } from "../utils/connectivity.js";
import { preloadResultWinAnimations } from "../utils/mediaPreload.js";
import { stakeOptions } from "../data/mockData.js";


const VALID_FRAME_LINE_COUNTS = new Set([1, 3, 5, 7, 9]);
const AUTO_EXPRESS_FREE_SPIN_PROMPT_MS = 2000;
const usesBackendManagedWallet = (context) =>
  useSoapBackend() && !usesStandaloneDemoWallet(context);
const UNKNOWN_SPIN_RESULT_CODES = new Set([
  "TIMEOUT",
  "NETWORK_ERROR",
  "NETWORK_UNREACHABLE",
  "BACKEND_UNAVAILABLE",
  "BACKEND_RESPONSE_ERROR",
  "SERVER_ERROR",
]);

export const createSpinActions = ({
  autoPlayOnRef,
  setAutoPlayOn,
  gameDefinition,
  emitLotteryRevealSounds,
  emitSound,
  freeSpinRunRef,
  resumeAutoPlayAfterFreeSpinsRef = { current: false },
  liveSpinStateRef,
  playSpinFeedback,
  postEvent,
  markDefinitelyOfflineAction,
  reportOperationError,
  onSpinConfirmed,
  onSpinSettled,
  isJackpotPending = () => false,
  waitForJackpotDismissal = async () => true,
  setDoubleState,
  setDoublingState,
  setError,
  setFreeSpinsLeft,
  setFreeSpinRoundStarted,
  setFreeSpinsTotal,
  setFreeSpinsWinTotal = () => {},
  setFreeSpinsPaidTotal = () => {},
  setFreeSpinSummary = () => {},
  setGrid,
  setGridAnimation,
  setGridRevealKey,
  setHasRecoveredGrid,
  setHasSessionSpin,
  setLastKnownState,
  setPlayer,
  setShowFreeSpinPrompt,
  setSpinHistory,
  setSpinResult,
  setStake = () => {},
  setStatus,
  showFreeSpinPrompt,
  t,
  onRecoveryRequired,
}) => {
  const releaseFreeSpinDisplayBalance = () => {
    const state=liveSpinStateRef.current;
    if(state.freeSpinCountUnknown || state.roundRecoveryBlocked || stateRecoveryService.getPendingRequest(state.context))return;
    const balance=freeSpinSeries.releaseDisplayBalance(state.context,{
      backendManagedWallet:usesBackendManagedWallet(state.context),fallbackBalance:state.player?.balance,
    });
    if(balance == null || !state.player)return;
    const player={...state.player,balance};
    liveSpinStateRef.current={...state,player};
    setPlayer(player);
    postEvent("UPDATE_BALANCE",{balance,currency:player.currency});
  };
  const showFreeSpinCompletion = async () => {
    const state = liveSpinStateRef.current;
    if (state.status !== "ready" && !state.freeSpinSettling) return;
    if (state.freeSpinsLeft !== 0 || !(state.freeSpinsTotal > 0) ||
        state.freeSpinCountUnknown || state.freeSpinHistoryMissing || state.roundRecoveryBlocked ||
        state.freeSpinSummary || state.freeSpinSummaryChecking ||
        stateRecoveryService.getPendingRequest(state.context) ||
        freeSpinSeries.getPayments(state.context).some(card => !card.paid)) return;
    releaseFreeSpinDisplayBalance();
    liveSpinStateRef.current.freeSpinSummaryChecking = true;
    try {
      const summary = freeSpinSeries.getCompletionSummary(
        state.context, state.player?.currency ?? state.context.currency,
      );
      const current = liveSpinStateRef.current;
      if (current.context !== state.context || current.freeSpinsLeft !== 0 ||
          current.freeSpinCountUnknown || current.roundRecoveryBlocked || !summary) return;
      if (!claimFreeSpinCompletion(state.context, summary.id)) return;
      const completion = {...summary, resumeAutoExpress: Boolean(resumeAutoPlayAfterFreeSpinsRef.current)};
      autoPlayOnRef.current = false;
      resumeAutoPlayAfterFreeSpinsRef.current = false;
      setAutoPlayOn?.(false);
      current.freeSpinSummary = completion;
      setFreeSpinSummary(completion);
    } catch (error) {
      reportOperationError(error, 'Unable to show the free-spin session total');
    } finally {
      liveSpinStateRef.current.freeSpinSummaryChecking = false;
    }
  };

  let freeSpinContinuePromise = null;
  const continueAfterFreeSpins = () => {
    const summary = liveSpinStateRef.current.freeSpinSummary;
    if (!summary) return Promise.resolve(false);
    if (freeSpinContinuePromise) return freeSpinContinuePromise;
    freeSpinContinuePromise = (async () => {
      try {
        // The successful /pay response has already supplied and applied the
        // authoritative balance before the summary is shown. Continue only
        // acknowledges the dialog; fetching the wallet here made the credit
        // appear to depend on this button and could overwrite the confirmed
        // value with a delayed response.
        liveSpinStateRef.current.freeSpinSummary = null;
        // Zero is an explicit display reset; null would reveal the last ticket amount.
        liveSpinStateRef.current.freeSpinsWinTotal = 0;
        setFreeSpinsWinTotal(0);
        setFreeSpinSummary(null);
        if (summary.resumeAutoExpress && !liveSpinStateRef.current.roundRecoveryBlocked) {
          autoPlayOnRef.current = true;
          setAutoPlayOn?.(true);
        }
        return true;
      } catch (error) {
        reportOperationError(error, "Unable to close the free-spin summary");
        return false;
      } finally {
        freeSpinContinuePromise = null;
      }
    })();
    return freeSpinContinuePromise;
  };

  // Refresh the wallet only: this must never resolve or retry an uncertain round.
  const refreshBalance = async ({ duringOperation = false, preserveFreeSpinDisplay = false } = {}) => {
    const snapshot = liveSpinStateRef.current;
    const { context, player } = snapshot;
    if (!usesBackendManagedWallet(context) || !player || !context?.token ||
        ((snapshot.freeSpinsLeft > 0 && !preserveFreeSpinDisplay) || snapshot.freeSpinSettling || (!duringOperation && snapshot.status === "processing"))) return null;
    const request = (snapshot.balanceRefreshId ?? 0) + 1;
    liveSpinStateRef.current = { ...snapshot, balanceRefreshId: request };
    const wallet = await requestBalance({
      token: context.token,
      playerId: context.playerId ?? context.userId ?? context.idUser,
    });
    const current = liveSpinStateRef.current;
    if (current.balanceRefreshId !== request || current.balanceVersion !== snapshot.balanceVersion ||
        current.context !== context || current.player !== player) return null;
    const displayCurrency = typeof wallet.currency === "string" && wallet.currency.trim()
      ? wallet.currency.trim().toUpperCase()
      : context.currency ?? context.NameValute ?? context.nameValute ?? player.currency;
    freeSpinSeries.rememberConfirmedBalance(context,wallet.balance);
    const nextPlayer = { ...player, balance: freeSpinSeries.getHeldDisplayBalance(context) ?? wallet.balance, currency: displayCurrency };
    liveSpinStateRef.current = { ...current, player: nextPlayer };
    setPlayer(nextPlayer);
    postEvent("UPDATE_BALANCE", { balance: nextPlayer.balance, currency: displayCurrency });
    return wallet;
  };

  const handleSpin = async ({
    autoExpressSpin = false,
    freeSpinAuto = false,
  } = {}) => {
    const {
      carpetCloseMs,
      carpetOpenMs,
      context,
      doubleState,
      doublingState,
      freeSpinsLeft,
      freeSpinsTotal,
      player,
      selectedCombination,
      stake,
      status,
      visualMode,
    } = liveSpinStateRef.current;
    if (
      isJackpotPending() ||
      liveSpinStateRef.current.freeSpinSummary ||
      liveSpinStateRef.current.freeSpinSummaryChecking ||
      liveSpinStateRef.current.roundRecoveryBlocked ||
      !selectedCombination ||
      status !== "ready" ||
      doubleState.loading ||
      doublingState.loading ||
      (freeSpinRunRef.current && !freeSpinAuto)
    ) {
      return null;
    }
    const pendingOperation = stateRecoveryService.getPendingRequest(context);
    if (pendingOperation) {
      autoPlayOnRef.current = false;
      setAutoPlayOn?.(false);
      setError(t('recoveryRequired'));
      onRecoveryRequired?.();
      return null;
    }
    if (isBrowserOffline()) {
      markDefinitelyOfflineAction?.();
      reportOperationError(createOfflineError("Spin"), t("networkError"));
      return null;
    }
    const backendManagedWallet = usesBackendManagedWallet(context);
    if (liveSpinStateRef.current.freeSpinHistoryMissing) {
      setError(t("freeSpinHistoryMissing"));
      return null;
    }
    if (backendManagedWallet && liveSpinStateRef.current.freeSpinCountUnknown) {
      try {
        const counts = freeSpinSeries.reconcile(context, await requestFreeSpins(context));
        const remaining = counts.freeSpinsLeft;
        if (liveSpinStateRef.current.context !== context) return null;
        setFreeSpinsLeft(remaining);
        setFreeSpinsTotal(counts.freeSpinsTotal);
        liveSpinStateRef.current = {...liveSpinStateRef.current, freeSpinsLeft:remaining, freeSpinsTotal:counts.freeSpinsTotal, freeSpinCountUnknown:false};
        setShowFreeSpinPrompt(remaining > 0);
        setError("");
        if(remaining <= 0) await settleFreeSpinWins();
      } catch (error) {
        reportOperationError(error, "Unable to refresh free spins. Try again before spinning.");
      }
      return null; // This attempt only refreshes the counter, never repeats the completed spin.
    }
    if (freeSpinSeries.getPayments(context).some(card=>!card.paid)) {
      if (!(await settleFreeSpinWins()) || freeSpinsLeft <= 0) return null;
    }
    const previousResult = liveSpinStateRef.current.spinResult;
    if (previousResult?.backendManagedWallet && !previousResult.freeSpinDeferred && !previousResult.creditedToBalance && getTicketWinAmount(previousResult, doublingState) > 0) {
      setError(t("collectBeforeSpin"));
      return null;
    }
    // The locally calculated remaining count determines the request flag.
    const isFreeSpin = freeSpinsLeft > 0;
    if(isFreeSpin)freeSpinSeries.holdDisplayBalance(context,Number(player?.balance));
    const creditWinOnReveal =
      isFreeSpin || freeSpinAuto || autoExpressSpin || autoPlayOnRef.current;
    const effectiveDemo = context.demoMode === true;
    const lineCount = selectedCombination.groups.length;
    let effectiveStake = stake;
    if (!VALID_FRAME_LINE_COUNTS.has(lineCount)) {
      setError(t("invalidLineCount"));
      setLastKnownState("invalid-lines");
      setStatus("ready");
      liveSpinStateRef.current = {
        ...liveSpinStateRef.current,
        status: "ready",
      };
      return null;
    }
    if (backendManagedWallet && !isFreeSpin) {
      const availableBalance = Number(player?.balance ?? 0);
      const affordableStakes = stakeOptions.filter(
        (option) => Number((option * lineCount).toFixed(2)) <= availableBalance,
      );
      if (affordableStakes.length === 0) {
        autoPlayOnRef.current = false;
        setAutoPlayOn?.(false);
        setError("insufficientBalance");
        setLastKnownState("insufficient-balance");
        setStatus("ready");
        liveSpinStateRef.current = { ...liveSpinStateRef.current, status: "ready" };
        return null;
      }
      const maximumAffordableStake = affordableStakes.at(-1);
      if (effectiveStake > maximumAffordableStake) {
        effectiveStake = maximumAffordableStake;
        setStake(effectiveStake);
        liveSpinStateRef.current = { ...liveSpinStateRef.current, stake: effectiveStake };
      }
    }
    const totalStake = Number((effectiveStake * lineCount).toFixed(2));
    liveSpinStateRef.current = { ...liveSpinStateRef.current, balanceVersion: (liveSpinStateRef.current.balanceVersion ?? 0) + 1 };
    const requestId = buildRequestId("spin");
    const spinStartBalance = Number(player?.balance ?? 0);
    let stakeDeducted = false;
    let partnerRoundId = null;
    let authoritativePartnerBalance = null;
    let visualSpinStartedAt = null;

    try {
      if (!backendManagedWallet && !isFreeSpin && spinStartBalance < totalStake) {
        setError("insufficientBalance");
        setLastKnownState("insufficient-balance");
        setStatus("ready");
        liveSpinStateRef.current = {
          ...liveSpinStateRef.current,
          status: "ready",
        };
        return null;
      }

      const betRegistration = backendManagedWallet ? null : await partnerApi.registerBet({
        requestId,
        playerId: context.userId ?? context.idUser,
        gameId: context.recoveryGameId ?? context.gameId,
        stake: effectiveStake,
        lines: lineCount,
        totalBet: isFreeSpin ? 0 : totalStake,
        isFreeSpin,
      });
      if (betRegistration && betRegistration.allowed !== true) {
        setError(
          betRegistration.code === "INSUFFICIENT_FUNDS"
            ? "insufficientBalance"
            : t("betRejected"),
        );
        setLastKnownState("bet-rejected");
        setStatus("ready");
        liveSpinStateRef.current = {
          ...liveSpinStateRef.current,
          status: "ready",
        };
        if (betRegistration.balance != null) {
          setPlayer((current) =>
            current
              ? { ...current, balance: Number(betRegistration.balance) }
              : current,
          );
        }
        return null;
      }
      partnerRoundId = betRegistration?.partnerRoundId ?? null;

      stateRecoveryService.saveRound({
        requestId, partnerRoundId, operationType: "SPIN", operationStatus: ROUND_OPERATION_STATUS.SPIN_PROCESSING,
        WasDouble: 0, currentWinSum: 0, doubleAvailable: false,
        stake: effectiveStake, selectedCombinationId: selectedCombination.id,
        freeSpinsActive: isFreeSpin || freeSpinsLeft > 0,
        freeSpinsTotal,
        freeSpinsLeft,
        freeSpinsPlayed: Math.max(0, freeSpinsTotal - freeSpinsLeft),
        lastConfirmedSpinResult: liveSpinStateRef.current.spinResult ?? null,
        lastConfirmedGrid: liveSpinStateRef.current.grid ?? null,
      }, context);
      setStatus("processing");
      liveSpinStateRef.current = {
        ...liveSpinStateRef.current,
        status: "processing",
      };

      playSpinFeedback();
      setHasRecoveredGrid?.(false);
      if (visualMode) {
        visualSpinStartedAt = Date.now();
        setGridAnimation("spinning");
        emitSound("carpet");
      } else setGridAnimation("spinning");
      setDoublingState(createEmptyDoublingState());
      setLastKnownState("spin-submitted");
      setError("");
      setSpinResult(null);
      stakeDeducted = !backendManagedWallet && !isFreeSpin;
      setPlayer((current) =>
        (backendManagedWallet || isFreeSpin)
          ? current
          : {
              ...current,
              balance:
                betRegistration?.balance == null
                  ? Number((spinStartBalance - totalStake).toFixed(2))
                  : Number(betRegistration.balance),
            },
      );
      const apiResult = await frameApi.spin({
          stake: effectiveStake,
          totalStake,
          lines: selectedCombination.groups.length,
          isDemo: isFreeSpin ? false : effectiveDemo,
          isFreeSpin,
          selectedCombination,
          requestId,
          previousIdCard: previousResult?.idCard ?? null,
          autoExpressActive: autoExpressSpin || autoPlayOnRef.current,
          previousPayCompleted: !previousResult || previousResult.creditedToBalance === true || Number(previousResult.WinSum ?? 0) <= 0,
        });
      const result = {
        ...apiResult,
        isFreeSpin,
        WinSum: asNumber(apiResult.WinSum),
        BaseWinSum: asNumber(apiResult.BaseWinSum, asNumber(apiResult.WinSum)),
        BackendWinSum: asNumber(apiResult.BackendWinSum, asNumber(apiResult.WinSum)),
        backendManagedWallet,
      };
      onSpinConfirmed?.(result, context);
      // Cosmetic downloads must not delay an already confirmed result.
      if (visualMode) void preloadResultWinAnimations(gameDefinition, result).catch(() => undefined);
      // Persist confirmed wins before animation; the ledger deduplicates API records.
      freeSpinSeries.recordResult(context, result, isFreeSpin);
      if(isFreeSpin && backendManagedWallet)freeSpinSeries.rememberConfirmedBalance(context,result.balance);
      setFreeSpinsPaidTotal(freeSpinSeries.getPaidTotal(context));
      const seriesWin = isFreeSpin || getAwardedFreeSpinCount(result) > 0
        ? freeSpinSeries.read(context)?.freeSpinsWinTotal ?? null : null;

      if (backendManagedWallet && (!isFreeSpin || context.mode === "embedded")) {
        const wallet = !isFreeSpin && result.balance == null
          ? await refreshBalance({ duringOperation: true }).catch(() => null)
          : null;
        if (wallet) {
          authoritativePartnerBalance = wallet.balance;
        } else if (result.balance != null) {
          authoritativePartnerBalance = result.balance;
          setPlayer((current) => {
            const next = current ? { ...current, balance: result.balance } : current;
            liveSpinStateRef.current = { ...liveSpinStateRef.current, player: next };
            return next;
          });
        }
      }
      if (visualMode) {
        const elapsedCloseMs = visualSpinStartedAt == null ? 0 : Date.now() - visualSpinStartedAt;
        const remainingCloseMs = Math.max(0, carpetCloseMs - elapsedCloseMs);
        if (remainingCloseMs > 0) await wait(remainingCloseMs);
      }
      const hasBackendWin = result.hasBackendWin ?? result.WinSum > 0;
      const awardedFreeSpins = backendManagedWallet ? 0 : getAwardedFreeSpinCount(result);
      const zeroWinPayPromise = !backendManagedWallet && !hasBackendWin && !isFreeSpin && awardedFreeSpins === 0
        ? frameApi
            .pay({ idCard: result.idCard, idPartnerCard: result.idPartnerCard, requestId: buildRequestId("pay") })
            .catch(() => undefined)
        : null;
      const ticketWinAmount = getTicketWinAmount(result);
      const isDigitWin = ticketWinAmount > 0;
      const shouldCreditWin =
        !backendManagedWallet && !isFreeSpin && result.WinSum > 0 && (creditWinOnReveal || awardedFreeSpins > 0);
      if (visualMode) {
        setHasSessionSpin?.(true);
        setGrid(result.grid);
        liveSpinStateRef.current = { ...liveSpinStateRef.current, grid: result.grid };
        setGridRevealKey((key) => key + 1);
        setGridAnimation("revealing");
        emitLotteryRevealSounds();
      } else {
        flushSync(() => {
          setHasSessionSpin?.(true);
          setGrid(result.grid);
          liveSpinStateRef.current = { ...liveSpinStateRef.current, grid: result.grid };
          setGridRevealKey((key) => key + 1);
          setGridAnimation("revealing");
        });
        emitLotteryRevealSounds();
      }
      const revealSettleMs = visualMode
        ? carpetOpenMs
        : LOTTERY_REVEAL_SETTLE_MS;
      window.setTimeout(
        () => {
          setGridAnimation("settled");
          onSpinSettled?.(result.jackpotFunds);
        },
        revealSettleMs,
      );
      let nextSpinResult = {
        ...result,
        creditedToBalance: shouldCreditWin,
        freeSpinDeferred: isFreeSpin,
        partnerRoundId,
      };
      if (
        partnerRoundId &&
        (!isDigitWin || shouldCreditWin)
      ) {
        const settlement = await partnerApi.settleRound({
          requestId: buildRequestId("partner-settle"),
          partnerRoundId,
          gameRoundId: result.idCard,
          finalWin: shouldCreditWin ? result.WinSum : 0,
          doubleSteps: 0,
        });
        if (settlement?.balance != null) {
          authoritativePartnerBalance = Number(settlement.balance);
          setPlayer((current) =>
            current
              ? { ...current, balance: authoritativePartnerBalance }
              : current,
          );
        }
        nextSpinResult = {
          ...nextSpinResult,
          creditedToBalance: shouldCreditWin,
        freeSpinDeferred: isFreeSpin,
          partnerSettled: true,
        };
      }
      const nextDoublingState = isDigitWin && !shouldCreditWin && !isFreeSpin
        ? createWinningDoublingState(ticketWinAmount)
        : createEmptyDoublingState();
      setSpinResult(nextSpinResult);
      setDoublingState(nextDoublingState);
      // Keep the last completed board separately from an active round.
      // It is used only to repopulate the otherwise empty View 1 on return.
      stateRecoveryService.saveLastSpin({ grid: result.grid, spinResult: nextSpinResult }, context);
      if (isDigitWin && !shouldCreditWin) {
        stateRecoveryService.saveRound({
          requestId, partnerRoundId, idCard: result.idCard, roundId: result.idCard, operationType: "SPIN",
          operationStatus: ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION,
          currentWinSum: ticketWinAmount, WasDouble: 0, doubleAvailable: true,
          autoExpressActive: autoExpressSpin || autoPlayOnRef.current,
          stake: effectiveStake, selectedCombinationId: selectedCombination.id,
          spinResult: nextSpinResult, grid: result.grid, doublingState: nextDoublingState, doubleState: createDoubleState(),
        }, context);
      } else {
        stateRecoveryService.completeRound(context);
      }
      liveSpinStateRef.current = {
        ...liveSpinStateRef.current,
        spinResult: nextSpinResult,
        doublingState: nextDoublingState,
      };
      setSpinHistory((current) =>
        [
          {
            id: result.idCard,
            time: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            combination: selectedCombination.title,
            stake: totalStake,
            win: result.WinSum,
          },
          ...current,
        ].slice(0, 10),
      );

      let shouldShowFreeSpinPrompt = false;
      let countRefreshError = null;
      if (backendManagedWallet) {
        try {
          const counts = freeSpinSeries.reconcile(context, await requestFreeSpins(context));
          const remaining = counts.freeSpinsLeft;
          if (liveSpinStateRef.current.context !== context) return null;
          setFreeSpinsLeft(remaining);
          setFreeSpinsTotal(counts.freeSpinsTotal);

          liveSpinStateRef.current = {...liveSpinStateRef.current, freeSpinsLeft:remaining, freeSpinsTotal:counts.freeSpinsTotal, freeSpinCountUnknown:false};
          if (!isFreeSpin && remaining > 0) {
            setFreeSpinRoundStarted(false);
            resumeAutoPlayAfterFreeSpinsRef.current = autoExpressSpin || autoPlayOnRef.current;
            shouldShowFreeSpinPrompt = true;
            autoPlayOnRef.current = false;
            setAutoPlayOn?.(false);
            if (visualMode) emitSound("freeTickets");
          }
        } catch (error) {
          countRefreshError = error;
          liveSpinStateRef.current = {...liveSpinStateRef.current, freeSpinCountUnknown:true};
          autoPlayOnRef.current = false;
          setAutoPlayOn?.(false);
          resumeAutoPlayAfterFreeSpinsRef.current = false;
        }
      } else if (isFreeSpin) {
        const currentFreeSpinsLeft = Number(
          liveSpinStateRef.current.freeSpinsLeft ?? freeSpinsLeft,
        );
        const currentFreeSpinsTotal = Number(
          liveSpinStateRef.current.freeSpinsTotal ?? freeSpinsTotal,
        );
        const nextFreeSpinsLeft = Math.max(
          0,
          currentFreeSpinsLeft - 1 + awardedFreeSpins,
        );
        const nextFreeSpinsTotal = currentFreeSpinsTotal + awardedFreeSpins;
        if (awardedFreeSpins > 0) setFreeSpinsTotal(nextFreeSpinsTotal);
        setFreeSpinsLeft(nextFreeSpinsLeft);
        liveSpinStateRef.current = {
          ...liveSpinStateRef.current,
          freeSpinsLeft: nextFreeSpinsLeft,
          freeSpinsTotal: nextFreeSpinsTotal,
        };
      } else if (awardedFreeSpins > 0) {
        setFreeSpinRoundStarted(false);
        setFreeSpinsTotal(awardedFreeSpins);
        setFreeSpinsLeft(awardedFreeSpins);
        liveSpinStateRef.current = {
          ...liveSpinStateRef.current,
          freeSpinsLeft: awardedFreeSpins,
          freeSpinsTotal: awardedFreeSpins,
        };
        // Remember autoplay across the award prompt and the complete bonus series.
        resumeAutoPlayAfterFreeSpinsRef.current = autoExpressSpin || autoPlayOnRef.current;
        // Pause paid autoplay until the player acknowledges the awarded series.
        shouldShowFreeSpinPrompt = true;
        autoPlayOnRef.current = false;
        setAutoPlayOn?.(false);

        if (visualMode) emitSound("freeTickets");
      }

      if (isFreeSpin || awardedFreeSpins > 0 || (backendManagedWallet && liveSpinStateRef.current.freeSpinsLeft > 0)) {
        const persistedFreeSpinsLeft = Number(liveSpinStateRef.current.freeSpinsLeft ?? 0);
        const persistedFreeSpinsTotal = Number(liveSpinStateRef.current.freeSpinsTotal ?? 0);
        stateRecoveryService.saveRound({ idCard: result.idCard, roundId: result.idCard, requestId, operationType: "FREE_SPIN", operationStatus: (persistedFreeSpinsLeft > 0 || (backendManagedWallet && isDigitWin)) ? ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION : ROUND_OPERATION_STATUS.ROUND_COMPLETED, currentWinSum: getTicketWinAmount(nextSpinResult, nextDoublingState), WasDouble: 0, doubleAvailable: false, stake: effectiveStake, selectedCombinationId: selectedCombination.id, freeSpinsActive: persistedFreeSpinsLeft > 0, freeSpinsTotal: persistedFreeSpinsTotal, freeSpinsLeft: persistedFreeSpinsLeft, freeSpinsPlayed: Math.max(0, persistedFreeSpinsTotal - persistedFreeSpinsLeft), spinResult: nextSpinResult, lastConfirmedSpinResult: nextSpinResult, lastConfirmedGrid: liveSpinStateRef.current.grid ?? result.grid, grid: result.grid, doublingState: nextDoublingState }, context);
        if (persistedFreeSpinsLeft <= 0 && !(backendManagedWallet && isDigitWin)) stateRecoveryService.completeRound(context);
      }

      const isFinalFreeSpin =
        isFreeSpin && liveSpinStateRef.current.freeSpinsLeft <= 0;
      if (isFinalFreeSpin) {
        // The server has confirmed the last bonus result. Do not postpone the
        // financial settlement behind a decorative reveal timer: /pay must be
        // submitted immediately and the completion dialog will still remain
        // gated by its successful response.
        setGridAnimation("settled");
      } else {
        await wait(revealSettleMs);
      }
      setFreeSpinsWinTotal(seriesWin);
      liveSpinStateRef.current = {...liveSpinStateRef.current, freeSpinsWinTotal:seriesWin};
      if (shouldCreditWin && authoritativePartnerBalance == null) {

        setPlayer((current) => {
          if (!current) return current;

          const nextPlayer = {
            ...current,
            balance: Number((current.balance + result.WinSum).toFixed(2)),
          };
          liveSpinStateRef.current = {
            ...liveSpinStateRef.current,
            player: nextPlayer,
          };
          return nextPlayer;
        });
      }
      // Start zero-win Pay as soon as the confirmed result arrives, so the
      // server closes the card while the reveal animation is playing.
      if (zeroWinPayPromise) await zeroWinPayPromise;
      setStatus("ready");
      liveSpinStateRef.current = {
        ...liveSpinStateRef.current,
        status: "ready",
      };
      setLastKnownState(hasBackendWin ? "win" : "lose");
      const hasAudibleWin = hasBackendWin || (visualMode && isDigitWin);
      if (hasAudibleWin) emitSound("win", { ...result, visualMode });
      if (visualMode && !hasAudibleWin) emitSound("lose", result);
      if (shouldShowFreeSpinPrompt) setShowFreeSpinPrompt(true);
      postEvent("LOADED", { requestId, state: "spin-complete" });
      if (!backendManagedWallet || authoritativePartnerBalance != null) postEvent("UPDATE_BALANCE", {
        balance: authoritativePartnerBalance ?? Number(
          (
            spinStartBalance -
            (isFreeSpin ? 0 : totalStake) +
            (shouldCreditWin ? result.WinSum : 0)
          ).toFixed(2),
        ),
      });
      if (isFreeSpin && !(await settleFreeSpinWins())) return null;
      if (countRefreshError) {
        reportOperationError(countRefreshError, "Spin completed, but the free-spin count could not be refreshed. Retry the counter before spinning.");
        return null;
      }
      return result;
    } catch (spinError) {
      setGridAnimation("settled");
      const resultUnknown = UNKNOWN_SPIN_RESULT_CODES.has(spinError?.code);

      if (resultUnknown) {
        autoPlayOnRef.current = false;
        setAutoPlayOn?.(false);
        resumeAutoPlayAfterFreeSpinsRef.current = false;
        await frameApi
          .recoverAfterTimeout({
            request: {
              requestId,
              sessionId: context.sessionId,
              gameId: context.gameId,
            },
          })
          .catch(() => null);
        stateRecoveryService.markRoundRecoveryRequired(spinError, { requestId, operationType: "SPIN" }, context);
        onRecoveryRequired?.();
        postEvent("RECOVERY_REQUIRED", {
          requestId,
          message: "Spin result is unknown; blind retry is disabled.",
        });
      } else if (partnerRoundId || stakeDeducted) {
        const cancellation = partnerRoundId
          ? await partnerApi
              .cancelBet({
                requestId: buildRequestId("partner-cancel"),
                partnerRoundId,
              })
              .catch(() => null)
          : null;
        setPlayer((current) =>
          current
            ? {
                ...current,
                balance:
                  cancellation?.balance == null
                    ? Number((current.balance + totalStake).toFixed(2))
                    : Number(cancellation.balance),
              }
            : current,
        );
      }
      if (!resultUnknown) {
        stateRecoveryService.completePendingRequest(requestId, context);
        if (backendManagedWallet) {
          if (isFreeSpin) {
            stateRecoveryService.saveRound({ operationStatus: ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION, freeSpinsActive: true, freeSpinsLeft, freeSpinsTotal }, context);
          } else stateRecoveryService.completeRound(context);
        }
      }
      if (backendManagedWallet && !isFreeSpin) await refreshBalance({ duringOperation: true }).catch(() => null);
      reportOperationError(spinError, t("spinUnknown"));
      return null;
    }
  };

  const settleFreeSpinWins = ({keepalive=false}={}) => {
    if (liveSpinStateRef.current.freeSpinSettlementPromise) return liveSpinStateRef.current.freeSpinSettlementPromise;
    const state=liveSpinStateRef.current, context=state.context;
    if (state.freeSpinHistoryMissing) return Promise.resolve(false);
    if (state.status !== "ready" || state.roundRecoveryBlocked || stateRecoveryService.getPendingRequest(context)) return Promise.resolve(false);
    const cards=freeSpinSeries.getPayments(context).filter(card=>!card.paid);
    if(state.freeSpinCountUnknown && !cards.length)return Promise.resolve(false);
    if(!cards.length)return (keepalive ? Promise.resolve() : showFreeSpinCompletion()).then(() => true);
    freeSpinSeries.holdDisplayBalance(context,Number(state.player?.balance));
    liveSpinStateRef.current={...state,status:"processing",freeSpinSettling:true,balanceVersion:(state.balanceVersion ?? 0)+1};
    setStatus("processing");
    const task=(async()=>{
      try {
        const settled=await settleFreeSpinSeries({context,pay:params=>frameApi.pay(params),requestId:()=>buildRequestId("free-spin-pay"),keepalive});
        const balance = context.mode === "embedded" && Number.isFinite(settled.balance)
          ? settled.balance
          : freeSpinSeries.getHeldDisplayBalance(context) ?? liveSpinStateRef.current.player?.balance;
        const nextPlayer=state.player ? {...state.player,balance:balance ?? state.player.balance} : null;
        setPlayer(nextPlayer);
        setFreeSpinsPaidTotal(settled.paidTotal);
        // Preserve this spin's result and highlights; the displayed series total
        // remains independent of the card's confirmed payment status.
        const paidResult=state.spinResult ? {...state.spinResult,creditedToBalance:true,freeSpinDeferred:false} : null;
        setSpinResult(paidResult);
        setDoublingState(createEmptyDoublingState());
        liveSpinStateRef.current={...liveSpinStateRef.current,player:nextPlayer,spinResult:paidResult,doublingState:createEmptyDoublingState(),freeSpinsPaidTotal:settled.paidTotal};
        if(paidResult)stateRecoveryService.saveLastSpin({grid:state.grid,spinResult:paidResult},context);
        stateRecoveryService.saveRound({spinResult:paidResult,lastConfirmedSpinResult:paidResult,currentWinSum:0,operationStatus:liveSpinStateRef.current.freeSpinsLeft>0?ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION:ROUND_OPERATION_STATUS.ROUND_COMPLETED,freeSpinsActive:liveSpinStateRef.current.freeSpinsLeft>0,doubleAvailable:false,doublingState:createEmptyDoublingState()},context);
        if(nextPlayer)postEvent("UPDATE_BALANCE",{balance:nextPlayer.balance,currency:nextPlayer.currency});
        if (!keepalive) await showFreeSpinCompletion();
        return true;
      } catch(error) {
        const unpaid=freeSpinSeries.getPayments(context).find(card=>!card.paid);
        if(unpaid) {
          // Even a rejected/malformed response requires a card-state check
          // before another spin. Persist its identity across page reloads.
          if(!stateRecoveryService.getPendingRequest(context)) {
            stateRecoveryService.rememberPendingRequest({methodName:"/pay",idCard:unpaid.idCard,roundId:unpaid.idCard,requestId:unpaid.paymentRequestId},context);
          }
          stateRecoveryService.markRoundRecoveryRequired(error,{operationType:"COLLECT"},context);
          liveSpinStateRef.current={...liveSpinStateRef.current,roundRecoveryBlocked:true};
          autoPlayOnRef.current=false;
          setAutoPlayOn?.(false);
          resumeAutoPlayAfterFreeSpinsRef.current=false;
          onRecoveryRequired?.(error);
        }
        reportOperationError(error,"Unable to settle free-spin winnings");
        return false;
      } finally {
        setStatus("ready");
        liveSpinStateRef.current={...liveSpinStateRef.current,status:"ready",freeSpinSettling:false,freeSpinSettlementPromise:null};
      }
    })();
    liveSpinStateRef.current={...liveSpinStateRef.current,freeSpinSettlementPromise:task};
    return task;
  };
  const collectWin = async () => {
    if (isBrowserOffline()) {
      markDefinitelyOfflineAction?.();
      reportOperationError(createOfflineError("Payment"), t("networkError"));
      return false;
    }
    if (liveSpinStateRef.current.freeSpinsLeft <= 0 && freeSpinSeries.getPayments(liveSpinStateRef.current.context).some(card=>!card.paid)) return settleFreeSpinWins();
    if (liveSpinStateRef.current.spinResult?.freeSpinDeferred) return liveSpinStateRef.current.freeSpinsLeft > 0 ? startFreeSpinRun() : settleFreeSpinWins();
    const { doublingState, player, spinResult, status, context } = liveSpinStateRef.current;
    if (!spinResult?.idCard || spinResult.creditedToBalance === true || getTicketWinAmount(spinResult, doublingState) <= 0 || status !== "ready") return false;
    if (liveSpinStateRef.current.roundRecoveryBlocked || stateRecoveryService.getPendingRequest(context)) {
      setError(t("resolveBeforeCollect"));
      return false;
    }
    liveSpinStateRef.current = { ...liveSpinStateRef.current, balanceVersion: (liveSpinStateRef.current.balanceVersion ?? 0) + 1 };
    const requestId = buildRequestId("pay");
    const payout = getTicketWinAmount(spinResult, doublingState);
    const backendManagedWallet = usesBackendManagedWallet(context);
    try {
      setStatus("processing");
      liveSpinStateRef.current = {...liveSpinStateRef.current, status:"processing"};
      stateRecoveryService.saveRound({idCard:spinResult.idCard, requestId, operationType:"COLLECT", operationStatus:ROUND_OPERATION_STATUS.WAITING_FOR_COLLECT, currentWinSum:payout, WasDouble:doublingState?.step ?? 0, doubleAvailable:false, spinResult, doublingState}, context);
      setLastKnownState("pay-submitted");
      const params = {idCard:spinResult.idCard, idPartnerCard:spinResult.idPartnerCard, requestId,
        displayBalanceBeforePay: usesStandaloneDemoWallet(context) ? player?.balance : undefined};
      const payResult = backendManagedWallet ? await frameApi.pay(params) : await withTimeout(frameApi.pay(params), "Pay");
      const settlement = !backendManagedWallet && spinResult.partnerRoundId && !spinResult.partnerSettled
        ? await partnerApi.settleRound({requestId:buildRequestId("partner-settle"), partnerRoundId:spinResult.partnerRoundId, gameRoundId:spinResult.idCard, finalWin:payout, doubleSteps:doublingState?.step ?? 0}) : null;
      const balance = backendManagedWallet ? payResult.balance
        : settlement?.balance != null ? Number(settlement.balance)
        : Number((Number(player?.balance ?? 0) + (spinResult.creditedToBalance ? 0 : payout)).toFixed(2));
      const nextPlayer = player ? {...player,balance} : null;
      setPlayer(nextPlayer);
      const nextDoubleState = createDoubleState();
      const nextDoublingState = createEmptyDoublingState();
      setDoubleState(nextDoubleState);
      setDoublingState(nextDoublingState);
      setSpinResult(null);
      setGridAnimation("idle");
      setStatus("ready");
      liveSpinStateRef.current = {...liveSpinStateRef.current, player:nextPlayer, doubleState:nextDoubleState, doublingState:nextDoublingState, spinResult:null, status:"ready"};
      const paidResult = {...spinResult, creditedToBalance:true, WinSum:0, winningCells:[], lineWins:[], scatterCells:[]};
      stateRecoveryService.saveLastSpin({grid:spinResult.grid ?? liveSpinStateRef.current.grid, spinResult:paidResult}, context);
      if (liveSpinStateRef.current.freeSpinsLeft > 0) {
        stateRecoveryService.saveRound({operationType:"FREE_SPIN", operationStatus:ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION, currentWinSum:0, WasDouble:0, doubleAvailable:false, freeSpinsActive:true, freeSpinsLeft:liveSpinStateRef.current.freeSpinsLeft, freeSpinsTotal:liveSpinStateRef.current.freeSpinsTotal, spinResult:paidResult, lastConfirmedSpinResult:paidResult, doublingState:nextDoublingState},context);
      } else stateRecoveryService.completeRound(context);
      setLastKnownState("paid");
      emitSound("cashout");
      postEvent("SPIN_RESULT", {idCard:spinResult.idCard, WinSum:payout, Double:doublingState?.step ?? 0});
      postEvent("UPDATE_BALANCE", {balance, currency:player?.currency});
      return true;
    } catch(error) {
      if (UNKNOWN_SPIN_RESULT_CODES.has(error.code) || error.code === "RECOVERY_REQUIRED") {
        stateRecoveryService.markRoundRecoveryRequired(error, {operationType:"COLLECT"},context);
        liveSpinStateRef.current = {...liveSpinStateRef.current, roundRecoveryBlocked:true};
        onRecoveryRequired?.(error);
        postEvent("RECOVERY_REQUIRED", {requestId, message:"Payment result is unknown; blind retry is disabled."});
      }
      if (backendManagedWallet) await refreshBalance({ duringOperation: true }).catch(() => null);
      reportOperationError(error, "Unable to collect the win");
      setStatus("ready");
      liveSpinStateRef.current = {...liveSpinStateRef.current,status:"ready"};
      return false;
    }
  };

  const startFreeSpinRun = async () => {
    if (isJackpotPending()) return;
    if (liveSpinStateRef.current.freeSpinCountUnknown) {
      await handleSpin({freeSpinAuto:true});
      return;
    }
    if (freeSpinRunRef.current || liveSpinStateRef.current.freeSpinsLeft <= 0 ||
        liveSpinStateRef.current.status === "processing") return;
    const pending = liveSpinStateRef.current.spinResult;
    if (pending && !pending.freeSpinDeferred && !pending.creditedToBalance &&
        getTicketWinAmount(pending, liveSpinStateRef.current.doublingState) > 0) {
      if (!(await collectWin())) return;
    }
    setShowFreeSpinPrompt(false);

    setFreeSpinRoundStarted(true);
    freeSpinRunRef.current = true;
    let completed = false;
    try {
      while (
        freeSpinRunRef.current &&
        liveSpinStateRef.current.freeSpinsLeft > 0
      ) {
        const result = await handleSpin({ freeSpinAuto: true });
        if (!result) return;

        await wait(
          getNextSpinDelayMs(result, {
            visualMode: liveSpinStateRef.current.visualMode,
          }),
        );

        if (!(await waitForJackpotDismissal())) return;

        // handleSpin resolves only after this Free Spin's card is paid.
      }
      completed = liveSpinStateRef.current.freeSpinsLeft <= 0;
      if(completed && !(await settleFreeSpinWins())) completed=false;
    } finally {
      freeSpinRunRef.current = false;
      // A stopped run must unlock controls even when bonus spins remain.
      setFreeSpinRoundStarted(false);
      const resume = completed && resumeAutoPlayAfterFreeSpinsRef.current;
      resumeAutoPlayAfterFreeSpinsRef.current = false;
      if (resume) {
        autoPlayOnRef.current = true;
        setAutoPlayOn?.(true);
      }
    }
  };

  const onAutoPlay = async () => {
    if (freeSpinRunRef.current || showFreeSpinPrompt) return;
    if (isJackpotPending() && (!(await waitForJackpotDismissal()) || !autoPlayOnRef.current)) return;
    const result = await handleSpin({ autoExpressSpin: true });
    if (!result || !(await waitForJackpotDismissal())) return;

    if (getAwardedFreeSpinCount(result) > 0 && liveSpinStateRef.current.freeSpinsLeft > 0) {
      // Keep the award modal visible before starting the bonus automatically.
      await wait(AUTO_EXPRESS_FREE_SPIN_PROMPT_MS);
      // startFreeSpinRun collects any pending win before its first spin.
      await startFreeSpinRun();
      return;
    }

    // Drain every awarded Free Spin before another paid request. The loop
    // reads the live counter, so new awards extend the same free-spin run.
    if (liveSpinStateRef.current.freeSpinsLeft > 0) {
      await startFreeSpinRun();
      return;
    }

    await wait(
      getNextSpinDelayMs(result, {
        visualMode: liveSpinStateRef.current.visualMode,
      }),
    );
    if (!autoPlayOnRef.current) return;
    await collectWin();
  };

  return {
    showFreeSpinCompletion,
    continueAfterFreeSpins,
    settleFreeSpinWins,
    refreshBalance,
    collectWin,
    handleSpin,
    onAutoPlay,
    startFreeSpinRun,
  };
};
