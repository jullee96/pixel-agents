/**
 * Files the chat window may show (fork feature): an agent names a Markdown or HTML file by
 * its absolute path, and a click opens it in a viewer over the office. Only such a file,
 * inside the home folder, outside the folders that hold keys and settings.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/** The largest file the viewer shows. */
export const VIEWABLE_MAX_BYTES = 2 * 1024 * 1024;

const VIEWABLE_EXTENSIONS = new Set(['.md', '.markdown', '.html', '.htm']);

/** Home folders never shown (keys, cloud and tool settings, agents' own state). */
const SECRET_DIRS = new Set([
  '.ssh',
  '.aws',
  '.kube',
  '.gnupg',
  '.config',
  '.claude',
  '.codex',
  '.pixel-agents',
]);

/** Under ~/.pixel-agents, the folders of notes written for people. */
const PIXEL_AGENTS_OPEN = new Set(['handoffs', 'parts']);

export type ViewableFile = { path: string } | { status: number; error: string };

type Refused = { status: number; error: string };

/** The real path of `requested` when it is inside the home folder and outside the private
 *  ones; else why not. Symlinks are followed before anything is judged. */
function openPlace(requested: string, home: string): { real: string } | Refused {
  if (!path.isAbsolute(requested) || requested.includes('\0')) {
    return { status: 400, error: 'Not an absolute path.' };
  }
  let real: string;
  let realHome: string;
  try {
    real = fs.realpathSync(requested);
    realHome = fs.realpathSync(home);
  } catch {
    return { status: 404, error: 'No such file.' };
  }
  const rel = path.relative(realHome, real);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return { status: 403, error: 'Outside the home folder.' };
  }
  // Lower-cased: on a case-insensitive disk ~/.SSH is ~/.ssh.
  const [top, sub] = rel.toLowerCase().split(path.sep);
  if (SECRET_DIRS.has(top) && !(top === '.pixel-agents' && PIXEL_AGENTS_OPEN.has(sub))) {
    return { status: 403, error: 'That folder is private.' };
  }
  return { real };
}

const isPrivateName = (name: string) => name.toLowerCase().startsWith('.env');
const isViewableName = (name: string) =>
  !isPrivateName(name) && VIEWABLE_EXTENSIONS.has(path.extname(name).toLowerCase());

/** The real path of the file `requested` names, when the viewer may show it; else why not
 *  (an HTTP status and a reason). */
export function viewableFile(requested: string, home: string = os.homedir()): ViewableFile {
  const place = openPlace(requested, home);
  if ('error' in place) return place;
  const { real } = place;
  const name = path.basename(real);
  if (isPrivateName(name)) return { status: 403, error: 'That file is private.' };
  if (!isViewableName(name)) return { status: 403, error: 'Only Markdown and HTML files.' };
  const stat = fs.statSync(real);
  if (!stat.isFile()) return { status: 403, error: 'Not a file.' };
  if (stat.size > VIEWABLE_MAX_BYTES) return { status: 413, error: 'Larger than 2 MB.' };
  return { path: real };
}

/** Folders the library explorer never opens (tooling, not documents). */
const SKIP_DIRS = new Set(['node_modules', '__pycache__', 'venv']);
/** A folder lists at most this many folders and files each. */
export const DIR_MAX_ENTRIES = 500;

export type ViewableDir = { dirs: string[]; files: string[] } | Refused;

/** One level of a folder for the library explorer (fork feature): its sub-folders and the
 *  files the viewer would show, by name, sorted; hidden ones left out. Same places as
 *  viewableFile. */
export function viewableDir(requested: string, home: string = os.homedir()): ViewableDir {
  const place = openPlace(requested, home);
  if ('error' in place) return place;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(place.real, { withFileTypes: true });
  } catch {
    return { status: 403, error: 'Not a folder.' };
  }
  const dirs: string[] = [];
  const files: string[] = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    let isDir = e.isDirectory();
    let isFile = e.isFile();
    let realName = e.name;
    if (e.isSymbolicLink()) {
      // Judged where it leads, like any path the viewer opens.
      const target = openPlace(path.join(place.real, e.name), home);
      if ('error' in target) continue;
      const stat = fs.statSync(target.real);
      isDir = stat.isDirectory();
      isFile = stat.isFile();
      realName = path.basename(target.real);
    }
    if (isDir && !SKIP_DIRS.has(e.name)) dirs.push(e.name);
    else if (isFile && isViewableName(realName)) files.push(e.name);
  }
  const byName = (a: string, b: string) => a.localeCompare(b, 'ko', { numeric: true });
  return {
    dirs: dirs.sort(byName).slice(0, DIR_MAX_ENTRIES),
    files: files.sort(byName).slice(0, DIR_MAX_ENTRIES),
  };
}
