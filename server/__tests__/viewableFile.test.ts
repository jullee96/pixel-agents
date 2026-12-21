import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { beforeAll, describe, expect, it } from 'vitest';

import { VIEWABLE_MAX_BYTES, viewableDir, viewableFile } from '../src/viewableFile.js';

describe('viewableFile (fork: the chat window file viewer)', () => {
  let home: string;
  let outside: string;
  const put = (rel: string, body: string | Buffer = '# hi') => {
    const file = path.join(home, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    return file;
  };
  const real = (p: string) => fs.realpathSync(p);

  beforeAll(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-view-home-'));
    outside = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-view-out-'));
    fs.writeFileSync(path.join(outside, 'secret.md'), 'secret');
    put('works/tf/README.md');
    put('works/site/index.html', '<button>hi</button>');
    put('works/notes.txt', 'text');
    put('works/.env.md');
    put('.ssh/notes.md');
    put('.config/app/readme.md');
    put('.pixel-agents/state.md');
    put('.pixel-agents/handoffs/today.md');
    put('.pixel-agents/parts/net/README.md');
    put('works/exact.md', Buffer.alloc(VIEWABLE_MAX_BYTES, 'a'));
    put('works/big.md', Buffer.alloc(VIEWABLE_MAX_BYTES + 1, 'a'));
    fs.mkdirSync(path.join(home, 'works/folder.md'));
    fs.symlinkSync(path.join(outside, 'secret.md'), path.join(home, 'works/escape.md'));
    fs.symlinkSync(path.join(home, '.ssh'), path.join(home, 'works/keys'));
    fs.symlinkSync(path.join(home, 'works/notes.txt'), path.join(home, 'works/renamed.md'));
  });

  it('shows Markdown and HTML inside the home folder, by their real path', () => {
    for (const rel of ['works/tf/README.md', 'works/site/index.html', 'works/exact.md']) {
      expect(viewableFile(path.join(home, rel), home)).toEqual({
        path: real(path.join(home, rel)),
      });
    }
  });

  it('shows the handoffs and parts notes under ~/.pixel-agents', () => {
    for (const rel of ['.pixel-agents/handoffs/today.md', '.pixel-agents/parts/net/README.md']) {
      expect(viewableFile(path.join(home, rel), home)).toHaveProperty('path');
    }
  });

  it('refuses a relative path', () => {
    expect(viewableFile('works/tf/README.md', home)).toMatchObject({ status: 400 });
  });

  it('refuses a path that climbs out of the home folder', () => {
    const climb = `${home}/works/../../${path.basename(outside)}/secret.md`;
    expect(viewableFile(climb, home)).toMatchObject({ status: 403 });
  });

  it('refuses a symlink that leads out of the home folder', () => {
    expect(viewableFile(path.join(home, 'works/escape.md'), home)).toMatchObject({ status: 403 });
  });

  it('refuses the private dot-folders, also through a symlink', () => {
    for (const rel of [
      '.ssh/notes.md',
      'works/keys/notes.md',
      '.config/app/readme.md',
      '.pixel-agents/state.md',
    ]) {
      expect(viewableFile(path.join(home, rel), home)).toMatchObject({ status: 403 });
    }
  });

  it('refuses .env files', () => {
    expect(viewableFile(path.join(home, 'works/.env.md'), home)).toMatchObject({ status: 403 });
  });

  it('refuses other extensions, judged on the real file', () => {
    expect(viewableFile(path.join(home, 'works/notes.txt'), home)).toMatchObject({ status: 403 });
    expect(viewableFile(path.join(home, 'works/renamed.md'), home)).toMatchObject({ status: 403 });
  });

  it('refuses a folder, a missing file and one over 2 MB', () => {
    expect(viewableFile(path.join(home, 'works/folder.md'), home)).toMatchObject({ status: 403 });
    expect(viewableFile(path.join(home, 'works/none.md'), home)).toMatchObject({ status: 404 });
    expect(viewableFile(path.join(home, 'works/big.md'), home)).toMatchObject({ status: 413 });
  });

  it('lists a folder for the library: sub-folders and viewable files only, judged like files', () => {
    // keys (→ ~/.ssh) and escape.md (→ outside) lead somewhere private; renamed.md is a .txt
    // underneath; .env.md is hidden; notes.txt is not a document.
    expect(viewableDir(path.join(home, 'works'), home)).toEqual({
      dirs: ['folder.md', 'site', 'tf'],
      files: ['big.md', 'exact.md'],
    });
    expect(viewableDir(path.join(home, '.pixel-agents/parts'), home)).toEqual({
      dirs: ['net'],
      files: [],
    });
  });

  it('refuses to list private folders, a file or a relative path', () => {
    expect(viewableDir(path.join(home, '.pixel-agents'), home)).toMatchObject({ status: 403 });
    expect(viewableDir(path.join(home, 'works/keys'), home)).toMatchObject({ status: 403 });
    expect(viewableDir(path.join(home, 'works/tf/README.md'), home)).toMatchObject({ status: 403 });
    expect(viewableDir('works', home)).toMatchObject({ status: 400 });
  });
});
