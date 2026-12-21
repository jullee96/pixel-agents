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

/** The real path of the file `requested` names, when the viewer may show it; else why not
 *  (an HTTP status and a reason). Symlinks are followed before anything is judged. */
export function viewableFile(requested: string, home: string = os.homedir()): ViewableFile {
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
  const name = path.basename(real);
  if (name.toLowerCase().startsWith('.env')) return { status: 403, error: 'That file is private.' };
  if (!VIEWABLE_EXTENSIONS.has(path.extname(name).toLowerCase())) {
    return { status: 403, error: 'Only Markdown and HTML files.' };
  }
  const stat = fs.statSync(real);
  if (!stat.isFile()) return { status: 403, error: 'Not a file.' };
  if (stat.size > VIEWABLE_MAX_BYTES) return { status: 413, error: 'Larger than 2 MB.' };
  return { path: real };
}
