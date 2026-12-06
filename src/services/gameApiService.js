import { buildDoubleForm, sendDoubleRequest, mapDoubleResponse } from "../api/doubleApiClient.js";
import { buildPayForm, sendPayRequest, mapPayResponse } from "../api/payApiClient.js";
import { buildSpinForm, sendSpinRequest } from "../api/spinApiClient.js";
import { mapJsonSpinPayload } from "../api/slotPayloadMappers.js";
import {
  double as mockDouble,
  pay as mockPay,
  spin as mockSpin,
} from "../api/mockSlotBackend.js";
import { getRuntimeConfig, useSoapBackend } from "../api/runtimeConfig.js";
import { usesStandaloneDemoWallet } from "../api/demoLaunch.js";
import {
  buildPayRequest,
} from "../api/soapRequestBuilder.js";
import { normalizeDoubleResult } from "../models/doubleResult.js";
import { normalizePayResult } from "../models/payResult.js";
import { normalizeSpinResult } from "../models/spinResult.js";
import { stateRecoveryService } from "./stateRecoveryService.js";
import { freeSpinSeries } from "./freeSpinSeries.js";
import { assertBrowserOnline } from "../utils/connectivity.js";


const getContext = () => getRuntimeConfig();

const remember = (operation) => {
  const context = getContext();
  return stateRecoveryService.rememberPendingRequest(
    {
      ...stateRecoveryService.buildCorrelation(context, operation),
      ...operation,
    },
    context,
  );
};

const complete = (requestId) =>
  stateRecoveryService.completePendingRequest(requestId, getContext());

const trackTimeout = (error, operation) => {
  if (error?.code === "TIMEOUT") {
    stateRecoveryService.markRecoveryRequired(error, operation, getContext());
  }
};

export class GameApiService {
  async spin(params = {}) {
    if (!useSoapBackend()) {
      const result = await mockSpin(params);
      return normalizeSpinResult(result);
    }

    assertBrowserOnline('Spin');
    const context = getContext();
    const existingPending = stateRecoveryService.getPendingRequest(context);
    if (existingPending) {
      throw Object.assign(new Error('Resolve the pending operation before spinning.'), {
        code: 'RECOVERY_REQUIRED', requestId: existingPending.requestId,
        methodName: existingPending.methodName,
      });
    }
    const body = buildSpinForm(params, context);
    const operation = {
      methodName: "/spin",
      requestId: params.requestId,
      stake: params.stake,
      lines: params.lines,
      isDemo: params.isDemo,
      isFreeSpin: params.isFreeSpin,
    };
    remember(operation);

    try {
      const payload = await sendSpinRequest(body, {
        token: context.token, requestId: params.requestId,
        gameId: context.recoveryGameId ?? context.gameId,
        idCard: params.previousIdCard ?? null,
        autoExpressActive: params.autoExpressActive === true,
        previousPayCompleted: params.previousPayCompleted === true,
      });
      const result = normalizeSpinResult({
        ...mapJsonSpinPayload(payload, { ...context, ...params }),
        backendManagedWallet: !usesStandaloneDemoWallet(context),
      });
      freeSpinSeries.recordResult(context, result, params.isFreeSpin === true);
      stateRecoveryService.saveGameState({
        lastIdCard: result.idCard,
        currentMode: params.isFreeSpin ? "free-spin" : "spin",
        freeSpinsLeft: result.FreeSpin,
        WasDouble: 0,
        currentWinSum: result.WinSum,
        spinResult: result,
      }, getContext());
      complete(params.requestId);
      return result;
    } catch (error) {
      if (["TIMEOUT", "NETWORK_ERROR", "NETWORK_UNREACHABLE"].includes(error?.code)) {
        stateRecoveryService.markRecoveryRequired(error, operation, getContext());
      } else complete(params.requestId);
      throw error;
    }
  }

