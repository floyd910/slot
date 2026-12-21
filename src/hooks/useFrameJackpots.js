import { useEffect, useRef, useState } from "react";
import { requestFrameJackpots } from "../api/frameJackpotsApi.js";
import { resolveApiGameId } from "../api/gameApiIds.js";
import { JACKPOT_CROWN_SOURCES } from "../config/gameAssets.js";
import { preloadImage } from "../utils/mediaPreload.js";

const REFRESH_MS = 10_000;
let requestQueue = Promise.resolve();

export function useFrameJackpots(context, refreshEvent) {
  const { token, sessionId } = context;
  const standaloneDemo = context.initSource === "demo-stand";
  const partnerId = standaloneDemo ? "502" : String(context.idPartner ?? "").trim();
  const currencyId = standaloneDemo ? "5" : String(context.idValute ?? "").trim();
  const playerId = context.playerId ?? context.userId ?? context.idUser;
  const gameId = resolveApiGameId(context);
  const scope = JSON.stringify([token, sessionId, playerId, gameId, partnerId, currencyId]);
  const [snapshot, setSnapshot] = useState(null);
  const refreshRef = useRef(null);
  const lastEventRef = useRef(refreshEvent);

  useEffect(() => {
    if (!token || !sessionId || playerId == null || !gameId || !partnerId || !currencyId) return undefined;
    let stopped = false;
    let refreshing = false;
    let pending = false;
    let revision = 0;
    let timer;

    const publish = (funds) => {
      if (funds.enabled) {
        for (const src of Object.values(JACKPOT_CROWN_SOURCES)) void preloadImage(src).catch(() => {});
      }
      setSnapshot({ scope, funds });
    };

    const refresh = () => {
      if (navigator.onLine === false) return;
      if (refreshing) {
        pending = true;
        return;
      }
      refreshing = true;
      const requestedRevision = revision;
      const request = requestQueue.then(async () => {
        if (stopped || requestedRevision !== revision) return;
        const funds = await requestFrameJackpots({ token, gameId, playerId, partnerId, currencyId });
        if (!stopped && requestedRevision === revision) publish(funds);
      });
      requestQueue = request.catch(() => {});
      void requestQueue.then(() => {
        refreshing = false;
        if (stopped || !pending) return;
        pending = false;
        refresh();
      });
    };

    refreshRef.current = (funds) => {
      revision += 1;
      if (funds) {
        pending = false;
        publish(funds);
      } else {
        refresh();
      }
    };

    const startPolling = () => {
      window.clearInterval(timer);
      if (document.hidden) return;
      timer = window.setInterval(() => {
        if (!document.hidden && !refreshing) refresh();
      }, REFRESH_MS);
    };
    const onVisibility = () => {
      startPolling();
      if (!document.hidden) refresh();
    };
    const onOnline = () => {
      if (!document.hidden) refresh();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    startPolling();
    refresh();

    return () => {
      stopped = true;
      refreshRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [token, sessionId, playerId, gameId, partnerId, currencyId, scope]);

  useEffect(() => {
    if (!refreshEvent || refreshEvent === lastEventRef.current) return;
    lastEventRef.current = refreshEvent;
    refreshRef.current?.(refreshEvent.funds);
  }, [refreshEvent]);

  return snapshot?.scope === scope && snapshot.funds.enabled ? snapshot.funds.amounts : null;
}
