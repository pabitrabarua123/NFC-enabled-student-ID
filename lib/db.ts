import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { requiredEnv } from "@/lib/env";

const shared = globalThis as typeof globalThis & { studentDb?: PrismaClient };

export function db(): PrismaClient {
  if (!shared.studentDb) {
    const adapter = new PrismaPg(
      { connectionString: requiredEnv("DATABASE_URL"), max: 3, connectionTimeoutMillis: 5_000 },
      { schema: "student_id" },
    );
    shared.studentDb = new PrismaClient({ adapter });
  }
  return shared.studentDb;
}
