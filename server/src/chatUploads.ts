/**
 * Files for agents, from the chat window (fork feature): pasted, dropped or picked there,
 * kept under ~/.pixel-agents/uploads/ (owner-only), and handed to the agent as a path in
 * the user's message: Claude Code reads files, images included, from a path.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { PIXEL_AGENTS_DIR } from './constants.js';

/** The largest file the chat window may send. */
export const CHAT_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

/** A file name safe to keep: no directories, odd characters folded, a time prefix so
 *  two uploads never collide and the folder reads in order. */
export function uploadFileName(name: string, now: Date = new Date()): string {
  const base = path.basename(name.replace(/\\/g, '/')) || 'file';
  const safe =
    base
      .replace(/[^\w.\-가-힣]+/g, '_')
      .replace(/^\.+/, '')
      .slice(-80) || 'file';
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${stamp}-${now.getMilliseconds()}-${safe}`;
}

/** The uploads folder. */
export function uploadsDir(): string {
  return path.join(os.homedir(), PIXEL_AGENTS_DIR, 'uploads');
}

/** An uploaded file by its saved name (no directories), or null when there is none. */
export function readUpload(name: string): { body: Buffer; type: string } | null {
  const base = path.basename(name);
  if (!base || base !== name) return null;
  try {
    const body = fs.readFileSync(path.join(uploadsDir(), base));
    // Images show inline; anything else (SVG included: it can carry script) downloads.
    const ext = path.extname(base).toLowerCase();
    const type = IMAGE_TYPES[ext] ?? 'application/octet-stream';
    return { body, type };
  } catch {
    return null;
  }
}

const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/** Keep an uploaded file; its absolute path. */
export function saveUpload(name: string, body: Buffer): string {
  const dir = uploadsDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, uploadFileName(name));
  fs.writeFileSync(file, body, { mode: 0o600 });
  return file;
}
