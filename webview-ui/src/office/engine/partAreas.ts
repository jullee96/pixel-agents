/**
 * A team's rooms (fork feature): which Area an agent sits in, read from its role and
 * teammate name, and the meeting room where agents that message each other meet. The
 * room names and rules come from the site profile (site.ts); without one, nobody is
 * seated by part and there are no meetings. DOM-free.
 */
import type { OrgState } from '../../org/orgStore.js';
import { orgState } from '../../org/orgStore.js';
import type { SiteProfile } from '../../site.js';
import { SITE } from '../../site.js';

export const MEETING_AREA = SITE.meetingArea ?? '';
export const LEAD_AREA = SITE.leadArea ?? '';
/** How long a meeting keeps its agents at the table after the last message. */
export const MEETING_MS = 30_000;

/** A profile's part rules, compiled. */
export function partRules(profile: SiteProfile): ReadonlyArray<readonly [RegExp, string]> {
  return (profile.parts ?? []).map((p) => [new RegExp(p.match, p.flags ?? 'i'), p.area] as const);
}

const PARTS = partRules(SITE);

/** The organization's parts (the setup wizard's) as rules: a role or name that says a
 *  part's name without "파트" (예약시스템 파트 -> 예약시스템) sits in that part's room. */
export function orgPartRules(org: OrgState['org']): ReadonlyArray<readonly [RegExp, string]> {
  return (org?.teams ?? []).flatMap((t) =>
    t.parts.flatMap((part) => {
      const key = part.replace(/\s*파트$/, '').trim();
      return key
        ? [[new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), part] as const]
        : [];
    }),
  );
}

/** The room an agent belongs in: its part's (by role or teammate name; the org's parts
 *  first, then the profile's rules), the lead's
 *  desk for a team lead, or undefined for anyone else (they take the spare desks). */
export function partAreaOf(
  c: { role?: string; agentName?: string; isTeamLead?: boolean },
  parts: ReadonlyArray<readonly [RegExp, string]> = [...orgPartRules(orgState()?.org), ...PARTS],
  leadArea: string = LEAD_AREA,
): string | undefined {
  const text = `${c.role ?? ''} ${c.agentName ?? ''}`;
  for (const [re, label] of parts) if (re.test(text)) return label;
  return c.isTeamLead && leadArea ? leadArea : undefined;
}
