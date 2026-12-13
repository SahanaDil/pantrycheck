import { NextResponse } from "next/server";
import { STAPLES } from "@/data/staples";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ staples: STAPLES });
}
