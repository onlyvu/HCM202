const FORMULA_PREFIXES = new Set(['=', '+', '-', '@', '\t', '\r'])

/**
 * Neutralizes spreadsheet formula injection (CSV Injection) and escapes CSV special characters.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return ''
  let str = String(value)
  if (str.length > 0 && FORMULA_PREFIXES.has(str[0]!)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export interface CsvParticipantRow {
  rank: number | null
  mssv: string
  displayName: string
  quizScore: number
  pairsScore: number
  flightScore: number
  councilScore: number
  bambooTechScore: number
  bambooScore: number
  totalScore: number
  maxCombo: number
  isCompeting: boolean
  kicked: boolean
}

export interface CsvRoomMetadata {
  roomId: string
  pin: string
  title: string
  createdAtIso: string
  startedAtIso: string | null
  endedAtIso: string | null
  finishReason: string | null
  committedRoundCount: number
  bambooRanked: boolean
}

/**
 * Generates a UTF-8 with BOM (\uFEFF) CSV report exclusively for the owning Host.
 */
export function generateRoomResultsCsv(
  meta: CsvRoomMetadata,
  rows: ReadonlyArray<CsvParticipantRow>,
): string {
  const headers = [
    'Hạng',
    'MSSV',
    'Họ và tên',
    'Điểm Quiz',
    'Ghép nhịp đoàn kết',
    'Chuyến bay hòa bình',
    'Bàn tròn sứ giả',
    'Trồng tre (Kỹ thuật)',
    'Trồng tre (Quy đổi)',
    'Tổng điểm',
    'Combo cao nhất',
    'Trạng thái dự thi',
    'Mã phòng (PIN)',
    'Tên buổi học',
    'Trạng thái kết thúc',
    'Số vòng đã chốt',
    'Chế độ trồng tre',
  ]

  const lines: string[] = [headers.map(escapeCsvCell).join(',')]
  const statusLabel =
    meta.finishReason === 'completed'
      ? 'Hoàn thành trọn vẹn'
      : meta.finishReason === 'host_early'
        ? 'Kết thúc sớm (kết quả một phần)'
        : 'Đang diễn ra'

  for (const r of rows) {
    const participantState = r.kicked
      ? 'Đã loại trước trận'
      : r.isCompeting
        ? 'Dự thi chính thức'
        : 'Tham gia sảnh'
    const line = [
      r.rank ?? '-',
      r.mssv,
      r.displayName,
      r.quizScore,
      r.pairsScore,
      r.flightScore,
      r.councilScore,
      r.bambooTechScore,
      r.bambooScore,
      r.totalScore,
      r.maxCombo,
      participantState,
      meta.pin,
      meta.title,
      statusLabel,
      meta.committedRoundCount,
      meta.bambooRanked ? 'Tính điểm' : 'Luyện tập',
    ]
      .map(escapeCsvCell)
      .join(',')
    lines.push(line)
  }

  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
