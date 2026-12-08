import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { currentDraftHtml, getPlot } from "@/lib/plots";
import { logoUrl } from "@/lib/gameMeta";
import Editor from "./Editor";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const plot = await getPlot(Number((await params).id));
  if (!plot || plot.owner_id !== user.id) notFound();
  const messages = await q<{ id: number; role: string; content: string }>(
    "select id, role, content from draft_messages where plot_id = $1 order by id",
    [plot.id],
  );
  const versions = await q<{ id: number; version_no: number; summary: string; created_at: string }>(
    "select id, version_no, summary, created_at::text from versions where plot_id = $1 order by version_no desc",
    [plot.id],
  );
  return (
    <main className="wide">
      <Editor
        plot={{ id: plot.id, title: plot.title, color: plot.color, w: plot.w, h: plot.h, x: plot.x, y: plot.y, hidden: plot.hidden, liveVersionId: plot.live_version_id, description: plot.description, categories: plot.categories, logo: logoUrl(plot.id, plot.logo_updated_at) }}
        initialMessages={messages}
        initialDraft={await currentDraftHtml(plot)}
        versions={versions}
        balanceUnits={user.balance_units}
        freeTurnsLeft={plot.free_turns_left}
      />
    </main>
  );
}
