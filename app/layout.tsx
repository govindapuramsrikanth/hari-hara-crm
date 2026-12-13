import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hari Hara Machinery CRM",
  description: "Private sales workspace for Hari Hara Sugarcane Machinery.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
