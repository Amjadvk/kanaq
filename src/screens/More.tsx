import { useState } from "react";
import { periodContaining } from "../../shared/period";
import type { Category, Settings } from "../../shared/types";
import { api } from "../api";
import { Icon, type IconName } from "../components/Icon";
import { Passcode } from "../components/Passcode";
import { Sheet } from "../components/Sheet";
import { relativeTime, rupees, toPaise } from "../lib/format";
import { go, type Route } from "../lib/route";
import { useStore } from "../lib/store";
import { applyTheme } from "../theme";

export function More() {
  const { settings, setBoot, toast, boot, categories } = useStore();
  const [budget, setBudget] = useState(settings.monthlyBudget ? String(settings.monthlyBudget / 100) : "");
  const [passOpen, setPassOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);

  const save = async (patch: Partial<Settings>) => {
    try {
      const r = await api.patch<{ settings: Settings }>("/api/settings", patch);
      setBoot((b) => ({ ...b, settings: r.settings }));
      if (patch.theme) applyTheme(r.settings.theme);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const preview = periodContaining(Date.now(), settings);

  return (
    <div className="more">
      <nav className="menu" aria-label="Capture">
        <MenuLink icon="phone" route="capture" title="iPhone capture" note={boot.lastCaptureAt ? `Last SMS ${relativeTime(boot.lastCaptureAt)}` : "Not set up yet"} />
        <MenuLink icon="paste" route="paste" title="Paste old SMS" note="Backfill messages from before setup" />
        <MenuLink icon="flag" route="review" title="To check" note={boot.reviewCount ? `${boot.reviewCount} waiting` : "All clear"} />
      </nav>

      <section className="section">
        <h2 className="section__title">Folio</h2>
        <div className="segmented" role="radiogroup" aria-label="Period">
          {(["month", "week"] as const).map((p) => (
            <button key={p} role="radio" aria-checked={settings.periodType === p} className={settings.periodType === p ? "is-on" : undefined} onClick={() => save({ periodType: p })}>
              {p === "month" ? "Monthly" : "Weekly"}
            </button>
          ))}
        </div>
        {settings.periodType === "month" ? (
          <div className="stepper-row">
            <div>
              <p className="stepper-row__title">Cycle starts on day</p>
              <p className="stepper-row__note">Set this to your salary day to read each month pay-to-pay.</p>
            </div>
            <div className="stepper">
              <button aria-label="Earlier day" disabled={settings.cycleStartDay <= 1} onClick={() => save({ cycleStartDay: settings.cycleStartDay - 1 })}>
                <Icon name="left" size={18} />
              </button>
              <output aria-live="polite">{settings.cycleStartDay}</output>
              <button aria-label="Later day" disabled={settings.cycleStartDay >= 28} onClick={() => save({ cycleStartDay: settings.cycleStartDay + 1 })}>
                <Icon name="right" size={18} />
              </button>
            </div>
          </div>
        ) : (
          <div className="segmented segmented--small" role="radiogroup" aria-label="Week starts on">
            {([1, 0] as const).map((d) => (
              <button key={d} role="radio" aria-checked={settings.weekStart === d} className={settings.weekStart === d ? "is-on" : undefined} onClick={() => save({ weekStart: d })}>
                Week starts {d === 1 ? "Monday" : "Sunday"}
              </button>
            ))}
          </div>
        )}
        <p className="field__hint">This folio runs {preview.range}.</p>
      </section>

      <section className="section">
        <h2 className="section__title">Budget</h2>
        <label className="field">
          <span className="field__label">Monthly spending budget</span>
          <span className="field__money">
            <span>₹</span>
            <input inputMode="decimal" placeholder="Leave empty for none" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </span>
        </label>
        <div className="row-actions">
          <button className="btn btn--primary" onClick={() => save({ monthlyBudget: budget.trim() ? toPaise(budget) : null }).then(() => toast(budget.trim() ? "Budget set" : "Budget removed"))}>
            Save budget
          </button>
          <button className="btn btn--ghost" onClick={() => setCatsOpen(true)}>
            Budgets by category
          </button>
        </div>
      </section>

      <section className="section">
        <h2 className="section__title">Appearance</h2>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {(
            [
              ["system", "Match iPhone"],
              ["light", "Open page"],
              ["dark", "Closed book"],
            ] as const
          ).map(([t, label]) => (
            <button key={t} role="radio" aria-checked={settings.theme === t} className={settings.theme === t ? "is-on" : undefined} onClick={() => save({ theme: t })}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="section">
        <h2 className="section__title">Your data</h2>
        <nav className="menu">
          <a className="menu__item" href="/api/export.csv" download>
            <Icon name="download" />
            <span className="menu__text">
              <span className="menu__title">Export every entry</span>
              <span className="menu__note">CSV for Excel or Numbers</span>
            </span>
          </a>
          <MenuLink icon="refresh" route="trash" title="Deleted entries" note="Restore anything you struck out" />
          <button className="menu__item" onClick={() => setPassOpen(true)}>
            <Icon name="lock" />
            <span className="menu__text">
              <span className="menu__title">Change passcode</span>
            </span>
          </button>
          <button
            className="menu__item"
            onClick={async () => {
              await api.post("/api/logout");
              location.reload();
            }}
          >
            <Icon name="close" />
            <span className="menu__text">
              <span className="menu__title">Close the book</span>
              <span className="menu__note">Sign out on this device</span>
            </span>
          </button>
        </nav>
      </section>

      <ChangePasscode open={passOpen} onClose={() => setPassOpen(false)} />
      <CategoryBudgets open={catsOpen} onClose={() => setCatsOpen(false)} categories={categories} />
    </div>
  );
}

function MenuLink({ icon, route, title, note }: { icon: IconName; route: Route; title: string; note: string }) {
  return (
    <button className="menu__item" onClick={() => go(route)}>
      <Icon name={icon} />
      <span className="menu__text">
        <span className="menu__title">{title}</span>
        <span className="menu__note">{note}</span>
      </span>
      <Icon name="right" size={18} className="menu__chev" />
    </button>
  );
}

function ChangePasscode({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useStore();
  const [current, setCurrent] = useState<string | null>(null);
  return (
    <Sheet
      open={open}
      onClose={() => {
        setCurrent(null);
        onClose();
      }}
      title="Change passcode"
    >
      {current === null ? (
        <Passcode
          key="current"
          label="Enter your current passcode"
          onComplete={async (c) => {
            setCurrent(c);
            return null;
          }}
        />
      ) : (
        <Passcode
          key="next"
          label="Choose a new six-digit passcode"
          onComplete={async (next) => {
            try {
              await api.post("/api/passcode", { current, next });
              toast("Passcode changed. Other devices are signed out.");
              setCurrent(null);
              onClose();
              return null;
            } catch (e) {
              setCurrent(null);
              return (e as Error).message;
            }
          }}
        />
      )}
    </Sheet>
  );
}

function CategoryBudgets({ open, onClose, categories }: { open: boolean; onClose: () => void; categories: Category[] }) {
  const { setBoot, toast } = useStore();
  const save = async (id: string, value: string) => {
    try {
      const r = await api.patch<{ categories: Category[] }>(`/api/categories/${id}`, { budget: value.trim() ? toPaise(value) : null });
      setBoot((b) => ({ ...b, categories: r.categories }));
    } catch (e) {
      toast((e as Error).message);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Budgets by category">
      <p className="field__hint">Monthly. A tick marks the budget on each bar in “Where it went”.</p>
      <ul className="budget-list">
        {categories
          .filter((c) => c.kind === "expense")
          .map((c) => (
            <li key={c.id}>
              <span>{c.name}</span>
              <span className="field__money field__money--compact">
                <span>₹</span>
                <input inputMode="decimal" defaultValue={c.budget ? String(c.budget / 100) : ""} placeholder="—" aria-label={`${c.name} budget`} onBlur={(e) => save(c.id, e.target.value)} />
              </span>
              {c.budget ? <small>{rupees(c.budget)}</small> : null}
            </li>
          ))}
      </ul>
    </Sheet>
  );
}
