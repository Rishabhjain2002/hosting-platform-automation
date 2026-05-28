import { Queue } from "bullmq";

export const deployQueue = new Queue("deployments", {
  connection: {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: process.env.REDIS_PORT || 6379,
  },
});