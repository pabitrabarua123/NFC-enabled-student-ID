import { createClient } from "@supabase/supabase-js";
import { requiredEnv } from "@/lib/env";

const bucketName = () => process.env.SUPABASE_BUCKET || "student-id-private";

function storage() {
  return createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SECRET_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  }).storage;
}

export async function ensurePrivateBucket() {
  const client = storage();
  const name = bucketName();
  const details = await client.getBucket(name);
  if (details.data) {
    if (details.data.public) throw new Error("The student asset bucket must be private");
    return;
  }
  const { error } = await client.createBucket(name, {
    public: false,
    fileSizeLimit: 6 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg"],
  });
  if (error) throw error;
}

export async function putAsset(key: string, data: Buffer, contentType: string, upsert = false) {
  const { error } = await storage().from(bucketName()).upload(key, data, { contentType, upsert, cacheControl: "0" });
  if (error) throw error;
}

export async function readAsset(key: string): Promise<Buffer> {
  const { data, error } = await storage().from(bucketName()).download(key);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}

export async function removeAssets(keys: string[]) {
  if (!keys.length) return;
  try {
    const { error } = await storage().from(bucketName()).remove(keys);
    if (error) console.error("Student asset cleanup failed", error.name);
  } catch {
    console.error("Student asset cleanup failed");
  }
}
