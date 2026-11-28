import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  ensureConversationForPhone,
  getConversation,
  markConversationRead,
  recordInboundMessage,
  recordOutboundMessage,
} from "@/lib/inbox";
import { bad, ok } from "@/lib/http";
import { getMetaSettings } from "@/lib/settings";

const DEMO_PHONE = "+919876500001";
const DEMO_NAME = "Riya Sharma";

export async function POST(): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return bad("Sign in required.", 401);
  const config = await getMetaSettings();
  if (config.mode !== "mock") {
    return bad("Demo conversations are only available in test mode.", 403);
  }

  const conversation = await ensureConversationForPhone(DEMO_PHONE, DEMO_NAME);
  await recordOutboundMessage({
    conversationId: conversation.id,
    type: "TEXT",
    body: "Hi Riya, the monsoon bundle is live. Reply here if you want the link.",
    status: "READ",
  });
  await recordInboundMessage({
    phone: DEMO_PHONE,
    profileName: DEMO_NAME,
    wamid: "wamid.mock.demo." + randomUUID().replace(/-/g, ""),
    type: "TEXT",
    body: "Hi! I just saw the offer. Is the monsoon bundle still available?",
    timestamp: new Date(),
    raw: { demo: true },
  });
  const updated = await markConversationRead(conversation.id);
  return ok({ conversation: updated || (await getConversation(conversation.id)) });
}
