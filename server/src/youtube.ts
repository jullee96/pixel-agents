/**
 * YouTube Music for the office radio (fork feature): Google sign-in by the
 * OAuth code flow (the client secret never leaves the server) and the
 * signed-in user's playlists through the YouTube Data API (read only).
 *
 * Files under ~/.pixel-agents, both 0600: google-oauth-client.json (the
 * Google Cloud client, as downloaded) and youtube-token.json (the tokens).
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { YoutubePlaylist } from '../../core/src/messages.js';
import { PIXEL_AGENTS_DIR } from './constants.js';

const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const API = 'https://www.googleapis.com/youtube/v3';
const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PLAYLIST_ITEMS = 200;
/** Refresh a little before Google's expiry, so a token never dies mid-request. */
const EXPIRY_MARGIN_S = 60;

interface OAuthClient {
  client_id: string;
  client_secret: string;
  auth_uri: string;
  token_uri: string;
}
interface StoredToken {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
}
interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
}

const dir = () => path.join(os.homedir(), PIXEL_AGENTS_DIR);
const clientFile = () => path.join(dir(), 'google-oauth-client.json');
const tokenFile = () => path.join(dir(), 'youtube-token.json');

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function oauthClient(): OAuthClient | null {
  const raw = readJson<Record<string, OAuthClient>>(clientFile());
  return raw?.web ?? raw?.installed ?? null;
}

function writePrivate(file: string, value: unknown): void {
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}

function saveToken(t: TokenResponse): void {
  const prev = readJson<StoredToken>(tokenFile());
  writePrivate(tokenFile(), {
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? prev?.refresh_token,
    expires_at: Date.now() + (t.expires_in - EXPIRY_MARGIN_S) * 1000,
  });
}

async function postToken(c: OAuthClient, form: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(c.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, ...form }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status}): ${await res.text()}`);
  return (await res.json()) as TokenResponse;
}

/** Sign-ins in flight: state → where they started, so the callback can't be forged. */
const pending = new Map<string, { returnTo: string; redirectUri: string; at: number }>();

/** Google's consent URL for a new sign-in; null when no OAuth client is installed. */
export function youtubeLoginUrl(redirectUri: string, returnTo: string): string | null {
  const c = oauthClient();
  if (!c) return null;
  const now = Date.now();
  for (const [key, p] of pending) if (now - p.at > STATE_TTL_MS) pending.delete(key);
  const state = crypto.randomBytes(16).toString('hex');
  pending.set(state, { returnTo, redirectUri, at: now });
  const query = new URLSearchParams({
    client_id: c.client_id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${c.auth_uri}?${query.toString()}`;
}

/** Finishes a sign-in; returns where to send the browser back, or null for an unknown state. */
export async function youtubeCallback(code: string, state: string): Promise<string | null> {
  const p = pending.get(state);
  const c = oauthClient();
  if (!p || !c || !code) return null;
  pending.delete(state);
  saveToken(
    await postToken(c, { code, redirect_uri: p.redirectUri, grant_type: 'authorization_code' }),
  );
  return p.returnTo;
}

async function accessToken(): Promise<string | null> {
  const t = readJson<StoredToken>(tokenFile());
  const c = oauthClient();
  if (!t || !c) return null;
  if (Date.now() < t.expires_at) return t.access_token;
  if (!t.refresh_token) return null;
  saveToken(await postToken(c, { refresh_token: t.refresh_token, grant_type: 'refresh_token' }));
  return readJson<StoredToken>(tokenFile())?.access_token ?? null;
}

async function api<T>(pathAndQuery: string): Promise<T> {
  const token = await accessToken();
  if (!token) throw new Error('Not signed in to Google');
  const res = await fetch(`${API}/${pathAndQuery}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`YouTube API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

/** Sign-in state and, once signed in, the user's playlists (Liked videos first). */
export async function youtubeState(): Promise<{
  configured: boolean;
  signedIn: boolean;
  playlists: YoutubePlaylist[];
  error?: string;
}> {
  const configured = oauthClient() !== null;
  const signedIn = configured && readJson<StoredToken>(tokenFile()) !== null;
  if (!signedIn) return { configured, signedIn, playlists: [] };
  try {
    const channel = await api<{
      items?: Array<{ contentDetails?: { relatedPlaylists?: { likes?: string } } }>;
    }>('channels?part=contentDetails&mine=true');
    const mine = await api<{
      items?: Array<{
        id: string;
        snippet?: { title?: string };
        contentDetails?: { itemCount?: number };
      }>;
    }>('playlists?part=snippet,contentDetails&mine=true&maxResults=50');
    const playlists: YoutubePlaylist[] = (mine.items ?? []).map((p) => ({
      id: p.id,
      title: p.snippet?.title ?? p.id,
      count: p.contentDetails?.itemCount ?? 0,
    }));
    const likes = channel.items?.[0]?.contentDetails?.relatedPlaylists?.likes;
    if (likes) playlists.unshift({ id: likes, title: 'Liked videos', count: 0 });
    return { configured, signedIn, playlists };
  } catch (err) {
    return { configured, signedIn, playlists: [], error: (err as Error).message };
  }
}

/** The video ids of a playlist, in order, at most MAX_PLAYLIST_ITEMS. */
export async function youtubePlaylistVideoIds(playlistId: string): Promise<string[]> {
  const ids: string[] = [];
  let pageToken = '';
  while (ids.length < MAX_PLAYLIST_ITEMS) {
    const page = await api<{
      items?: Array<{ contentDetails?: { videoId?: string } }>;
      nextPageToken?: string;
    }>(
      `playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(playlistId)}` +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''),
    );
    for (const item of page.items ?? []) {
      if (item.contentDetails?.videoId) ids.push(item.contentDetails.videoId);
    }
    if (!page.nextPageToken) break;
    pageToken = page.nextPageToken;
  }
  return ids.slice(0, MAX_PLAYLIST_ITEMS);
}

export function youtubeSignOut(): void {
  try {
    fs.unlinkSync(tokenFile());
  } catch {
    // already signed out
  }
}
