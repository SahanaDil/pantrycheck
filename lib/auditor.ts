import { getStaple, type Allergen, type Staple } from "@/data/staples";
import type { Goals, Meal, MealItem, MealPlan, MealTotals } from "@/lib/schema";

const PROTEIN_TOLERANCE_G = 8;
const BUDGET_TOLERANCE = 1.25;

export type AuditIssue = {
  code:
    | "unknown_food"
    | "allergen"
    | "macro_mismatch"
    | "protein_short"
    | "over_budget"
    | "sodium_high"
    | "outside_pantry"
    | "slot_mismatch";
  message: string;
  meal?: string;
  food_id?: string;
};

export type AuditResult = {
  ok: boolean;
  verified: boolean;
  issues: AuditIssue[];
  plan: MealPlan;
  actualTotals: MealTotals;
  repaired: boolean;
  unreachable: boolean;
};

export function computeItemTotals(item: MealItem): MealTotals | null {
  const staple = getStaple(item.food_id);
  if (!staple) return null;
  const m = item.grams / 100;
  return {
    kcal: staple.kcalPer100g * m,
    protein_g: staple.proteinPer100g * m,
    carbs_g: staple.carbsPer100g * m,
    fat_g: staple.fatPer100g * m,
    sodium_mg: staple.sodiumMgPer100g * m,
    est_cost_usd: staple.estCostPer100g * m,
  };
}

export function sumTotals(parts: MealTotals[]): MealTotals {
  const sum = parts.reduce(
    (a, b) => ({
      kcal: a.kcal + b.kcal,
      protein_g: a.protein_g + b.protein_g,
      carbs_g: (a.carbs_g ?? 0) + (b.carbs_g ?? 0),
      fat_g: (a.fat_g ?? 0) + (b.fat_g ?? 0),
      sodium_mg: a.sodium_mg + b.sodium_mg,
      est_cost_usd: a.est_cost_usd + b.est_cost_usd,
    }),
    {
      kcal: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      sodium_mg: 0,
      est_cost_usd: 0,
    }
  );
  return {
    kcal: Math.round(sum.kcal),
    protein_g: Math.round(sum.protein_g * 10) / 10,
    carbs_g: Math.round((sum.carbs_g ?? 0) * 10) / 10,
    fat_g: Math.round((sum.fat_g ?? 0) * 10) / 10,
    sodium_mg: Math.round(sum.sodium_mg),
    est_cost_usd: Math.round(sum.est_cost_usd * 100) / 100,
  };
}

export function recomputeMeal(meal: Meal): Meal {
  const itemTotals: MealTotals[] = [];
  for (const item of meal.items) {
    const t = computeItemTotals(item);
    if (t) itemTotals.push(t);
  }
  return {
    ...meal,
    claimed_totals: sumTotals(itemTotals),
  };
}

export function recomputePlan(plan: MealPlan): MealPlan {
  return { meals: plan.meals.map(recomputeMeal) };
}

function allergenHit(staple: Staple, avoid: string[]): boolean {
  return staple.allergens.some(
    (a) => a !== "none" && avoid.includes(a as Allergen)
  );
}

function slotOk(staple: Staple, meal: string): boolean {
  if (staple.mealSlots.includes("any")) return true;
  if (meal === "breakfast") return staple.mealSlots.includes("breakfast");
  if (meal === "lunch" || meal === "dinner")
    return (
      staple.mealSlots.includes("lunch") ||
      staple.mealSlots.includes("dinner") ||
      staple.mealSlots.includes("snack")
    );
  return staple.mealSlots.includes("snack") || staple.mealSlots.includes("any");
}

/** Slot-safe protein boost candidates */
const LUNCH_DINNER_PROTEIN = [
  "canned_tuna_water",
  "black_beans_cooked",
  "lentils_cooked",
  "chicken_breast_cooked",
  "turkey_breast_cooked",
  "tofu_firm",
  "chickpeas_cooked",
  "eggs_hard_boiled",
];

