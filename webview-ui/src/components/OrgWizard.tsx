import { useEffect, useState } from 'react';

import type { Org, OrgLevel } from '../../../core/src/messages.js';
import { wizardTeams } from '../org/orgStore.js';
import { transport } from '../transport/index.js';
import { Button } from './ui/Button.js';
import { Modal } from './ui/Modal.js';

const LEVELS: Array<{ id: OrgLevel; label: string }> = [
  { id: 'division', label: 'Division head' },
  { id: 'team', label: 'Team lead' },
  { id: 'part', label: 'Part lead' },
  { id: 'member', label: 'Team member' },
];

const FIELD = 'text-sm py-2 px-4 bg-bg border-2 border-border rounded-none text-text';
const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

interface OrgWizardProps {
  isOpen: boolean;
  /** What is saved now (the fields start from it). */
  org?: Org;
  /** Opened by itself on first run: "Later" (or closing it) stops that. */
  auto: boolean;
  onClose: () => void;
}

/**
 * Fork: the setup wizard: the company, the office owner's level and, from team lead
 * up, the teams under them and each team's parts. Saved on the server
 * (server/src/org.ts), which writes org.md for every Claude agent to read.
 */
export function OrgWizard({ isOpen, org, auto, onClose }: OrgWizardProps) {
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState('');
  const [level, setLevel] = useState<OrgLevel | null>(null);
  const [teamsText, setTeamsText] = useState('');
  const [parts, setParts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setStep(0);
    setCompany(org?.company ?? '');
    setLevel(org?.level ?? null);
    setTeamsText(org?.teams.map((t) => t.name).join('\n') ?? '');
    setParts(Object.fromEntries(org?.teams.map((t) => [t.name, t.parts.join('\n')]) ?? []));
  }, [isOpen, org]);

  const hasTeams = level === 'division' || level === 'team';
  const teams = lines(teamsText);
  const lastStep = hasTeams ? 3 : 1;
  const canNext =
    (step === 0 && company.trim() !== '') ||
    (step === 1 && level !== null) ||
    (step === 2 && teams.length > 0) ||
    step === 3;

  const later = () => {
    if (auto) transport.send({ type: 'saveOrg' });
    onClose();
  };
  const next = () => {
    if (step < lastStep) {
      setStep(step + 1);
      return;
    }
    transport.send({
      type: 'saveOrg',
      org: {
        company: company.trim(),
        level: level!,
        // Fork: a part dropped here is archived (memory kept), and typed back it returns.
        teams: hasTeams ? wizardTeams(org, teams, (name) => lines(parts[name] ?? '')) : [],
      },
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={later}
      title="Organization setup"
      className="min-w-[min(420px,100%)]!"
    >
      <div className="flex flex-col gap-8 px-10 py-4">
        <span className="text-xs text-text-muted">
          {step + 1} / {lastStep + 1}
        </span>
        {step === 0 && (
          <label className="flex flex-col gap-2 text-sm text-text-muted">
            Company name
            <input
              autoFocus
              value={company}
              maxLength={60}
              onChange={(e) => setCompany(e.target.value)}
              className={FIELD}
            />
          </label>
        )}
        {step === 1 && (
          <div role="radiogroup" aria-label="Your role" className="flex flex-col gap-4">
            <span className="text-sm text-text-muted">Your role</span>
            {LEVELS.map(({ id, label }) => (
              <Button
                key={id}
                role="radio"
                aria-checked={level === id}
                variant={level === id ? 'active' : 'default'}
                size="sm"
                onClick={() => setLevel(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
        {step === 2 && (
          <label className="flex flex-col gap-2 text-sm text-text-muted">
            {level === 'team' ? 'Your team' : 'Teams under you, one per line'}
            <textarea
              autoFocus
              rows={5}
              value={teamsText}
              onChange={(e) => setTeamsText(e.target.value)}
              className={FIELD}
            />
          </label>
        )}
        {step === 3 &&
          teams.map((name) => (
            <label key={name} className="flex flex-col gap-2 text-sm text-text-muted">
              <span>
                <span data-no-translate>{name}</span>: <span>parts, one per line</span>
              </span>
              <textarea
                rows={3}
                value={parts[name] ?? ''}
                onChange={(e) => setParts({ ...parts, [name]: e.target.value })}
                className={FIELD}
              />
              {/* Fork: deleted parts, kept with their memory: one click types it back. */}
              {(org?.teams.find((t) => t.name === name)?.archived ?? [])
                .filter((p) => !lines(parts[name] ?? '').includes(p))
                .map((p) => (
                  <span key={p} className="flex items-center gap-4 text-xs" data-no-translate>
                    삭제한 파트: {p}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setParts({
                          ...parts,
                          [name]: [...lines(parts[name] ?? ''), p].join('\n'),
                        })
                      }
                    >
                      되살리기
                    </Button>
                  </span>
                ))}
            </label>
          ))}
        <span className="flex justify-between gap-4">
          {step > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={later}>
              {auto ? 'Later' : 'Cancel'}
            </Button>
          )}
          <Button
            variant={canNext ? 'accent' : 'disabled'}
            size="sm"
            disabled={!canNext}
            onClick={next}
          >
            {step < lastStep ? 'Next' : 'Save'}
          </Button>
        </span>
      </div>
    </Modal>
  );
}
