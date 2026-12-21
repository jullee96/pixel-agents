import { expect, it } from 'vitest';

import {
  closeDoc,
  closeExplorer,
  docView,
  openDoc,
  openLibrary,
  showDoc,
  toggleDoc,
} from '../src/components/docView.js';

it('keeps one tab per document and hands focus to a neighbour on close', () => {
  openDoc('/a.md');
  openDoc('/b.md');
  openDoc('/c.md');
  openDoc('/a.md'); // already open: brought forward, not duplicated
  expect(docView()).toEqual({
    paths: ['/a.md', '/b.md', '/c.md'],
    active: '/a.md',
    open: true,
    explorer: false,
  });

  showDoc('/b.md');
  closeDoc('/b.md'); // the tab to its right takes over
  expect(docView().active).toBe('/c.md');
  closeDoc('/c.md'); // none to the right: the left one
  expect(docView().active).toBe('/a.md');

  toggleDoc();
  expect(docView().open).toBe(false);
  closeDoc('/a.md');
  expect(docView()).toEqual({ paths: [], active: null, open: false, explorer: false });
  toggleDoc(); // nothing open: stays shut
  expect(docView().open).toBe(false);
});

it('keeps the dock up for the library explorer alone, and shuts it with the last of both', () => {
  openLibrary();
  expect(docView()).toMatchObject({ paths: [], open: true, explorer: true });
  openDoc('/x.md');
  closeDoc('/x.md'); // the explorer is still showing
  expect(docView().open).toBe(true);
  closeExplorer();
  expect(docView()).toMatchObject({ open: false, explorer: false });
});
