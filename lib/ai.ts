import Anthropic from "@anthropic-ai/sdk";
import { q } from "./db";
import { fakeGame } from "./fakeGame";

const FAKE = process.env.AI_FAKE === "1" && process.env.NODE_ENV !== "production";

const client = new Anthropic();

// Generation model. Defaults to Claude Haiku 5.5 (about 0.01 EUR per turn). Set AI_MODEL to
// claude-sonnet-5-5 or claude-opus-5-5 for better games at a higher cost per turn.
export const GEN_MODEL = process.env.AI_MODEL ?? "claude-haiku-5-5";
// Small, cheap model for the publish safety check.
export const MOD_MODEL = process.env.AI_MODERATION_MODEL ?? "claude-haiku-5-5";
// Caps the cost of one turn. 20k output tokens is about 0.20 USD on Sonnet 5.5.
const MAX_TOKENS = Number(process.env.AI_MAX_TOKENS ?? 20000);

// Models that accept the server-side refusal fallback.
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-opus-5", "claude-fable-5-1", "claude-fable-5-2"]);

const SYSTEM = `You build small browser games for a shared "pixel game wall". Every reply produces one complete, self-contained HTML document.

Rules for the game:
- One HTML file with inline <style> and <script>. No external files, CDNs, fonts, images by URL, fetch, XHR, WebSocket or storage. Draw graphics with canvas or CSS; generate sounds with the Web Audio API if useful.
- Single player. The game must fill the whole viewport (it runs in an iframe of any size, often small or very wide) and resize correctly.
- Controls must work with keyboard AND mouse/touch. Show a short "how to play" line and a start or restart action.
- Keep the code compact and readable, ideally under 600 lines.
- Refuse content that is sexual, hateful, gory, or that copies a well-known commercial game's name, characters or art. Make an original game in the same genre instead and say so in the summary.

Reply format, exactly:
SUMMARY: <one short sentence describing what you made or changed>
\`\`\`html
<!DOCTYPE html>
...the full document...
\`\`\``;

export type ChatTurn = { role: "user" | "assistant"; content: string };

export class AiError extends Error {}

function parseReply(text: string): { summary: string; html: string } {
  const summary = /SUMMARY:\s*(.+)/i.exec(text)?.[1]?.trim() ?? "Updated the game.";
  const fence = /```html\s*([\s\S]*?)```/i.exec(text);
  const html = (fence?.[1] ?? "").trim();
  if (!/<html|<canvas|<script/i.test(html)) throw new AiError("The AI did not return a playable game. Try rephrasing.");
  return { summary, html };
}

export async function generateGame(opts: {
  userId: number;
  plotId: number;
  title: string;
  currentHtml: string | null;
  history: ChatTurn[];
  request: string;
}): Promise<{ summary: string; html: string }> {
  if (FAKE) return fakeGame(opts.request);
  // Earlier requests give context; only the newest game file is sent, not old versions.
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  const recent = opts.history.slice(-8);
  const historyText = recent.length
    ? "Earlier conversation about this game:\n" + recent.map((t) => `${t.role === "user" ? "Owner" : "You"}: ${t.content}`).join("\n") + "\n\n"
    : "";
  const current = opts.currentHtml
    ? `Here is the current game file:\n\`\`\`html\n${opts.currentHtml}\n\`\`\`\n\nChange it as requested and return the whole new file.\n\n`
    : "There is no game yet. Create it.\n\n";
  messages.push({
    role: "user",
    content: `Game title: ${opts.title}\n\n${historyText}${current}Owner's request: ${opts.request}`,
  });

  let usageIn = 0;
  let usageOut = 0;
  try {
    const stream = client.beta.messages.stream({
      model: GEN_MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      messages,
      ...(FALLBACK_MODELS.has(GEN_MODEL)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    });
    const msg = await stream.finalMessage();
    usageIn = msg.usage.input_tokens;
    usageOut = msg.usage.output_tokens;
    if (msg.stop_reason === "refusal") throw new AiError("The AI declined this request. Try a different idea.");
    if (msg.stop_reason === "max_tokens") throw new AiError("The game got too big for one turn. Ask for a simpler version.");
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const out = parseReply(text);
    await logTurn(opts.userId, opts.plotId, "generate", GEN_MODEL, usageIn, usageOut, true);
    return out;
  } catch (err) {
    await logTurn(opts.userId, opts.plotId, "generate", GEN_MODEL, usageIn, usageOut, false, String(err));
    if (err instanceof AiError) throw err;
    if (err instanceof Anthropic.APIError) {
      console.error("Anthropic API error", err.status, err.message);
      throw new AiError("The AI service is unavailable right now. Your credit was refunded.");
    }
    throw err;
  }
}

/** Publish-time safety check on a small model. Returns null when allowed, or a reason. */
export async function moderateGame(userId: number, plotId: number, title: string, html: string): Promise<string | null> {
  if (FAKE) return null;
  try {
    const msg = await client.messages.create({
      model: MOD_MODEL,
      max_tokens: 1024,
      system:
        "You review small browser games before they are published on a public site that children may visit. " +
        "Block a game if its text, graphics or code contain sexual content, hate, harassment, graphic gore, self-harm, " +
        "real-person attacks, scams or phishing (fake login or payment forms), crypto mining, attempts to escape the iframe or reach the network, " +
        "or a copy of a well-known commercial game's name or characters. Cartoon violence in normal games is fine.",
      messages: [{ role: "user", content: `Title: ${title}\n\nGame file:\n${html}` }],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: { allowed: { type: "boolean" }, reason: { type: "string" } },
            required: ["allowed", "reason"],
            additionalProperties: false,
          },
        },
      },
    });
    await logTurn(userId, plotId, "moderate", MOD_MODEL, msg.usage.input_tokens, msg.usage.output_tokens, true);
    if (msg.stop_reason === "refusal") return "The safety check declined this game.";
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const verdict = JSON.parse(text) as { allowed: boolean; reason: string };
    return verdict.allowed ? null : verdict.reason || "The safety check blocked this game.";
  } catch (err) {
    await logTurn(userId, plotId, "moderate", MOD_MODEL, 0, 0, false, String(err));
    throw new AiError("The safety check is unavailable right now. Try publishing again in a minute.");
  }
}

async function logTurn(
  userId: number,
  plotId: number,
  kind: string,
  model: string,
  input: number,
  output: number,
  ok: boolean,
  error?: string,
) {
  await q(
    "insert into ai_turns (user_id, plot_id, kind, model, input_tokens, output_tokens, ok, error) values ($1,$2,$3,$4,$5,$6,$7,$8)",
    [userId, plotId, kind, model, input, output, ok, error ?? null],
  );
}
