import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/employer", "/employer/", "/seeker", "/account", "/login", "/out/"],
      },
    ],
    sitemap: `${APP_CONFIG.appUrl}/sitemap.xml`,
  };
}
