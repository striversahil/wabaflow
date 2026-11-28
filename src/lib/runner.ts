import { initDb, q, one } from "./db";
import { getMetaSettings } from "./settings";
import { MetaError, sendTemplateMessage, sleep } from "./meta";
import { buildSendComponents } from "./template-payload";
import { getCampaign, recountCampaign } from "./campaigns";
import type { CampaignRecord, CampaignRecipient, TemplateRecord } from "./types";

const FATAL_CODES = new Set([190, 368, 131051, 132001, 132015, 132016]);

async function failCampaign(id: string, message: string): Promise<void> {
  await q("UPDATE campaigns SET status = 'FAILED', error = $2, updated_at = now() WHERE id = $1", [id, message]);
}

export async function runCampaign(campaignId: string): Promise<void> {
  await initDb();
  let campaign = await getCampaign(campaignId);
  if (!campaign) return;
  if (!["QUEUED", "RUNNING"].includes(campaign.status)) return;

  const template = await one<TemplateRecord>("SELECT * FROM templates WHERE id = $1", [campaign.template_id]);
  if (!template) {
    await failCampaign(campaignId, "The template for this campaign no longer exists.");
    return;
  }
  if (template.status !== "APPROVED") {
    await failCampaign(campaignId, "The template is not approved by Meta.");
    return;
  }

  const config = await getMetaSettings();
  const rate = Math.max(1, Math.min(80, Math.round(campaign.rate || 10)));
  const delay = Math.max(20, Math.round(1000 / rate));
  await q("UPDATE campaigns SET status = 'RUNNING', started_at = COALESCE(started_at, now()), error = NULL, updated_at = now() WHERE id = $1", [campaignId]);
  console.log("[worker] campaign " + campaignId + " started at " + rate + " msg/sec");

  let safety = 0;
  let stop = false;
  while (!stop) {
    campaign = await getCampaign(campaignId);
    if (!campaign) return;
    if (["PAUSED", "CANCELLED", "COMPLETED", "FAILED"].includes(campaign.status)) break;

    const batch = await q<CampaignRecipient>(
      "SELECT * FROM campaign_recipients WHERE campaign_id = $1 AND status = 'PENDING' ORDER BY row_number LIMIT 20",
      [campaignId]
    );
    if (batch.rows.length === 0) break;

    let processed = 0;
    for (const row of batch.rows) {
      const claimed = await q<CampaignRecipient>(
        "UPDATE campaign_recipients SET status = 'SENDING', attempts = attempts + 1, updated_at = now() WHERE id = $1 AND status = 'PENDING' RETURNING *",
        [row.id]
      );
      const item = claimed.rows[0];
      if (!item) continue;
      try {
        const components = buildSendComponents(template, item.params || {}, item.media_url);
        const result = await sendTemplateMessage(config, {
          to: item.phone,
          templateName: template.name,
          language: template.language,
          components,
        });
        await q(
          "UPDATE campaign_recipients SET status = $2, wamid = $3, error_code = NULL, error_message = NULL, updated_at = now() WHERE id = $1",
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
            "UPDATE campaign_recipients SET status = 'FAILED', error_code = $2, error_message = $3, updated_at = now() WHERE id = $1",
            [item.id, String(metaError.code), metaError.message]
          );
          await failCampaign(campaignId, metaError.title + ": " + metaError.message);
          console.error("[worker] fatal campaign error", metaError.code, metaError.message);
          return;
        }
        if (metaError.retryable && item.attempts < 3) {
          await q(
            "UPDATE campaign_recipients SET status = 'PENDING', error_code = $2, error_message = $3, updated_at = now() WHERE id = $1",
            [item.id, metaError.code ? String(metaError.code) : null, metaError.message]
          );
          await sleep(300 * item.attempts);
        } else {
          await q(
            "UPDATE campaign_recipients SET status = 'FAILED', error_code = $2, error_message = $3, updated_at = now() WHERE id = $1",
            [item.id, metaError.code ? String(metaError.code) : null, metaError.message]
          );
        }
      }
      processed += 1;
      await sleep(delay);
      if (processed % 8 === 0) {
        const state = await one<{ status: string }>("SELECT status FROM campaigns WHERE id = $1", [campaignId]);
        if (!state || state.status === "PAUSED" || state.status === "CANCELLED") {
          stop = true;
          break;
        }
      }
    }
    await recountCampaign(campaignId);
    safety += 1;
    if (safety > 5000) {
      await q("UPDATE campaigns SET status = 'PAUSED', error = $2, updated_at = now() WHERE id = $1", [
        campaignId,
        "Paused automatically after the worker safety limit. Resume to continue.",
      ]);
      break;
    }
  }

  await recountCampaign(campaignId);
  const final = await getCampaign(campaignId);
  if (final && final.status === "RUNNING") {
    const pending = await one<{ count: number }>(
      "SELECT count(*)::int AS count FROM campaign_recipients WHERE campaign_id = $1 AND status IN ('PENDING','SENDING')",
      [campaignId]
    );
    if ((pending?.count || 0) === 0) {
      await q("UPDATE campaigns SET status = 'COMPLETED', completed_at = now(), updated_at = now() WHERE id = $1", [campaignId]);
      console.log("[worker] campaign " + campaignId + " completed");
    } else {
      await q("UPDATE campaigns SET status = 'PAUSED', error = $2, updated_at = now() WHERE id = $1", [
        campaignId,
        "Paused before all recipients were processed. Resume to continue.",
      ]);
    }
  }
}
