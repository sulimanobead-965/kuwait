import sheet from "@/assets/icons3d.webp";

/** 3D clay icons and character portraits, one 9×5 sprite sheet (rows 0–2 icons, rows 3–4 portraits). */
const ICONS = [
  "build", "road", "bulldoze", "wallet", "more", "play", "pause", "coins", "people",
  "approval", "mission", "chat", "compass", "collect", "housing", "commerce", "utilities", "industry",
  "landmarks", "zone", "police", "fire", "school", "clinic", "power", "water", "park",
] as const;
export type Icon3dName = (typeof ICONS)[number];

function cell(i: number) {
  const c = i % 9;
  const r = Math.floor(i / 9);
  return { backgroundImage: `url(${sheet})`, backgroundSize: "900% 500%", backgroundPosition: `${(c / 8) * 100}% ${(r / 4) * 100}%` };
}

export function Icon3d({ name, size = 28, className = "" }: { name: Icon3dName; size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-no-repeat ${className}`}
      style={{ width: size, height: size, ...cell(ICONS.indexOf(name)) }}
    />
  );
}

/** Portraits: 0 governor (man), 1 governor (woman), 2 robot guide, 3–17 the city's NPCs. */
export const PORTRAITS = 18;

/** An avatar string is either an emoji or "p:<n>" for a 3D portrait. */
export function Avatar({ value, size = 32, className = "" }: { value: string; size?: number; className?: string }) {
  const m = /^p:(\d+)$/.exec(value);
  if (!m) return <span className={className} style={{ fontSize: size * 0.8, lineHeight: 1 }}>{value}</span>;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full bg-no-repeat ${className}`}
      style={{ width: size, height: size, boxShadow: "0 1px 3px rgba(0,0,0,.18)", ...cell(27 + Number(m[1])) }}
    />
  );
}
