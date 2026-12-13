import { getStaple, STAPLES, type Staple } from "@/data/staples";
import { auditPlan, recomputePlan, type AuditResult } from "@/lib/auditor";
import type { Goals, Meal, MealPlan } from "@/lib/schema";

function filterPantry(
  pantryIds: string[],
  avoid: string[],
  prepAhead: boolean
): Staple[] {
  return pantryIds
    .map((id) => getStaple(id))
    .filter((s): s is Staple => {
      if (!s) return false;
      if (s.allergens.some((a) => a !== "none" && avoid.includes(a)))
        return false;
      return true;
    })
    .sort((a, b) => {
      if (!prepAhead) return 0;
      const ap = a.prepNote ? 1 : 0;
      const bp = b.prepNote ? 1 : 0;
      return bp - ap;
    });
}

function pick(
  pool: Staple[],
  slots: string[],
  n: number,
  used: Set<string>
): Staple[] {
  const candidates = pool.filter(
    (s) =>
      !used.has(s.id) &&
      (s.mealSlots.includes("any") ||
        slots.some((slot) => s.mealSlots.includes(slot as never)))
  );
  // Prefer higher protein density for savory; prefer breakfast-tagged for breakfast
  candidates.sort((a, b) => b.proteinPer100g - a.proteinPer100g);
  const out: Staple[] = [];
  for (const s of candidates) {
    if (out.length >= n) break;
    out.push(s);
    used.add(s.id);
  }
  return out;
}

/** Deterministic local planner — always available (Adaption fallback). */
export function fallbackPlan(
  pantryIds: string[],
  goals: Goals
): MealPlan {
  const pool = filterPantry(
    pantryIds,
    goals.allergensToAvoid,
    goals.prepAhead
  );
  if (pool.length === 0) {
    return { meals: [] };
  }

  const used = new Set<string>();
  const breakfastItems = pick(pool, ["breakfast"], 2, used);
  const lunchItems = pick(pool, ["lunch", "dinner"], 2, used);
  const dinnerItems = pick(pool, ["lunch", "dinner"], 3, used);

  // If dinner empty, reuse pool without used constraint lightly
  if (dinnerItems.length === 0) {
    const extra = pool.filter((s) =>
      s.mealSlots.includes("dinner") ||
      s.mealSlots.includes("lunch") ||
      s.mealSlots.includes("any")
    );
    dinnerItems.push(...extra.slice(0, 2));
  }

  const toMeal = (
    meal: Meal["meal"],
    items: Staple[]
  ): Meal => ({
    meal,
    items: items.map((s) => ({
      food_id: s.id,
      grams: s.gramsPerUnit,
      servings: 1,
    })),
  });

  return recomputePlan({
    meals: [
      toMeal("breakfast", breakfastItems),
      toMeal("lunch", lunchItems),
      toMeal("dinner", dinnerItems),
    ].filter((m) => m.items.length > 0),
  });
}

async function callAdaption(
  pantryIds: string[],
  goals: Goals
): Promise<MealPlan | null> {
  const key = process.env.ADAPTION_API_KEY;
  const endpoint = process.env.ADAPTION_ENDPOINT;
  if (!key || !endpoint) return null;

  const prompt = [
    `Pantry available: ${pantryIds.join(", ")}.`,
    `Goal: ~${goals.calorieTarget} kcal, >= ${goals.proteinG}g protein, budget <= $${goals.budgetUsd}.`,
    `Avoid allergens: ${goals.allergensToAvoid.join(", ") || "none"}.`,
    `Output valid JSON { "meals": [ { "meal": "breakfast|lunch|dinner", "items": [ { "food_id", "grams" } ] } ] }`,
    `Use ONLY pantry food_id values. Do not invent nutrition totals.`,
  ].join(" ");

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      completion?: string;
      meals?: MealPlan["meals"];
    };
    if (data.meals) return recomputePlan({ meals: data.meals });
    if (data.completion) {
      const parsed = JSON.parse(data.completion) as MealPlan;
      return recomputePlan(parsed);
    }
    return null;
  } catch {
    return null;
  }
}

export type PlanResponse = {
  source: "adaption" | "fallback";
  audit: AuditResult;
};

export async function generateVerifiedPlan(
  pantryIds: string[],
  goals: Goals
): Promise<PlanResponse> {
  const ids =
    pantryIds.length > 0 ? pantryIds : STAPLES.slice(0, 8).map((s) => s.id);

  let source: "adaption" | "fallback" = "fallback";
  let draft = await callAdaption(ids, goals);
  if (draft && draft.meals.length > 0) {
    source = "adaption";
  } else {
    draft = fallbackPlan(ids, goals);
  }

  const audit = auditPlan(draft, ids, goals);
  return { source, audit };
}
