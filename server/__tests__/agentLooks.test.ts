import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { pickedLook, savePickedLook } from '../src/agentLooks.js';
import type { AgentStateStore } from '../src/agentStateStore.js';
import { assignPaletteIfNeeded } from '../src/paletteAssigner.js';
import type { AgentState } from '../src/types.js';

describe('agent looks', () => {
  beforeAll(() => {
    process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-looks-'));
  });

  it('dresses a re-adopted Teammate as the character it was given, apart from its Lead', () => {
    const mate = { sessionId: 's1', agentName: 'web-front' };
    savePickedLook(mate, 3);
    expect(pickedLook(mate)).toBe(3);
    expect(pickedLook({ sessionId: 's1', agentName: undefined })).toBeUndefined();
    expect(pickedLook({ sessionId: '', agentName: 'web-front' })).toBeUndefined();

    const readopted = { id: 9, ...mate } as AgentState;
    const store = { values: () => [readopted][Symbol.iterator]() } as unknown as AgentStateStore;
    assignPaletteIfNeeded(readopted, store);
    expect(readopted.palette).toBe(3);
    expect(readopted.repeat).toBe(0);
  });
});
