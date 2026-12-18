import { useEffect, useRef, useState } from 'react';

import { Button } from '../components/ui/Button.js';
import { useYoutubeMusic } from './useYoutubeMusic.js';
import { youtubeMusic } from './youtubeMusic.js';

/**
 * The YouTube Music card above the music bar (fork feature): the visible
 * player (YouTube's terms require at least 200x200), Google sign-in, the
 * signed-in user's playlists and a box for a pasted link.
 */
export function YouTubePanel() {
  const yt = useYoutubeMusic();
  const slotRef = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState('');
  const [badLink, setBadLink] = useState(false);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    // The IFrame API replaces the element it is given: hand it a child, not React's node.
    const mount = document.createElement('div');
    slot.appendChild(mount);
    const detach = youtubeMusic.attach(mount);
    youtubeMusic.refresh();
    return () => {
      detach();
      slot.replaceChildren();
    };
  }, []);

  const playLink = () => {
    if (youtubeMusic.playLink(link)) {
      setLink('');
      setBadLink(false);
      setPicking(false);
    } else setBadLink(true);
  };

  // Once something plays, the card folds to the bare player (fork change): YouTube's terms
  // want it on screen and at least 200x200, so this is as small as it gets.
  const compact = (yt.playing || !!yt.title) && !picking;

  return (
    <div className={`pixel-panel p-8 flex flex-col gap-6 ${compact ? 'self-end w-fit' : ''}`}>
      {!compact && (
        <div className="flex items-center justify-between gap-6">
          <span className="text-xs text-text">YouTube Music</span>
          {yt.signedIn ? (
            <Button size="sm" variant="ghost" onClick={() => youtubeMusic.signOut()}>
              Sign out
            </Button>
          ) : yt.configured ? (
            <Button size="sm" variant="accent" onClick={() => youtubeMusic.signIn()}>
              Sign in to YouTube Music
            </Button>
          ) : (
            <span className="text-2xs text-text-muted">Sign-in isn't set up on this computer</span>
          )}
        </div>
      )}
      <div className="relative">
        <div
          ref={slotRef}
          className={`${compact ? 'w-[200px]' : 'w-full min-w-[200px]'} h-[200px] bg-bg-dark`}
        />
        {compact && (
          <Button size="sm" className="absolute top-2 right-2" onClick={() => setPicking(true)}>
            Change music
          </Button>
        )}
      </div>
      {!compact && (
        <>
          {yt.signedIn && yt.playlists.length > 0 && (
            <select
              value={yt.playlistId ?? ''}
              onChange={(e) => {
                if (e.target.value) {
                  youtubeMusic.playPlaylist(e.target.value);
                  setPicking(false);
                }
              }}
              className="w-full bg-bg-dark border-2 border-border px-6 py-2 text-sm text-text rounded-none"
            >
              <option value="">My playlists…</option>
              {yt.playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          <form
            className="flex items-center gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              playLink();
            }}
          >
            <input
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setBadLink(false);
              }}
              placeholder="Paste a playlist or video link"
              className={`flex-1 min-w-0 bg-bg-dark border-2 ${badLink ? 'border-danger' : 'border-border'} px-6 py-2 text-sm text-text rounded-none outline-none focus:border-accent`}
            />
            <Button size="sm" type="submit" disabled={!link.trim()}>
              Play
            </Button>
          </form>
          {(badLink || yt.error) && (
            <span className="text-2xs text-danger leading-tight break-words">
              {badLink ? 'Not a YouTube link' : yt.error}
            </span>
          )}
          {(yt.playing || !!yt.title) && (
            <Button
              size="sm"
              variant="ghost"
              className="self-end"
              onClick={() => setPicking(false)}
            >
              Done
            </Button>
          )}
        </>
      )}
    </div>
  );
}
