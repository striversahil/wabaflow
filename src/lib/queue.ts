import { Queue } from "bullmq";

type GlobalQueue = {
  __waQueue?: Queue;
};

const globalQueue = globalThis as unknown as GlobalQueue;

export function redisConnection(): {
  host: string;
  port: number;
  username?: string;
  password?: string;
  maxRetriesPerRequest: null;
} {
  const url = new URL(process.env.REDIS_URL || "redis://127.0.0.1:6380");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    maxRetriesPerRequest: null,
  };
}

export function getQueue(): Queue {
  if (!globalQueue.__waQueue) {
    globalQueue.__waQueue = new Queue("wa-campaigns", {
      connection: redisConnection(),
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100,
        attempts: 1,
      },
    });
  }
  return globalQueue.__waQueue;
}

export async function enqueueCampaign(campaignId: string): Promise<void> {
  await getQueue().add(
    "send",
    { campaignId },
    { jobId: campaignId + "-" + Date.now() }
  );
}
