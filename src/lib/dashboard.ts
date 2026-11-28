import { q } from "./db";
import { maybeApproveMockTemplates } from "./templates";

export interface DashboardData {
  templates: Record<string, number>;
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    category: string;
    template_name: string;
    total_count: number;
    sent_count: number;
    delivered_count: number;
    read_count: number;
    failed_count: number;
    created_at: string;
  }>;
  totals: {
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    spend: number;
    activeCampaigns: number;
    contacts: number;
    suppressions: number;
  };
  weekly: Array<{ label: string; count: number }>;
}

export async function getDashboardData(): Promise<DashboardData> {
  await maybeApproveMockTemplates();
  const templateResult = await q<{ status: string; count: number }>(
    "SELECT status, count(*)::int AS count FROM templates GROUP BY status"
  );
  const templates: Record<string, number> = { ALL: 0 };
  for (const row of templateResult.rows) {
    templates[row.status] = row.count;
    templates.ALL += row.count;
  }

  const campaignResult = await q<DashboardData["campaigns"][number]>(
    "SELECT c.id, c.name, c.status, c.total_count, c.sent_count, c.delivered_count, c.read_count, c.failed_count, c.created_at, t.name AS template_name, t.category FROM campaigns c JOIN templates t ON t.id = c.template_id ORDER BY c.created_at DESC LIMIT 6"
  );

  const totalsResult = await q<{
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    spend: string;
    active: number;
  }>(
    "SELECT COALESCE(SUM(sent_count),0)::int AS sent, COALESCE(SUM(delivered_count),0)::int AS delivered, COALESCE(SUM(read_count),0)::int AS read, COALESCE(SUM(failed_count),0)::int AS failed, COALESCE(SUM(estimated_cost),0)::text AS spend, count(*) FILTER (WHERE status IN ('RUNNING','PAUSED','QUEUED'))::int AS active FROM campaigns"
  );
  const contactsResult = await q<{ count: number }>(
    "SELECT count(DISTINCT phone)::int AS count FROM campaign_recipients"
  );
  const suppressionResult = await q<{ count: number }>("SELECT count(*)::int AS count FROM suppressions");

  const weeklyResult = await q<{ day: string; count: number }>(
    "SELECT to_char(date_trunc('day', updated_at), 'YYYY-MM-DD') AS day, count(*)::int AS count FROM campaign_recipients WHERE updated_at > now() - interval '7 days' AND status IN ('SENT','DELIVERED','READ','FAILED') GROUP BY 1"
  );
  const byDay = new Map<string, number>();
  for (const row of weeklyResult.rows) byDay.set(row.day, row.count);
  const weekly: Array<{ label: string; count: number }> = [];
  for (let index = 6; index >= 0; index -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - index);
    const key = date.toISOString().slice(0, 10);
    weekly.push({
      label: date.toLocaleDateString("en-GB", { weekday: "short" }),
      count: byDay.get(key) || 0,
    });
  }

  return {
    templates,
    campaigns: campaignResult.rows,
    totals: {
      sent: totalsResult.rows[0]?.sent || 0,
      delivered: totalsResult.rows[0]?.delivered || 0,
      read: totalsResult.rows[0]?.read || 0,
      failed: totalsResult.rows[0]?.failed || 0,
      spend: Number(totalsResult.rows[0]?.spend || 0),
      activeCampaigns: totalsResult.rows[0]?.active || 0,
      contacts: contactsResult.rows[0]?.count || 0,
      suppressions: suppressionResult.rows[0]?.count || 0,
    },
    weekly,
  };
}
