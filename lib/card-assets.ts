import { renderCard, type snapshotSchema } from "@/lib/card";
import { readAsset } from "@/lib/storage";
import type { z } from "zod";

export async function renderStoredCard(
  snapshot: z.infer<typeof snapshotSchema>,
  template: { layout: unknown; artworkKey: string | null },
) {
  const [photo, signature, artwork] = await Promise.all([
    readAsset(snapshot.photoKey),
    readAsset(snapshot.signatureKey),
    template.artworkKey ? readAsset(template.artworkKey) : undefined,
  ]);
  return renderCard({ snapshot, layout: template.layout, photo, signature, artwork });
}
