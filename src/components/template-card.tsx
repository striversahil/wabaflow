import Link from "next/link";
import { ArrowUpRight, ImageIcon, Type, FileText, ListChecks, Clock3 } from "lucide-react";
import { CategoryBadge, StatusBadge } from "./status";
import { relativeTime } from "@/lib/format";
import type { TemplateRecord } from "@/lib/types";

function headerLabel(template: TemplateRecord): { label: string; icon: typeof Type } {
  if (template.header_type === "IMAGE") return { label: "Image header", icon: ImageIcon };
  if (template.header_type === "VIDEO") return { label: "Video header", icon: ImageIcon };
  if (template.header_type === "DOCUMENT") return { label: "Document header", icon: FileText };
  if (template.header_type === "TEXT") return { label: "Text header", icon: Type };
  return { label: "No header", icon: Type };
}

export function TemplateCard({ template }: { template: TemplateRecord }) {
  const header = headerLabel(template);
  const HeaderIcon = header.icon;
  const preview = template.body_text.replace(/\n+/g, " ").slice(0, 145);
  const variableCount = (template.body_text.match(/{{\s*[a-zA-Z0-9_]+\s*}}/g) || []).length;

  return (
    <Link
      href={"/templates/" + template.id}
      className="app-card group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_16px_36px_-26px_rgba(15,23,42,0.35)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <CategoryBadge category={template.category} />
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            <HeaderIcon size={10} /> {header.label}
          </span>
        </div>
        <StatusBadge status={template.status} />
      </div>
      <div className="flex-1 px-4 pb-3 pt-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-[13.5px] font-semibold text-slate-900">{template.name}</h3>
          <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-slate-300 transition group-hover:text-emerald-500" />
        </div>
        <p className="mt-2 line-clamp-3 min-h-[54px] text-[11.5px] leading-[1.55] text-slate-500">{preview}</p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500">
            {template.language}
          </span>
          {variableCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500">
              {variableCount} variable{variableCount === 1 ? "" : "s"}
            </span>
          ) : null}
          {template.buttons.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500">
              <ListChecks size={9} /> {template.buttons.length}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
          <Clock3 size={10} /> Updated {relativeTime(template.updated_at)}
        </span>
        {template.status === "APPROVED" ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Ready to send
          </span>
        ) : template.status === "REJECTED" ? (
          <span className="text-[10px] font-medium text-rose-500">Needs edits</span>
        ) : template.status === "PENDING" ? (
          <span className="text-[10px] font-medium text-amber-600">Meta reviewing</span>
        ) : (
          <span className="text-[10px] font-medium text-slate-400">Draft</span>
        )}
      </div>
    </Link>
  );
}
