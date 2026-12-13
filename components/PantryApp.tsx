"use client";

import { useEffect, useMemo, useState } from "react";
import {
  STAPLES,
  getStapleIcon,
  getStapleShortLabel,
  type Allergen,
  type Staple,
} from "@/data/staples";
import { dayTotals, computeItemTotals, recomputePlan } from "@/lib/auditor";
import { formatItemLabel, formatTotals } from "@/lib/format";
import type { Goals, MealPlan, MealTotals, SavedPlan } from "@/lib/schema";

type Tab = "cook" | "shop" | "safety";

type PlanApiResponse = {
  source: "adaption" | "fallback";
  badge: string;
  audit: {
    ok: boolean;
    verified: boolean;
    unreachable: boolean;
    repaired: boolean;
    issues: { code: string; message: string }[];
    plan: MealPlan;
    actualTotals: MealTotals;
  };
  recalls: {
    source: "live" | "cache" | "fallback" | "mixed" | string;
    alerts: {
      source: string;
      title: string;
      reason: string;
      url: string;
      matchedStapleIds?: string[];
    }[];
  };
};

type CompareResponse = {
  raw: {
    plan: MealPlan;
    claimedDayTotals: MealTotals;
    actualIfAudited: MealTotals;
    issues: { message: string }[];
  };
  verified: {
    source: string;
    plan: MealPlan;
    totals: MealTotals;
    verified: boolean;
    unreachable: boolean;
  };
};

const ALLERGENS: Allergen[] = [
  "dairy",
  "eggs",
  "gluten",
  "peanuts",
  "tree_nuts",
  "fish",
  "soy",
];

const STORE_TIERS = [
  { id: "aldi", label: "Aldi-like", mult: 0.85 },
  { id: "walmart", label: "Walmart / mainstream", mult: 1.0 },
  { id: "heb", label: "H-E-B / regional", mult: 1.05 },
  { id: "premium", label: "Premium / Whole Foods-like", mult: 1.35 },
];

const CATEGORY_ORDER: Staple["category"][] = [
  "protein",
  "grain",
  "legume",
  "veg",
  "fruit",
  "dairy",
  "fat",
];

const CATEGORY_LABEL: Record<Staple["category"], string> = {
  protein: "Protein",
  grain: "Grains",
  legume: "Legumes",
  veg: "Veggies",
  fruit: "Fruit",
  dairy: "Dairy",
  fat: "Fats & nuts",
};

const MEAL_ACCENT: Record<string, string> = {
  breakfast: "from-amber-400 to-orange-400",
  lunch: "from-emerald-400 to-teal-500",
  dinner: "from-indigo-400 to-violet-500",
  snack: "from-rose-300 to-pink-400",
};

const PANTRY_PRESETS: { id: string; label: string; ids: string[] }[] = [
  {
    id: "demo",
    label: "Demo Default",
    ids: [
      "oats_cooked",
      "eggs_scrambled",
      "banana_raw",
      "chicken_breast_cooked",
      "brown_rice_cooked",
      "black_beans_cooked",
      "spinach_raw",
      "broccoli_cooked",
    ],
  },
  {
    id: "student",
    label: "Student Budget",
    ids: [
      "oats_cooked",
      "eggs_scrambled",
      "banana_raw",
      "brown_rice_cooked",
      "black_beans_cooked",
      "carrots_raw",
      "peanut_butter",
      "potato_boiled",
    ],
  },
  {
    id: "protein",
    label: "High Protein",
    ids: [
      "chicken_breast_cooked",
      "greek_yogurt_plain",
      "eggs_scrambled",
      "canned_tuna_water",
      "cottage_cheese",
      "turkey_breast_cooked",
      "lentils_cooked",
      "almonds_raw",
    ],
  },
];

const SAVED_KEY = "pantrycheck_saved";

