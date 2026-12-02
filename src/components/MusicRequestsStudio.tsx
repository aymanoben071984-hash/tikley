"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Music2, Play, SkipForward, Trash2, Video } from "lucide-react";

type MusicRequest = {
  id: number;
  requesterUsername: string;
  requesterDisplayName: string;
  requestText: string;
  videoId: string;
  videoTitle: string;
  channelTitle: string;
  status: "pending" | "playing" | "played" | "skipped";
  createdAt: string;
};

type QueueResponse = {
  requests: MusicRequest[];
  youtubeConfigured: boolean;
  obsUrl: string;
};

export function MusicRequestsStudio() {
  const [data, setData] = useState<QueueResponse | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/music/requests", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Could not load music queue");
      setData(json as QueueResponse);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load music queue");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function action(actionName: string, id?: number) {
    setBusy(true);
    try {
      const response = await fetch("/api/music/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionName, id }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Action failed");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  async function copyOverlay() {
    if (!data?.obsUrl) return;
    await navigator.clipboard.writeText(data.obsUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const current = data?.requests.find((item) => item.status === "playing");
  // The API returns newest records first; show pending songs in actual FIFO order.
  const pending = (data?.requests.filter((item) => item.status === "pending") ?? [])
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id);
  const history = data?.requests.filter((item) => item.status === "played" || item.status === "skipped") ?? [];

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-brand-cyan/25 bg-gradient-to-br from-[#09212c] via-[#101c2a] to-[#20152c] p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-brand-cyan">
              <Music2 className="h-4 w-4" /> Tikley Music Requests
            </div>
            <h2 className="text-2xl font-black text-white sm:text-3xl">YouTube LIVE Music Player</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Viewers request a song in TikTok chat by typing <strong className="text-white">/song name</strong>.
              Requests are searched on YouTube and added to this live queue.
            </p>
          </div>
          <a href="/overlay/music" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-brand-cyan/40 bg-brand-cyan/10 px-3 py-2 text-sm font-bold text-brand-cyan">
            <ExternalLink className="h-4 w-4" /> Open OBS Player
          </a>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void copyOverlay()} className="inline-flex items-center gap-2 rounded-lg bg-brand-cyan px-3 py-2 text-xs font-black text-slate-950">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied OBS URL" : "Copy OBS Browser Source URL"}
          </button>
          <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300">YouTube embedded player · No audio extraction</span>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</div>}
      {data && !data.youtubeConfigured && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200">
          Add <code>YOUTUBE_API_KEY</code> to Vercel Production Environment Variables, then redeploy. Keep the key private.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4"><div className="text-xs text-muted-foreground">Now playing</div><div className="mt-1 truncate text-lg font-black">{current?.videoTitle ?? "Nothing playing"}</div><div className="mt-1 text-xs text-muted-foreground">{current ? `Requested by ${current.requesterDisplayName}` : "Start a request to send it to OBS"}</div></div>
        <div className="rounded-xl border border-border bg-card p-4"><div className="text-xs text-muted-foreground">Waiting requests</div><div className="mt-1 text-2xl font-black tabular-nums">{pending.length}</div><div className="text-xs text-muted-foreground">FIFO · first in, first out</div></div>
        <div className="rounded-xl border border-border bg-card p-4"><div className="text-xs text-muted-foreground">Played / skipped</div><div className="mt-1 text-2xl font-black tabular-nums">{history.length}</div><div className="text-xs text-muted-foreground">Recent history</div></div>
      </div>

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-black">Request queue</h3><button type="button" disabled={busy || pending.length === 0} onClick={() => void action("clear")} className="rounded-lg border border-border px-3 py-2 text-xs font-bold text-muted-foreground disabled:opacity-40">Clear waiting list</button></div>
        {pending.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No song requests yet. Ask viewers to type <strong>/song name</strong> in chat. The first accepted request starts automatically.</p> : (
          <div className="space-y-2">{pending.map((item, index) => (
            <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-secondary/20 p-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-cyan/10 text-sm font-black text-brand-cyan">{index + 1}</div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold">{item.videoTitle}</div><div className="mt-0.5 truncate text-xs text-muted-foreground">{item.requesterDisplayName} · @{item.requesterUsername} · {item.channelTitle}</div></div>
              <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.videoId)}`} target="_blank" rel="noreferrer" className="rounded-lg border border-border p-2 text-muted-foreground hover:text-foreground" aria-label="Open YouTube"><Video className="h-4 w-4" /></a>
              <button type="button" disabled={busy || Boolean(current)} onClick={() => void action("start", item.id)} className="inline-flex items-center gap-1 rounded-lg bg-brand-cyan px-3 py-2 text-xs font-black text-slate-950 disabled:opacity-40"><Play className="h-3.5 w-3.5" /> Play</button>
              <button type="button" disabled={busy} onClick={() => void action("delete", item.id)} className="rounded-lg border border-border p-2 text-muted-foreground hover:text-rose-400" aria-label="Remove request"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}</div>
        )}
      </section>

      {current && <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-4"><div className="min-w-0"><div className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Playing in OBS</div><div className="truncate text-sm font-bold">{current.videoTitle}</div><div className="text-xs text-muted-foreground">Requested by {current.requesterDisplayName}</div></div><button type="button" disabled={busy} onClick={() => void action("skip", current.id)} className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 px-3 py-2 text-xs font-bold text-emerald-300"><SkipForward className="h-4 w-4" /> Skip song</button></section>}

      <p className="text-xs leading-5 text-muted-foreground">Playback uses YouTube's official embedded player. Ads may appear, and some videos may block embedding or autoplay. In OBS, add a Browser Source for the copied URL and enable browser-source audio. Music rights and TikTok's LIVE music policies still apply.</p>
    </div>
  );
}
