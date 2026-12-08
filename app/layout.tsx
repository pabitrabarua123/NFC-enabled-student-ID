import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import "./campus.css";

export const metadata: Metadata = {
  title: { default: "Campus ID", template: "%s · Campus ID" },
  description: "Campus ID helps schools issue NFC student ID cards, verify students at campus entry, and manage the full card lifecycle.",
  icons: { icon: "/brand/campus-id-icon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
