import { NextRequest, NextResponse } from "next/server";
import { getRecallAlerts } from "@/lib/recallShield";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const pantry = req.nextUrl.searchParams.get("pantry") ?? "";
  const pantryIds = pantry
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const result = await getRecallAlerts(pantryIds);
  return NextResponse.json(result);
}
