"use client";
import { useCallback, useEffect, useRef, useState } from "react";
/** Poll only a visible, online page. A newer refresh always wins. */
export function useLiveData<T>(url: string, initial: T) {
  const [data, setData] = useState<T | null>(initial);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const current = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (document.visibilityState === "hidden") return;
    if (!navigator.onLine) {
      setError(
        "Du er offline. Oplysningerne opdateres, når du er online igen.",
      );
      return;
    }
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setLoading(true);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });
      if(response.status===401 || response.status===403){
        if(!controller.signal.aborted){setData(null);setError('Log ind igen.');window.location.replace(url.startsWith('/api/admin/')?'/login':'/kundeklub');}
        return;
      }
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error ?? "Oplysningerne kunne ikke hentes.");
      if (!controller.signal.aborted) {
        setData(body);
        setError("");
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Prøv igen om lidt.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    const run = () => {
      void refresh();
    };
    run();
    const timer = setInterval(run, 15000);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("online", run);
    window.addEventListener("focus", run);
    return () => {
      clearInterval(timer);
      current.current?.abort();
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("online", run);
      window.removeEventListener("focus", run);
    };
  }, [refresh]);
  return { data, error, loading, refresh };
}
