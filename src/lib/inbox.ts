import { randomUUID } from "node:crypto";
import { one, q } from "./db";
import { previewText } from "./inbox-utils";
import type {
  ConversationMode,
  ConversationRecord,
  InboxCounts,
  MessageRecord,
  MessageStatus,
} from "./types";

const CONVERSATION_SELECT = `
  SELECT c.*,
    (c.service_window_expires_at IS NOT NULL AND c.service_window_expires_at > now()) AS window_open,
    EXISTS (SELECT 1 FROM suppressions s WHERE s.phone = c.phone) AS opted_out
  FROM conversations c
`;

const STATUS_RANK: Record<string, number> = {
  PENDING: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
};

export async function listConversations(filter: "all" | "unread" = "all", search = ""): Promise<ConversationRecord[]> {
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (filter === "unread") clauses.push("c.unread_count > 0");
  const term = search.trim();
  if (term) {
    params.push("%" + term + "%");
    clauses.push("(c.name ILIKE $" + params.length + " OR c.phone ILIKE $" + params.length + ")");
  }
  const where = clauses.length > 0 ? " WHERE " + clauses.join(" AND ") : "";
  const result = await q<ConversationRecord>(
    CONVERSATION_SELECT + where + " ORDER BY c.last_message_at DESC NULLS LAST, c.created_at DESC LIMIT 100",
    params
  );
  return result.rows;
}

export async function getConversation(id: string): Promise<ConversationRecord | null> {
  return one<ConversationRecord>(CONVERSATION_SELECT + " WHERE c.id = $1", [id]);
}

export async function getConversationByPhone(phone: string): Promise<ConversationRecord | null> {
  return one<ConversationRecord>(CONVERSATION_SELECT + " WHERE c.phone = $1", [phone]);
}

export async function getInboxCounts(): Promise<InboxCounts> {
  const row = await one<{ all: number; unread: number }>(
    "SELECT count(*)::int AS all, count(*) FILTER (WHERE unread_count > 0)::int AS unread FROM conversations"
  );
  return { all: row?.all || 0, unread: row?.unread || 0 };
}

export async function ensureConversationForPhone(phone: string, profileName?: string | null): Promise<ConversationRecord> {
  const name = profileName?.trim() || null;
  await q(
    "INSERT INTO conversations (id, phone, name, profile_name) VALUES ($1,$2,$3,$4) ON CONFLICT (phone) DO NOTHING",
    [randomUUID(), phone, name || phone, name]
  );
  let conversation = await getConversationByPhone(phone);
  if (!conversation) throw new Error("Could not create conversation.");
  if (name && conversation.profile_name !== name) {
    await q(
      "UPDATE conversations SET name = $2, profile_name = $2, updated_at = now() WHERE id = $1",
      [conversation.id, name]
    );
    conversation = (await getConversation(conversation.id)) as ConversationRecord;
  }
  return conversation;
}

export async function listMessages(conversationId: string, before?: string | null, limit = 100): Promise<MessageRecord[]> {
  if (before) {
    const result = await q<MessageRecord>(
      `SELECT * FROM (
         SELECT * FROM messages
         WHERE conversation_id = $1 AND created_at < $2
         ORDER BY created_at DESC
         LIMIT $3
       ) recent ORDER BY created_at ASC`,
      [conversationId, before, limit]
    );
    return result.rows;
  }
  const result = await q<MessageRecord>(
    `SELECT * FROM (
       SELECT * FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at DESC
       LIMIT $2
     ) recent ORDER BY created_at ASC`,
    [conversationId, limit]
  );
  return result.rows;
}

