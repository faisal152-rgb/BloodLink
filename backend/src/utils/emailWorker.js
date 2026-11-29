const { Worker } = require("bullmq");
const connectRedis = require("../../config/redis");
const sendEmail = require("../../service/EmailOtp");

const emailWorker = new Worker(
  "emailQueue",
  async (job) => {
    const { type, to, subject, text, html } = job.data;

      await sendEmail(to, subject, text, html);

  },
  {
    connection: connectRedis,
  }
);

emailWorker.on("completed", (job) => {
  console.log(`[Bloodlink EmailWorker] Job ${job.id} completed`);
});

emailWorker.on("failed", (job, err) => {
  console.error(`[Bloodlink EmailWorker] Job ${job?.id} failed:`, err.message);
});

emailWorker.on("error", (err) => {
  console.warn(`[Bloodlink EmailWorker] Worker connection issue:`, err.message);
});

module.exports = { emailWorker };
