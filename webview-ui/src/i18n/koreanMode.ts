/**
 * 한국어 mode: swaps English UI text for Korean as it lands in the DOM.
 *
 * Translating at the DOM (not in the components) keeps every English string
 * the code compares against intact (e.g. `status.startsWith('Subtask:')`) and
 * keeps this fork's diff to a few files.
 *
 * ponytail: exact-match dictionary over rendered text (ko.ts); strings not in
 * it stay English. Move to per-component t() calls if this goes upstream.
 */

import { translateKo } from './ko.js';

const STORAGE_KEY = 'pixel-agents.language';
const ATTRS = ['title', 'placeholder', 'aria-label'];
/** Subtrees that hold the user's or an agent's own words, never UI text. */
const SKIP = '.xterm, [contenteditable], [data-no-translate]';
/** Fields whose content is the user's, though their placeholder and title are UI. */
const FIELDS = 'input, textarea';

/** On unless the viewer switched it off (this fork is for Korean users). */
export function isKoreanMode(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'en';
  } catch {
    return true;
  }
}

/** Saves the choice and reloads, so switching back to English needs no undo bookkeeping. */
export function setKoreanMode(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'ko' : 'en');
  } catch {
    return;
  }
  location.reload();
}

function translateAttr(el: Element, name: string): void {
  const value = el.getAttribute(name);
  const ko = value && translateKo(value);
  if (ko) el.setAttribute(name, ko);
}

function translateTree(node: Node): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP) || parent.closest(FIELDS)) return;
    const ko = translateKo(node.nodeValue ?? '');
    if (ko !== null) node.nodeValue = ko;
    return;
  }
  if (!(node instanceof Element) || node.closest(SKIP)) return;
  for (const name of ATTRS) translateAttr(node, name);
  if (!node.matches(FIELDS)) node.childNodes.forEach(translateTree);
}

export function startKoreanMode(root: HTMLElement = document.body): void {
  document.documentElement.lang = 'ko';
  translateTree(root);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(translateTree);
      else if (r.type === 'characterData') translateTree(r.target);
      else if (r.attributeName && r.target instanceof Element && !r.target.closest(SKIP)) {
        translateAttr(r.target, r.attributeName);
      }
    }
  }).observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}