export async function recordInboundMessage(args: {
  phone: string;
  profileName?: string | null;
  wamid: string;
  type: string;
  body: string;
  mediaId?: string | null;
  mediaMime?: string | null;
  timestamp?: Date;
  raw?: unknown;
}): Promise<{ conversation: ConversationRecord; message: MessageRecord } | null> {
  const conversation = await ensureConversationForPhone(args.phone, args.profileName);
  const timestamp = args.timestamp && !Number.isNaN(args.timestamp.getTime()) ? args.timestamp : new Date();
  const inserted = await q<MessageRecord>(
    `INSERT INTO messages
      (id, conversation_id, direction, type, body, wamid, status, media_id, media_mime, raw, created_at)
     VALUES ($1,$2,'INBOUND',$3,$4,$5,'RECEIVED',$6,$7,$8,$9)
     ON CONFLICT (wamid) DO NOTHING
     RETURNING *`,
    [
      randomUUID(),
      conversation.id,
      args.type,
      args.body,
      args.wamid,
      args.mediaId || null,
      args.mediaMime || null,
      JSON.stringify(args.raw ?? {}),
      timestamp,
    ]
  );
  const message = inserted.rows[0];
  if (!message) return null;

  await q(
    `UPDATE conversations SET
       name = COALESCE(NULLIF($2, ''), name),
       profile_name = COALESCE(NULLIF($2, ''), profile_name),
       last_message_at = GREATEST(COALESCE(last_message_at, $3), $3),
       last_message_preview = CASE WHEN COALESCE(last_message_at, $3) <= $3 THEN $4 ELSE last_message_preview END,
       last_message_direction = CASE WHEN COALESCE(last_message_at, $3) <= $3 THEN 'INBOUND' ELSE last_message_direction END,
       unread_count = unread_count + 1,
       last_inbound_at = GREATEST(COALESCE(last_inbound_at, $3), $3),
       service_window_expires_at = GREATEST(COALESCE(service_window_expires_at, $3 + interval '24 hours'), $3 + interval '24 hours'),
       updated_at = now()
     WHERE id = $1`,
    [conversation.id, args.profileName || "", timestamp, previewText(args.body)]
  );

  const updated = (await getConversation(conversation.id)) as ConversationRecord;
  return { conversation: updated, message };
}

export async function recordOutboundMessage(args: {
  conversationId: string;
  type: string;
  body: string;
  templateId?: string | null;
  wamid?: string | null;
  status?: MessageStatus;
}): Promise<MessageRecord> {
  const status = args.status || "SENT";
  const inserted = await q<MessageRecord>(
    `INSERT INTO messages
      (id, conversation_id, direction, type, body, template_id, wamid, status)
     VALUES ($1,$2,'OUTBOUND',$3,$4,$5,$6,$7)
     RETURNING *`,
    [randomUUID(), args.conversationId, args.type, args.body, args.templateId || null, args.wamid || null, status]
  );
  await q(
    `UPDATE conversations SET
       last_message_at = now(),
       last_message_preview = $2,
       last_message_direction = 'OUTBOUND',
       unread_count = 0,
       updated_at = now()
     WHERE id = $1`,
    [args.conversationId, previewText(args.body)]
  );
  return inserted.rows[0];
}

export async function markConversationRead(id: string): Promise<ConversationRecord | null> {
  await q("UPDATE conversations SET unread_count = 0, updated_at = now() WHERE id = $1", [id]);
  return getConversation(id);
}

export async function setConversationMode(id: string, mode: ConversationMode): Promise<ConversationRecord | null> {
  await q("UPDATE conversations SET mode = $2, updated_at = now() WHERE id = $1", [id, mode]);
  return getConversation(id);
}

export async function isSuppressed(phone: string): Promise<boolean> {
  const row = await one<{ phone: string }>("SELECT phone FROM suppressions WHERE phone = $1", [phone]);
  return Boolean(row);
}

export async function applyMessageStatus(
  wamid: string,
  rawStatus: string,
  errorCode?: string | null,
  errorMessage?: string | null
): Promise<void> {
  const status = String(rawStatus || "").toUpperCase();
  if (!status) return;
  const message = await one<MessageRecord>("SELECT * FROM messages WHERE wamid = $1", [wamid]);
  if (!message) return;

  if (status === "FAILED") {
    await q(
      "UPDATE messages SET status = 'FAILED', error_code = $2, error_message = $3, updated_at = now() WHERE id = $1",
      [message.id, errorCode || null, errorMessage || null]
    );
    return;
  }

  const nextRank = STATUS_RANK[status];
  const currentRank = STATUS_RANK[message.status] ?? -1;
  if (nextRank === undefined || nextRank <= currentRank) return;

  await q("UPDATE messages SET status = $2, updated_at = now() WHERE id = $1", [message.id, status]);
}
