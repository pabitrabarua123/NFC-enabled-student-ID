import sharp from "sharp";
import { z } from "zod";

import { CARD_HEIGHT, CARD_WIDTH, layoutSchema, type CardLayout } from "@/lib/card-layout";

export { CARD_HEIGHT, CARD_WIDTH, demoLayout, layoutSchema } from "@/lib/card-layout";

export const snapshotSchema = z.object({
  fullName: z.string(),
  registrationNumber: z.string(),
  department: z.string(),
  school: z.string(),
  photoKey: z.string().min(1),
  signatureKey: z.string().min(1),
});

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[character] ?? character
  ));
}

function svg(width: number, height: number, body: string) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`);
}

export async function normalizeUpload(file: File, kind: "photo" | "signature") {
  if (file.size > 2.5 * 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type)) {
    throw new Error("Choose a JPEG or PNG image up to 2.5 MB.");
  }

  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 });
  const metadata = await image.metadata();
  if (!metadata.format || !["jpeg", "png"].includes(metadata.format) || (metadata.pages ?? 1) > 1) {
    throw new Error("Choose a single JPEG or PNG image.");
  }

  if (kind === "photo") {
    if ((metadata.width ?? 0) < 200 || (metadata.height ?? 0) < 230) {
      throw new Error("Capture a photo at least 200 × 230 pixels.");
    }
    return image.autoOrient().resize({ width: 1000, height: 1200, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  }
  return image.autoOrient().resize({ width: 900, height: 500, fit: "inside", withoutEnlargement: true }).png().toBuffer();
}

function textOverlay(value: string, bounds: CardLayout["name"], color: string, bold = false) {
  const { x, y, width, height } = bounds;
  const text = escapeXml(value);
  const size = Math.min(height * 0.8, width / Math.max(1, [...value].length) / 0.66);
  const body = `<text x="2" y="${height * 0.76}" font-family="sans-serif" font-size="${size}" font-weight="${bold ? 700 : 500}" fill="${color}">${text}</text>`;
  return { input: svg(width, height, body), left: x, top: y };
}

export async function renderCard(input: {
  snapshot: z.infer<typeof snapshotSchema>;
  layout: unknown;
  photo: Buffer;
  signature: Buffer;
  artwork?: Buffer;
}) {
  const { snapshot, photo, signature, artwork } = input;
  const layout = layoutSchema.parse(input.layout);
  const base = artwork
    ? await sharp(artwork).resize(CARD_WIDTH, CARD_HEIGHT, { fit: "fill" }).png().toBuffer()
    : svg(CARD_WIDTH, CARD_HEIGHT, `
      <rect width="1011" height="638" fill="#f9fbf8"/>
      <rect width="1011" height="170" fill="#102d30"/>
      <path d="M710 0h301v170H585L710 0Z" fill="#214449"/>
      <path d="M862 0h149v170H733L862 0Z" fill="#316969"/>
      <rect y="571" width="1011" height="67" fill="#dcece2"/>
      <rect x="48" y="195" width="223" height="265" rx="16" fill="#e2ebe7"/>
      <rect x="317" y="288" width="625" height="2" fill="#d3e2d9"/>
      <text x="58" y="125" font-family="sans-serif" font-size="22" font-weight="700" fill="#c5efd0">STUDENT IDENTIFICATION</text>
      <text x="317" y="448" font-family="sans-serif" font-size="16" font-weight="700" fill="#486560">SIGNATURE</text>
      <text x="58" y="613" font-family="sans-serif" font-size="17" font-weight="700" fill="#2b5551">STUDENT SERVICES</text>
    `);
  const [face, sign] = await Promise.all([
    sharp(photo).resize(layout.photo.width, layout.photo.height, { fit: "cover", position: "centre" }).png().toBuffer(),
    sharp(signature).resize(layout.signature.width, layout.signature.height, { fit: "contain", background: "#ffffff00" }).png().toBuffer(),
  ]);

  return sharp(base).composite([
    ...(!artwork ? [textOverlay(snapshot.school, { x: 55, y: 42, width: 850, height: 58 }, "#ffffff", true)] : []),
    { input: face, left: layout.photo.x, top: layout.photo.y },
    { input: sign, left: layout.signature.x, top: layout.signature.y },
    textOverlay(snapshot.fullName, layout.name, "#122f32", true),
    textOverlay(snapshot.registrationNumber, layout.registration, "#355a59"),
    textOverlay(snapshot.department, layout.department, "#355a59"),
  ]).withMetadata({ density: 300 }).png().toBuffer();
}
