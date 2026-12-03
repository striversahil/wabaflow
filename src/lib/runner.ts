import { initDb, q, one } from "./db";
import { getMetaSettings } from "./settings";
import { MetaError, sendTemplateMessage, sleep } from "./meta";
import { buildSendComponents } from "./template-payload";
import { getCampaign, recountCampaign } from "./campaigns";
import type { CampaignRecord, CampaignRecipient, TemplateRecord } from "./types";

const FATAL_CODES = new Set([190, 368, 131051, 132001, 132015, 132016]);

async function failCampaign(id: string, message: string): Promise<void> {
  await q("UPDATE campaigns SET status = 'FAILED', error = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1", [id, message]);
}

export interface CampaignSliceResult {
  campaignId: string;
  done: boolean;
  processed: number;
  pending: number;
  status: string;
}

export async function runCampaignSlice(campaignId: string, max = 30): Promise<CampaignSliceResult> {
  await initDb();
  let campaign = await getCampaign(campaignId);
  if (!campaign) {
    return { campaignId, done: true, processed: 0, pending: 0, status: "MISSING" };
  }
  if (!["QUEUED", "RUNNING"].includes(campaign.status)) {
    return { campaignId, done: true, processed: 0, pending: 0, status: campaign.status };
  }

  const template = await one<TemplateRecord>("SELECT * FROM templates WHERE id = $1", [campaign.template_id]);
  if (!template) {
    await failCampaign(campaignId, "The template for this campaign no longer exists.");
    return { campaignId, done: true, processed: 0, pending: 0, status: "FAILED" };
  }
  if (template.status !== "APPROVED") {
    await failCampaign(campaignId, "The template is not approved by Meta.");
    return { campaignId, done: true, processed: 0, pending: 0, status: "FAILED" };
  }

  const config = await getMetaSettings();
  const rate = Math.max(1, Math.min(80, Math.round(campaign.rate || 10)));
  const delay = Math.max(20, Math.round(1000 / rate));
  await q(
    "UPDATE campaigns SET status = 'RUNNING', started_at = COALESCE(started_at, CURRENT_TIMESTAMP), error = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
    [campaignId]
  );

  let processed = 0;
  for (let index = 0; index < max; index += 1) {
    const fresh = await one<{ status: string }>("SELECT status FROM campaigns WHERE id = $1", [campaignId]);
    if (!fresh || ["PAUSED", "CANCELLED", "COMPLETED", "FAILED"].includes(fresh.status)) break;

    const claimed = await q<CampaignRecipient>(
      "UPDATE campaign_recipients SET status = 'SENDING', attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP WHERE id = (SELECT id FROM campaign_recipients WHERE campaign_id = $1 AND status = 'PENDING' ORDER BY row_number LIMIT 1) AND status = 'PENDING' RETURNING *",
      [campaignId]
    );
    const item = claimed.rows[0];
    if (!item) break;

    try {
      const components = buildSendComponents(template, item.params || {}, item.media_url);
      const result = await sendTemplateMessage(config, {
        to: item.phone,
        templateName: template.name,
        language: template.language,
        components,
      });
      await q(
        "UPDATE campaign_recipients SET status = $2, wamid = $3, error_code = NULL, error_message = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [item.id, result.status, result.wamid]
      );
    } catch (error) {
      const metaError =
        error instanceof MetaError
          ? error
          : new MetaError(error instanceof Error ? error.message : "Unknown send error", {
              retryable: /fetch failed|timeout|ECONN|network/i.test(
                error instanceof Error ? error.message : ""
              ),
            });
      if (metaError.code && FATAL_CODES.has(metaError.code)) {
        await q(
          "UPDATE campaign_recipients SET status = 'FAILED', error_code = $2, error_message = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
          [item.id, String(metaError.code), metaError.message]
        );
        await failCampaign(campaignId, metaError.title + ": " + metaError.message);
        console.error("[campaign] fatal error", metaError.code, metaError.message);
        break;
      }
      if (metaError.retryable && item.attempts < 3) {
        await q(
          "UPDATE campaign_recipients SET status = 'PENDING', error_code = $2, error_message = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
          [item.id, metaError.code ? String(metaError.code) : null, metaError.message]
        );
        await sleep(300 * item.attempts);
      } else {
        await q(
          "UPDATE campaign_recipients SET status = 'FAILED', error_code = $2, error_message = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
          [item.id, metaError.code ? String(metaError.code) : null, metaError.message]
        );
      }
    }

    processed += 1;
    await sleep(delay);
  }

  await recountCampaign(campaignId);
  campaign = await getCampaign(campaignId);
  const pendingRow = await one<{ count: number }>(
    "SELECT COUNT(*) AS count FROM campaign_recipients WHERE campaign_id = $1 AND status IN ('PENDING','SENDING')",
    [campaignId]
  );
  const pending = Number(pendingRow?.count || 0);

  if (campaign && campaign.status === "RUNNING" && pending === 0) {
    await q("UPDATE campaigns SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1", [campaignId]);
    campaign = (await getCampaign(campaignId)) as CampaignRecord;
  }

  return {
    campaignId,
    done: !campaign || campaign.status !== "RUNNING" || pending === 0 || processed < max,
    processed,
    pending,
    status: campaign?.status || "MISSING",
  };
}

export async function runDueCampaigns(maxCampaigns = 4, maxPerCampaign = 40): Promise<CampaignSliceResult[]> {
  await initDb();
  const due = await q<{ id: string }>(
    "SELECT id FROM campaigns WHERE status IN ('QUEUED','RUNNING') ORDER BY updated_at ASC LIMIT $1",
    [maxCampaigns]
  );
  const results: CampaignSliceResult[] = [];
  for (const row of due.rows) {
    results.push(await runCampaignSlice(row.id, maxPerCampaign));
  }
  return results;
}
