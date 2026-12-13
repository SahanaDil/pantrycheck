import { NextRequest, NextResponse } from "next/server";
import {
  auditPlan,
  dayTotals,
  hallucinatedComparePlan,
  recomputePlan,
} from "@/lib/auditor";
import { generateVerifiedPlan } from "@/lib/planner";
import { GoalsSchema } from "@/lib/schema";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const pantryIds: string[] = Array.isArray(body.pantryIds)
      ? body.pantryIds
      : [];
    const goals = GoalsSchema.parse(body.goals ?? {});

    const raw = hallucinatedComparePlan(pantryIds);
    const rawAudit = auditPlan(raw, pantryIds, goals);
    // Keep claimed (fake) totals visible for Compare UI
    const rawWithLies = {
      ...raw,
      meals: raw.meals.map((m) => ({
        ...m,
        // preserve hallucinated claimed_totals for display
      })),
    };

    const verified = await generateVerifiedPlan(pantryIds, goals);

    return NextResponse.json({
      raw: {
        plan: rawWithLies,
        claimedDayTotals: dayTotals(
          // use claimed numbers as-if for display of lies
          {
            meals: raw.meals.map((m) => ({
              ...m,
              claimed_totals: m.claimed_totals,
            })),
          }
        ),
        actualIfAudited: rawAudit.actualTotals,
        issues: rawAudit.issues,
      },
      verified: {
        source: verified.source,
        plan: verified.audit.plan,
        totals: verified.audit.actualTotals,
        verified: verified.audit.verified,
        unreachable: verified.audit.unreachable,
        repaired: verified.audit.repaired,
      },
      usdaTruthForRaw: recomputePlan(raw),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Compare failed" },
      { status: 400 }
    );
  }
}
