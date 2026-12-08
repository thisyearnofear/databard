import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Check the evidence — DataBard",
  description: "Verify DataBard report links, evidence receipts, receipt hashes, and supported transaction signatures within their stated evidence scope.",
  openGraph: {
    title: "Check the evidence — DataBard",
    description: "Inspect which evidence checks passed, failed, or were never claimed. No wallet connection needed.",
  },
  twitter: {
    title: "Check the evidence — DataBard",
    description: "Inspect which evidence checks passed, failed, or were never claimed. No wallet connection needed.",
  },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
