import type { LucideIcon } from "lucide-react";

// One fixed color per feature, used everywhere that feature appears (Attendance is always
// emerald, Library is always cyan, etc.) so the app reads as one coherent system rather than
// four differently-themed sections.
const COLORS = {
  indigo: { bg: "bg-indigo-50", text: "text-indigo-600", active: "bg-indigo-600" },
  violet: { bg: "bg-violet-50", text: "text-violet-600", active: "bg-violet-600" },
  blue: { bg: "bg-blue-50", text: "text-blue-600", active: "bg-blue-600" },
  emerald: { bg: "bg-emerald-50", text: "text-emerald-600", active: "bg-emerald-600" },
  amber: { bg: "bg-amber-50", text: "text-amber-600", active: "bg-amber-600" },
  cyan: { bg: "bg-cyan-50", text: "text-cyan-600", active: "bg-cyan-600" },
  orange: { bg: "bg-orange-50", text: "text-orange-600", active: "bg-orange-600" },
  fuchsia: { bg: "bg-fuchsia-50", text: "text-fuchsia-600", active: "bg-fuchsia-600" },
  slate: { bg: "bg-slate-100", text: "text-slate-600", active: "bg-slate-600" },
  rose: { bg: "bg-rose-50", text: "text-rose-600", active: "bg-rose-600" },
  teal: { bg: "bg-teal-50", text: "text-teal-600", active: "bg-teal-600" },
  pink: { bg: "bg-pink-50", text: "text-pink-600", active: "bg-pink-600" },
  sky: { bg: "bg-sky-50", text: "text-sky-600", active: "bg-sky-600" },
  lime: { bg: "bg-lime-50", text: "text-lime-700", active: "bg-lime-600" },
  yellow: { bg: "bg-yellow-50", text: "text-yellow-700", active: "bg-yellow-500" },
} as const;

export type NavColor = keyof typeof COLORS;

export default function NavIcon({
  icon: Icon,
  color,
  active,
  size = "md",
}: {
  icon: LucideIcon;
  color: NavColor;
  active: boolean;
  size?: "sm" | "md";
}) {
  const c = COLORS[color];
  const box = size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const iconSize = size === "sm" ? 14 : 16;

  return (
    <span
      className={
        `flex ${box} shrink-0 items-center justify-center rounded-lg transition-all duration-200 ease-out ` +
        "group-hover:scale-110 " +
        (active ? `${c.active} text-white shadow-sm shadow-black/10` : `${c.bg} ${c.text}`)
      }
    >
      <Icon size={iconSize} strokeWidth={2.25} />
    </span>
  );
}
