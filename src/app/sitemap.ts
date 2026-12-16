import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/lib/config";
import { listLiveJobs } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const jobs = await listLiveJobs();
  // Only include native employer-posted jobs (external ATS listings are noindex, follow)
  const nativeJobUrls = jobs
    .filter((j) => j.apply_type === "native")
    .map((j) => ({
      url: `${APP_CONFIG.appUrl}/jobs/${j.slug}`,
      lastModified: new Date(j.posted_at),
      changeFrequency: "daily" as const,
      priority: 0.8,
    }));

  const cities = ["Bengaluru", "Hyderabad", "Pune", "Gurugram", "Mumbai", "Remote"].map((city) => ({
    url: `${APP_CONFIG.appUrl}/jobs?city=${encodeURIComponent(city)}`,
    lastModified: new Date(),
    changeFrequency: "daily" as const,
    priority: 0.7,
  }));

  return [
    { url: APP_CONFIG.appUrl, lastModified: new Date(), priority: 1 },
    { url: `${APP_CONFIG.appUrl}/jobs`, lastModified: new Date(), priority: 0.9 },
    ...cities,
    ...nativeJobUrls,
  ];
}
