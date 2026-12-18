/**
 * The office radio's YouTube Music source (fork feature): a YouTube IFrame
 * player driven by the music bar, playlists from the host's Google sign-in
 * (youtube.ts on the server) or from a pasted link. The player stays on
 * screen while in use: YouTube's API terms do not allow hiding it.
 */

import type { ServerMessage, YoutubePlaylist } from '../../../core/src/messages.js';
import { transport } from '../transport/index.js';
import { officeRadio } from './musicEngine.js';
import { parseYoutubeLink } from './youtubeLink.js';

const STORAGE_KEY = 'pixel-agents.youtubeMusic';
const IFRAME_API_URL = 'https://www.youtube.com/iframe_api';
const PROGRESS_POLL_MS = 1000;
/** Player errors for a video that can't play here (removed, private, embedding off). */
const UNPLAYABLE_ERRORS = new Set([100, 101, 150]);
/** YT.PlayerState.PLAYING */
const YT_PLAYING = 1;

export interface YoutubeMusicState {
  /** The music bar plays YouTube instead of the 8-bit radio. */
  enabled: boolean;
  /** The host has a Google OAuth client installed. */
  configured: boolean;
  signedIn: boolean;
  playlists: YoutubePlaylist[];
  playlistId: string | null;
  playing: boolean;
  title: string;
  author: string;
  /** 0-1 through the current video. */
  progress: number;
  error: string | null;
}

interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  nextVideo(): void;
  setVolume(volume: number): void;
  loadPlaylist(playlist: string[] | { list: string; listType: 'playlist' }): void;
  getPlayerState(): number;
  getVideoData(): { title?: string; author?: string };
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}
interface YtApi {
  Player: new (
    el: HTMLElement,
    opts: {
      events: {
        onReady: () => void;
        onStateChange: (e: { data: number }) => void;
        onError: (e: { data: number }) => void;
      };
    },
  ) => YtPlayer;
}
type YtWindow = Window & { YT?: YtApi; onYouTubeIframeAPIReady?: () => void };

class YoutubeMusic {
  private state: YoutubeMusicState = {
    enabled: loadEnabled(),
    configured: false,
    signedIn: false,
    playlists: [],
    playlistId: null,
    playing: false,
    title: '',
    author: '',
    progress: 0,
    error: null,
  };
  private listeners = new Set<() => void>();
  private player: YtPlayer | null = null;
  private ready = false;
  /** Something was asked to play: before that, the empty player's own errors mean nothing. */
  private loadedOnce = false;
  private queued: Parameters<YtPlayer['loadPlaylist']>[0] | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;

