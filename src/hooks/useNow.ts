import { useEffect, useState } from "react";

/** Refresh scheduled local content while open and immediately when returning to the app. */
export function useNow(intervalMs = 60_000): number {
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = window.setInterval(refresh, intervalMs);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);
  // A data update can render between ticks; include sessions saved just now.
  return Date.now();
}
