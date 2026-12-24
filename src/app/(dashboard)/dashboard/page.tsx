import { Container } from "~/components/container";
import { requireSession } from "~/server/auth/guards";

import { Overview } from "./overview";
import { RecentSales } from "./recent-sales";
import { StatsCard } from "./stats-card";
import { TotalVisitorChart } from "./total-visitor";

export default async function DashboardPage() {
  await requireSession();
  return (
    <Container>
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-col gap-4 md:gap-6">
            <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
            <StatsCard />
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
              <div className="col-span-4">
                <Overview />
              </div>
              <div className="col-span-3">
                <RecentSales />
              </div>
            </div>
            <div>
              <TotalVisitorChart />
            </div>
          </div>
        </div>
      </div>
    </Container>
  );
}
