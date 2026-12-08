export const portalModes = {
  apply: { tab: "Apply", label: "Start a student application", next: "Continue to registration" },
  signin: { tab: "Student sign-in", label: "Sign in to your student portal", next: "Continue to student sign-in" },
  staff: { tab: "Staff sign-in", label: "Sign in to your staff portal", next: "Continue to staff sign-in" },
} as const;

export type PortalMode = keyof typeof portalModes;
