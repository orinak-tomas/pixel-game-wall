// Games are untrusted, AI-written code. They only ever run inside an iframe with
// sandbox="allow-scripts" (no allow-same-origin), so they get an opaque origin and
// cannot read this site's cookies or storage. A strict CSP also blocks all network access.

export const GAME_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "media-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

/** Adds a CSP meta tag as the first thing in <head>, so it also applies to srcdoc previews. */
export function withCspMeta(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${GAME_CSP}">`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}${meta}`);
  return `<!DOCTYPE html><html><head>${meta}</head><body>${html}</body></html>`;
}

/** Cheap static checks before publish, on top of the CSP. Returns a list of problems. */
export function staticProblems(html: string): string[] {
  const problems: string[] = [];
  const checks: [RegExp, string][] = [
    [/\bfetch\s*\(/, "uses fetch()"],
    [/XMLHttpRequest/, "uses XMLHttpRequest"],
    [/WebSocket/, "uses WebSocket"],
    [/\b(src|href)\s*=\s*["']https?:/i, "loads an outside resource"],
    [/window\.(top|parent)\b/, "tries to reach the page around the game"],
    [/document\.cookie/, "reads cookies"],
  ];
  for (const [re, msg] of checks) if (re.test(html)) problems.push(msg);
  if (html.length > 300_000) problems.push("is larger than 300 KB");
  return problems;
}
