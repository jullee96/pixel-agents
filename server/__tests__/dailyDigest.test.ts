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

describe('Codex daily usage', () => {
  const snapshot = (h: number, input: number, output: number, cached: number) =>
    line({
      type: 'event_msg',
      timestamp: at(h),
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: {
            input_tokens: input,
            output_tokens: output,
            cached_input_tokens: cached,
            reasoning_output_tokens: 1,
          },
        },
      },
    });
  it('subtracts the local midnight baseline, skips repeated snapshots and counts only calls', () => {
    const item = (type: string) =>
      line({ type: 'response_item', timestamp: at(10), payload: { type } });
    const records = [
      snapshot(-1, 100, 20, 40),
      snapshot(0, 150, 25, 50),
      snapshot(0, 150, 25, 50),
      line({ type: 'event_msg', timestamp: at(1), payload: { type: 'token_count', info: null } }),
      snapshot(2, 210, 30, 90),
      item('function_call'),
      item('custom_tool_call'),
      item('function_call_output'),
      item('custom_tool_call_output'),
      snapshot(24, 300, 40, 120),
    ];
    expect(dayFromJsonl(records.join('\n'), now)).toMatchObject({
      tools: 2,
      tokens: { input: 60, output: 10, cacheRead: 50, cacheWrite: 0 },
    });
  });
  it('counts a fresh session and handles a reset without negative usage', () => {
    expect(
      dayFromJsonl([snapshot(1, 100, 30, 10), snapshot(2, 20, 5, 2)].join('\n'), now).tokens,
    ).toEqual({ input: 108, output: 35, cacheRead: 12, cacheWrite: 0 });
  });
});
