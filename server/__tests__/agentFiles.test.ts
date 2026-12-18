import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { describe, expect, it } from 'vitest';

import { listFiles } from '../src/agentFiles.js';

describe('agent files (@ menu)', () => {
  it('walks a folder that is no git repo, past dot folders and build output', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-files-'));
    for (const f of [
      'a.ts',
      'src/b.ts',
      'src/한글 파일.md',
      'node_modules/x/i.js',
      '.git2/c',
      'dist/d.js',
    ]) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.writeFileSync(path.join(root, f), '');
    }
    expect((await listFiles(root)).sort()).toEqual(['a.ts', 'src/b.ts', 'src/한글 파일.md']);
  });
});
