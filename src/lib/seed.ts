import { randomUUID } from "node:crypto";
import { APP_DEMO_EMAIL } from "./brand";
import { hashPassword } from "./password";
import { envValue } from "./env";

export interface D1RunResult {
  success?: boolean;
  meta?: { changes?: number };
  results?: Array<Record<string, unknown>>;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1RunResult>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1RunResult[]>;
  exec(query: string): Promise<{ count: number; duration: number }>;
}

interface SeedTemplate {
  name: string;
  category: string;
  status: string;
  headerType: string;
  headerText?: string;
  media?: string;
  body: string;
  footer?: string;
  buttons: unknown[];
  samples: Record<string, string>;
  rejection?: string;
  quality?: string;
  submittedDaysAgo?: number;
}

const NAMES = ["Aarav", "Meera", "Rohan", "Ananya", "Kabir", "Ishita", "Vivaan", "Sara", "Arjun", "Diya"];
const TEMPLATES: SeedTemplate[] = [
  {
    name: "monsoon_offer",
    category: "MARKETING",
    status: "APPROVED",
    headerType: "IMAGE",
    media: "https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=900&q=80",
    body: "Hi {{1}} 🌧️\n\nOur monsoon collection is live with up to 30% off. Use code {{2}} at checkout.\n\nFree delivery on orders above ₹999.",
    footer: "Reply STOP to opt out",
    buttons: [
      { type: "URL", text: "Shop now", url: "https://example.com/monsoon" },
      { type: "QUICK_REPLY", text: "Not interested" },
    ],
    samples: { "1": "Aarav", "2": "RAIN30" },
    quality: "GREEN",
    submittedDaysAgo: 12,
  },
  {
    name: "order_shipped",
    category: "UTILITY",
    status: "APPROVED",
    headerType: "NONE",
    body: "Hi {{1}}, your order {{2}} has been shipped and will arrive by {{3}}. You can track it from your account.",
    footer: "ap_flow Commerce",
    buttons: [{ type: "URL", text: "Track order", url: "https://example.com/track" }],
    samples: { "1": "Meera", "2": "AP-20418", "3": "30 Nov" },
    quality: "GREEN",
    submittedDaysAgo: 20,
  },
  {
    name: "appointment_reminder",
    category: "UTILITY",
    status: "APPROVED",
    headerType: "TEXT",
    headerText: "Your appointment is coming up",
    body: "Reminder: your appointment with {{1}} is on {{2}} at {{3}}. Reply RESCHEDULE if you need a new time.",
    footer: "ap_flow Care",
    buttons: [{ type: "QUICK_REPLY", text: "Confirm" }],
    samples: { "1": "Dr. Rao", "2": "2 Dec", "3": "4:30 PM" },
    quality: "YELLOW",
    submittedDaysAgo: 8,
  },
  {
    name: "festive_discount",
    category: "MARKETING",
    status: "REJECTED",
    headerType: "NONE",
    body: "Flat 40% off everything this weekend only. No minimum order. Shop now before it ends.",
    footer: "Reply STOP to opt out",
    buttons: [{ type: "URL", text: "Buy now", url: "https://example.com/sale" }],
    samples: {},
    rejection: "INCORRECT_CATEGORY",
    submittedDaysAgo: 3,
  },
  {
    name: "new_arrivals",
    category: "MARKETING",
    status: "DRAFT",
    headerType: "NONE",
    body: "Hi {{1}}, our new arrivals just landed. Take a look and tell us what you think.",
    footer: "Reply STOP to opt out",
    buttons: [],
    samples: { "1": "Kabir" },
  },
];

const TEMPLATE_COLUMNS =
  "INSERT OR IGNORE INTO templates (id, meta_id, name, language, category, header_type, header_text, header_media_url, body_text, footer_text, buttons, samples, status, rejection_reason, quality, submitted_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)";

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

async function insertTemplate(db: D1Database, item: SeedTemplate): Promise<string> {
  const id = randomUUID();
  const submitted = item.submittedDaysAgo ? isoDaysAgo(item.submittedDaysAgo) : null;
  const created = submitted || new Date().toISOString();
  await db
    .prepare(TEMPLATE_COLUMNS)
    .bind(
      id,
      item.status === "DRAFT" ? null : "mock_seed_" + id.slice(0, 8),
      item.name,
      "en_US",
      item.category,
      item.headerType,
      item.headerText || null,
      item.media || null,
      item.body,
      item.footer || null,
      JSON.stringify(item.buttons),
      JSON.stringify(item.samples),
      item.status,
      item.rejection || null,
      item.quality || null,
      submitted,
      created,
      created
    )
    .run();
  await db
    .prepare("INSERT OR IGNORE INTO template_events (id, template_id, status, note) VALUES (?,?,?,?)")
    .bind(randomUUID(), id, item.status, item.rejection ? "Rejected by Meta: " + item.rejection : "Seed template")
    .run();
  return id;
}

function recipientStatus(index: number, mode: string): string {
  if (mode === "completed") {
    if (index % 41 === 0) return "FAILED";
    if (index % 5 === 0) return "READ";
    if (index % 3 === 0) return "SENT";
    return "DELIVERED";
  }
  if (mode === "paused") {
    if (index < 18) {
      if (index % 11 === 0) return "FAILED";
      return index % 4 === 0 ? "READ" : "DELIVERED";
    }
    return "PENDING";
  }
  return "PENDING";
}

