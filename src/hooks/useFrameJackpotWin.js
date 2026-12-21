import { useCallback, useEffect, useRef, useState } from "react";

const memory = new Map();
const storageKey = (playerScope, cardId = null) =>
  "frame-jackpot-win:" + JSON.stringify([String(playerScope), cardId]);

function read(key) {
  try {
    return memory.get(key) ?? JSON.parse(window.localStorage.getItem(key));
  } catch {
    return memory.get(key);
  }
}

function write(key, value) {
  memory.set(key, value);
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the latch and acknowledgment for the lifetime of this page.
  }
}

export function useFrameJackpotWin() {
  const [jackpotWin, setJackpotWin] = useState(null);
  const pending = useRef(null);

  const queueJackpotWin = useCallback((playerScope, result) => {
    const idCard = String(result?.idCard ?? "").trim();
    const amount = String(result?.jackpotWin ?? "").trim();
    const numericAmount = Number(amount);
    if (!playerScope || !idCard || !Number.isFinite(numericAmount) || numericAmount <= 0 ||
        pending.current || read(storageKey(playerScope, idCard))) return;

    const win = { idCard, amount, playerScope };
    let release;
    const wait = new Promise((resolve) => { release = resolve; });
    pending.current = { win, wait, release, dismissing: false };
    write(storageKey(playerScope), win);
    setJackpotWin(win);
  }, []);

  const restoreJackpotWin = useCallback((playerScope, result) => {
    if (!playerScope) return;
    const saved = read(storageKey(playerScope));
    if (saved && !read(storageKey(playerScope, saved.idCard))) {
      queueJackpotWin(playerScope, { idCard: saved.idCard, jackpotWin: saved.amount });
    } else {
      queueJackpotWin(playerScope, result);
    }
  }, [queueJackpotWin]);

  const isJackpotPending = useCallback(() => Boolean(pending.current), []);
  const waitForJackpotDismissal = useCallback(
    () => pending.current?.wait ?? Promise.resolve(true),
    [],
  );

  const dismissJackpotWin = useCallback(async (sync) => {
    const current = pending.current;
    if (!current || current.dismissing) return;
    current.dismissing = true;
    const { playerScope, idCard } = current.win;
    write(storageKey(playerScope, idCard), true);
    write(storageKey(playerScope), null);
    setJackpotWin(null);
    try {
      await sync();
    } finally {
      if (pending.current === current) {
        pending.current = null;
        current.release(true);
      }
    }
  }, []);

  useEffect(() => () => {
    pending.current?.release(false);
    pending.current = null;
  }, []);

  return { jackpotWin, queueJackpotWin, restoreJackpotWin, isJackpotPending, waitForJackpotDismissal, dismissJackpotWin };
}
