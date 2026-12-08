import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import "./campus.css";

export const metadata: Metadata = {
  title: { default: "Campus ID", template: "%s · Campus ID" },
  description: "Apply for a student ID, track your card to pickup, or sign in to your school’s Campus ID portal.",
  icons: { icon: "/brand/campus-id-icon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
