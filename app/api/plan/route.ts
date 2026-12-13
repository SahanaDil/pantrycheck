import { NextRequest, NextResponse } from "next/server";
import { generateVerifiedPlan } from "@/lib/planner";
import { getRecallAlerts } from "@/lib/recallShield";
import { GoalsSchema } from "@/lib/schema";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const pantryIds: string[] = Array.isArray(body.pantryIds)
      ? body.pantryIds
      : [];
    const goals = GoalsSchema.parse(body.goals ?? {});

    const { source, audit } = await generateVerifiedPlan(pantryIds, goals);
    const recalls = await getRecallAlerts(pantryIds);

    return NextResponse.json({
      source,
      audit,
      recalls,
      badge:
        audit.verified && !audit.unreachable
          ? "USDA + Safety Verified"
          : audit.unreachable
            ? "Goals unreachable with this pantry"
            : "Needs review",
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Plan failed" },
      { status: 400 }
    );
  }
}
