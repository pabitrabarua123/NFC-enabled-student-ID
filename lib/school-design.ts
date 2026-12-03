import sharp from "sharp";
import { CARD_HEIGHT, CARD_WIDTH, renderCard } from "@/lib/card";

export async function normalizeArtwork(file: File) {
  if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 4 * 1024 * 1024) {
    throw new Error("Choose a JPEG or PNG image up to 4 MB.");
  }
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 12_000_000 });
  const info = await image.metadata();
  if (!info.format || !["jpeg", "png"].includes(info.format) || (info.pages ?? 1) > 1) {
    throw new Error("Choose a single JPEG or PNG image.");
  }
  return image.autoOrient().resize(CARD_WIDTH, CARD_HEIGHT, { fit: "fill" }).png().toBuffer();
}

export async function designSample(school: string, layout: unknown, artwork?: Buffer) {
  const photo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="300" viewBox="0 0 240 300"><rect width="240" height="300" fill="#e1ede7"/><circle cx="120" cy="109" r="40" fill="#6c9184"/><path d="M44 246a76 76 0 0 1 152 0" fill="#6c9184"/></svg>');
  const signature = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><path d="M5 52C37 43 62 8 45 9 17 10 30 57 60 43S80 22 92 34c14 11 35-7 56-6 16 1 29-5 46-8" fill="none" stroke="#214449" stroke-width="4" stroke-linecap="round"/></svg>');
  return renderCard({
    snapshot: {
      school, fullName: "Sam Rivera", registrationNumber: "STU-00152",
      department: "Engineering", photoKey: "sample", signatureKey: "sample",
    },
    layout, photo, signature, artwork,
  });
}
