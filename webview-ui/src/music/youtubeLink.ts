/** Reading a pasted YouTube / YouTube Music link (fork feature). DOM-free, Node-tested. */

/** A playlist id from a YouTube / YouTube Music link (or a bare id), else a video id, else null. */
export function parseYoutubeLink(text: string): { list: string } | { video: string } | null {
  const raw = text.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const list = url.searchParams.get('list');
    if (list) return { list };
    const v =
      url.searchParams.get('v') ?? (url.hostname === 'youtu.be' ? url.pathname.slice(1) : '');
    return v ? { video: v } : null;
  } catch {
    if (/^(PL|OL|RD|LL|UU|FL)[\w-]+$/.test(raw)) return { list: raw };
    return /^[\w-]{11}$/.test(raw) ? { video: raw } : null;
  }
}
