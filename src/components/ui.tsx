import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-600">{eyebrow}</p>
        ) : null}
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-slate-900 sm:text-[30px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-slate-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "emerald",
  spark,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  tone?: "emerald" | "blue" | "amber" | "violet";
  spark?: number[];
}) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-600",
    blue: "bg-sky-50 text-sky-600",
    amber: "bg-amber-50 text-amber-600",
    violet: "bg-violet-50 text-violet-600",
  };
  return (
    <div className="app-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">{label}</p>
          <p className="mt-2 text-[27px] font-semibold tracking-[-0.035em] text-slate-900">{value}</p>
        </div>
        <div className={cn("grid h-9 w-9 place-items-center rounded-[11px]", tones[tone])}>
          <Icon size={17} strokeWidth={2.1} />
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        {hint ? <div className="text-[11.5px] leading-snug text-slate-400">{hint}</div> : <div />}
        {spark ? (
          <div className="stat-spark">
            {spark.map((height, index) => (
              <span key={index} style={{ height: Math.max(5, Math.min(30, height)) }} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="app-card flex flex-col items-center px-6 py-16 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
        <Icon size={22} strokeWidth={1.8} />
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-500">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = "emerald",
  className,
}: {
  value: number;
  tone?: "emerald" | "blue" | "amber" | "rose";
  className?: string;
}) {
  const tones = {
    emerald: "bg-emerald-500",
    blue: "bg-sky-500",
    amber: "bg-amber-500",
    rose: "bg-rose-500",
  };
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-100", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-500", tones[tone])}
        style={{ width: Math.max(0, Math.min(100, value)) + "%" }}
      />
    </div>
  );
}

export function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="text-[14px] font-semibold text-slate-900">{title}</h2>
        {description ? <p className="mt-0.5 text-[11.5px] text-slate-400">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
