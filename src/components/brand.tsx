import { cn } from "./ui";

export function Brand({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-[11px] bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-[0_8px_18px_-10px_rgba(16,185,129,0.9)]">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5.5 5.5 9 18l3-8 3 8 3.5-12.5" stroke="#052e1b" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-emerald-300/50 blur-[2px]" />
      </div>
      {!compact ? (
        <div className="leading-none">
          <p className={cn("text-[16px] font-semibold tracking-[-0.02em]", light ? "text-white" : "text-slate-900")}>
            Waba<span className="text-emerald-500">Flow</span>
          </p>
          <p className={cn("mt-1 text-[9px] font-medium uppercase tracking-[0.14em]", light ? "text-slate-400" : "text-slate-400")}>
            WhatsApp campaigns
          </p>
        </div>
      ) : null}
    </div>
  );
}
