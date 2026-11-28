const MESSAGE_TYPES = new Set([
  "TEXT",
  "IMAGE",
  "VIDEO",
  "DOCUMENT",
  "AUDIO",
  "STICKER",
  "LOCATION",
  "CONTACTS",
  "INTERACTIVE",
  "BUTTON",
  "REACTION",
  "ORDER",
  "SYSTEM",
  "UNSUPPORTED",
]);

export interface InboundContent {
  type: string;
  body: string;
  mediaId: string | null;
  mediaMime: string | null;
}

export function isWindowOpen(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const value = new Date(expiresAt).getTime();
  return Number.isFinite(value) && value > now;
}

export function previewText(value: string | null | undefined, max = 92): string {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

type MessageLike = Record<string, any>;

function cap(value: unknown, fallback: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  return text || fallback;
}

export function describeInboundMessage(message: MessageLike): InboundContent {
  const rawType = typeof message.type === "string" ? message.type.toLowerCase() : "unsupported";
  const type = MESSAGE_TYPES.has(rawType.toUpperCase()) ? rawType.toUpperCase() : "UNSUPPORTED";
  const mediaId = (kind: string): string | null => {
    const value = message[kind]?.id;
    return typeof value === "string" ? value : null;
  };
  const mediaMime = (kind: string): string | null => {
    const value = message[kind]?.mime_type;
    return typeof value === "string" ? value : null;
  };

  switch (rawType) {
    case "text":
      return { type: "TEXT", body: cap(message.text?.body, "[Text message]"), mediaId: null, mediaMime: null };
    case "image":
      return {
        type: "IMAGE",
        body: cap(message.image?.caption, "[Image]"),
        mediaId: mediaId("image"),
        mediaMime: mediaMime("image"),
      };
    case "video":
      return {
        type: "VIDEO",
        body: cap(message.video?.caption, "[Video]"),
        mediaId: mediaId("video"),
        mediaMime: mediaMime("video"),
      };
    case "document":
      return {
        type: "DOCUMENT",
        body: cap(message.document?.caption, cap(message.document?.filename, "[Document]")),
        mediaId: mediaId("document"),
        mediaMime: mediaMime("document"),
      };
    case "audio":
      return {
        type: "AUDIO",
        body: message.audio?.voice ? "[Voice message]" : "[Audio]",
        mediaId: mediaId("audio"),
        mediaMime: mediaMime("audio"),
      };
    case "sticker":
      return {
        type: "STICKER",
        body: "[Sticker]",
        mediaId: mediaId("sticker"),
        mediaMime: mediaMime("sticker"),
      };
    case "location": {
      const label = [message.location?.name, message.location?.address].filter(Boolean).join(" — ");
      return { type: "LOCATION", body: label ? "[Location] " + label : "[Location]", mediaId: null, mediaMime: null };
    }
    case "contacts": {
      const first = Array.isArray(message.contacts) ? message.contacts[0] : null;
      const name = first?.name?.formatted_name || first?.name?.first_name;
      return { type: "CONTACTS", body: name ? "[Contact] " + name : "[Contact]", mediaId: null, mediaMime: null };
    }
    case "button":
      return { type: "BUTTON", body: cap(message.button?.text, "[Button reply]"), mediaId: null, mediaMime: null };
    case "interactive": {
      const reply = message.interactive?.button_reply || message.interactive?.list_reply;
      return { type: "INTERACTIVE", body: cap(reply?.title, "[Interactive reply]"), mediaId: null, mediaMime: null };
    }
    case "reaction":
      return {
        type: "REACTION",
        body: message.reaction?.emoji ? "[Reaction] " + message.reaction.emoji : "[Reaction]",
        mediaId: null,
        mediaMime: null,
      };
    case "order":
      return { type: "ORDER", body: "[Order]", mediaId: null, mediaMime: null };
    case "system":
      return { type: "SYSTEM", body: cap(message.system?.body, "[System message]"), mediaId: null, mediaMime: null };
    default:
      return { type: "UNSUPPORTED", body: "[" + (rawType || "Unsupported") + " message]", mediaId: null, mediaMime: null };
  }
}
