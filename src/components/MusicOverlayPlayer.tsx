"use client";

import { useEffect, useRef, useState } from "react";
import { Music2 } from "lucide-react";

type CurrentSong = { id: number; videoId: string; videoTitle: string; requesterDisplayName: string; requesterUsername: string };
type PlayerLike = { loadVideoById: (id: string) => void; playVideo: () => void; destroy: () => void };
type YouTubeApi = {
  Player: new (elementId: string, options: Record<string, unknown>) => PlayerLike;
  PlayerState: { ENDED: number };
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export function MusicOverlayPlayer() {
  const [song, setSong] = useState<CurrentSong | null>(null);
  const [live, setLive] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const player = useRef<PlayerLike | null>(null);
  // A negative ID means the video ended and completion is being persisted.
  // Keep it until the server advances the queue so polling cannot replay it.
  const currentId = useRef<number | null>(null);

  useEffect(() => {
    if (window.YT?.Player) {
      setApiReady(true);
      return;
    }

    const previous = window.onYouTubeIframeAPIReady;
    let readyHandled = false;
    const handleReady = () => {
      if (readyHandled) return;
      readyHandled = true;
      previous?.();
      setApiReady(true);
    };

    // Install the callback before inserting/observing the script to avoid
    // missing the API-ready event when the script loads immediately.
    window.onYouTubeIframeAPIReady = handleReady;
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    } else if (window.YT?.Player) {
      handleReady();
    }

    return () => {
      if (window.onYouTubeIframeAPIReady === handleReady) {
        window.onYouTubeIframeAPIReady = previous;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch("/api/music/now-playing", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not read current song");
        const json = await response.json();
        if (!active) return;
        setLive(Boolean(json.live));
        setSong(json.current ?? null);
      } catch {
        if (active) { setLive(false); setSong(null); }
      } finally {
        inFlight = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!song) {
      if (player.current) {
        player.current.destroy();
        player.current = null;
      }
      currentId.current = null;
      return;
    }
    if (!apiReady || Math.abs(currentId.current ?? 0) === song.id || !window.YT?.Player) return;
    currentId.current = song.id;
    if (player.current) {
      player.current.loadVideoById(song.videoId);
      player.current.playVideo();
      return;
    }
    player.current = new window.YT.Player("tikley-youtube-player", {
      width: "100%",
      height: "100%",
      videoId: song.videoId,
      playerVars: { autoplay: 1, controls: 1, playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: (event: { target: PlayerLike }) => event.target.playVideo(),
        onStateChange: (event: { data: number }) => {
          const activeId = currentId.current;
          if (event.data !== window.YT?.PlayerState.ENDED || activeId === null || activeId < 0) return;

          // Mark this song as handled synchronously before the next poll.
          currentId.current = -activeId;
          void fetch("/api/music/complete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: activeId }),
          }).catch((error) => {
            console.error("Could not complete music request:", error);
          });
        },
      },
    }) as PlayerLike;
  }, [apiReady, song]);

  useEffect(() => () => { player.current?.destroy(); }, []);

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#05070c] text-white">
      {song && live ? (
        <div className="flex min-h-screen w-full flex-col items-center justify-center gap-4 p-4">
          <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
            <div className="aspect-video w-full"><div id="tikley-youtube-player" className="h-full w-full" /></div>
          </div>
          <div className="w-full max-w-5xl rounded-xl border border-white/10 bg-slate-950/90 px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-cyan-300"><Music2 className="h-4 w-4" /> Tikley LIVE Music</div>
            <div className="mt-1 truncate text-lg font-black">{song.videoTitle}</div>
            <div className="text-sm text-slate-300">Requested by {song.requesterDisplayName} · @{song.requesterUsername}</div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center text-slate-400">
          <Music2 className="h-12 w-12 text-cyan-400" />
          <div className="text-lg font-bold text-white">{live ? "Waiting for the next song" : "Music player is waiting for TikTok LIVE"}</div>
          <div className="text-sm">The first accepted request starts automatically; later songs follow the queue</div>
        </div>
      )}
    </main>
  );
}
