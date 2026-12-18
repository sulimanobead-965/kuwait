import { useEffect, useState } from "react";

/** How long the opening camera flight runs after the cover's play button. */
export const INTRO_MS = 3800;

type Flags = { __mohafezStarted?: boolean; __mohafezStartedAt?: number };

/**
 * False while the cover is up or the opening flight is still playing, so dialogs
 * and tips wait and the player sees the city arrive first.
 */
export function useAfterIntro() {
  const [ready, setReady] = useState(() => {
    if (typeof document === "undefined") return true;
    const f = window as unknown as Flags;
    if (document.getElementById("intro") && !f.__mohafezStarted) return false;
    return !f.__mohafezStartedAt || Date.now() - f.__mohafezStartedAt >= INTRO_MS;
  });
  useEffect(() => {
    if (ready) return;
    const f = window as unknown as Flags;
    let timer = 0;
    const wait = () => {
      const left = INTRO_MS - (Date.now() - (f.__mohafezStartedAt ?? Date.now()));
      timer = window.setTimeout(() => setReady(true), Math.max(0, left));
    };
    if (f.__mohafezStarted) wait();
    else window.addEventListener("mohafez:start", wait, { once: true });
    return () => {
      window.removeEventListener("mohafez:start", wait);
      window.clearTimeout(timer);
    };
  }, [ready]);
  return ready;
}