  async double(params = {}) {
    if (!useSoapBackend()) {
      const result = await mockDouble(params);
      return normalizeDoubleResult({ ...result, requestId: params.requestId });
    }

    assertBrowserOnline("Double");
    const context = getContext();
    if (stateRecoveryService.getPendingRequest(context)) throw Object.assign(new Error("Pending operation"), {code:"RECOVERY_REQUIRED"});
    const body = buildDoubleForm(params, context);
    const operation = {
      methodName: "/double",
      requestId: params.requestId,
      idCard: params.idCard,
      roundId: params.idCard,
      wasDouble: params.wasDouble,
      sum: params.sum,
      side: params.side,
      formData: Object.fromEntries(body),
    };
    remember(operation);

    try {
      const payload = await sendDoubleRequest(body, {token:context.token, requestId:params.requestId});
      const result = mapDoubleResponse(payload, params);
      stateRecoveryService.saveGameState({
        lastIdCard: result.idCard,
        currentMode: "double",
        WasDouble: params.wasDouble,
        currentWinSum: result.WinSum,
      }, getContext());
      complete(params.requestId);
      return result;
    } catch (error) {
      if (["TIMEOUT", "NETWORK_ERROR", "NETWORK_UNREACHABLE", "SERVER_ERROR", "BACKEND_RESPONSE_ERROR", "REQUEST_IN_PROGRESS"].includes(error.code)) {
        stateRecoveryService.markRecoveryRequired(error, operation, context);
        stateRecoveryService.markRoundRecoveryRequired(error, {operationType:"DOUBLE"}, context);
      } else complete(params.requestId);
      throw error;
    }
  }

  async pay(params = {}) {
    assertBrowserOnline("Payment");
    if (useSoapBackend()) {
      const context = getContext();
      if (stateRecoveryService.getPendingRequest(context)) {
        throw Object.assign(new Error("Resolve the pending operation before collection."), {code:"RECOVERY_REQUIRED"});
      }
      const body = buildPayForm(params, context);
      const operation = {methodName:"/pay", requestId:params.requestId, idCard:params.idCard, idPartnerCard:params.idPartnerCard, roundId:params.idCard,
        displayBalanceBeforePay: usesStandaloneDemoWallet(context) ? params.displayBalanceBeforePay : undefined};
      stateRecoveryService.rememberPendingRequest(operation, context);
      try {
        const result = mapPayResponse(await sendPayRequest(body, {token:context.token, requestId:params.requestId, keepalive:params.keepalive === true}), params);
        stateRecoveryService.completePendingRequest(params.requestId, context);
        return result;
      } catch(error) {
        if (["TIMEOUT","NETWORK_ERROR","NETWORK_UNREACHABLE","SERVER_ERROR","BACKEND_RESPONSE_ERROR"].includes(error.code)) {
          stateRecoveryService.markRecoveryRequired(error, operation, context);
          stateRecoveryService.markRoundRecoveryRequired(error, {operationType:"COLLECT"}, context);
        } else stateRecoveryService.completePendingRequest(params.requestId, context);
        throw error;
      }
    }
    // Current backend contract for this game settles pay locally/mock-side.
    // Keep the builder available so a real Pay method can be enabled without UI changes.
    const request = buildPayRequest(params);
    const operation = {
      methodName: request.methodName,
      requestId: params.requestId,
      idCard: params.idCard,
      roundId: params.idCard,
    };
    remember(operation);

    try {
      const result = normalizePayResult({ ...(await mockPay(params)), requestId: params.requestId });
      const activeRound = stateRecoveryService.getLocalState(getContext());
      // A zero-win Free Spin uses the same Pay transport, but must not erase
      // the active bonus series and its remaining spins.
      if (!activeRound?.freeSpinsActive) {
        stateRecoveryService.completeRound(getContext());
      }
      complete(params.requestId);
      return result;
    } catch (error) {
      trackTimeout(error, operation);
      throw error;
    }
  }

  async retryPendingNetworkRequest(context = getContext()) {
    const pending = stateRecoveryService.getPendingRequest(context);
    if (!pending || !["NETWORK_ERROR", "NETWORK_UNREACHABLE", "OFFLINE"].includes(pending.errorCode)) {
      return null;
    }

    // A failed payment must be reconciled by /init, never replayed automatically.
    // If the card has no PayDate, startup restores the original unpaid win so
    // the player can explicitly press Pay again.
    if (["/pay", "/double", "/spin"].includes(pending.methodName)) return null;


    return null;
  }  recoverState(context = getContext()) {
    return stateRecoveryService.getLocalState(context);
  }

  recoverAfterTimeout(options = {}) {
    return stateRecoveryService.recoverAfterTimeout({
      ...options,
      context: options.context ?? getContext(),
    });
  }
}

export const gameApiService = new GameApiService();
