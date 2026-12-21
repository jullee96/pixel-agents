import { useEffect } from 'react';

import { archivePart, orgState } from '../../org/orgStore.js';
import { transport } from '../../transport/index.js';

interface PartDeleteConfirmProps {
  part: string;
  /** Under its tag, in viewport pixels. */
  x: number;
  y: number;
  onClose: () => void;
}

/**
 * Fork: a part's room tag, right-clicked: delete the part from the organization. It goes
 * to its team's archived list: its tag, board and seating go, its memory file and
 * conversations stay, and the org setup wizard can bring it back.
 */
export function PartDeleteConfirm({ part, x, y, onClose }: PartDeleteConfirmProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const org = orgState()?.org;
  if (!org) return null;
  const remove = () => {
    transport.send({ type: 'saveOrg', org: archivePart(org, part) });
    onClose();
  };
  return (
    <div
      className="seat-launcher fixed pointer-events-auto"
      style={{ left: x, top: y }}
      role="dialog"
      aria-label={`${part} 삭제`}
      data-no-translate
    >
      <div className="seat-launcher-head">
        <span>{part} 삭제</span>
        <button type="button" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </div>
      <p className="seat-launcher-note">
        방 이름표와 자리 배정이 사라져요. 이 파트의 기억 파일과 대화 기록은 그대로 남고, 설정의 조직
        설정에서 다시 살릴 수 있어요.
      </p>
      <div className="flex gap-6">
        <button type="button" className="seat-launcher-go flex-1 bg-danger!" onClick={remove}>
          삭제
        </button>
        <button type="button" className="seat-launcher-go flex-1 bg-btn-bg!" onClick={onClose}>
          취소
        </button>
      </div>
    </div>
  );
}
