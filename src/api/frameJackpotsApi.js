import { buildAuthHeaders } from "./authHeaders.js";
import { resolveApiGameId } from "./gameApiIds.js";
import { getSessionApiBaseUrl } from "./runtimeConfig.js";

const playerIdFor = (context) => context.playerId ?? context.userId ?? context.idUser;
const jackpotTypes = new Set(["1", "2", "3"]);

export function getJackpotPlayerScope(context) {
  const playerId = playerIdFor(context);
  const gameId = resolveApiGameId(context);
  return playerId != null && gameId ? JSON.stringify([playerId, gameId]) : null;
}

export function readFrameJackpotFunds(payload) {
  if (payload?.JackpotWork === 0 || payload?.JackpotWork === "0") {
    return { enabled: false, amounts: null };
  }
  if (payload?.JackpotWork !== 1 && payload?.JackpotWork !== "1") return null;
  if (!Array.isArray(payload.Jackpots)) return null;

  const amounts = new Map();
  for (const jackpot of payload.Jackpots) {
    const type = String(jackpot?.idJackpotType);
    const amount = String(jackpot?.Jackpot ?? "").trim();
    if (!jackpotTypes.has(type)) continue;
    if (!/^\d+(?:\.\d+)?$/.test(amount) || amounts.has(type)) return null;
    amounts.set(type, amount);
  }
  return amounts.size === 3 ? { enabled: true, amounts } : null;
}

export async function requestFrameJackpots({ token, gameId, playerId, partnerId, currencyId }) {
  const body = new URLSearchParams({ gameId, playerId, partnerId, currencyId });

  const endpoint = getSessionApiBaseUrl().replace(/\/$/, "") + "/jackpots";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: buildAuthHeaders(token),
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Frame jackpots returned HTTP " + response.status);
  const funds = readFrameJackpotFunds(await response.json());
  if (!funds) throw new Error("Invalid Frame jackpot response");
  return funds;
}