  constructor() {
    transport.onMessage((msg: ServerMessage) => {
      if (msg.type === 'youtubeState') {
        this.set({
          configured: msg.configured,
          signedIn: msg.signedIn,
          playlists: msg.playlists,
          error: msg.error ?? null,
        });
      } else if (msg.type === 'youtubePlaylistItems' && msg.playlistId === this.state.playlistId) {
        if (msg.error || msg.videoIds.length === 0)
          this.set({ error: msg.error ?? 'Empty playlist' });
        else this.load(msg.videoIds);
      }
    });
    officeRadio.subscribe(() =>
      this.player?.setVolume(Math.round(officeRadio.getState().volume * 100)),
    );
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = (): YoutubeMusicState => this.state;

  private set(patch: Partial<YoutubeMusicState>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  setEnabled(enabled: boolean): void {
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // per-viewer convenience only
    }
    if (enabled && officeRadio.getState().playing) void officeRadio.toggle();
    if (!enabled) this.player?.pauseVideo();
    this.set({ enabled });
    if (enabled) this.refresh();
  }

  refresh(): void {
    transport.send({ type: 'requestYoutube' });
  }

  /** Off to Google's consent page; it comes back to the office signed in. */
  signIn(): void {
    const token = new URLSearchParams(location.search).get('token') ?? '';
    location.href = `/api/youtube/login?token=${encodeURIComponent(token)}`;
  }

  signOut(): void {
    transport.send({ type: 'youtubeSignOut' });
  }

  playPlaylist(playlistId: string): void {
    this.set({ playlistId, error: null });
    transport.send({ type: 'requestYoutubePlaylist', playlistId });
  }

  /** Plays a pasted link; false when it names neither a playlist nor a video. */
  playLink(text: string): boolean {
    const parsed = parseYoutubeLink(text);
    if (!parsed) return false;
    this.set({ playlistId: null, error: null });
    this.load('list' in parsed ? { list: parsed.list, listType: 'playlist' } : [parsed.video]);
    return true;
  }

  toggle(): void {
    if (!this.player || !this.ready) return;
    if (this.state.playing) this.player.pauseVideo();
    else this.player.playVideo();
  }

  next(): void {
    this.player?.nextVideo();
  }

  /** Puts the player into `el` (the panel's slot); returns the undo. */
  attach(el: HTMLElement): () => void {
    let cancelled = false;
    void loadIframeApi().then((YT) => {
      if (cancelled) return;
      // Our own iframe rather than one the API builds: the office page sends no
      // referrer (its URL carries ?token=) and YouTube refuses embeds without
      // one (error 153). This frame sends the origin only, so the token stays home.
      const frame = document.createElement('iframe');
      frame.src =
        'https://www.youtube.com/embed/?enablejsapi=1&playsinline=1&rel=0&origin=' +
        encodeURIComponent(location.origin);
      frame.allow = 'autoplay; encrypted-media; picture-in-picture';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.title = 'YouTube Music';
      frame.style.cssText = 'width:100%;height:100%;border:0';
      el.replaceWith(frame);
      this.player = new YT.Player(frame, {
        events: {
          onReady: () => {
            this.ready = true;
            this.player?.setVolume(Math.round(officeRadio.getState().volume * 100));
            if (this.queued) this.load(this.queued);
          },
          onStateChange: (e) => this.onState(e.data),
          onError: (e) => {
            if (!this.loadedOnce) return;
            if (!UNPLAYABLE_ERRORS.has(e.data)) {
              this.set({ error: `YouTube player error ${e.data}` });
              return;
            }
            this.set({ error: "Skipped a video that can't play here" });
            this.player?.nextVideo();
          },
        },
      });
    });
    return () => {
      cancelled = true;
      this.stopPoll();
      this.player?.destroy();
      this.player = null;
      this.ready = false;
      this.set({ playing: false });
    };
  }

  private load(playlist: NonNullable<YoutubeMusic['queued']>): void {
    if (!this.player || !this.ready) {
      this.queued = playlist;
      return;
    }
    this.queued = null;
    this.loadedOnce = true;
    if (officeRadio.getState().playing) void officeRadio.toggle();
    this.player.loadPlaylist(playlist);
    // A load can land cued rather than playing; the click that asked is the user gesture.
    this.player.playVideo();
  }

  private onState(code: number): void {
    const playing = code === YT_PLAYING;
    const data = this.player?.getVideoData() ?? {};
    this.set({ playing, title: data.title ?? '', author: data.author ?? '' });
    // A video playing settles whatever went wrong before it (e.g. the empty player's first load).
    if (playing && this.state.error) this.set({ error: null });
    if (playing) {
      if (officeRadio.getState().playing) void officeRadio.toggle();
      this.startPoll();
    } else this.stopPoll();
  }

  private startPoll(): void {
    if (this.poll) return;
    this.poll = setInterval(() => {
      const p = this.player;
      if (!p) return;
      const duration = p.getDuration();
      this.set({ progress: duration > 0 ? p.getCurrentTime() / duration : 0 });
    }, PROGRESS_POLL_MS);
  }

  private stopPoll(): void {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }
}

function loadEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let apiPromise: Promise<YtApi> | null = null;
function loadIframeApi(): Promise<YtApi> {
  const w = window as YtWindow;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  apiPromise ??= new Promise<YtApi>((resolve) => {
    w.onYouTubeIframeAPIReady = () => resolve(w.YT!);
    const script = document.createElement('script');
    script.src = IFRAME_API_URL;
    document.head.appendChild(script);
  });
  return apiPromise;
}

export const youtubeMusic = new YoutubeMusic();
