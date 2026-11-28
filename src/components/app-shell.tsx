"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Send,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Brand } from "./brand";
import { cn } from "./ui";
import type { PublicSettings, UserRecord } from "@/lib/types";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/campaigns", label: "Campaigns", icon: Send },
  { href: "/audience", label: "Audience", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  if (href === "/") return pathname === "/";
  return exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

function SidebarContent({
  user,
  mode,
  pathname,
  onNavigate,
}: {
  user: UserRecord;
  mode: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  const live = mode === "live";
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-7 pt-6">
        <Brand light />
      </div>
      <div className="px-3">
        <p className="mb-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.15em] text-slate-500">Workspace</p>
        <nav className="space-y-0.5">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn("nav-link", active && "nav-link-active")}
              >
                <item.icon size={16} strokeWidth={active ? 2.2 : 1.8} />
                <span>{item.label}</span>
                {item.href === "/campaigns" && active ? (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-400" />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto space-y-3 px-3 pb-4">
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.035] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              {live ? "Live connection" : "Test mode"}
            </span>
            <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-emerald-400" : "bg-amber-400")} />
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-400">
            {live
              ? "Connected to the official WhatsApp Cloud API."
              : "Sends are simulated. Add Meta credentials in Settings to go live."}
          </p>
          <Link href="/settings" onClick={onNavigate} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300">
            {live ? "Connection details" : "Connect Meta"} <ArrowUpRight size={11} />
          </Link>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-[11px] font-semibold text-white ring-1 ring-white/10">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium text-slate-200">{user.name}</p>
            <p className="truncate text-[10px] text-slate-500">{user.email}</p>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.href = "/login";
            }}
            className="grid h-7 w-7 place-items-center rounded-md text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  settings,
  children,
}: {
  user: UserRecord;
  settings: PublicSettings;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mode = settings.meta.mode;

  return (
    <div className="min-h-screen">
      <aside className="sidebar-grid fixed inset-y-0 left-0 z-30 hidden w-[244px] flex-col bg-[#0B1220] lg:flex">
        <SidebarContent user={user} mode={mode} pathname={pathname} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="sidebar-grid absolute inset-y-0 left-0 w-[270px] bg-[#0B1220] shadow-2xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10"
            >
              <X size={17} />
            </button>
            <SidebarContent user={user} mode={mode} pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[244px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200/70 bg-[#f5f6f8]/85 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600"
          >
            <Menu size={17} />
          </button>
          <Brand />
          <span className={cn("ml-auto rounded-full px-2 py-1 text-[9.5px] font-semibold uppercase tracking-wide", mode === "live" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700")}>
            {mode === "live" ? "Live" : "Test"}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">{children}</main>

        <footer className="mx-auto flex w-full max-w-[1280px] flex-col gap-1 px-4 pb-7 text-[10.5px] text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-7 lg:px-9">
          <p className="flex items-center gap-1.5">
            <ShieldCheck size={12} /> Official WhatsApp Cloud API · Meta Graph {settings.meta.graphVersion}
          </p>
          <p>WabaFlow v0.1 · Built for compliant bulk messaging</p>
        </footer>
      </div>
    </div>
  );
}
