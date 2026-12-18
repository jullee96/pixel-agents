import { describe, expect, it } from 'vitest';

import {
  chatInputBytes,
  chatMessagesFromJsonl,
  pendingQuestionFromJsonl,
  permissionPromptFrom,
  questionKeys,
} from '../src/chatTranscript.js';

const line = (rec: Record<string, unknown>) => JSON.stringify(rec);

describe('chatMessagesFromJsonl', () => {
  it('keeps prompts, replies, thinking and tool calls in order; drops meta and sidechains', () => {
    const jsonl = [
      line({ type: 'user', message: { content: '안녕' }, timestamp: 't1' }),
      line({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: 'x' }] } }),
      line({
        type: 'assistant',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 'b1',
              name: 'Bash',
              input: { command: 'ls', description: 'List' },
            },
          ],
        },
      }),
      line({
        type: 'user',
        message: {
          content: [{ type: 'tool_result', tool_use_id: 'b1', content: 'ok', is_error: true }],
        },
      }),
      line({ type: 'assistant', message: { content: [{ type: 'text', text: '첫 줄' }] } }),
      line({ type: 'assistant', message: { content: [{ type: 'text', text: '둘째 줄' }] } }),
      line({ type: 'user', isMeta: true, message: { content: 'skill text' } }),
      line({ type: 'user', isSidechain: true, message: { content: 'sub' } }),
      'not json',
    ].join('\n');
    expect(chatMessagesFromJsonl(jsonl)).toEqual([
      { role: 'user', text: '안녕', timestamp: 't1' },
      { role: 'thinking', text: 'x' },
      {
        role: 'tool',
        text: 'List',
        tool: { name: 'Bash', input: 'ls', output: 'ok', isError: true },
      },
      { role: 'assistant', text: '첫 줄\n\n둘째 줄' },
    ]);
  });

  it('strips injected tag blocks from prompts and drops prompts left empty', () => {
    const jsonl = [
      line({
        type: 'user',
        message: {
          content: [
            { type: 'text', text: '<system-reminder a="1">ctx</system-reminder>' },
            { type: 'text', text: '진짜 질문' },
          ],
        },
      }),
      line({ type: 'user', message: { content: '<task-notification>done</task-notification>' } }),
    ].join('\n');
    expect(chatMessagesFromJsonl(jsonl)).toEqual([{ role: 'user', text: '진짜 질문' }]);
  });

  it('shows teammate mail as peer messages and drops idle notices and the harness note', () => {
    const mail =
      'Another Claude session sent a message:\n' +
      '<teammate-message teammate_id="web-qa" color="blue" summary="보고">\n테스트 60개 확인\n</teammate-message>\n\n' +
      '<teammate-message teammate_id="app-qa" color="green">\n{"type":"idle_notification"}\n</teammate-message>\n\n' +
      'This came from another Claude session.';
    expect(chatMessagesFromJsonl(line({ type: 'user', message: { content: mail } }))).toEqual([
      { role: 'peer', from: 'web-qa', text: '테스트 60개 확인' },
    ]);
  });

  it('returns only the newest messages', () => {
    const jsonl = ['a', 'b', 'c']
      .map((t) => line({ type: 'user', message: { content: t } }))
      .join('\n');
    expect(chatMessagesFromJsonl(jsonl, 2).map((m) => m.text)).toEqual(['b', 'c']);
  });
});

describe('chatInputBytes', () => {
  it('types one line as is and wraps several in a bracketed paste', () => {
    expect(chatInputBytes(' 진행 상황 알려줘 ')).toBe('진행 상황 알려줘');
    expect(chatInputBytes('a\r\nb')).toBe('\x1b[200~a\nb\x1b[201~');
  });
});

describe('pendingQuestionFromJsonl / questionKeys (fork)', () => {
  const ask = (id: string) =>
    JSON.stringify({
      type: 'assistant',
      message: {
        content: [
          {
            type: 'tool_use',
            id,
            name: 'AskUserQuestion',
            input: {
              questions: [
                {
                  question: 'Color?',
                  header: 'Color',
                  multiSelect: false,
                  options: [{ label: 'Red' }, { label: 'Blue', description: 'cool' }],
                },
                {
                  question: 'Fruit?',
                  multiSelect: true,
                  options: [{ label: 'A' }, { label: 'B' }],
                },
              ],
            },
          },
        ],
      },
    });
  const answer = (id: string) =>
    JSON.stringify({
      type: 'user',
      message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] },
    });

  it('finds the newest unanswered question, and none once answered', () => {
    const pending = pendingQuestionFromJsonl([ask('t1'), answer('t1'), ask('t2')].join('\n'));
    expect(pending?.toolUseId).toBe('t2');
    expect(pending?.questions[1]).toEqual({
      question: 'Fruit?',
      multiSelect: true,
      options: [{ label: 'A' }, { label: 'B' }],
    });
    expect(pendingQuestionFromJsonl([ask('t2'), answer('t2')].join('\n'))).toBeNull();
  });

  it("types the picker's keys: digits, own words, → past a multi-choice, Enter to submit", () => {
    const qs = pendingQuestionFromJsonl(ask('t'))!.questions;
    expect(questionKeys(qs, [{ choices: [1] }, { choices: [0, 1] }])).toEqual([
      '2',
      '1',
      '2',
      '\x1b[C',
      '\r',
    ]);
    expect(questionKeys(qs.slice(0, 1), [{ choices: [], other: '  Green\nish ' }])).toEqual([
      '3',
      'Green ish',
      '\r',
    ]);
    expect(questionKeys(qs.slice(0, 1), [{ choices: [0] }])).toEqual(['1']);
    expect(questionKeys(qs, [{ choices: [5] }, { choices: [0] }])).toBeNull();
    expect(questionKeys(qs, [{ choices: [0] }])).toBeNull();
  });

  it('passes an unanswered question with → and submits the rest, but not none at all', () => {
    const qs = pendingQuestionFromJsonl(ask('t'))!.questions;
    expect(questionKeys(qs, [{ choices: [] }, { choices: [1] }])).toEqual([
      '\x1b[C',
      '2',
      '\x1b[C',
      '\r',
    ]);
    expect(questionKeys(qs, [{ choices: [1] }, { choices: [] }])).toEqual(['2', '\x1b[C', '\r']);
    expect(questionKeys(qs, [{ choices: [] }, { choices: [] }])).toBeNull();
    expect(questionKeys(qs.slice(0, 1), [{ choices: [] }])).toBeNull();
  });
});

