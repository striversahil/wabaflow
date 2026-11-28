import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { getMetaSettings } from "@/lib/settings";

export async function GET(): Promise<NextResponse> {
  try {
    await q("SELECT 1");
    const config = await getMetaSettings();
    return NextResponse.json({ ok: true, database: "up", metaMode: config.mode, version: "0.1.0" });
  } catch (error) {
    return NextResponse.json(
      { ok: false, database: "down", error: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}
