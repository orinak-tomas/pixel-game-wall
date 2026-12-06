/** A game's logo, or a coloured tile with its first letter when it has none. */
export default function GameLogo({ src, title, color, size = 40 }: { src: string | null; title: string; color: string; size?: number }) {
  const style = { width: size, height: size, borderRadius: Math.round(size / 5), flex: "none" as const };
  if (src) return <img src={src} alt="" className="logo" style={style} />;
  return (
    <span className="logo" style={{ ...style, background: color, fontSize: size * 0.5 }} aria-hidden>
      {title.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
