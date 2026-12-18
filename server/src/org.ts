/**
 * The organization from the setup wizard (fork feature): ~/.pixel-agents/org.json, and
 * org.md rendered from it, which every Claude agent reads through one import line the
 * first save appends to ~/.claude/CLAUDE.md (shared by every account's config dir).
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { Org, OrgLevel } from '../../core/src/messages.js';
import { PIXEL_AGENTS_DIR } from './constants.js';
import { writeJsonAtomic } from './jsonFileWatcher.js';

const LEVELS: Record<OrgLevel, string> = {
  division: '부문장',
  team: '팀장',
  part: '파트장',
  member: '팀원',
};
const MAX_ITEMS = 20;

/** The orgLoaded message (a type literal: the store's send takes plain records). */
type OrgLoaded = { type: 'orgLoaded'; org?: Org; dismissed: boolean };
const IMPORT_LINE = `@~/${PIXEL_AGENTS_DIR}/org.md`;

// Functions, not constants: tests mock os.homedir after this module loads.
const dir = () => path.join(os.homedir(), PIXEL_AGENTS_DIR);
const userClaudeMd = () => path.join(os.homedir(), '.claude', 'CLAUDE.md');

/** One name: a single line, no backticks (org.md puts each in a code span, where an
 *  `@path` is not an import), at most `max` characters. */
function clean(value: unknown, max: number): string {
  return typeof value === 'string'
    ? value
        .replace(/[`\s]+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
}

/** The organization as the client sent it, made safe to store and render; null when
 *  it has no company or level. */
export function sanitizeOrg(raw: unknown): Org | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const company = clean(o.company, 60);
  const level = o.level as OrgLevel;
  if (!company || !(level in LEVELS)) return null;
  const teams =
    level === 'division' || level === 'team'
      ? (Array.isArray(o.teams) ? o.teams : [])
          .map((t) => {
            const team = (t ?? {}) as Record<string, unknown>;
            const parts = (Array.isArray(team.parts) ? team.parts : [])
              .map((p) => clean(p, 40))
              .filter(Boolean)
              .slice(0, MAX_ITEMS);
            return { name: clean(team.name, 40), parts };
          })
          .filter((t) => t.name)
          .slice(0, MAX_ITEMS)
      : [];
  return { company, level, teams };
}

/** org.md: what the agents read. */
export function renderOrg(org: Org): string {
  const lines = [
    '# 조직 (Pixel Agents 조직 설정에서 저장)',
    '',
    `- 회사: \`${org.company}\``,
    `- 이 PC 사용자의 직급: ${LEVELS[org.level]}`,
  ];
  if (org.teams.length > 0) {
    lines.push('- 하위 팀과 파트:');
    for (const t of org.teams) {
      const parts = t.parts.map((p) => `\`${p}\``).join(', ');
      lines.push(`  - \`${t.name}\`${parts ? `: ${parts}` : ''}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function orgMessage(): OrgLoaded {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(dir(), 'org.json'), 'utf-8')) as {
      org?: unknown;
      dismissed?: boolean;
    };
    const org = sanitizeOrg(saved.org);
    return org
      ? { type: 'orgLoaded', org, dismissed: false }
      : { type: 'orgLoaded', dismissed: !!saved.dismissed };
  } catch {
    return { type: 'orgLoaded', dismissed: false };
  }
}

/** Saves the organization (or, with none, that the wizard was put off) and returns what
 *  to broadcast. A saved organization also writes org.md and links it from the user's
 *  CLAUDE.md, once. */
export function saveOrg(raw: unknown): OrgLoaded {
  const org = raw === undefined ? null : sanitizeOrg(raw);
  if (raw !== undefined && !org) return orgMessage();
  writeJsonAtomic(path.join(dir(), 'org.json'), org ? { org } : { dismissed: true });
  if (!org) return { type: 'orgLoaded', dismissed: true };
  fs.writeFileSync(path.join(dir(), 'org.md'), renderOrg(org));
  linkFromClaudeMd();
  return { type: 'orgLoaded', org, dismissed: false };
}

/** Appends the import line to ~/.claude/CLAUDE.md unless it is there. Appended, not
 *  rewritten: the file is the user's own, and a rename would replace an account's link to it. */
function linkFromClaudeMd(): void {
  const file = userClaudeMd();
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf-8');
  } catch {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  if (text.split('\n').some((l) => l.trim() === IMPORT_LINE)) return;
  const sep = text === '' || text.endsWith('\n') ? '' : '\n';
  fs.appendFileSync(file, `${sep}\n${IMPORT_LINE}\n`);
}
