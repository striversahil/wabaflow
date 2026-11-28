import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getInboxCounts, listConversations } from "@/lib/inbox";
import { bad, ok } from "@/lib/http";

export async function GET(request: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return bad("Sign in required.", 401);
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") === "unread" ? "unread" : "all";
  const search = url.searchParams.get("q") || "";
  const [conversations, counts] = await Promise.all([
    listConversations(filter, search),
    getInboxCounts(),
  ]);
  return ok({ conversations, counts });
}
