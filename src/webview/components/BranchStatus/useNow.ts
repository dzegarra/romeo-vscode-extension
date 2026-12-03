import { useEffect, useState } from "react";

/** How often the elapsed times, the estimates and the bars move. */
const TICK_MS = 30_000;

/** The current time, again every TICK_MS. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

/** "16:32": a time of the day in the locale of the webview. */
export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** "Fri 30 Oct": a day in the locale of the webview. */
export function dayOfWeek(date: Date): string {
  return date.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}