export default function PantryApp() {
  const [tab, setTab] = useState<Tab>("cook");
  const [selected, setSelected] = useState<string[]>([
    "oats_cooked",
    "eggs_scrambled",
    "banana_raw",
    "chicken_breast_cooked",
    "brown_rice_cooked",
    "black_beans_cooked",
    "spinach_raw",
    "broccoli_cooked",
  ]);
  const [proteinG, setProteinG] = useState(100);
  const [calorieTarget, setCalorieTarget] = useState(1800);
  const [budgetUsd, setBudgetUsd] = useState(8);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [prepAhead, setPrepAhead] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlanApiResponse | null>(null);
  const [compare, setCompare] = useState<CompareResponse | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [fastFillOpen, setFastFillOpen] = useState(false);
  const [saved, setSaved] = useState<SavedPlan[]>([]);
  const [shopBudget, setShopBudget] = useState(15);
  const [storeTier, setStoreTier] = useState(STORE_TIERS[1]);
  const [safetyAlerts, setSafetyAlerts] = useState<PlanApiResponse["recalls"] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const goals: Goals = useMemo(
    () => ({
      proteinG,
      calorieTarget,
      budgetUsd,
      allergensToAvoid: allergens,
      prepAhead,
    }),
    [proteinG, calorieTarget, budgetUsd, allergens, prepAhead]
  );

  const staplesByCategory = useMemo(() => {
    const map = new Map<Staple["category"], Staple[]>();
    for (const cat of CATEGORY_ORDER) map.set(cat, []);
    for (const s of STAPLES) map.get(s.category)?.push(s);
    return map;
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_KEY);
      if (raw) setSaved(JSON.parse(raw) as SavedPlan[]);
    } catch {
      /* ignore */
    }
  }, []);

  function toggleStaple(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleAllergen(a: string) {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  }

  async function generate() {
    setLoading(true);
    setLoadingStep("Planning meals…");
    setError(null);
    setCompare(null);
    setShowCompare(false);
    try {
      setTimeout(() => setLoadingStep("Auditing USDA macros…"), 400);
      setTimeout(() => setLoadingStep("Checking recall shield…"), 900);
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pantryIds: selected, goals }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to plan");
      setResult(data as PlanApiResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
      setLoadingStep("");
    }
  }

  async function runCompare() {
    setLoading(true);
    setLoadingStep("Comparing raw LLM vs PantryCheck…");
    setError(null);
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pantryIds: selected, goals }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Compare failed");
      setCompare(data as CompareResponse);
      setShowCompare(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Compare failed");
    } finally {
      setLoading(false);
      setLoadingStep("");
    }
  }

  async function loadSafety() {
    const pantryIds =
      selected.length > 0
        ? selected
        : [
            "eggs_scrambled",
            "chicken_breast_cooked",
            "oats_cooked",
            "frozen_berries",
          ];
    const q = pantryIds.join(",");
    const res = await fetch(`/api/recalls?pantry=${encodeURIComponent(q)}`);
    const data = await res.json();
    setSafetyAlerts(data);
    if ((data.alerts ?? []).length === 0) {
      setToast("No pantry-matched alerts right now — try Refresh");
    }
  }

  useEffect(() => {
    if (tab === "safety") void loadSafety();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selected.join(",")]);

  function adjustServing(mealIdx: number, itemIdx: number, delta: number) {
    if (!result) return;
    const plan = structuredClone(result.audit.plan);
    const item = plan.meals[mealIdx]?.items[itemIdx];
    if (!item) return;
    const staple = STAPLES.find((s) => s.id === item.food_id);
    if (!staple) return;
    const currentServings = item.servings ?? item.grams / staple.gramsPerUnit;
    const next = Math.max(0.5, Math.round((currentServings + delta) * 2) / 2);
    item.servings = next;
    item.grams = Math.round(staple.gramsPerUnit * next);
    const recomputed = recomputePlan(plan);
    const totals = dayTotals(recomputed);
    setResult({
      ...result,
      audit: {
        ...result.audit,
        plan: recomputed,
        actualTotals: totals,
        verified: true,
      },
      badge: "USDA + Safety Verified",
    });
  }

  function savePlan() {
    if (!result || result.audit.unreachable) return;
    const entry: SavedPlan = {
      id: crypto.randomUUID(),
      savedAt: new Date().toISOString(),
      pantryIds: selected,
      goals,
      plan: result.audit.plan,
      totals: result.audit.actualTotals,
      verified: result.audit.verified,
    };
    const next = [entry, ...saved].slice(0, 12);
    setSaved(next);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  }

  function applyFastFill(mode: "photo" | "voice") {
    const suggest =
      mode === "photo"
        ? ["eggs_scrambled", "spinach_raw", "brown_rice_cooked", "canned_tuna_water"]
        : ["oats_cooked", "banana_raw", "peanut_butter", "milk_lowfat", "chicken_breast_cooked"];
    // Replace pantry so the change is obvious in the UI
    setSelected(suggest);
    setFastFillOpen(false);
    setToast(
      mode === "photo"
        ? "Pantry set from table photo sim (eggs, spinach, rice, tuna)"
        : "Pantry set from voice sim (oats, banana, PB, milk, chicken)"
    );
    window.setTimeout(() => setToast(null), 3500);
  }

  const plan = result?.audit.plan;
  const totals = result?.audit.actualTotals;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:py-10">
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-pop rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
      <header className="mb-8 animate-fade-up">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Agentic · USDA · Safety Verified
        </div>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-stone-900 md:text-6xl">
          <span className="bg-gradient-to-r from-emerald-600 via-teal-600 to-amber-500 bg-clip-text text-transparent">
            PantryCheck
          </span>
        </h1>
        <p className="mt-3 max-w-2xl text-base text-stone-600 md:text-lg">
          AI plans your pantry meals; our deterministic auditor refuses to let it lie.
        </p>

        <div className="mt-6 inline-flex rounded-full border border-stone-200 bg-white p-1 shadow-sm">
          {(
            [
              ["cook", "Cook from Pantry"],
              ["shop", "Shop on a Budget"],
              ["safety", "Safety"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === id
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-stone-600 hover:bg-stone-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {saved.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-stone-400">
              Saved
            </span>
            {saved.slice(0, 4).map((s) => (
              <button
                key={s.id}
                type="button"
                className="chip border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                onClick={() => {
                  setSelected(s.pantryIds);
                  setResult({
                    source: "fallback",
                    badge: s.verified ? "USDA + Safety Verified" : "Saved plan",
                    audit: {
                      ok: true,
                      verified: s.verified,
                      unreachable: false,
                      repaired: false,
                      issues: [],
                      plan: s.plan,
                      actualTotals: s.totals,
                    },
                    recalls: { source: "cache", alerts: [] },
                  });
                  setTab("cook");
                }}
              >
                {new Date(s.savedAt).toLocaleString()} · {s.totals.protein_g}g P
              </button>
            ))}
          </div>
        )}
      </header>

      {tab === "shop" && (
        <section className="card mb-6 animate-fade-up">
          <h2 className="font-display text-2xl font-semibold text-stone-900">
            Shop on a Budget
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Interactive stub — store price tiers (not live shelf prices).
          </p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
              <div className="text-xs font-bold uppercase text-amber-700">Cash cap</div>
              <div className="mt-1 font-display text-3xl font-bold text-stone-900">
                ${shopBudget}
              </div>
              <input
                type="range"
                min={5}
                max={40}
                value={shopBudget}
                onChange={(e) => setShopBudget(Number(e.target.value))}
                className="mt-3 w-full"
              />
            </div>
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4">
              <label className="block text-xs font-bold uppercase text-stone-500">
                Store tier
                <select
                  className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm font-medium text-stone-800"
                  value={storeTier.id}
                  onChange={(e) => {
                    const t = STORE_TIERS.find((x) => x.id === e.target.value);
                    if (t) setStoreTier(t);
                  }}
                >
                  {STORE_TIERS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} (×{t.mult})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            Approx. effective budget:{" "}
            <strong>${(shopBudget / storeTier.mult).toFixed(2)}</strong> at baseline
            prices.
          </p>
          <button
            type="button"
            className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-600"
            onClick={() => {
              setBudgetUsd(Math.round(shopBudget / storeTier.mult));
              setTab("cook");
            }}
          >
            Use this budget in Cook
          </button>
        </section>
      )}

      {tab === "safety" && (
        <section className="card mb-6 animate-fade-up">
          <h2 className="font-display text-2xl font-semibold">Recall Shield</h2>
          <p className="mt-1 text-sm text-stone-500">
            Live openFDA + FSIS when available, with cached fallback. Warnings mean{" "}
            <strong>check brand/lot</strong>.
          </p>
          <button
            type="button"
            onClick={() => void loadSafety()}
            className="mt-4 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
          >
            Refresh alerts
          </button>
          <ul className="mt-4 space-y-3">
            {(safetyAlerts?.alerts ?? []).length === 0 && (
              <li className="rounded-xl border border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-400">
                No keyword matches for your current pantry (or still loading).
              </li>
            )}
            {(safetyAlerts?.alerts ?? []).slice(0, 8).map((a, i) => (
              <li
                key={i}
                className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-white p-4"
              >
                <div className="text-xs font-bold uppercase tracking-wide text-rose-600">
                  {a.source} · Check brand/lot
                </div>
                <div className="mt-1 font-semibold text-stone-900">{a.title}</div>
                <p className="mt-1 text-sm text-stone-600">{a.reason}</p>
                {a.matchedStapleIds && a.matchedStapleIds.length > 0 && (
                  <p className="mt-1 text-xs font-medium text-rose-700">
                    Matched pantry: {a.matchedStapleIds.join(", ")}
                  </p>
                )}
                <a
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex rounded-full bg-white px-3 py-1 text-sm font-semibold text-emerald-700 shadow-sm ring-1 ring-emerald-200"
                >
                  Official source →
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-stone-400">
            Feed source: {safetyAlerts?.source ?? "—"}. Not a substitute for FDA/CDC/FSIS.
          </p>
        </section>
      )}

      {tab === "cook" && (
        <>
          <section className="card mb-6 animate-fade-up">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-stone-900">
                  Your pantry
                </h2>
                <p className="text-sm text-stone-500">
                  <span className="font-semibold text-amber-600">{selected.length}</span>{" "}
                  staples selected
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {PANTRY_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelected(preset.ids);
                      setToast(`Applied “${preset.label}”`);
                      setTimeout(() => setToast(null), 2200);
                    }}
                    className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFastFillOpen(true)}
                  className="rounded-full border border-dashed border-emerald-400 bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  📷 Photo / Voice Fast-Fill
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {CATEGORY_ORDER.map((cat) => {
                const items = staplesByCategory.get(cat) ?? [];
                if (!items.length) return null;
                return (
                  <div key={cat}>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wide text-stone-400">
                      {CATEGORY_LABEL[cat]}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {items.map((s) => {
                        const on = selected.includes(s.id);
                        const short = getStapleShortLabel(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            title={s.name}
                            aria-label={`${s.name}${on ? ", selected" : ""}`}
                            aria-pressed={on}
                            onClick={() => toggleStaple(s.id)}
                            className={`relative flex w-[4.75rem] flex-col items-center justify-center gap-0.5 rounded-2xl border px-1.5 py-2 transition ${
                              on
                                ? "border-amber-500 bg-amber-500 text-white shadow-md ring-2 ring-amber-300"
                                : "border-stone-200 bg-white text-stone-700 shadow-sm hover:border-amber-300 hover:bg-amber-50"
                            }`}
                          >
                            {on && (
                              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                                ✓
                              </span>
                            )}
                            <span className="text-xl leading-none" aria-hidden>
                              {getStapleIcon(s.id)}
                            </span>
                            <span
                              className={`max-w-full truncate text-center text-[11px] font-semibold leading-tight ${
                                on ? "text-white" : "text-stone-600"
                              }`}
                            >
                              {short}
                            </span>
                            {s.prepNote && prepAhead ? (
                              <span className="absolute -bottom-1 text-[10px]">🌙</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {selected.length > 0 && (
              <div className="mt-5 rounded-xl border border-stone-100 bg-stone-50/80 px-3 py-2.5">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                  Selected staples
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleStaple(id)}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 shadow-sm hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Remove ${getStapleShortLabel(id)}`}
                    >
                      {getStapleShortLabel(id)}
                      <span aria-hidden className="text-stone-400">
                        ×
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 grid gap-3 md:grid-cols-3">
              <MetricSlider
                label="Protein"
                display={`${proteinG}g`}
                min={40}
                max={180}
                value={proteinG}
                onChange={setProteinG}
                tint="emerald"
              />
              <MetricSlider
                label="Calories"
                display={`${calorieTarget}`}
                min={1200}
                max={2800}
                step={50}
                value={calorieTarget}
                onChange={setCalorieTarget}
                tint="amber"
              />
              <MetricSlider
                label="Budget"
                display={`$${budgetUsd}`}
                min={3}
                max={25}
                value={budgetUsd}
                onChange={setBudgetUsd}
                tint="teal"
              />
            </div>

            <div className="mt-5">
              <p className="text-sm font-bold text-stone-700">Avoid allergens</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALLERGENS.map((a) => {
                  const on = allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAllergen(a)}
                      className={`chip ${
                        on
                          ? "border-rose-600 bg-rose-600 text-white shadow-sm"
                          : "border-stone-200 bg-white text-stone-600 hover:bg-rose-50"
                      }`}
                    >
                      {on && <span aria-hidden>✓</span>}
                      {a}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3 text-sm font-semibold text-indigo-900">
              <input
                type="checkbox"
                checked={prepAhead}
                onChange={(e) => setPrepAhead(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              Prep Ahead — prefer night-before friendly staples
            </label>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={loading || selected.length === 0}
                onClick={() => void generate()}
                className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading && !showCompare ? loadingStep || "Planning…" : "Generate verified plan"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void runCompare()}
                className={`rounded-xl border-2 px-5 py-3 text-sm font-bold transition disabled:opacity-50 ${
                  showCompare
                    ? "border-rose-500 bg-rose-50 text-rose-700"
                    : "border-stone-300 bg-white text-stone-800 hover:border-rose-300 hover:bg-rose-50"
                }`}
              >
                Compare vs raw LLM
              </button>
            </div>
            {loading && (
              <p className="mt-3 text-sm font-medium text-emerald-700 animate-pulse">
                {loadingStep}
              </p>
            )}
            {error && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
                {error}
              </p>
            )}
          </section>

          {result && (
            <section className="mb-6 animate-fade-up space-y-4">
              <div
                className={`animate-pop flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 shadow-sm ${
                  result.audit.unreachable
                    ? "border border-amber-200 bg-amber-50"
                    : "border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50"
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg shadow-sm">
                  {result.audit.unreachable ? "⚠️" : "🛡️"}
                </div>
                <div>
                  <div
                    className={`text-sm font-bold ${
                      result.audit.unreachable ? "text-amber-900" : "text-emerald-800"
                    }`}
                  >
                    {result.badge}
                  </div>
                  <div className="text-xs text-stone-500">
                    Planner:{" "}
                    <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-stone-700 ring-1 ring-stone-200">
                      {result.source}
                    </span>
                    {result.audit.repaired ? " · repaired" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={savePlan}
                  className="ml-auto rounded-full bg-white px-4 py-2 text-sm font-bold text-emerald-700 shadow-sm ring-1 ring-emerald-200 hover:bg-emerald-50"
                >
                  ♥ Save Plan
                </button>
              </div>

              {totals && !result.audit.unreachable && (
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  <MacroPill label="Calories" value={`${totals.kcal}`} accent="amber" />
                  <MacroPill
                    label="Protein"
                    value={`${totals.protein_g}g`}
                    accent="emerald"
                  />
                  <MacroPill
                    label="Est. cost"
                    value={`$${totals.est_cost_usd.toFixed(2)}`}
                    accent="teal"
                  />
                  <MacroPill
                    label="Sodium"
                    value={`${totals.sodium_mg}mg`}
                    accent="stone"
                  />
                </div>
              )}

              {result.audit.unreachable && (
                <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  Goals aren’t reachable with this pantry. Add staples or relax targets — we
                  won’t invent ingredients.
                </p>
              )}

              {(result.recalls.alerts ?? []).length > 0 && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-rose-600">
                    Recall Watch — check brand/lot
                  </div>
                  {result.recalls.alerts.slice(0, 3).map((a, i) => (
                    <div key={i} className="mt-2 flex flex-wrap items-start gap-2">
                      <p className="flex-1 text-sm text-stone-800">{a.title}</p>
                      <a
                        className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200"
                        href={a.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Source →
                      </a>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                {plan?.meals.map((meal, mi) => (
                  <article
                    key={meal.meal}
                    className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm animate-fade-up"
                    style={{ animationDelay: `${mi * 80}ms` }}
                  >
                    <div
                      className={`bg-gradient-to-r px-4 py-3 text-white ${
                        MEAL_ACCENT[meal.meal] ?? MEAL_ACCENT.snack
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-lg font-bold capitalize">
                          {meal.meal}
                        </h3>
                        {prepAhead &&
                          meal.items.some(
                            (it) => STAPLES.find((s) => s.id === it.food_id)?.prepNote
                          ) && (
                            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold backdrop-blur">
                              🌙 Prep Tonight
                            </span>
                          )}
                      </div>
                      {meal.claimed_totals && (
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                          <span className="rounded-full bg-white/20 px-2 py-0.5">
                            {meal.claimed_totals.protein_g}g protein
                          </span>
                          <span className="rounded-full bg-white/20 px-2 py-0.5">
                            {meal.claimed_totals.kcal} kcal
                          </span>
                          <span className="rounded-full bg-white/20 px-2 py-0.5">
                            ${meal.claimed_totals.est_cost_usd.toFixed(2)}
                          </span>
                        </div>
                      )}
                    </div>
                    <ul className="space-y-3 p-4">
                      {meal.items.map((item, ii) => {
                        const staple = STAPLES.find((s) => s.id === item.food_id) as
                          | Staple
                          | undefined;
                        const t = computeItemTotals(item);
                        return (
                          <li key={`${item.food_id}-${ii}`}>
                            <div className="font-semibold text-stone-900">
                              <span className="mr-1.5 text-lg" aria-hidden>
                                {getStapleIcon(item.food_id)}
                              </span>
                              {formatItemLabel(item)}
                            </div>
                            {staple?.prepNote && prepAhead && (
                              <div className="text-xs font-medium text-indigo-600">
                                {staple.prepNote}
                              </div>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {t && (
                                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                                  {Math.round(t.kcal)} kcal · {t.protein_g.toFixed(1)}g P · $
                                  {t.est_cost_usd.toFixed(2)}
                                </span>
                              )}
                              <div className="ml-auto flex overflow-hidden rounded-lg border border-stone-200">
                                <button
                                  type="button"
                                  className="bg-stone-50 px-2.5 py-1 text-sm font-bold text-stone-700 hover:bg-stone-100"
                                  onClick={() => adjustServing(mi, ii, -0.5)}
                                >
                                  −
                                </button>
                                <button
                                  type="button"
                                  className="border-l border-stone-200 bg-white px-2.5 py-1 text-sm font-bold text-emerald-700 hover:bg-emerald-50"
                                  onClick={() => adjustServing(mi, ii, 0.5)}
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </article>
                ))}
              </div>

              {result.audit.issues.length > 0 && (
                <details className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-600">
                  <summary className="cursor-pointer font-semibold text-stone-800">
                    Auditor notes ({result.audit.issues.length})
                  </summary>
                  <ul className="mt-2 list-disc pl-5">
                    {result.audit.issues.map((i, idx) => (
                      <li key={idx}>{i.message}</li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}

          {showCompare && compare && (
            <section className="mb-6 grid gap-4 animate-fade-up md:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border-2 border-rose-300 bg-white shadow-sm">
                <div className="bg-rose-600 px-4 py-3 text-white">
                  <h3 className="font-display text-lg font-bold">Raw LLM — unverified</h3>
                  <p className="text-xs text-rose-100">Hallucinated macros in red</p>
                </div>
                <div className="space-y-2 p-4">
                  <p className="text-sm font-bold text-rose-700 line-through decoration-2">
                    Claimed: {formatTotals(compare.raw.claimedDayTotals)}
                  </p>
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-stone-800">
                    USDA truth if audited:{" "}
                    <strong>{formatTotals(compare.raw.actualIfAudited)}</strong>
                  </p>
                  <p className="text-xs font-medium text-rose-600">
                    Protein claims don’t match USDA grams — this is why PantryCheck exists.
                  </p>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border-2 border-emerald-400 bg-white shadow-sm">
                <div className="bg-emerald-600 px-4 py-3 text-white">
                  <h3 className="font-display text-lg font-bold">PantryCheck — verified</h3>
                  <p className="text-xs text-emerald-100">Deterministic USDA math</p>
                </div>
                <div className="space-y-2 p-4">
                  <p className="text-sm font-bold text-emerald-700">
                    {formatTotals(compare.verified.totals)}
                  </p>
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-stone-800">
                    Source: <strong>{compare.verified.source}</strong>
                    {compare.verified.unreachable
                      ? " · unreachable"
                      : " · USDA math OK"}
                  </p>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {fastFillOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md animate-pop overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-4 text-white">
              <h3 className="font-display text-xl font-bold">Fast-Fill</h3>
              <p className="text-sm text-emerald-50">
                Suggest chips → you confirm → Generate. Keeps USDA closed-world honesty.
              </p>
            </div>
            <div className="space-y-3 p-5">
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-left hover:border-emerald-300 hover:bg-emerald-50"
                onClick={() => applyFastFill("photo")}
              >
                <span className="text-2xl">📷</span>
                <span>
                  <span className="block font-bold text-stone-900">Simulate table photo</span>
                  <span className="text-xs text-stone-500">
                    Eggs, spinach, rice, tuna
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-left hover:border-amber-300 hover:bg-amber-50"
                onClick={() => applyFastFill("voice")}
              >
                <span className="text-2xl">🎤</span>
                <span>
                  <span className="block font-bold text-stone-900">Simulate voice note</span>
                  <span className="text-xs text-stone-500">
                    Oats, banana, PB, milk, chicken
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="w-full rounded-xl py-2 text-sm font-semibold text-stone-500 hover:text-stone-800"
                onClick={() => setFastFillOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="mt-10 border-t border-stone-200 pt-5 text-xs leading-relaxed text-stone-400">
        Educational tool only — not medical advice. Costs are approximate. Recalls require
        checking brand/lot on official FDA/FSIS pages. Spotty-signal: Adaption/recalls fall
        back to local planner + cached alerts.
      </footer>
    </div>
  );
}

function MetricSlider({
  label,
  display,
  min,
  max,
  step = 1,
  value,
  onChange,
  tint,
}: {
  label: string;
  display: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (n: number) => void;
  tint: "emerald" | "amber" | "teal";
}) {
  const bg =
    tint === "emerald"
      ? "border-emerald-100 bg-emerald-50/70"
      : tint === "amber"
        ? "border-amber-100 bg-amber-50/70"
        : "border-teal-100 bg-teal-50/70";
  return (
    <label className={`block rounded-2xl border p-4 ${bg}`}>
      <div className="text-xs font-bold uppercase tracking-wide text-stone-500">{label}</div>
      <div className="font-display mt-1 text-2xl font-bold text-stone-900">{display}</div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 w-full"
      />
    </label>
  );
}

function MacroPill({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: "amber" | "emerald" | "teal" | "stone";
}) {
  const styles = {
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    teal: "border-teal-200 bg-teal-50 text-teal-900",
    stone: "border-stone-200 bg-stone-50 text-stone-800",
  }[accent];
  return (
    <div className={`rounded-2xl border px-3 py-3 ${styles}`}>
      <div className="text-[10px] font-bold uppercase tracking-wide opacity-70">{label}</div>
      <div className="font-display text-xl font-bold">{value}</div>
    </div>
  );
}
