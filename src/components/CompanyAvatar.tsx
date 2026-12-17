const PALETTES = [
  "bg-[#bae6fd] text-[#0b1220]",
  "bg-[#6ee7b7] text-[#06281e]",
  "bg-[#fde68a] text-[#1e1b4b]",
  "bg-[#ddd6fe] text-[#1e1b4b]",
  "bg-[#fecdd3] text-[#0b1220]",
  "bg-[#fef08a] text-[#0b1220]",
] as const;

export function CompanyAvatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((words[0]?.[0] || "J") + (words[1]?.[0] || words[0]?.[1] || "")).toUpperCase();
  const hash = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const tone = PALETTES[hash % PALETTES.length];
  const dims =
    size === "sm"
      ? "w-8 h-8 text-xs rounded-lg"
      : size === "lg"
      ? "w-14 h-14 text-lg rounded-2xl"
      : "w-11 h-11 text-sm rounded-xl";

  return (
    <span
      aria-hidden="true"
      className={`shrink-0 inline-flex items-center justify-center font-black border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220] tracking-tight select-none ${dims} ${tone}`}
    >
      {initials}
    </span>
  );
}