async function insertCampaign(
  db: D1Database,
  args: {
    name: string;
    templateId: string;
    templateBody: string;
    total: number;
    mode: string;
    rate: number;
    createdDaysAgo: number;
    media?: string;
  }
): Promise<void> {
  const campaignId = randomUUID();
  const statuses: string[] = [];
  for (let index = 0; index < args.total; index += 1) {
    statuses.push(recipientStatus(index, args.mode));
  }
  const count = (wanted: string[]) => statuses.filter((value) => wanted.includes(value)).length;
  const sent = count(["SENT", "DELIVERED", "READ"]);
  const delivered = count(["DELIVERED", "READ"]);
  const read = count(["READ"]);
  const failed = count(["FAILED"]);
  const skipped = count(["SKIPPED"]);
  const created = isoDaysAgo(args.createdDaysAgo);
  const campaignStatus = args.mode === "completed" ? "COMPLETED" : args.mode === "paused" ? "PAUSED" : "DRAFT";
  await db
    .prepare(
      "INSERT OR IGNORE INTO campaigns (id, name, template_id, status, rate, total_count, sent_count, delivered_count, read_count, failed_count, skipped_count, estimated_cost, created_at, started_at, completed_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    )
    .bind(
      campaignId,
      args.name,
      args.templateId,
      campaignStatus,
      args.rate,
      args.total,
      sent,
      delivered,
      read,
      failed,
      skipped,
      Math.round(args.total * 0.0125 * 10000) / 10000,
      created,
      args.mode === "draft" ? null : created,
      args.mode === "completed" ? new Date(new Date(created).getTime() + 3600000).toISOString() : null,
      created
    )
    .run();
  if (args.mode === "draft") return;

  const variableCount = (args.templateBody.match(/{{\s*[a-zA-Z0-9_]+\s*}}/g) || []).length;
  let batch: D1PreparedStatement[] = [];
  for (let index = 0; index < args.total; index += 1) {
    const params: Record<string, string> = {};
    for (let variable = 1; variable <= variableCount; variable += 1) {
      if (variable === 1) params[String(variable)] = NAMES[index % NAMES.length];
      else if (variable === 2) params[String(variable)] = "AP-" + String(20400 + index);
      else params[String(variable)] = "2 Dec";
    }
    const status = statuses[index];
    batch.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO campaign_recipients (id, campaign_id, row_number, phone, params, media_url, status, wamid, error_code, error_message, attempts, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
        )
        .bind(
          randomUUID(),
          campaignId,
          index + 2,
          "+9198765" + String(10000 + index),
          JSON.stringify(params),
          args.media || null,
          status,
          status === "PENDING" ? null : "wamid.mock.seed." + campaignId.slice(0, 6) + "." + index,
          status === "FAILED" ? "131026" : null,
          status === "FAILED" ? "Recipient is not on WhatsApp" : null,
          status === "PENDING" ? 0 : 1,
          created,
          created
        )
    );
    if (batch.length >= 50) {
      await db.batch(batch);
      batch = [];
    }
  }
  if (batch.length > 0) await db.batch(batch);
}

export async function seedDatabase(db: D1Database): Promise<void> {
  const email = envValue("ADMIN_EMAIL") || APP_DEMO_EMAIL;
  const password = envValue("ADMIN_PASSWORD") || "admin123";
  const admin = await db
    .prepare("INSERT OR IGNORE INTO users (id, email, name, password_hash, role) VALUES (?,?,?,?,?)")
    .bind(randomUUID(), email.toLowerCase(), "Sahil", hashPassword(password), "admin")
    .run();

  if ((admin.meta?.changes ?? 0) === 0) return;

  if (envValue("SEED_DEMO") === "false") return;

  const templateIds: string[] = [];
  for (const item of TEMPLATES) {
    templateIds.push(await insertTemplate(db, item));
  }

  await insertCampaign(db, {
    name: "Monsoon early access",
    templateId: templateIds[0],
    templateBody: TEMPLATES[0].body,
    total: 62,
    mode: "completed",
    rate: 15,
    createdDaysAgo: 3,
    media: TEMPLATES[0].media,
  });
  await insertCampaign(db, {
    name: "Appointment reminders — Tuesday",
    templateId: templateIds[2],
    templateBody: TEMPLATES[2].body,
    total: 45,
    mode: "paused",
    rate: 10,
    createdDaysAgo: 1,
  });
  await insertCampaign(db, {
    name: "Order update preview",
    templateId: templateIds[1],
    templateBody: TEMPLATES[1].body,
    total: 0,
    mode: "draft",
    rate: 10,
    createdDaysAgo: 0,
  });

  const suppress = ["+91987659999", "+919812345678", "+919900001111"];
  for (const phone of suppress) {
    await db
      .prepare("INSERT OR IGNORE INTO suppressions (id, phone, reason, source) VALUES (?,?,?,?)")
      .bind(randomUUID(), phone, "Customer replied STOP", "webhook")
      .run();
  }
}
