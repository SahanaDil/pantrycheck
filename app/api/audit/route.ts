import { NextRequest, NextResponse } from "next/server";
import { auditPlan } from "@/lib/auditor";
import { GoalsSchema, MealPlanSchema } from "@/lib/schema";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const plan = MealPlanSchema.parse(body.plan);
    const pantryIds: string[] = Array.isArray(body.pantryIds)
      ? body.pantryIds
      : [];
    const goals = GoalsSchema.parse(body.goals ?? {});
    const audit = auditPlan(plan, pantryIds, goals);
    return NextResponse.json({ audit });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Audit failed" },
      { status: 400 }
    );
  }
}
