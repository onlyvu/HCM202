import React from 'react'
import type { Minigame, MinigameBriefingView } from '../../../../packages/contracts/index.ts'
import { CouncilTableStage } from './CouncilTableStage.tsx'
import { GameIcon, type GameIconName } from './GameIcons.tsx'
import { PeaceFlightCanvas } from './PeaceFlightCanvas.tsx'

export interface MinigameBriefingCardProps {
  briefing: MinigameBriefingView
  mode: 'projector' | 'player' | 'host'
  playerReady?: boolean
  onTogglePlayerReady?: () => void
}

interface BriefingCopy {
  kicker: string
  subtitle: string
  scoreSummary: (ranked: boolean) => string
  tip: string
  icon: GameIconName
  steps: ReadonlyArray<{ title: string; desc: string }>
}

const BRIEFING_CONTENT: Record<Minigame, BriefingCopy> = {
  pairs: {
    kicker: 'HƯỚNG DẪN MINIGAME · GHÉP NHỊP NỘI LỰC × NGOẠI LỰC',
    subtitle: 'Ghép đúng 4 tình huống thực tiễn (cột trái) với 4 đáp án nhận định tương ứng (cột phải).',
    scoreSummary: () => '+25 điểm / cặp đúng · Tối đa +100 điểm',
    tip: 'Hệ thống tự lưu bản nháp khi nối dây — bấm Nộp bài ngay khi hoàn tất 4/4 cặp.',
    icon: 'gamepad',
    steps: [
      {
        title: 'Chọn 1 tình huống bên trái',
        desc: 'Chạm vào thẻ Tình huống (cột trái) để kích hoạt đầu dây nối năng lượng.',
      },
      {
        title: 'Nối với đáp án nhận định bên phải',
        desc: 'Chạm thẻ Đáp án (S1–S4) tương ứng bên phải. Có thể chạm lại để đổi cặp.',
      },
      {
        title: 'Chốt bài trước khi hết giờ',
        desc: 'Kiểm tra đủ 4/4 cặp rồi bấm Nộp bài ghép cặp để khóa trọn tối đa +100 điểm.',
      },
    ],
  },
  flight: {
    kicker: 'HƯỚNG DẪN MINIGAME · CHUYẾN BAY HÒA BÌNH',
    subtitle: 'Hóa thân Sứ giả điều tra: giải mã 2 mật báo và chỉ điểm đúng 2 gián điệp trên khoang tàu bay.',
    scoreSummary: () => 'Đúng 2/2: +100đ · Đúng 1/2: +40đ · Sai cả 2: −10%',
    tip: 'Dùng nút Soi khoang trên từng Mật báo để radar tự làm sáng ghế hành khách khớp đặc điểm!',
    icon: 'plane',
    steps: [
      {
        title: 'Bước 1 · Ghép câu mở Mật báo #1',
        desc: 'Chạm các thẻ từ bị xáo trộn theo đúng thứ tự thành câu nói về đoàn kết quốc tế.',
      },
      {
        title: 'Bước 2 · Trả lời câu hỏi mở Mật báo #2',
        desc: 'Chọn phương án đúng về tư tưởng Hồ Chí Minh để giải mã đặc điểm gián điệp thứ hai.',
      },
      {
        title: 'Bước 3 · Soi khoang 2–2 & Chốt 2 gián điệp',
        desc: 'Đối chiếu Khoang ngồi · Hành lý · Tuyến bay trên sơ đồ máy bay và khóa đúng 2 nghi phạm.',
      },
    ],
  },
  council: {
    kicker: 'HƯỚNG DẪN MINIGAME · BÀN TRÒN SỨ GIẢ',
    subtitle: 'Đọc hồ sơ hội nghị quốc tế và phối hợp 2 lựa chọn chuẩn mực: Hành động + Lý giải nguyên tắc.',
    scoreSummary: () => 'Hành động +60đ · Lý giải +40đ · Tối đa +100đ',
    tip: 'Chỉ khi chọn đúng Hành động (+60đ) mới được cộng thêm điểm Lý giải nguyên tắc (+40đ).',
    icon: 'scroll',
    steps: [
      {
        title: 'Đọc kỹ tình huống hội nghị',
        desc: 'Xác định mâu thuẫn giữa các đoàn đại biểu và lập trường của Sứ giả Hòa bình.',
      },
      {
        title: 'Chọn 1 Hành động ứng xử (A1–A4)',
        desc: 'Ưu tiên đối thoại bình đẳng, tôn trọng độc lập và hài hòa lợi ích chính đáng.',
      },
      {
        title: 'Ghép Lý giải nguyên tắc (R1–R4)',
        desc: 'Chọn căn cứ đúng với tư tưởng Hồ Chí Minh rồi bấm Nộp quyết định & lý giải.',
      },
    ],
  },
  bamboo: {
    kicker: 'HƯỚNG DẪN MINIGAME CHUNG KẾT · CÂY TRE VIỆT NAM',
    subtitle: 'Canh thẳng gốc tre và thả đủ 6 đốt tre để cùng cả lớp dựng nên cánh rừng tre hòa bình.',
    scoreSummary: (ranked) =>
      ranked
        ? '600đ kỹ thuật → tối đa +100đ & Tre thẳng nhất'
        : 'Chế độ luyện tập · Mở danh hiệu Tre thẳng nhất',
    tip: 'Đốt tre càng sát vạch đứt tâm 180px (lệch ≤ 4px) càng đạt mốc Hoàn hảo 100 điểm kỹ thuật!',
    icon: 'bamboo',
    steps: [
      {
        title: 'Quan sát vạch đứt chính giữa',
        desc: 'Mỗi đốt tre sẽ trượt qua lại ngang khung hình với nhịp tốc độ tăng dần.',
      },
      {
        title: 'Chạm khung hoặc bấm Space để thả',
        desc: 'Thả đúng thời điểm đốt tre đi qua tâm gốc để xếp thẳng hàng liên tiếp 6 đốt.',
      },
      {
        title: 'Góp cây xanh lên rừng tre lớp',
        desc: 'Cây tre đủ 6 đốt của bạn sẽ mọc ngay trên màn chiếu trước giờ mở Bục Vinh Danh!',
      },
    ],
  },
}

