import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import type { Bootstrap } from "../shared/types";
import { api, onUnauthorized } from "./api";
import { Icon, type IconName } from "./components/Icon";
import { Passcode } from "./components/Passcode";
import { go, useRoute, type Route } from "./lib/route";
import { StoreProvider, useStore } from "./lib/store";
import { Accounts } from "./screens/Accounts";
import { Capture } from "./screens/Capture";
import { Folio } from "./screens/Folio";
import { Ledger } from "./screens/Ledger";
import { More } from "./screens/More";
import { Paste } from "./screens/Paste";
import { Review } from "./screens/Review";
import { Trash } from "./screens/Trash";
import { AddSheet } from "./sheets/AddSheet";
import { TxSheet } from "./sheets/TxSheet";
import { applyTheme } from "./theme";

type Gate = { state: "loading" } | { state: "cover"; onboarded: boolean } | { state: "open"; boot: Bootstrap } | { state: "error"; message: string };

export function App() {
  const [gate, setGate] = useState<Gate>({ state: "loading" });

  const enter = useCallback(async () => {
    const boot = await api.get<Bootstrap>("/api/bootstrap");
    applyTheme(boot.settings.theme);
    setGate({ state: "open", boot });
  }, []);

  const check = useCallback(async () => {
    try {
      const s = await api.get<{ onboarded: boolean; authenticated: boolean }>("/api/session");
      if (s.authenticated) await enter();
      else setGate({ state: "cover", onboarded: s.onboarded });
    } catch (e) {
      setGate({ state: "error", message: (e as Error).message });
    }
  }, [enter]);

  useEffect(() => {
    check();
    return onUnauthorized(() => setGate({ state: "cover", onboarded: true }));
  }, [check]);

  return (
    <AnimatePresence mode="wait">
      {gate.state === "loading" && <div key="loading" className="boot" aria-busy="true" />}
      {gate.state === "error" && (
        <div key="error" className="boot boot--error">
          <p>{gate.message}</p>
          <button className="btn btn--primary" onClick={check}>
            Try again
          </button>
        </div>
      )}
      {gate.state === "cover" && <Cover key="cover" onboarded={gate.onboarded} onOpen={enter} />}
      {gate.state === "open" && (
        <motion.div key="open" className="app-frame" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
          <StoreProvider initial={gate.boot}>
            <Shell />
          </StoreProvider>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ the cover */

function Cover({ onboarded, onOpen }: { onboarded: boolean; onOpen: () => Promise<void> }) {
  const reduce = useReducedMotion();
  const [first, setFirst] = useState<string | null>(null);

  const unlock = async (code: string): Promise<string | null> => {
    try {
      if (onboarded) await api.post("/api/login", { passcode: code });
      else {
        if (first === null) {
          setFirst(code);
          return null;
        }
        if (first !== code) {
          setFirst(null);
          return "Those didn't match. Choose your passcode again.";
        }
        await api.post("/api/setup", { passcode: code });
      }
      await onOpen();
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };

  const label = onboarded ? "Enter your passcode" : first === null ? "Choose a six-digit passcode" : "Once more, to be sure";

  return (
    <motion.main
      className="cover"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { rotateY: -96, opacity: 0.4, transition: { duration: 0.75, ease: [0.65, 0, 0.35, 1] } }}
      style={{ transformOrigin: "0% 50%" }}
    >
      <div className="cover__frame">
        <div className="cover__title">
          <h1 className="cover__name">KanaQ</h1>
          <p className="cover__sub">Accounts kept from your bank SMS</p>
        </div>
        {!onboarded && first === null && <p className="cover__intro">Set a passcode to open your book. You'll use it on each new device.</p>}
        <Passcode key={`${onboarded}-${first === null}`} label={label} onComplete={unlock} />
      </div>
    </motion.main>
  );
}

/* ------------------------------------------------------------------ the open book */

const TITLES: Partial<Record<Route, string>> = {
  accounts: "Accounts",
  more: "Settings",
  capture: "iPhone capture",
  review: "To check",
  paste: "Paste old SMS",
  trash: "Deleted entries",
};

const BACK: Partial<Record<Route, Route>> = { capture: "more", review: "folio", paste: "more", trash: "more" };

function Shell() {
  const { route, query } = useRoute();
  const { period, shift, periodDir, toasts, setAddOpen, boot } = useStore();
  const reduce = useReducedMotion();
  const periodic = route === "folio" || route === "ledger";

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  // Swipe between folios on the page itself.
  const [touch, setTouch] = useState<{ x: number; y: number } | null>(null);
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touch || !periodic) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) shift(dx < 0 ? 1 : -1);
    setTouch(null);
  };

  const pageKey = periodic ? `${route}-${period.start}-${period.end}` : route;
  const turn = reduce ? 0 : periodDir;

  return (
    <div className="shell">
      <header className="band">
        <div className="band__top">
          {BACK[route] ? (
            <button className="band__back" onClick={() => go(BACK[route]!)}>
              <Icon name="left" size={20} /> Back
            </button>
          ) : (
            <span className="band__mark">KanaQ</span>
          )}
          {boot.reviewCount > 0 && route !== "review" && (
            <button className="band__flag" onClick={() => go("review")}>
              {boot.reviewCount} to check
            </button>
          )}
        </div>
        {periodic ? (
          <div className="folio-nav">
            <button className="folio-nav__turn" onClick={() => shift(-1)} aria-label="Previous folio">
              <Icon name="left" />
            </button>
            <AnimatePresence mode="popLayout" initial={false} custom={turn}>
              <motion.div
                key={period.start + period.end}
                className="folio-nav__title"
                custom={turn}
                initial={{ opacity: 0, x: turn * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: turn * -24 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              >
                <h1>{period.title}</h1>
                <p>{period.range}</p>
              </motion.div>
            </AnimatePresence>
            <button className="folio-nav__turn" onClick={() => shift(1)} aria-label="Next folio" disabled={Date.parse(period.end) > Date.now()}>
              <Icon name="right" />
            </button>
          </div>
        ) : (
          <h1 className="band__title">{TITLES[route]}</h1>
        )}
      </header>

      <main className={`page${periodic || route === "accounts" ? "" : " is-plain"}`} onTouchStart={(e) => setTouch({ x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={onTouchEnd}>
        {/* A new page slides in from the side it was turned from; the old one simply gives way. */}
        <motion.div
          key={pageKey}
          className="page__inner"
          initial={periodic && turn ? { opacity: 0, x: turn * 48, rotateY: turn * -5 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, x: 0, y: 0, rotateY: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        >
          {route === "folio" && <Folio />}
          {route === "ledger" && <Ledger query={query} />}
          {route === "accounts" && <Accounts />}
          {route === "more" && <More />}
          {route === "capture" && <Capture />}
          {route === "review" && <Review />}
          {route === "paste" && <Paste />}
          {route === "trash" && <Trash />}
        </motion.div>
      </main>

      <nav className="spine" aria-label="Sections">
        <SpineTab icon="folio" label="Folio" to="folio" active={route === "folio"} />
        <SpineTab icon="ledger" label="Ledger" to="ledger" active={route === "ledger"} />
        <button className="spine__add" onClick={() => setAddOpen(true)} aria-label="Write an entry">
          <Icon name="plus" size={26} />
        </button>
        <SpineTab icon="accounts" label="Accounts" to="accounts" active={route === "accounts"} />
        <SpineTab icon="more" label="Settings" to="more" active={route === "more" || route === "capture" || route === "paste" || route === "trash"} />
      </nav>

      <div className="toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              className="toast"
              layout
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, transition: { duration: 0.18 } }}
              transition={{ type: "spring", damping: 28, stiffness: 380 }}
            >
              <span>{t.text}</span>
              {t.action && (
                <button className="link" onClick={t.action.run}>
                  {t.action.label}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <TxSheet />
      <AddSheet />
    </div>
  );
}

function SpineTab({ icon, label, to, active }: { icon: IconName; label: string; to: Route; active: boolean }) {
  return (
    <button className={`spine__tab${active ? " is-on" : ""}`} onClick={() => go(to)} aria-current={active ? "page" : undefined}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
      {active && <motion.i layoutId="spine-mark" className="spine__mark" transition={{ type: "spring", damping: 30, stiffness: 420 }} />}
    </button>
  );
}
