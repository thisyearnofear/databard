import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://databard.persidian.com";
  const lastModified = new Date();

  const staticPages = [
    "",
    "/protocol",
    "/market",
    "/onchain",
    "/pro",
    "/roast",
    "/league",
    "/fleet",
    "/verify",
    "/alerts",
    "/superteam",
    "/earn",
    "/agents",
    "/probe",
    "/probe/agent-id",
    "/benchmarks/beam",
    "/labs",
    "/labs/beam-audit",
    "/community",
    "/privacy",
    "/terms",
  ];

  return staticPages.map((path) => ({
    url: `${base}${path}`,
    lastModified,
    changeFrequency: path === "" || path === "/league" || path === "/superteam" ? "daily" : "weekly",
    priority:
      path === "" ? 1.0 : path === "/league" ? 0.9 : path === "/superteam" ? 0.8 : 0.6,
  }));
}
