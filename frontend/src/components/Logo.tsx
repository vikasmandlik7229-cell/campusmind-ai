import Image from "next/image";

export default function Logo({ withTagline = false }: { withTagline?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Image src="/logo.png" alt="CampusMind AI" width={36} height={36} className="rounded-xl" priority />
      <div>
        <p className="text-lg font-bold leading-tight text-slate-900">CampusMind</p>
        {withTagline && <p className="text-xs leading-tight text-slate-400">Your College. Smarter.</p>}
      </div>
    </div>
  );
}
