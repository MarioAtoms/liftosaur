import { useEffect, useState } from "react";
import { LocalDay_add, LocalDay_of, LocalDay_toDate } from "../localDay";

export function useToday(): string {
  const [today, setToday] = useState(() => LocalDay_of(Date.now()));
  useEffect(() => {
    const refresh = (): void => setToday(LocalDay_of(Date.now()));
    const midnight = LocalDay_toDate(LocalDay_add(today, 1)).getTime();
    const timer = setTimeout(refresh, Math.max(1000, midnight - Date.now() + 1000));
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [today]);
  return today;
}
