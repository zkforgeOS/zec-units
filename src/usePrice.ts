import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPrice, isRecent, type Price } from "./lib/price";

const REFRESH_MS = 60_000;

export interface PriceState {
  /** The last price, dropped once it is too old to show. */
  price: Price | null;
  /** True when the latest request found no usable price. */
  failed: boolean;
  loading: boolean;
  now: number;
  refresh: () => void;
}

/** Requests a price only while `enabled`, then once a minute while the page is visible. */
export function usePrice(enabled: boolean): PriceState {
  const [price, setPrice] = useState<Price | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setNow(Date.now());
    const next = await fetchPrice();
    busy.current = false;
    if (next) setPrice(next);
    setFailed(next === null);
    setNow(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(refreshIfVisible, REFRESH_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [enabled, refresh]);

  return {
    price: price && isRecent(price, now) ? price : null,
    failed,
    loading,
    now,
    refresh: () => void refresh(),
  };
}
