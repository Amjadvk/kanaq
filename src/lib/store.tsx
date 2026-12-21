import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { periodContaining, shiftPeriod, type Period } from "../../shared/period";
import type { Account, Bootstrap, Category, Settings, Transaction } from "../../shared/types";
import { api } from "../api";

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface Store {
  boot: Bootstrap;
  settings: Settings;
  accounts: Account[];
  categories: Category[];
  categoryById: Map<string, Category>;
  accountById: Map<string, Account>;
  period: Period;
  periodDir: number;
  shift: (delta: number) => void;
  setPeriod: (p: Period) => void;
  tx: Transaction[] | null;
  prevTx: Transaction[] | null;
  refresh: () => Promise<void>;
  reloadPeriod: () => Promise<void>;
  patchLocal: (t: Transaction) => void;
  removeLocal: (id: string) => void;
  setBoot: (fn: (b: Bootstrap) => Bootstrap) => void;
  openTx: (id: string | null) => void;
  openTxId: string | null;
  addOpen: boolean;
  setAddOpen: (v: boolean) => void;
  toast: (text: string, action?: Toast["action"]) => void;
  toasts: Toast[];
  /** Entries created after this instant ink in on screen. */
  seenAt: string;
}

const Ctx = createContext<Store | null>(null);

export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
};

const SEEN_KEY = "kq-seen-at";

function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? new Date().toISOString();
  } catch {
    return new Date().toISOString();
  }
}

export function StoreProvider({ initial, children }: { initial: Bootstrap; children: ReactNode }) {
  const [boot, setBootState] = useState(initial);
  const settings = boot.settings;
  const [period, setPeriodState] = useState<Period>(() => periodContaining(Date.now(), initial.settings));
  const [periodDir, setPeriodDir] = useState(0);
  const [tx, setTx] = useState<Transaction[] | null>(null);
  const [prevTx, setPrevTx] = useState<Transaction[] | null>(null);
  const [openTxId, setOpenTxId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [seenAt] = useState(readSeen);
  const reqId = useRef(0);

  useEffect(() => {
    // Mark everything seen a moment after the book opens, so the next visit inks in only what's new.
    const t = setTimeout(() => {
      try {
        localStorage.setItem(SEEN_KEY, new Date().toISOString());
      } catch {
        /* storage unavailable: every visit simply shows no ink-in */
      }
    }, 4000);
    return () => clearTimeout(t);
  }, []);

  // Re-anchor the period when the cycle settings change.
  const settingsKey = `${settings.periodType}-${settings.cycleStartDay}-${settings.weekStart}`;
  const firstSettings = useRef(settingsKey);
  useEffect(() => {
    if (firstSettings.current === settingsKey) return;
    firstSettings.current = settingsKey;
    setPeriodState(periodContaining(Date.now(), settings));
  }, [settingsKey, settings]);

  const loadPeriod = useCallback(async (p: Period) => {
    const id = ++reqId.current;
    const prev = shiftPeriod(p, -1, settings);
    const [cur, before] = await Promise.all([
      api.get<{ transactions: Transaction[] }>(`/api/transactions?from=${encodeURIComponent(p.start)}&to=${encodeURIComponent(p.end)}`),
      api.get<{ transactions: Transaction[] }>(`/api/transactions?from=${encodeURIComponent(prev.start)}&to=${encodeURIComponent(prev.end)}`),
    ]);
    if (id !== reqId.current) return;
    setTx(cur.transactions);
    setPrevTx(before.transactions);
  }, [settings]);

  useEffect(() => {
    setTx(null);
    loadPeriod(period).catch(() => setTx((t) => t ?? []));
  }, [period, loadPeriod]);

  const refresh = useCallback(async () => {
    const [b] = await Promise.all([api.get<Bootstrap>("/api/bootstrap"), loadPeriod(period)]);
    setBootState(b);
  }, [loadPeriod, period]);

  // Pull fresh captures whenever the owner comes back to the app.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const toast = useCallback((text: string, action?: Toast["action"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : 3200);
  }, []);

  const value = useMemo<Store>(
    () => ({
      boot,
      settings,
      accounts: boot.accounts,
      categories: boot.categories,
      categoryById: new Map(boot.categories.map((c) => [c.id, c])),
      accountById: new Map(boot.accounts.map((a) => [a.id, a])),
      period,
      periodDir,
      shift: (delta) => {
        setPeriodDir(delta);
        setPeriodState((p) => shiftPeriod(p, delta, settings));
      },
      setPeriod: (p) => {
        setPeriodDir(new Date(p.start) < new Date(period.start) ? -1 : 1);
        setPeriodState(p);
      },
      tx,
      prevTx,
      refresh,
      reloadPeriod: () => loadPeriod(period),
      patchLocal: (t) => setTx((list) => (list ? list.map((x) => (x.id === t.id ? t : x)) : list)),
      removeLocal: (id) => setTx((list) => (list ? list.filter((x) => x.id !== id) : list)),
      setBoot: (fn) => setBootState(fn),
      openTx: setOpenTxId,
      openTxId,
      addOpen,
      setAddOpen,
      toast,
      toasts,
      seenAt,
    }),
    [boot, settings, period, periodDir, tx, prevTx, refresh, loadPeriod, openTxId, addOpen, toast, toasts, seenAt],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
