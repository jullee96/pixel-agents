import { describe, expect, it } from 'vitest';

import { dayFromJsonl } from '../src/dailyDigest.js';

const now = new Date(2026, 10, 27, 15, 0);
const at = (h: number) => new Date(2026, 10, 27, h, 0).toISOString();
const line = (r: Record<string, unknown>) => JSON.stringify(r);

describe('dayFromJsonl (fork)', () => {
  it("reads today's asks, files, commands, report, tools and tokens (each reply counted once)", () => {
    const usage = {
      input_tokens: 10,
      output_tokens: 5,
      cache_read_input_tokens: 100,
      cache_creation_input_tokens: 20,
    };
    const jsonl = [
      line({
        type: 'user',
        timestamp: new Date(2026, 10, 26, 9).toISOString(),
        message: { content: 'yesterday' },
      }),
      line({
        type: 'user',
        timestamp: at(9),
        message: {
          content: '<teammate-message teammate_id="lead">Fix the gate\nmore</teammate-message>',
        },
      }),
      line({
        type: 'assistant',
        timestamp: at(9),
        message: {
          id: 'm1',
          usage,
          content: [{ type: 'tool_use', name: 'Edit', input: { file_path: '/a/b/gate.py' } }],
        },
      }),
      line({
        type: 'assistant',
        timestamp: at(9),
        message: {
          id: 'm1',
          usage,
          content: [
            {
              type: 'tool_use',
              name: 'Bash',
              input: { command: 'pytest', description: 'Run gate tests' },
            },
          ],
        },
      }),
      line({
        type: 'assistant',
        timestamp: at(10),
        message: {
          id: 'm2',
          usage,
          content: [{ type: 'text', text: 'Done: gate fixed.\ndetails' }],
        },
      }),
    ].join('\n');
    expect(dayFromJsonl(jsonl, now)).toEqual({
      asks: ['Fix the gate'],
      files: ['gate.py'],
      commands: ['Run gate tests'],
      report: 'Done: gate fixed.',
      tools: 2,
      tokens: { input: 20, output: 10, cacheRead: 200, cacheWrite: 40 },
    });
  });
});
