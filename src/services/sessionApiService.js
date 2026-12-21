import { reconcileConfirmedPayment } from './paymentRecoveryService.js';
import { ROUND_OPERATION_STATUS, stateRecoveryService } from './stateRecoveryService.js';
import { freeSpinSeries } from "./freeSpinSeries.js";
import { requestFreeSpins } from "../api/freeSpinsApiClient.js";
import { isDemoContext, usesStandaloneDemoWallet } from "../api/demoLaunch.js";
import { buildAuthHeaders } from "../api/authHeaders.js";
import { mapInitGameState } from "../api/initGameState.js";
import { requestBalance } from "../api/balanceApiClient.js";
import { games, combinations, getInitialGrid } from "../data/mockData.js";
import {
  getGames as getMockGames,
  getPaytable as getMockPaytable,
} from "../api/mockSlotBackend.js";
import {
  getSessionApiBaseUrl,
  mergeRuntimeConfig,
} from "../api/runtimeConfig.js";

import { areFreeSpinsDisabled, resolveApiGameId } from "../api/gameApiIds.js";

const buildApiUrl = (path) =>
  `${getSessionApiBaseUrl().replace(/\/$/, "")}${path}`;

const requestRemoteSession = async (params) => {
  const playerId = params.playerId ?? params.userId ?? params.idUser;
  const gameId = resolveApiGameId(params);
  const response = await fetch(buildApiUrl("/init"), {
    method: "POST",
    headers: buildAuthHeaders(params.token),
    body: new URLSearchParams({ gameId, playerId }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const error = new Error(`Session API returned HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }

  const payload = await response.json();
  if (!payload?.sessionId) {
    const error = new Error("Session API response is missing sessionId");
    error.code = "INVALID_SESSION";
    throw error;
  }
  return payload;
};

const validateSessionContext = (params = {}) => {
  if (params.initSource !== "postMessage" && !isDemoContext(params)) {
    throw Object.assign(new Error("Parent initialization is required"), {
      code: "ACCESS_DENIED",
    });
  }
  if (params.maintenance) {
    const error = new Error("Maintenance mode");
    error.code = "MAINTENANCE";
    throw error;
  }
  if (!params.token) {
    const error = new Error("Missing token parameter");
    error.code = "ACCESS_DENIED";
    throw error;
  }
  if (!(params.playerId ?? params.userId ?? params.idUser)) {
    const error = new Error("Missing playerId parameter");
    error.code = "CONFIGURATION_ERROR";
    throw error;
  }
  if (!params.gameId) {
    const error = new Error("Missing gameId parameter");
    error.code = "CONFIGURATION_ERROR";
    throw error;
  }
};

// An unchanged card after a transport failure does not prove that the financial
// mutation was not committed. Only an explicit operation-status contract can.
export const isRollbackEligibleSpin = () => false;

const getConfirmedCardId = (state) =>
  state?.lastConfirmedSpinResult?.idCard ??
  state?.spinResult?.idCard ??
  state?.idCard ??
  state?.roundId ??
  null;

const reconcileConfirmedSpin = (context, pending, localState, gameState) => {
  if (pending?.methodName !== "/spin" || !gameState?.spinResult?.idCard) return false;
  const previousCardId = getConfirmedCardId(pending.recoveryState) ?? getConfirmedCardId(localState);
  // Only a card newer than the last confirmed card is usable evidence. With
  // no previous card the existing API cannot correlate the first lost request.
  const returnedCardId = String(gameState.spinResult.idCard);
  const isConfirmedResult = previousCardId != null &&
    returnedCardId !== String(previousCardId);
  return isConfirmedResult;
};

const rollbackConnectivityFailedSpin = (context, pending, localState, gameState) => {
  if (!isRollbackEligibleSpin(pending)) return false;
  const previous = pending.recoveryState ?? localState ?? {};
  const previousCardId = getConfirmedCardId(previous);
  const returnedCardId = gameState?.spinResult?.idCard ?? null;
  // A different card is handled by reconcileConfirmedSpin. The same card (or
  // no card for a first spin) proves /init did not advance this failed attempt.
  if (previousCardId != null && returnedCardId != null && String(returnedCardId) !== String(previousCardId)) return false;

  const confirmedSpin = previous.lastConfirmedSpinResult ?? previous.spinResult ?? null;
  const confirmedGrid = previous.lastConfirmedGrid ?? confirmedSpin?.grid ?? previous.grid ?? null;
  stateRecoveryService.completePendingRequest(pending.requestId, context);
  if (!confirmedSpin) {
    stateRecoveryService.completeRound(context);
    return true;
  }
  const hasUnpaidWin = confirmedSpin.creditedToBalance !== true && Number(confirmedSpin.WinSum ?? 0) > 0;
  const hasFreeSpins = previous.freeSpinsActive === true && Number(previous.freeSpinsLeft ?? 0) > 0;
  if (!hasUnpaidWin && !hasFreeSpins) {
    stateRecoveryService.completeRound(context);
    stateRecoveryService.saveLastSpin({grid:confirmedGrid,spinResult:confirmedSpin},context);
    return true;
  }
  stateRecoveryService.saveLastSpin({grid:confirmedGrid,spinResult:confirmedSpin},context);
  stateRecoveryService.saveRound({
    ...previous,
    requestId:null,
    operationStatus:ROUND_OPERATION_STATUS.WAITING_FOR_PLAYER_ACTION,
    recoveryError:null,
    spinResult:confirmedSpin,
    lastConfirmedSpinResult:confirmedSpin,
    grid:confirmedGrid,
    lastConfirmedGrid:confirmedGrid,
    currentWinSum:Number(confirmedSpin.WinSum ?? 0),
    doubleAvailable:hasUnpaidWin,
  },context);
  return true;
};
export class SessionApiService {
  async initSession(params = {}) {
    mergeRuntimeConfig(params);
    validateSessionContext(params);

    const pendingAtStart = stateRecoveryService.getPendingRequest(params);
    const localStateAtStart = stateRecoveryService.getLocalState(params);
    const recoveringPayment = pendingAtStart?.methodName === "/pay";
    const hasLocalFreeSpinSeries = freeSpinSeries.read(params) != null;
    const remote = await requestRemoteSession(params);
    const playerId = params.playerId ?? params.userId ?? params.idUser;
    let gameState = mapInitGameState(remote.gameState, params);
    const spinRecovered = reconcileConfirmedSpin(
      params,
      pendingAtStart,
      localStateAtStart,
      gameState,
    );
    if (spinRecovered && gameState?.spinResult) {
      freeSpinSeries.recordResult(
        params,
        gameState.spinResult,
        pendingAtStart?.isFreeSpin === true || gameState.spinResult.isFreeSpin === true,
      );
    }
    const hasInitBalanceValue = remote.balance !== null && remote.balance !== undefined && String(remote.balance).trim() !== "";
    const initBalance = Number(remote.balance);
    const initCurrency = typeof remote.currency === "string" ? remote.currency.trim().toUpperCase() : "";
    const hasInitBalance = hasInitBalanceValue && Number.isFinite(initBalance) && initBalance >= 0;
    const initDisplayCurrency = /^[A-Z]{3}$/.test(initCurrency)
      ? initCurrency
      : remote.NameValute ?? params.NameValute ?? params.nameValute ?? params.currency ?? "";
    const wallet = usesStandaloneDemoWallet(params)
      ? { balance: 1000, currency: remote.NameValute ?? params.NameValute ?? params.nameValute ?? params.currency ?? "", playerId: String(playerId) }
      : hasInitBalance
        ? { balance: initBalance, currency: initDisplayCurrency, playerId: String(remote.playerId ?? playerId) }
        : await requestBalance({ token: params.token, playerId });
    const displayCurrency = hasInitBalance && !usesStandaloneDemoWallet(params) && /^[A-Z]{3}$/.test(initCurrency)
      ? initCurrency
      : typeof remote.NameValute === "string" && remote.NameValute.trim()
        ? remote.NameValute.trim().toUpperCase()
        : String(wallet.currency ?? "").trim().toUpperCase();
    // No last-spin snapshot means there is no spin history to refresh yet.
    const freeSpinsDisabled = areFreeSpinsDisabled(params);
    const played = gameState && !freeSpinsDisabled ? await requestFreeSpins(params) : 0;
    const remoteFreeSpinSnapshot =
      played > 0 ||
      gameState?.spinResult?.isFreeSpin === true ||
      Number(gameState?.spinResult?.FreeSpin ?? 0) > 0 ||
      [true, 1, "1", "true"].includes(
        typeof gameState?.raw?.SlotFreeSpin === "string"
          ? gameState.raw.SlotFreeSpin.toLowerCase()
          : gameState?.raw?.SlotFreeSpin,
      );
    const isEmbeddedFreeSpinObserver =
      !recoveringPayment &&
      params.mode === "embedded" &&
      params.initSource === "postMessage" &&
      !hasLocalFreeSpinSeries &&
      remoteFreeSpinSnapshot;
    let freeSpinState;
    if (isEmbeddedFreeSpinObserver) {
      // CountFreeSpin is a played counter and does not expose the award total.
      // A second partner browser therefore continues with paid spins while the
      // browser that owns the local award ledger retains and resumes its series.
      freeSpinState = {
        freeSpinsLeft: 0,
        freeSpinsTotal: 0,
        freeSpinsPlayed: 0,
        freeSpinsWinTotal: 0,
        freeSpinHistoryMissing: false,
      };
      // Never let the observer collect or continue the owner's latest bonus
      // card. Its first request must be a clean paid spin.
      gameState = null;
    } else if (freeSpinsDisabled) {
      freeSpinState = {
        freeSpinsLeft: 0,
        freeSpinsTotal: 0,
        freeSpinsPlayed: 0,
        freeSpinsWinTotal: 0,
        freeSpinHistoryMissing: false,
      };
    } else {
      try {
        freeSpinState = freeSpinSeries.reconcile(params, played, {
          isFreeSpin: gameState?.spinResult?.isFreeSpin === true,
        });
      } catch (error) {
        if (error.code !== "FREE_SPIN_HISTORY_MISSING") throw error;
        // A fresh browser cannot reconstruct the award total from CountFreeSpin.
        // Continue with ordinary paid spins instead of blocking this player.
        freeSpinState = {
          freeSpinsLeft: 0,
          freeSpinsTotal: 0,
          freeSpinsPlayed: 0,
          freeSpinsWinTotal: 0,
          freeSpinHistoryMissing: false,
        };
        if (!recoveringPayment && (gameState?.spinResult?.isFreeSpin === true ||
            Number(gameState?.spinResult?.FreeSpin ?? 0) > 0)) {
          gameState = null;
        }
      }
    }
    const {
      freeSpinsLeft,
      freeSpinsTotal,
      freeSpinsPlayed,
      freeSpinsWinTotal,
    } = freeSpinState;
    if (gameState) {
      Object.assign(gameState, freeSpinState);
      const card = freeSpinSeries
        .getPayments(params)
        .find(
          (card) => String(card.idCard) === String(gameState.spinResult.idCard),
        );
      // A reload can land between the confirmed /pay response and the local
      // ledger write. The validated /init card is sufficient confirmation;
      // do not send another payment merely because no transport is pending.
      if (card && !card.paid && gameState.spinResult.creditedToBalance === true) {
        freeSpinSeries.markPaid(params, card.idCard, wallet.balance);
      }
      if (card && !card.paid && !gameState.spinResult.creditedToBalance)
        gameState.spinResult.freeSpinDeferred = true;
    }
    if (spinRecovered) stateRecoveryService.completePendingRequest(pendingAtStart.requestId, params);
    const spinRolledBack = false;
    const paymentRecovered = reconcileConfirmedPayment(params, remote, gameState, wallet, pendingAtStart);
    // Use the confirmed SumPay to credit the standalone wallet. If it is zero,
    // fall back to the saved Collect Win amount for the same card.
    const savedPaymentAmount = localStateAtStart?.idCard != null &&
      String(localStateAtStart.idCard) === String(pendingAtStart?.idCard)
      ? Number(localStateAtStart.currentWinSum) : 0;
    const recoveredDisplayPayment = paymentRecovered && usesStandaloneDemoWallet(params) && !gameState.spinResult.isFreeSpin
      ? {
          payout: Number(remote.gameState.SumPay) || (savedPaymentAmount > 0 ? savedPaymentAmount : 0),
          balanceBeforePay: pendingAtStart.displayBalanceBeforePay,
        }
      : null;
    const unresolvedPayment = recoveringPayment && stateRecoveryService.getPendingRequest(params)?.requestId === pendingAtStart.requestId;

    if(freeSpinsLeft>0 || freeSpinSeries.getPayments(params).some(card=>!card.paid)) {
      freeSpinSeries.holdDisplayBalance(params,wallet.balance,{subtractPaid:!usesStandaloneDemoWallet(params)});
    }
    freeSpinSeries.rememberConfirmedBalance(params,wallet.balance);
    mergeRuntimeConfig({
      ...params,
      sessionId: remote.sessionId,
      playerId,
      userId: playerId,
      idUser: playerId,
      NameValute: displayCurrency,
      nameValute: displayCurrency,
      currency: displayCurrency,
      name: remote.name,
      language: remote.language,
      locale: remote.language,
    });
    return {
      freeSpinDisplayBalance:freeSpinSeries.getHeldDisplayBalance(params),
      paymentRecovered,
      recoveredDisplayPayment,
      recoveringPayment,
      spinRecovered,
      spinRolledBack,
      sessionId: remote.sessionId,
      idPartner: remote.partnerId ?? remote.idPartner ?? params.idPartner,
      idValute: remote.currencyId ?? remote.idValute ?? params.idValute,
      player: {
        id: playerId,
        name: typeof remote.name === "string" ? remote.name : "",
        balance: wallet.balance,
        currency: displayCurrency,
      },
      name: typeof remote.name === "string" ? remote.name : "",
      language: typeof remote.language === "string" ? remote.language : "",
      nameValute: displayCurrency,
      games,
      combinations,
      grid:
        (unresolvedPayment ? null : gameState?.grid) ??
        getInitialGrid(params.recoveryGameId ?? params.gameId),
      gameState: unresolvedPayment ? null : gameState,
      freeSpinsLeft,
      freeSpinsTotal,
      freeSpinsPlayed,
      freeSpinsWinTotal,
      freeSpinsPaidTotal: freeSpinSeries.getPaidTotal(params),
      freeSpinHistoryMissing: freeSpinState.freeSpinHistoryMissing === true,
      backendGameId: remote.backendGameId ?? null,
      unfinishedRound: remote.unfinishedRound ?? null,
    };
  }

  async getGames() {
    return getMockGames();
  }

  async getPaytable() {
    return getMockPaytable();
  }
}

export const sessionApiService = new SessionApiService();
