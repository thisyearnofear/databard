import type { Metadata } from "next";
import WizardHome from "@/components/wizard/WizardHome";
import { ReportLanding } from "@/components/editions/ReportLanding";
import { hasWizardParam } from "@/lib/product/workspaces";

export const metadata: Metadata = {
  title: "DataBard — Public accounting you can check",
  description: "DataBard turns public data into dated, receipted findings — reports people share and evidence agents can call before money moves.",
  openGraph: {
    title: "DataBard — Public accounting you can check",
    description: "Dated, receipted public reports for ecosystems and evidence tools for agents.",
  },
  twitter: {
    title: "DataBard — Public accounting you can check",
    description: "Dated, receipted public reports for ecosystems and evidence tools for agents.",
  },
};

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (hasWizardParam(Object.keys(params))) return <WizardHome />;
  return <ReportLanding />;
}