const BREAKFAST_PROTEIN = [
  "greek_yogurt_plain",
  "eggs_scrambled",
  "eggs_hard_boiled",
  "cottage_cheese",
  "peanut_butter",
];

function pickRepair(
  pantryIds: string[],
  meal: string,
  avoid: string[],
  already: Set<string>
): string | null {
  const pool =
    meal === "breakfast" ? BREAKFAST_PROTEIN : LUNCH_DINNER_PROTEIN;
  for (const id of pool) {
    if (!pantryIds.includes(id) || already.has(id)) continue;
    const s = getStaple(id);
    if (!s || allergenHit(s, avoid)) continue;
    if (!slotOk(s, meal)) continue;
    return id;
  }
  return null;
}

export function repairPlan(
  plan: MealPlan,
  pantryIds: string[],
  goals: Goals
): { plan: MealPlan; repaired: boolean; unreachable: boolean } {
  let working = recomputePlan(structuredClone(plan));
  let repaired = false;
  const avoid = goals.allergensToAvoid;

  // Strip allergen / out-of-pantry / bad-slot items
  working.meals = working.meals.map((meal) => {
    const items = meal.items.filter((item) => {
      const s = getStaple(item.food_id);
      if (!s) return false;
      if (!pantryIds.includes(item.food_id)) return false;
      if (allergenHit(s, avoid)) return false;
      if (!slotOk(s, meal.meal)) return false;
      return true;
    });
    return recomputeMeal({ ...meal, items });
  });

  // Protein repair — add slot-safe pantry items
  for (let i = 0; i < 4; i++) {
    const totals = dayTotals(working);
    if (totals.protein_g + PROTEIN_TOLERANCE_G >= goals.proteinG) break;
    const meal = working.meals.find((m) =>
      ["lunch", "dinner", "breakfast"].includes(m.meal)
    );
    if (!meal) break;
    const used = new Set(meal.items.map((x) => x.food_id));
    const addId = pickRepair(pantryIds, meal.meal, avoid, used);
    if (!addId) break;
    const staple = getStaple(addId)!;
    meal.items.push({ food_id: addId, grams: staple.gramsPerUnit, servings: 1 });
    repaired = true;
    working = recomputePlan(working);
  }

  // Budget trim — drop expensive snack extras if over budget
  let totals = dayTotals(working);
  if (totals.est_cost_usd > goals.budgetUsd * BUDGET_TOLERANCE) {
    for (const meal of working.meals) {
      meal.items.sort((a, b) => {
        const ca = computeItemTotals(a)?.est_cost_usd ?? 0;
        const cb = computeItemTotals(b)?.est_cost_usd ?? 0;
        return cb - ca;
      });
      while (
        meal.items.length > 1 &&
        dayTotals(working).est_cost_usd > goals.budgetUsd * BUDGET_TOLERANCE
      ) {
        meal.items.pop();
        repaired = true;
        working = recomputePlan(working);
      }
    }
  }

  totals = dayTotals(working);
  const unreachable =
    totals.protein_g + PROTEIN_TOLERANCE_G < goals.proteinG ||
    totals.est_cost_usd > goals.budgetUsd * BUDGET_TOLERANCE ||
    working.meals.every((m) => m.items.length === 0);

  return { plan: working, repaired, unreachable };
}

export function dayTotals(plan: MealPlan): MealTotals {
  const recomputed = recomputePlan(plan);
  return sumTotals(
    recomputed.meals.map(
      (m) =>
        m.claimed_totals ?? {
          kcal: 0,
          protein_g: 0,
          sodium_mg: 0,
          est_cost_usd: 0,
        }
    )
  );
}

