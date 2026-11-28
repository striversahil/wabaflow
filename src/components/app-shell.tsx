"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Inbox,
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
import { APP_NAME } from "@/lib/brand";
import type { PublicSettings, UserRecord } from "@/lib/types";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/inbox", label: "Inbox", icon: Inbox, badge: true },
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
  unreadCount,
  onNavigate,
}: {
  user: UserRecord;
  mode: string;
  pathname: string;
  unreadCount: number;
  onNavigate?: () => void;
}) {
  const live = mode === "live";
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-8 pt-6">
        <Brand light />
      </div>
      <div className="px-3">
        <p className="mb-2 px-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Workspace</p>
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
                {item.badge && unreadCount > 0 ? (
                  <span
                    className={cn(
                      "ml-auto grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold",
                      active ? "bg-[#141412] text-[var(--brand)]" : "bg-[var(--brand)] text-[#141412]"
                    )}
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
                {item.href === "/campaigns" && active ? (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#141412]/50" />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto space-y-3 px-3 pb-4">
        <div className="rounded-[15px] border border-white/[0.08] bg-white/[0.035] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {live ? "Live connection" : "Test mode"}
            </span>
            <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-emerald-400" : "bg-[var(--brand)]")} />
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            {live
              ? "Connected to the official WhatsApp Cloud API."
              : "Sends are simulated. Add Meta credentials in Settings to go live."}
          </p>
          <Link
            href="/settings"
            onClick={onNavigate}
            className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--brand)] hover:text-[#e7ff91]"
          >
            {live ? "Connection details" : "Connect Meta"} <ArrowUpRight size={11} />
          </Link>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#2a2a24] text-[11px] font-semibold text-white ring-1 ring-white/10">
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
  unreadCount = 0,
  children,
}: {
  user: UserRecord;
  settings: PublicSettings;
  unreadCount?: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(unreadCount);
  const mode = settings.meta.mode;

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/api/inbox/counts");
        if (!response.ok) return;
        const data = (await response.json()) as { unread?: number };
        if (active && typeof data.unread === "number") setUnread(data.unread);
      } catch {
        // Keep the current badge until the next poll.
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    window.addEventListener("inbox:changed", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("inbox:changed", refresh);
    };
  }, []);

  return (
    <div className="min-h-screen">
      <aside className="sidebar-grid fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col bg-[#121210] lg:flex">
        <SidebarContent user={user} mode={mode} pathname={pathname} unreadCount={unread} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="sidebar-grid absolute inset-y-0 left-0 w-[280px] bg-[#121210] shadow-2xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white/10"
            >
              <X size={17} />
            </button>
            <SidebarContent
              user={user}
              mode={mode}
              pathname={pathname}
              unreadCount={unread}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-[var(--line)] bg-[var(--canvas)]/88 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--line)] bg-white text-slate-600"
          >
            <Menu size={17} />
          </button>
          <Brand />
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-1 text-[9px] font-semibold uppercase tracking-wide",
              mode === "live" ? "bg-emerald-100 text-emerald-700" : "bg-[var(--brand-soft)] text-[#596b13]"
            )}
          >
            {mode === "live" ? "Live" : "Test"}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">{children}</main>

        <footer className="mx-auto flex w-full max-w-[1320px] flex-col gap-1 px-4 pb-7 text-[10px] text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-7 lg:px-9">
          <p className="flex items-center gap-1.5">
            <ShieldCheck size={12} /> Official WhatsApp Cloud API · Meta Graph {settings.meta.graphVersion}
          </p>
          <p>{APP_NAME} v0.1 · Built for compliant bulk messaging</p>
        </footer>
      </div>
    </div>
  );
}