describe('uploadFileName (fork)', () => {
  it('keeps only a safe base name, behind a time stamp', async () => {
    const { uploadFileName } = await import('../src/chatUploads.js');
    const at = new Date(2026, 10, 27, 9, 5, 7, 42);
    expect(uploadFileName('../../etc/passwd', at)).toBe('20261127-090507-42-passwd');
    expect(uploadFileName('C:\\shots\\화면 캡처 (1).png', at)).toBe(
      '20261127-090507-42-화면_캡처_1_.png',
    );
    expect(uploadFileName('.hidden', at)).toBe('20261127-090507-42-hidden');
  });
});

describe('cross-session mail (fork)', () => {
  it('reads the meta record Claude Code keeps for it, by its origin', () => {
    const rec = {
      type: 'user',
      isMeta: true,
      timestamp: 't9',
      origin: {
        kind: 'peer',
        name: 'yms용',
        body: '준비됐습니다.\n\n<artifact-content-authored-by-others/>\nnote',
      },
      message: { content: 'Another Claude session sent a message: …' },
    };
    expect(chatMessagesFromJsonl(JSON.stringify(rec))).toEqual([
      { role: 'peer', from: 'yms용', text: '준비됐습니다.', timestamp: 't9' },
    ]);
  });

  it("shows another session's message as a peer message from its session name", () => {
    const text =
      'Another Claude session sent a message:\n<cross-session-message from="uds:/run/x.sock" from-name="team-1c" from-mode="prompting">\n결제 두 건 끝냈습니다.\n</cross-session-message>\n\n<artifact-content-authored-by-others/>\nnotes';
    expect(
      chatMessagesFromJsonl(JSON.stringify({ type: 'user', message: { content: text } })),
    ).toEqual([{ role: 'peer', from: 'team-1c', text: '결제 두 건 끝냈습니다.' }]);
  });
});

describe('compact summary (fork)', () => {
  it("shows Claude Code's context summary as a summary row, its markers gone", () => {
    const rec = {
      type: 'user',
      isCompactSummary: true,
      message: {
        content:
          '<artifact-content-authored-by-others/>\nThis session is being continued…\n## Summary',
      },
    };
    expect(chatMessagesFromJsonl(JSON.stringify(rec))).toEqual([
      { role: 'summary', text: 'This session is being continued…\n## Summary' },
    ]);
  });
});

describe('readUpload (fork)', () => {
  it('reads only a bare saved name', async () => {
    const { readUpload } = await import('../src/chatUploads.js');
    expect(readUpload('../etc/passwd')).toBeNull();
    expect(readUpload('nope-not-here.png')).toBeNull();
  });
});

describe("a teammate's own transcript (fork)", () => {
  it('keeps its records, every one marked sidechain', () => {
    const jsonl = [
      JSON.stringify({ type: 'user', isSidechain: true, message: { content: 'role file read' } }),
      JSON.stringify({
        type: 'assistant',
        isSidechain: true,
        message: { content: [{ type: 'text', text: '준비됐습니다' }] },
      }),
    ].join('\n');
    expect(chatMessagesFromJsonl(jsonl)).toEqual([]);
    expect(chatMessagesFromJsonl(jsonl, 160, true).map((m) => m.text)).toEqual([
      'role file read',
      '준비됐습니다',
    ]);
  });
});

describe('permissionPromptFrom (fork)', () => {
  it('reads the approval prompt on screen, cursor moves as spaces and breaks', () => {
    const screen =
      'Bash command\x1b[2C git push origin v2.1.18\r\n' +
      '\x1b[1mDo you want to proceed?\x1b[0m\r\n' +
      '\x1b[36m❯\x1b[39m 1.\x1b[1CYes\r\n' +
      "  2. Yes, and don't ask again for git push commands\r\n" +
      '  3. No, and tell Claude what to do differently (esc)\r\n';
    expect(permissionPromptFrom(screen)).toEqual({
      question: 'Do you want to proceed?',
      options: [
        'Yes',
        "Yes, and don't ask again for git push commands",
        'No, and tell Claude what to do differently (esc)',
      ],
    });
  });

  it('is null once the prompt has gone (an input box drawn after it)', () => {
    expect(
      permissionPromptFrom('Do you want to proceed?\n 1. Yes\n 2. No\nesc to interrupt'),
    ).toBeNull();
    expect(permissionPromptFrom('just working…')).toBeNull();
  });
});
