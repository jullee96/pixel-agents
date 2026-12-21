/**
 * The organization from the setup wizard (fork feature): ~/.pixel-agents/org.json, and
 * org.md rendered from it, which every Claude agent reads through one import line the
 * first save appends to ~/.claude/CLAUDE.md (shared by every account's config dir).
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { Org, OrgLevel } from '../../core/src/messages.js';
import { nicknamesByRole } from './agentRoles.js';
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
type OrgLoaded = {
  type: 'orgLoaded';
  org?: Org;
  dismissed: boolean;
  seatNames?: Record<string, string>;
};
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
            const names = (list: unknown) =>
              (Array.isArray(list) ? list : [])
                .map((p) => clean(p, 40))
                .filter(Boolean)
                .slice(0, MAX_ITEMS);
            const parts = names(team.parts);
            // Fork: deleted parts, kept (with their memory) so they can come back.
            const archived = [...new Set(names(team.archived))].filter((p) => !parts.includes(p));
            return { name: clean(team.name, 40), parts, ...(archived.length ? { archived } : {}) };
          })
          .filter((t) => t.name)
          .slice(0, MAX_ITEMS)
      : [];
  return { company, level, teams };
}

/** Fork: a part's memory file, ~/.pixel-agents/parts/<team>/<part>.md (spaces as '-').
 *  Its part lead reads it when it starts and updates it before it stops. */
export function partMemoryFile(team: string, part: string): string {
  const safe = (name: string) => name.replace(/[\\/\s]+/g, '-').replace(/^\.+/, '_');
  return path.join(dir(), 'parts', safe(team), `${safe(part)}.md`);
}

/** As org.md shows a path: under ~ when it is. */
const shown = (file: string) => file.replace(os.homedir(), '~');

/** Creates each part's memory file (deleted parts' too) once; never overwrites one. */
export function ensurePartMemory(org: Org): void {
  for (const t of org.teams) {
    for (const part of [...t.parts, ...(t.archived ?? [])]) {
      const file = partMemoryFile(t.name, part);
      if (fs.existsSync(file)) continue;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        [
          `# ${part} 기억 (${t.name})`,
          '',
          '이 파트를 맡은 에이전트가 일을 시작할 때 읽고, 일을 마치기 전에 고쳐요. 맨 위 "지금 상태"는 40줄 안으로 두고, 지난 내용은 "지난 기록"으로 내려요.',
          '',
          '## 지금 상태',
          '',
          '- 목표:',
          '- 한 일:',
          '- 다음 할 일:',
          '- 결정 대기:',
          '- 갱신: (날짜, 작성자)',
          '',
          '## 지난 기록',
          '',
        ].join('\n'),
      );
    }
  }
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
    const memory = org.teams.flatMap((t) =>
      t.parts.map((p) => `  - \`${p}\`: \`${shown(partMemoryFile(t.name, p))}\``),
    );
    if (memory.length > 0) {
      lines.push(
        '- 파트별 기억 파일: 한 파트를 맡은 에이전트(파트장)는 일을 시작할 때 자기 파트 파일을 읽고, 일을 마치기 전에 맨 위 "지금 상태"를 고친다.',
        ...memory,
      );
    }
    const archived = org.teams.flatMap((t) =>
      (t.archived ?? []).map(
        (p) => `  - \`${t.name}\` \`${p}\`: \`${shown(partMemoryFile(t.name, p))}\``,
      ),
    );
    if (archived.length > 0) {
      lines.push('- 삭제한 파트(기억과 대화 기록은 남겨 둠, 되살릴 수 있음):', ...archived);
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
      ? { type: 'orgLoaded', org, dismissed: false, ...seatNames() }
      : { type: 'orgLoaded', dismissed: !!saved.dismissed, ...seatNames() };
  } catch {
    return { type: 'orgLoaded', dismissed: false, ...seatNames() };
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
  ensurePartMemory(org);
  fs.writeFileSync(path.join(dir(), 'org.md'), renderOrg(org));
  linkFromClaudeMd();
  return { type: 'orgLoaded', org, dismissed: false, ...seatNames() };
}

/** Fork: the names seats show while their agents are away (nicknamesByRole). */
function seatNames(): { seatNames?: Record<string, string> } {
  const names = nicknamesByRole();
  return Object.keys(names).length > 0 ? { seatNames: names } : {};
}

/** Fork, on server start: an organization saved by an older server gets today's org.md
 *  (its memory files listed) and its parts' memory files. */
export function refreshOrgFiles(): void {
  const { org } = orgMessage();
  if (!org) return;
  ensurePartMemory(org);
  fs.writeFileSync(path.join(dir(), 'org.md'), renderOrg(org));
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
