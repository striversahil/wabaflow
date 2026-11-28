import { describe, expect, it } from "vitest";
import { parseInboxCommand } from "../src/lib/inbox-commands";
import { describeInboundMessage, isWindowOpen, previewText } from "../src/lib/inbox-utils";

describe("parseInboxCommand", () => {
  it("leaves plain text alone", () => {
    expect(parseInboxCommand("  Hello there  ")).toEqual({ type: "text", body: "Hello there" });
  });

  it("parses intervention with and without a message", () => {
    expect(parseInboxCommand("/intervene")).toEqual({ type: "intervene", body: "" });
    expect(parseInboxCommand("/INTERVENE  On my way ")).toEqual({ type: "intervene", body: "On my way" });
  });

  it("parses release and help", () => {
    expect(parseInboxCommand("/release")).toEqual({ type: "release" });
    expect(parseInboxCommand("/help")).toEqual({ type: "help" });
  });

  it("rejects unknown commands instead of sending them", () => {
    expect(parseInboxCommand("/broadcast hi")).toEqual({ type: "unknown", command: "/broadcast" });
  });
});

describe("isWindowOpen", () => {
  const now = Date.parse("2026-01-01T12:00:00.000Z");

  it("is open before the 24-hour boundary", () => {
    expect(isWindowOpen("2026-01-02T11:59:59.000Z", now)).toBe(true);
  });

  it("is closed at and after the boundary", () => {
    expect(isWindowOpen("2026-01-01T12:00:00.000Z", now)).toBe(false);
    expect(isWindowOpen("2026-01-01T11:59:59.000Z", now)).toBe(false);
  });

  it("treats a missing window as closed", () => {
    expect(isWindowOpen(null, now)).toBe(false);
  });
});

describe("describeInboundMessage", () => {
  it("keeps text messages readable", () => {
    expect(describeInboundMessage({ type: "text", text: { body: "Hi" } })).toEqual({
      type: "TEXT",
      body: "Hi",
      mediaId: null,
      mediaMime: null,
    });
  });

  it("turns media into a readable placeholder", () => {
    expect(
      describeInboundMessage({
        type: "image",
        image: { id: "media_1", mime_type: "image/jpeg", caption: "Look" },
      })
    ).toEqual({ type: "IMAGE", body: "Look", mediaId: "media_1", mediaMime: "image/jpeg" });
  });

  it("handles unknown types without throwing", () => {
    expect(describeInboundMessage({ type: "poll" })).toEqual({
      type: "UNSUPPORTED",
      body: "[poll message]",
      mediaId: null,
      mediaMime: null,
    });
  });
});

describe("previewText", () => {
  it("collapses whitespace and truncates", () => {
    expect(previewText("Hello   world", 20)).toBe("Hello world");
    expect(previewText("abcdefghij", 5)).toBe("abcd…");
  });
});