const PREVIEW_COUNCIL_ACTIONS = [
  { id: 'A1', text: 'Phương án 1' },
  { id: 'A2', text: 'Đối thoại bình đẳng' },
  { id: 'A3', text: 'Phương án 3' },
  { id: 'A4', text: 'Phương án 4' },
] as const

function BriefingVisualStage({ minigame }: { minigame: Minigame }) {
  if (minigame === 'pairs') {
    return (
      <div className="briefing-visual-box" aria-hidden="true">
        <svg viewBox="0 0 560 144" className="briefing-diagram-svg">
          <rect x="12" y="16" width="184" height="46" rx="12" fill="#fffdf8" stroke="#b71c1c" strokeWidth="2.4" />
          <rect x="22" y="27" width="24" height="24" rx="7" fill="#b71c1c" />
          <text x="34" y="43" textAnchor="middle" fill="#fff" fontFamily="Oswald, sans-serif" fontWeight="700" fontSize="13">1</text>
          <text x="56" y="43" fill="#46201c" fontFamily="Be Vietnam Pro, sans-serif" fontWeight="800" fontSize="12.5">Tình huống thực tiễn</text>

          <rect x="12" y="80" width="184" height="46" rx="12" fill="#fffdf8" stroke="#247353" strokeWidth="2.2" />
          <rect x="22" y="91" width="24" height="24" rx="7" fill="#247353" />
          <text x="34" y="107" textAnchor="middle" fill="#fff" fontFamily="Oswald, sans-serif" fontWeight="700" fontSize="13">2</text>
          <text x="56" y="107" fill="#46201c" fontFamily="Be Vietnam Pro, sans-serif" fontWeight="800" fontSize="12.5">Nội lực × Ngoại lực</text>

          <path d="M196 39 C 260 39, 300 103, 364 103" fill="none" stroke="#b71c1c" strokeWidth="4" strokeLinecap="round" opacity="0.3" />
          <path d="M196 39 C 260 39, 300 103, 364 103" fill="none" stroke="#b71c1c" strokeWidth="3.2" strokeLinecap="round" className="pairs-wire-pulse" />
          <path d="M196 103 C 260 103, 300 39, 364 39" fill="none" stroke="#247353" strokeWidth="4" strokeLinecap="round" opacity="0.3" />
          <path d="M196 103 C 260 103, 300 39, 364 39" fill="none" stroke="#247353" strokeWidth="3.2" strokeLinecap="round" className="pairs-wire-pulse" />

          <rect x="242" y="55" width="76" height="32" rx="16" fill="#fff6d6" stroke="#d99824" strokeWidth="2" />
          <text x="280" y="75" textAnchor="middle" fill="#8b5608" fontFamily="Oswald, sans-serif" fontWeight="700" fontSize="13">+25Đ / CẶP</text>

          <rect x="364" y="16" width="184" height="46" rx="12" fill="#e9f8f0" stroke="#247353" strokeWidth="2.2" />
          <rect x="374" y="27" width="28" height="24" rx="7" fill="#247353" />
          <text x="388" y="43" textAnchor="middle" fill="#fff" fontFamily="Oswald, sans-serif" fontWeight="700" fontSize="12">S4</text>
          <text x="411" y="43" fill="#175235" fontFamily="Be Vietnam Pro, sans-serif" fontWeight="800" fontSize="12">Nội lực &amp; thời đại</text>

          <rect x="364" y="80" width="184" height="46" rx="12" fill="#fff2ef" stroke="#b71c1c" strokeWidth="2.4" />
          <rect x="374" y="91" width="28" height="24" rx="7" fill="#b71c1c" />
          <text x="388" y="107" textAnchor="middle" fill="#fff" fontFamily="Oswald, sans-serif" fontWeight="700" fontSize="12">S2</text>
          <text x="411" y="107" fill="#7c181b" fontFamily="Be Vietnam Pro, sans-serif" fontWeight="800" fontSize="12">Tôn trọng tự quyết</text>
        </svg>
      </div>
    )
  }

  if (minigame === 'flight') {
    return (
      <div className="briefing-visual-stack">
        <PeaceFlightCanvas mode="radar_1" passengerCount={5} compact />
        <div className="briefing-flight-chain" aria-hidden="true">
          <span>1. Ghép câu → Mật báo #1</span>
          <span>2. Hỏi đáp → Mật báo #2</span>
          <span>3. Soi khoang 2–2 → Chốt 2 gián điệp</span>
        </div>
      </div>
    )
  }

  if (minigame === 'council') {
    return (
      <div className="briefing-visual-box briefing-council-box">
        <CouncilTableStage actions={PREVIEW_COUNCIL_ACTIONS} totalCompeting={12} />
        <div className="briefing-seal-row" aria-hidden="true">
          <span className="briefing-seal-chip is-gold">HÀNH ĐỘNG (A1–A4) · +60Đ</span>
          <span className="briefing-seal-chip is-green">LÝ GIẢI (R1–R4) · +40Đ</span>
        </div>
      </div>
    )
  }

  return (
    <div className="briefing-visual-box" aria-hidden="true">
      <svg viewBox="0 0 560 156" className="briefing-diagram-svg">
        <defs>
          <linearGradient id="briefBambooSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e6f4ec" />
            <stop offset="100%" stopColor="#fdf6e3" />
          </linearGradient>
          <linearGradient id="briefBambooSeg" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1e6f43" />
            <stop offset="50%" stopColor="#48b377" />
            <stop offset="100%" stopColor="#1a5c38" />
          </linearGradient>
        </defs>
        <rect x="6" y="6" width="548" height="144" rx="14" fill="url(#briefBambooSky)" stroke="#d5c095" strokeWidth="2" />
        <line x1="280" y1="14" x2="280" y2="132" stroke="#b71c1c" strokeWidth="2" strokeDasharray="6 6" opacity="0.65" />
        <rect x="244" y="24" width="72" height="28" rx="6" fill="url(#briefBambooSeg)" stroke="#144c2e" strokeWidth="2" />
        <path d="M214 38 L236 38 M324 38 L346 38" stroke="#9e1b1e" strokeWidth="2.5" strokeLinecap="round" />
        <polygon points="212,38 220,33 220,43" fill="#9e1b1e" />
        <polygon points="348,38 340,33 340,43" fill="#9e1b1e" />
        <rect x="244" y="76" width="72" height="24" rx="5" fill="url(#briefBambooSeg)" stroke="#144c2e" strokeWidth="1.8" />
        <rect x="244" y="102" width="72" height="26" rx="5" fill="url(#briefBambooSeg)" stroke="#144c2e" strokeWidth="1.8" />
        <rect x="20" y="128" width="520" height="16" rx="6" fill="#6b442a" />
        <rect x="20" y="124" width="520" height="6" rx="3" fill="#46965a" />
        <rect x="368" y="68" width="166" height="34" rx="10" fill="#fffdf6" stroke="#d99824" strokeWidth="1.8" />
        <text x="451" y="89" textAnchor="middle" fill="#8b5608" fontFamily="Oswald, sans-serif" fontWeight="700" fontSize="13">TÂM 180PX · ĐỦ 6 ĐỐT</text>
      </svg>
    </div>
  )
}

