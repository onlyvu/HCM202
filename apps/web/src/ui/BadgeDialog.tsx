import React from 'react'
import type { StageSummary } from '../../../../packages/contracts/index.ts'
import { StageBadge } from './GameIcons.tsx'

export interface BadgeDialogProps {
  stage: StageSummary
  earnedCount: number
  onClose?: () => void
  actionLabel?: string
}

export function BadgeDialog({
  stage,
  earnedCount,
  onClose,
  actionLabel = 'TIẾP TỤC →',
}: BadgeDialogProps) {
  const place = stage.index === 4 ? 'toàn thế giới' : stage.name
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-live="polite">
      <div className="modal-card">
        <div className="badge-ring">
          <StageBadge index={stage.index} size={84} active />
        </div>
        <span className="eyebrow">CHÚC MỪNG HOÀN THÀNH CHẶNG</span>
        <h2>Huy hiệu Bảo vệ Hòa bình</h2>
        <p>Chúc mừng bạn đã thu thập được huy hiệu bảo vệ hòa bình ở {place}!</p>
        <div className="badge-count">
          ĐÃ THU THẬP {earnedCount}/5 HUY HIỆU
          {stage.index === 4 ? ' · THỬ THÁCH TRỒNG TRE ĐANG CHỜ BẠN' : ''}
        </div>
        {onClose && (
          <button type="button" className="primary-btn" onClick={onClose}>
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  )
}
