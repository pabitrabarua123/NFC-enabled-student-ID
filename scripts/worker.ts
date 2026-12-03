import "dotenv/config";
import { setTimeout } from "node:timers/promises";
import { db } from "@/lib/db";
import { processNextJob } from "@/lib/jobs";

const once = process.argv.includes("--once");
let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

async function main() {
  console.log("Student ID worker started.");
  while (!stopping) {
    try {
      if (await processNextJob()) continue;
      if (once) break;
    } catch {
      console.error("The student ID worker could not reach the job queue.");
      if (once) throw new Error("Job queue unavailable");
    }
    await setTimeout(2_000);
  }
}

try {
  await main();
} catch {
  process.exitCode = 1;
} finally {
  if (process.env.DATABASE_URL) await db().$disconnect();
}
