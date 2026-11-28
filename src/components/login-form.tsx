"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Mail } from "lucide-react";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not sign in.");
        setLoading(false);
        return;
      }
      window.location.href = "/";
    } catch {
      setError("Could not reach the server. Try again.");
      setLoading(false);
    }
  }

  return (
    <div className="app-card p-6 sm:p-7">
      <div className="mb-6">
        <h2 className="text-[22px] font-semibold tracking-[-0.03em] text-slate-900">Welcome back</h2>
        <p className="mt-1 text-[12.5px] text-slate-500">Sign in to manage templates and campaigns.</p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <div className="relative">
            <Mail size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="input pl-10"
              placeholder="you@company.com"
            />
          </div>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="label mb-0" htmlFor="password">Password</label>
            <span className="text-[10.5px] text-slate-400">7-day secure session</span>
          </div>
          <div className="relative">
            <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input px-10"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShow((value) => !value)}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-600"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] font-medium text-rose-700">
            {error}
          </div>
        ) : null}

        <button type="submit" disabled={loading} className="btn btn-primary w-full">
          {loading ? <Loader2 size={15} className="animate-spin" /> : null}
          {loading ? "Signing in..." : "Sign in"}
          {!loading ? <ArrowRight size={14} /> : null}
        </button>
      </form>

      <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">Demo workspace</p>
            <p className="mt-1 text-[11px] text-slate-500">admin@wabaflow.app · admin123</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEmail("admin@wabaflow.app");
              setPassword("admin123");
              setError("");
            }}
            className="btn btn-ghost btn-sm shrink-0"
          >
            Use demo
          </button>
        </div>
      </div>
    </div>
  );
}
