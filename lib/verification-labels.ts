import type { VerificationMethod, VerificationOutcome } from "@/generated/prisma/enums";

export const verificationLabels: Record<VerificationOutcome, string> = {
  ACTIVE: "Active",
  AWAITING_PICKUP: "Awaiting Pickup",
  EXPIRED: "Expired",
  REVOKED: "Revoked",
  INVALID_UID: "Invalid UID",
};

export const verificationMethods: Record<VerificationMethod, string> = {
  MANUAL: "Manual",
  NFC: "NFC",
};
