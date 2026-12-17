import { listLiveJobs } from "@/lib/repository";
import { CartoonGatewayHero } from "@/components/CartoonGatewayHero";
import { APP_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const jobs = await listLiveJobs();
  const featuredCities = ["Bengaluru", "Hyderabad", "Pune", "Gurugram", "Mumbai", "Remote"];

  return (
    <CartoonGatewayHero
      liveJobCount={jobs.length}
      niche={APP_CONFIG.niche}
      featuredCities={featuredCities}
      supportEmail={APP_CONFIG.supportEmail}
      grievanceEmail={APP_CONFIG.grievanceEmail}
    />
  );
}
