import { NextResponse } from "next/server";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { q } from "@/lib/db";
import { getMetaSettings } from "@/lib/settings";
import { applyWebhookStatus } from "@/lib/campaigns";
import { applyTemplateWebhook } from "@/lib/templates";
import { normalizePhone } from "@/lib/phone";

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") || "";
  const config = await getMetaSettings();
  if (mode === "subscribe" && token && token === config.verifyToken) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(request: Request): Promise<NextResponse> {
  const raw = await request.text();
  const config = await getMetaSettings();
  const signature = request.headers.get("x-hub-signature-256") || "";
  if (config.appSecret) {
    const expected = "sha256=" + createHmac("sha256", config.appSecret).update(raw).digest("hex");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return new NextResponse("Invalid signature", { status: 401 });
    }
  }
  let payload: {
    entry?: Array<{
      changes?: Array<{
        field?: string;
        value?: Record<string, unknown>;
      }>;
    }>;
  };
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad payload", { status: 400 });
  }
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const field = String(change.field || "unknown");
      const value = change.value || {};
      await q("INSERT INTO webhook_events (id, field, payload) VALUES ($1,$2,$3::jsonb)", [
        randomUUID(),
        field,
        JSON.stringify({ field, value }),
      ]);
      if (field === "messages") {
        const statuses = Array.isArray(value.statuses) ? value.statuses : [];
        for (const status of statuses as Array<Record<string, unknown>>) {
          const errors = Array.isArray(status.errors) ? status.errors : [];
          const first = (errors[0] || {}) as Record<string, unknown>;
          if (status.id && status.status) {
            await applyWebhookStatus(
              String(status.id),
              String(status.status),
              first.code ? String(first.code) : null,
              first.title ? String(first.title) : first.message ? String(first.message) : null
            );
          }
        }
        const messages = Array.isArray(value.messages) ? value.messages : [];
        for (const message of messages as Array<Record<string, unknown>>) {
          const text = (message.text as { body?: string } | undefined)?.body || "";
          if (/^(stop|unsubscribe|opt.?out)$/i.test(text.trim()) && message.from) {
            const phone = normalizePhone(String(message.from));
            if (phone) {
              await q(
                "INSERT INTO suppressions (id, phone, reason, source) VALUES ($1,$2,'Customer replied STOP','webhook') ON CONFLICT (phone) DO NOTHING",
                [randomUUID(), phone]
              );
            }
          }
        }
      }
      if (field === "message_template_status_update") {
        const templateId = String(value.message_template_id || "");
        const event = String(value.event || "").toUpperCase();
        const reason = value.reason ? String(value.reason) : null;
        if (templateId && event) await applyTemplateWebhook(templateId, event, reason);
      }
    }
  }
  return new NextResponse("EVENT_RECEIVED", { status: 200 });
}
