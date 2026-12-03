import { NextResponse } from "next/server";
import { runDueCampaigns } from "@/lib/runner";
import { envValue } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const expected = envValue("CRON_SECRET") || "";
  const provided = request.headers.get("x-cron-secret") || "";
  if (!expected || provided !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const results = await runDueCampaigns();
    return NextResponse.json({ ok: true, results });
  } catch (error) {
    console.error("[cron] campaign tick failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Campaign tick failed" },
      { status: 500 }
    );
  }
}
