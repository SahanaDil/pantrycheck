import { getStaple } from "@/data/staples";
import type { MealItem, MealTotals } from "@/lib/schema";

export function formatItemLabel(item: MealItem): string {
  const s = getStaple(item.food_id);
  if (!s) return item.food_id;
  const servings = item.servings ?? item.grams / s.gramsPerUnit;
  if (Math.abs(servings - 1) < 0.05) return `${s.humanUnit} · ${s.name}`;
  return `${servings.toFixed(1)}× ${s.humanUnit} · ${s.name}`;
}

export function formatTotals(t: MealTotals): string {
  return `${t.kcal} kcal · ${t.protein_g}g protein · $${t.est_cost_usd.toFixed(2)} · ${t.sodium_mg}mg Na`;
}

export const CATEGORY_COLORS: Record<string, string> = {
  protein: "bg-rose-100 border-rose-300 text-rose-900",
  grain: "bg-amber-100 border-amber-300 text-amber-900",
  veg: "bg-green-100 border-green-300 text-green-900",
  fruit: "bg-pink-100 border-pink-300 text-pink-900",
  dairy: "bg-sky-100 border-sky-300 text-sky-900",
  fat: "bg-orange-100 border-orange-300 text-orange-900",
  legume: "bg-teal-100 border-teal-300 text-teal-900",
};
