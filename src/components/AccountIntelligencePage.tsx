"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

type Account = {
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  bio?: string;
  tiktokId?: string | number | null;
  followers?: number | null;
  following?: number | null;
  likes?: number | null;
  videoCount?: number | null;
  photoCount?: number | null;
  createdAt?: string | null;
  country?: string | null;
  city?: string | null;
  lastActiveAt?: string | null;
  lastUsernameChangeAt?: string | null;
  level?: number | null;
  videos?: Array<{ id?: string; coverUrl?: string; title?: string; url?: string; type?: string }>;
  source?: string;
  verified?: boolean;
};

const labels: Array<[keyof Account, string]> = [
  ["tiktokId", "TikTok ID"], ["createdAt", "Account created"], ["country", "Country"],
  ["city", "City"], ["lastActiveAt", "Last active"], ["lastUsernameChangeAt", "Last username change"],
  ["level", "TikTok LIVE level"], ["videoCount", "Videos"], ["photoCount", "Photo posts"],
];

function display(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not publicly available";
  if (typeof value === "number") return value.toLocaleString();
  return String(value);
}
function formatDate(value: unknown) {
  if (!value || typeof value !== "string") return display(value);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
function count(value: number | null | undefined) {
  return typeof value === "number" ? value.toLocaleString() : "—";
}

export default function AccountIntelligencePage() {
  const [username, setUsername] = useState("");
  const [mode, setMode] = useState<"public" | "connected">("public");
  const [account, setAccount] = useState<Account | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "ready">("idle");
  const [message, setMessage] = useState("");
  const [searched, setSearched] = useState("");

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = username.trim().replace(/^@/, "");
    if (!/^[a-zA-Z0-9._]{2,24}$/.test(clean)) {
      setStatus("error"); setMessage("Enter a valid TikTok username (2–24 characters)."); return;
    }
    setStatus("loading"); setMessage(""); setAccount(null); setSearched(clean);
    try {
      const response = await fetch("/api/tiktok-intelligence/search", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: clean, mode }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The account could not be analyzed.");
      setAccount(result.account as Account); setStatus("ready");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Unexpected error. Please try again.");
    }
  }

  return (
    <main className="min-h-screen bg-[#070b14] px-4 py-7 text-white sm:px-7">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="text-sm text-cyan-300 transition hover:text-cyan-200">← Back to Tikley Dashboard</Link>
          <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-200">TIKLEY INTELLIGENCE</span>
        </div>

        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#102b3b] via-[#101827] to-[#17132d] p-6 shadow-2xl sm:p-9">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
          <div className="relative max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[.28em] text-cyan-300">TikTok Account Intelligence</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">Understand the account.<br /><span className="text-cyan-300">See the public footprint.</span></h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300">Analyze public profile details, audience metrics, media and changes tracked by Tikley. Connect an account with its owner’s permission for authorized data.</p>
          </div>
          <form onSubmit={analyze} className="relative mt-7 max-w-3xl rounded-2xl border border-white/10 bg-black/25 p-3 backdrop-blur">
            <label htmlFor="tiktok-username" className="mb-2 block text-xs font-semibold text-slate-300">TikTok username</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center rounded-xl border border-white/10 bg-slate-950/80 px-3">
                <span className="text-slate-500">@</span>
                <input id="tiktok-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" autoComplete="off" className="min-w-0 flex-1 bg-transparent px-2 py-3 text-sm outline-none placeholder:text-slate-600" />
              </div>
              <button disabled={status === "loading"} className="rounded-xl bg-cyan-400 px-6 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-60">{status === "loading" ? "Analyzing…" : "Analyze account"}</button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setMode("public")} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${mode === "public" ? "bg-cyan-300 text-slate-950" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>Public account lookup</button>
              <button type="button" onClick={() => setMode("connected")} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${mode === "connected" ? "bg-cyan-300 text-slate-950" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>Owner-authorized account</button>
            </div>
          </form>
        </section>

        {status === "error" && <div role="alert" className="rounded-2xl border border-rose-400/25 bg-rose-400/10 p-4 text-sm text-rose-200">{message}</div>}
        {status === "loading" && <div className="rounded-2xl border border-white/10 bg-white/[.03] p-8 text-center text-sm text-slate-300">Looking up @{searched}…</div>}

        {account && (
          <>
            <section className="grid gap-4 rounded-2xl border border-white/10 bg-white/[.03] p-5 sm:grid-cols-[auto_1fr] sm:items-center">
              {account.avatarUrl ? <img src={account.avatarUrl} alt="" className="h-20 w-20 rounded-2xl border border-white/10 object-cover" /> : <div className="grid h-20 w-20 place-items-center rounded-2xl bg-slate-800 text-3xl">♪</div>}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-black">{account.displayName || account.username || searched}</h2>{account.verified && <span className="rounded-full bg-sky-400/15 px-2 py-1 text-xs text-sky-300">Verified</span>}</div>
                <p className="mt-1 text-sm text-cyan-200">@{account.username || searched}</p>
                {account.bio && <p className="mt-2 max-w-3xl text-sm text-slate-300">{account.bio}</p>}
                <p className="mt-2 text-[11px] text-slate-500">Source: {account.source || "Configured data provider"} · Values may depend on source permissions.</p>
              </div>
            </section>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {([["Followers", account.followers], ["Following", account.following], ["Likes", account.likes], ["Videos", account.videoCount]] as Array<[string, number | null | undefined]>).map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-white/10 bg-white/[.03] p-5"><p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-2xl font-black tabular-nums">{count(value)}</p></div>
              ))}
            </section>
            <section className="rounded-2xl border border-white/10 bg-white/[.03] p-5">
              <h3 className="text-lg font-bold">Account intelligence</h3>
              <p className="mt-1 text-xs text-slate-500">Unavailable fields stay explicitly marked; Tikley does not infer private activity or precise location.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {labels.map(([key, label]) => <div key={String(key)} className="rounded-xl bg-black/20 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-semibold">{key === "createdAt" || key === "lastActiveAt" || key === "lastUsernameChangeAt" ? formatDate(account[key]) : display(account[key])}</p></div>)}
              </div>
            </section>
            <section className="rounded-2xl border border-white/10 bg-white/[.03] p-5">
              <h3 className="text-lg font-bold">Public photos & videos</h3>
              {account.videos?.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{account.videos.map((item, index) => <a key={item.id || index} href={item.url || "#"} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-xl border border-white/10 bg-black/20"><div className="aspect-[3/4] bg-slate-900">{item.coverUrl && <img src={item.coverUrl} alt={item.title || "TikTok media"} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />}</div><p className="truncate p-2 text-xs text-slate-300">{item.title || item.type || "Open media"}</p></a>)}</div> : <p className="mt-3 rounded-xl bg-black/20 p-5 text-sm text-slate-400">No public media was returned by the connected data source.</p>}
            </section>
          </>
        )}

        {status === "idle" && (
          <section className="grid gap-4 md:grid-cols-3">
            {[["Profile & identity", "Username, display name, avatar, bio and platform ID."], ["Audience & media", "Followers, following, likes, public videos and photo posts."], ["Account timeline", "Creation date and last active or username-change dates only when the source provides them. Tikley can track future changes after the first lookup."]].map(([title, body]) => <div key={title} className="rounded-2xl border border-white/10 bg-white/[.03] p-5"><h3 className="font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{body}</p></div>)}
          </section>
        )}
        <footer className="border-t border-white/10 pt-4 text-xs leading-5 text-slate-500">Tikley only displays data returned by configured, authorized sources. TikTok does not expose every requested field through its public APIs; exact account creation date, last-online status, city and LIVE level may be unavailable. No private account data is accessed.</footer>
      </div>
    </main>
  );
}
