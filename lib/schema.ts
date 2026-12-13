import { z } from "zod";

export const MealItemSchema = z.object({
  food_id: z.string(),
  grams: z.number().positive(),
  servings: z.number().positive().optional(),
});

export const MealTotalsSchema = z.object({
  kcal: z.number(),
  protein_g: z.number(),
  carbs_g: z.number().optional(),
  fat_g: z.number().optional(),
  sodium_mg: z.number(),
  est_cost_usd: z.number(),
});

export const MealSchema = z.object({
  meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  items: z.array(MealItemSchema),
  claimed_totals: MealTotalsSchema.optional(),
});

export const MealPlanSchema = z.object({
  meals: z.array(MealSchema),
});

export const GoalsSchema = z.object({
  proteinG: z.number().min(0).max(300).default(100),
  calorieTarget: z.number().min(800).max(4000).default(1800),
  budgetUsd: z.number().min(1).max(100).default(8),
  allergensToAvoid: z.array(z.string()).default([]),
  prepAhead: z.boolean().default(false),
});

export type MealItem = z.infer<typeof MealItemSchema>;
export type MealTotals = z.infer<typeof MealTotalsSchema>;
export type Meal = z.infer<typeof MealSchema>;
export type MealPlan = z.infer<typeof MealPlanSchema>;
export type Goals = z.infer<typeof GoalsSchema>;

export type PlanRequest = {
  pantryIds: string[];
  goals: Goals;
};

export type SavedPlan = {
  id: string;
  savedAt: string;
  pantryIds: string[];
  goals: Goals;
  plan: MealPlan;
  totals: MealTotals;
  verified: boolean;
};
