import { useSyncExternalStore } from 'react';

import { youtubeMusic } from './youtubeMusic.js';

/** The YouTube Music source's state, for React (fork feature). */
export function useYoutubeMusic() {
  return useSyncExternalStore(youtubeMusic.subscribe, youtubeMusic.getState);
}
