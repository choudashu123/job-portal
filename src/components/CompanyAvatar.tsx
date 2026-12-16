const PALETTES = [
  "bg-blue-50 text-blue-800 border-blue-200/80",
  "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  "bg-indigo-50 text-indigo-800 border-indigo-200/80",
  "bg-amber-50 text-amber-800 border-amber-200/80",
  "bg-teal-50 text-teal-800 border-teal-200/80",
  "bg-slate-100 text-slate-800 border-slate-200",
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
      className={`shrink-0 inline-flex items-center justify-center font-bold border tracking-tight select-none ${dims} ${tone}`}
    >
      {initials}
    </span>
  );
}
