import type { Metadata } from "next";

// no-referrer: the address of these pages holds a one-time token
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
