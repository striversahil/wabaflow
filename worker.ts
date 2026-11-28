import { config } from "dotenv";

config({ path: ".env.local" });
config();

async function main(): Promise<void> {
  const { Worker } = await import("bullmq");
  const { initDb } = await import("./src/lib/db");
  const { runCampaign } = await import("./src/lib/runner");
  const { redisConnection } = await import("./src/lib/queue");

  await initDb();

  const worker = new Worker(
    "wa-campaigns",
    async (job) => {
      const campaignId = String(job.data.campaignId || "");
      if (campaignId) await runCampaign(campaignId);
    },
    { connection: redisConnection(), concurrency: 1 }
  );

  worker.on("completed", (job) => {
    console.log("[worker] job " + job.id + " completed");
  });
  worker.on("failed", (job, error) => {
    console.error("[worker] job " + (job?.id || "unknown") + " failed", error);
  });

  console.log("[worker] listening on wa-campaigns");

  async function shutdown(): Promise<void> {
    console.log("[worker] shutting down");
    await worker.close();
    process.exit(0);
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error("[worker] failed to start", error);
  process.exit(1);
});