export function auditPlan(
  plan: MealPlan,
  pantryIds: string[],
  goals: Goals
): AuditResult {
  const issues: AuditIssue[] = [];
  const avoid = goals.allergensToAvoid;

  for (const meal of plan.meals) {
    for (const item of meal.items) {
      const staple = getStaple(item.food_id);
      if (!staple) {
        issues.push({
          code: "unknown_food",
          message: `Unknown food_id: ${item.food_id}`,
          meal: meal.meal,
          food_id: item.food_id,
        });
        continue;
      }
      if (!pantryIds.includes(item.food_id)) {
        issues.push({
          code: "outside_pantry",
          message: `${staple.name} is not in your selected pantry`,
          meal: meal.meal,
          food_id: item.food_id,
        });
      }
      if (allergenHit(staple, avoid)) {
        issues.push({
          code: "allergen",
          message: `${staple.name} conflicts with allergen filters`,
          meal: meal.meal,
          food_id: item.food_id,
        });
      }
      if (!slotOk(staple, meal.meal)) {
        issues.push({
          code: "slot_mismatch",
          message: `${staple.name} is a poor fit for ${meal.meal}`,
          meal: meal.meal,
          food_id: item.food_id,
        });
      }

      const actual = computeItemTotals(item);
      if (actual && meal.claimed_totals) {
        // claimed totals are day/meal level — checked after recompute
      }
    }
  }

  const { plan: repairedPlan, repaired, unreachable } = repairPlan(
    plan,
    pantryIds,
    goals
  );
  const actualTotals = dayTotals(repairedPlan);

  // Compare original claimed meal totals if present (hallucination check)
  for (const meal of plan.meals) {
    if (!meal.claimed_totals) continue;
    const actualMeal = repairedPlan.meals.find((m) => m.meal === meal.meal);
    const actual = actualMeal?.claimed_totals;
    if (!actual) continue;
    if (Math.abs(actual.protein_g - meal.claimed_totals.protein_g) > 5) {
      issues.push({
        code: "macro_mismatch",
        message: `${meal.meal}: claimed ${meal.claimed_totals.protein_g}g protein vs USDA ${actual.protein_g}g`,
        meal: meal.meal,
      });
    }
  }

  if (actualTotals.protein_g + PROTEIN_TOLERANCE_G < goals.proteinG) {
    issues.push({
      code: "protein_short",
      message: `Protein ${actualTotals.protein_g}g below target ${goals.proteinG}g`,
    });
  }
  if (actualTotals.est_cost_usd > goals.budgetUsd * BUDGET_TOLERANCE) {
    issues.push({
      code: "over_budget",
      message: `Est. cost $${actualTotals.est_cost_usd} over budget $${goals.budgetUsd}`,
    });
  }
  if (actualTotals.sodium_mg > 2300) {
    issues.push({
      code: "sodium_high",
      message: `Sodium ${actualTotals.sodium_mg}mg exceeds 2300mg/day guideline`,
    });
  }

  const blocking = issues.some((i) =>
    ["unknown_food", "allergen", "outside_pantry"].includes(i.code)
  );

  return {
    ok: !unreachable && !blocking,
    verified: !unreachable && actualTotals.protein_g > 0,
    issues,
    plan: repairedPlan,
    actualTotals,
    repaired,
    unreachable,
  };
}

/** Fake "raw LLM" plan for Compare mode — intentionally wrong macros */
export function hallucinatedComparePlan(pantryIds: string[]): MealPlan {
  const ids = pantryIds.length
    ? pantryIds
    : ["oats_cooked", "chicken_breast_cooked", "brown_rice_cooked"];
  const a = ids[0];
  const b = ids[1] ?? ids[0];
  const c = ids[2] ?? ids[0];
  return {
    meals: [
      {
        meal: "breakfast",
        items: [{ food_id: a, grams: 234 }],
        claimed_totals: {
          kcal: 520,
          protein_g: 42,
          sodium_mg: 10,
          est_cost_usd: 0.5,
        },
      },
      {
        meal: "lunch",
        items: [{ food_id: b, grams: 140 }],
        claimed_totals: {
          kcal: 680,
          protein_g: 55,
          sodium_mg: 200,
          est_cost_usd: 1.2,
        },
      },
      {
        meal: "dinner",
        items: [
          { food_id: c, grams: 195 },
          { food_id: b, grams: 140 },
        ],
        claimed_totals: {
          kcal: 900,
          protein_g: 70,
          sodium_mg: 400,
          est_cost_usd: 2.0,
        },
      },
    ],
  };
}
