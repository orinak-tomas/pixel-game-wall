import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import Wall from "./components/Wall";

export default async function Home() {
  const user = await getUser();
  const mine = user ? await q<{ id: number }>("select id from plots where owner_id = $1", [user.id]) : [];
  return (
    <main className="wide">
      <p className="muted" style={{ marginTop: 0 }}>
        One wall, a million pixels. Buy a plot (1 credit per pixel), tell the AI what game you want, and it goes live here.
        Click any coloured plot to play.
      </p>
      <Wall userId={user?.id ?? null} balanceUnits={user?.balance_units ?? 0} myPlotIds={mine.map((m) => m.id)} />
    </main>
  );
}