export function MinigameBriefingCard({
  briefing,
  mode,
  playerReady = false,
  onTogglePlayerReady,
}: MinigameBriefingCardProps) {
  const copy = BRIEFING_CONTENT[briefing.minigame]
  const testId =
    mode === 'projector'
      ? 'projector-minigame-briefing'
      : mode === 'player'
        ? 'player-minigame-briefing'
        : 'host-minigame-briefing'

  return (
    <div className={`minigame-briefing-card mode-${mode}`} data-testid={testId}>
      <div className="briefing-hero-band">
        <div className="briefing-hero-left">
          <span className="briefing-kicker">
            <GameIcon name={copy.icon} size={15} />
            <span>{copy.kicker}</span>
          </span>
          <h2 className="briefing-title">{briefing.title}</h2>
          <p className="briefing-subtitle">{copy.subtitle}</p>
        </div>

        <div className="briefing-meta-pills">
          <span className="briefing-pill is-time">
            <GameIcon name="clock" size={14} />
            <span>{briefing.durationSec} GIÂY</span>
          </span>
          <span className="briefing-pill is-score">
            <GameIcon name="trophy" size={14} />
            <span>{copy.scoreSummary(briefing.ranked)}</span>
          </span>
          <span className="briefing-pill is-paused">
            <GameIcon name="spark" size={14} />
            <span>ĐỒNG HỒ CHƯA CHẠY</span>
          </span>
        </div>
      </div>

      <div className="briefing-body-grid">
        <BriefingVisualStage minigame={briefing.minigame} />

        <div className="briefing-steps-col">
          <div className="briefing-steps-list">
            {copy.steps.map((step, idx) => (
              <div key={step.title} className="briefing-step-item">
                <span className="briefing-step-badge">{idx + 1}</span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="briefing-tip-bar">
            <GameIcon name="target" size={15} />
            <span>{copy.tip}</span>
          </div>
        </div>
      </div>

      {mode === 'player' && (
        <div className="briefing-player-footer">
          <button
            type="button"
            className={playerReady ? 'briefing-ready-btn is-ready' : 'crimson-cta-btn'}
            data-testid="player-briefing-ready-btn"
            aria-pressed={playerReady}
            onClick={onTogglePlayerReady}
          >
            <GameIcon name={playerReady ? 'check' : 'gamepad'} size={17} />
            <span>
              {playerReady
                ? 'ĐÃ SẴN SÀNG! CHỜ QUẢN TRỊ VIÊN BẤM BẮT ĐẦU'
                : 'ĐÃ HIỂU CÁCH CHƠI · SẴN SÀNG VÀO TRẬN!'}
            </span>
          </button>
        </div>
      )}

      {mode === 'projector' && (
        <div className="briefing-projector-footer">
          <GameIcon name="users" size={17} />
          <span>
            Cả lớp đọc nhanh 3 bước trên màn chiếu — đồng hồ chỉ bắt đầu đếm khi quản trị viên bấm{' '}
            <b>Bắt đầu Minigame</b>!
          </span>
        </div>
      )}
    </div>
  )
}
