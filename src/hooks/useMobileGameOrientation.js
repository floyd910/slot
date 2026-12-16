import { useEffect, useRef } from "react";

const touchLandscapeQuery = "(any-pointer: coarse) and (orientation: landscape)";

export function useMobileGameOrientation(active) {
  const fullscreenRequest = useRef(null);

  const requestLandscape = async () => {
    if (!window.matchMedia(touchLandscapeQuery).matches || fullscreenRequest.current) return;
    const request = { cancelled: false, ownsFullscreen: false, locked: false };
    fullscreenRequest.current = request;
    const element = document.documentElement;
    try {
      if (!document.fullscreenElement && document.fullscreenEnabled && element.requestFullscreen) {
        await element.requestFullscreen();
        request.ownsFullscreen = true;
      }
      if (!request.cancelled && screen.orientation?.lock) {
        await screen.orientation.lock("landscape");
        request.locked = true;
      }
    } catch {
      // Keep playing in the current viewport when fullscreen or lock is denied.
    } finally {
      if (request.cancelled) release(request);
    }
  };

  useEffect(() => {
    if (!active) return;
    return () => {
      const request = fullscreenRequest.current;
      fullscreenRequest.current = null;
      if (request) {
        request.cancelled = true;
        release(request);
      }
    };
  }, [active]);

  return requestLandscape;
}

function release(request) {
  if (request.locked) {
    request.locked = false;
    screen.orientation?.unlock?.();
  }
  if (request.ownsFullscreen && document.fullscreenElement === document.documentElement) {
    request.ownsFullscreen = false;
    void document.exitFullscreen().catch(() => {});
  }
}
