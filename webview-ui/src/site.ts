/// <reference types="vite/client" />
/**
 * Fork: one office's own values (its team's rooms, who sits in them, its links), kept out
 * of the code. Read at build time from webview-ui/site/site.json when that file exists
 * (it is gitignored; site/site.example.json shows every field). Without it each feature
 * below is off and the office is the generic one. Change the file, then rebuild the
 * webview (npm run build:webview); the server needs no restart.
 */

/** Who owns a room tag: a Claude session (resumed by id when away) or a teammate that
 *  the team lead starts. */
export type SeatOwner =
  | { kind: 'session'; name: string; title: string; sessionId: string; directoryPath: string }
  | { kind: 'independent'; name: string; title: string; directoryPath: string }
  | { kind: 'teammate'; name: string; title: string };

export interface SiteProfile {
  /** A tap anywhere in this Area opens the library: on a desktop an explorer beside the
   *  documents, with `url` (e.g. a shelf of shared documents) as a link and `folders` as
   *  trees whose Markdown/HTML files open in the document dock; on a phone just `url`. */
  library?: { area: string; url: string; folders?: Array<{ name: string; path: string }> };
  /** The Area where agents that message each other meet at the table. */
  meetingArea?: string;
  /** The Area a team lead sits in. */
  leadArea?: string;
  /** The part room an agent sits in: `match` is a regular expression over its role and
   *  teammate name, case-insensitive unless `flags` says otherwise ("" = exact case). */
  parts?: Array<{ area: string; match: string; flags?: string }>;
  /** Room tags that open their owner's chat, or bring the owner in when away. */
  seats?: Record<string, SeatOwner>;
  /** The team lead (its nickname, and its room tag) asked to start a teammate seat's owner. */
  teamLead?: { name: string; area: string };
  /** What the team lead is told; {room}, {title} and {model} are filled in. */
  teammateRequest?: string;
}

const files = import.meta.glob<SiteProfile>('../site/site.json', {
  eager: true,
  import: 'default',
});

export const SITE: SiteProfile = Object.values(files)[0] ?? {};
