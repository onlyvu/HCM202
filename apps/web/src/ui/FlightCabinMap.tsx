import React, { useMemo, useState } from 'react'
import type { FlightPassengerPublic } from '../../../../packages/contracts/index.ts'
import { ExplorerAvatar, GameIcon } from './GameIcons.tsx'

export interface FlightCabinMapProps {
  passengers: ReadonlyArray<FlightPassengerPublic>
  mode: 'projector' | 'detective'
  selectedSuspectIds?: ReadonlyArray<string>
  revealedSpyIds?: ReadonlyArray<string>
  suspectVoteCounts?: Record<string, number>
  highlightedClueText?: string | null
  disabled?: boolean
  compact?: boolean
  onToggleSuspect?: (passengerId: string) => void
  onFilterInteraction?: () => void
}

function matchesClueText(p: FlightPassengerPublic, clueText: string | null | undefined): boolean {
  if (!clueText) return false
  return (
    clueText.includes(p.cabinZone) &&
    clueText.includes(`"${p.luggage}"`) &&
    clueText.includes(p.route)
  )
}

export function FlightCabinMap({
  passengers,
  mode,
  selectedSuspectIds = [],
  revealedSpyIds,
  suspectVoteCounts,
  highlightedClueText = null,
  disabled = false,
  compact = false,
  onToggleSuspect,
  onFilterInteraction,
}: FlightCabinMapProps) {
  const [zoneFilter, setZoneFilter] = useState<string>('ALL')
  const [luggageFilter, setLuggageFilter] = useState<string>('ALL')
  const [routeFilter, setRouteFilter] = useState<string>('ALL')
  const [searchText, setSearchText] = useState<string>('')

  const zones = useMemo(
    () => Array.from(new Set(passengers.map((p) => p.cabinZone))),
    [passengers],
  )
  const luggageOptions = useMemo(
    () => Array.from(new Set(passengers.map((p) => p.luggage))).sort((a, b) => a.localeCompare(b, 'vi')),
    [passengers],
  )
  const routeOptions = useMemo(
    () => Array.from(new Set(passengers.map((p) => p.route))).sort((a, b) => a.localeCompare(b, 'vi')),
    [passengers],
  )

  const filteredPassengers = useMemo(() => {
    if (mode !== 'detective') return passengers
    const q = searchText.trim().toLowerCase()
    return passengers.filter((p) => {
      if (zoneFilter !== 'ALL' && p.cabinZone !== zoneFilter) return false
      if (luggageFilter !== 'ALL' && p.luggage !== luggageFilter) return false
      if (routeFilter !== 'ALL' && p.route !== routeFilter) return false
      if (q) {
        const hay = `${p.displayName} ${p.seatCode} ${p.cabinZone} ${p.luggage} ${p.route}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [luggageFilter, mode, passengers, routeFilter, searchText, zoneFilter])

  const groupedByZone = useMemo(() => {
    const map = new Map<string, FlightPassengerPublic[]>()
    for (const p of filteredPassengers) {
      const list = map.get(p.cabinZone) ?? []
      list.push(p)
      map.set(p.cabinZone, list)
    }
    return Array.from(map.entries())
  }, [filteredPassengers])

  const hasActiveFilters =
    zoneFilter !== 'ALL' ||
    luggageFilter !== 'ALL' ||
    routeFilter !== 'ALL' ||
    searchText.trim().length > 0

  const selectedSet = new Set(selectedSuspectIds)
  const spySet = new Set(revealedSpyIds ?? [])

  const renderSeat = (p: FlightPassengerPublic) => {
    const isSelected = selectedSet.has(p.passengerId)
    const isSpy = spySet.has(p.passengerId)
    const isClueHit = matchesClueText(p, highlightedClueText)
    const votes = suspectVoteCounts?.[p.passengerId] ?? 0
    const seatClasses = [
      'flight-seat-card',
      isSelected ? 'is-selected' : '',
      isSpy ? 'is-spy' : '',
      isClueHit ? 'is-clue-match' : '',
      !p.online && !p.isNpc ? 'is-offline' : '',
    ]
      .filter(Boolean)
      .join(' ')

    if (mode === 'detective') {
      return (
        <button
          key={p.passengerId}
          type="button"
          className={seatClasses}
          data-testid={`flight-seat-${p.passengerId}`}
          data-cabin-zone={p.cabinZone}
          data-luggage={p.luggage}
          data-route={p.route}
          aria-pressed={isSelected}
          disabled={disabled}
          onClick={() => onToggleSuspect?.(p.passengerId)}
        >
          <div className="flight-seat-headrest" aria-hidden="true" />
          <div className="flight-seat-top">
            <span className="flight-seat-code">{p.seatCode}</span>
            <ExplorerAvatar
              name={p.displayName}
              seed={p.passengerId}
              online={p.online}
              size="sm"
            />
            <div className="flight-seat-identity">
              <strong className="flight-seat-name">{p.displayName}</strong>
              <span className="flight-seat-sub">{p.luggage}</span>
            </div>
            {isSelected && <span className="flight-suspect-badge">NGHI PHẠM</span>}
            {!isSelected && isClueHit && <span className="flight-radar-hit-badge">KHỚP</span>}
          </div>
          <div className="flight-dossier-tags">
            <span className="flight-dossier-pill">{p.route}</span>
          </div>
        </button>
      )
    }

    return (
      <div
        key={p.passengerId}
        className={seatClasses}
        data-testid={`projector-seat-${p.passengerId}`}
      >
        <div className="flight-seat-headrest" aria-hidden="true" />
        <div className="flight-seat-top">
          <span className="flight-seat-code">{p.seatCode}</span>
          <ExplorerAvatar
            name={p.displayName}
            seed={p.passengerId}
            online={p.online}
            size="sm"
          />
          <div className="flight-seat-identity">
            <strong className="flight-seat-name">{p.displayName}</strong>
            <span className="flight-seat-sub">
              {p.luggage} · {p.route}
            </span>
          </div>
        </div>
        {(isSpy || (suspectVoteCounts && votes > 0)) && (
          <div className="flight-seat-reveal-row">
            {isSpy && <span className="flight-spy-reveal-pill">GIÁN ĐIỆP</span>}
            {suspectVoteCounts && (votes > 0 || isSpy) && (
              <span className="flight-seat-votes">{votes} phiếu chỉ điểm</span>
            )}
          </div>
        )}
      </div>
    )
  }

  // Group seats within a zone into authentic 2-2 airplane rows (A B | AISLE | C D)
  // For rows with 2 seats, place 1 on port (left) and 1 on starboard (right) for visual symmetry!
  const chunkRows = (list: FlightPassengerPublic[]) => {
    const rows: Array<{
      rowLabel: string
      left: FlightPassengerPublic[]
      right: FlightPassengerPublic[]
    }> = []
    for (let i = 0; i < list.length; i += 4) {
      const slice = list.slice(i, i + 4)
      const rowNum = slice[0]?.seatCode.replace(/[A-Z]/g, '') || String(rows.length + 1)
      if (slice.length === 2) {
        rows.push({
          rowLabel: rowNum.padStart(2, '0'),
          left: [slice[0]!],
          right: [slice[1]!],
        })
      } else {
        rows.push({
          rowLabel: rowNum.padStart(2, '0'),
          left: slice.slice(0, 2),
          right: slice.slice(2, 4),
        })
      }
    }
    return rows
  }

  return (
    <div
      className={`flight-cabin-shell mode-${mode}${compact ? ' is-compact' : ''}${spySet.size > 0 ? ' is-revealed' : ''}`}
      data-testid={mode === 'projector' ? 'projector-flight-cabin' : 'detective-flight-cabin'}
    >
      {/* Top-Down 2D Aircraft Nose Cone & Cockpit */}
      <div className="flight-fuselage-nose" aria-hidden="true">
        <div className="flight-cockpit-arch">
          <div className="flight-cockpit-windows">
            <span />
            <span />
            <span />
          </div>
          <div className="flight-fuselage-emblem">
            <GameIcon name="plane" size={15} />
            <span>KHOANG TÀU BAY · {passengers.length} HÀNH KHÁCH</span>
          </div>
        </div>
      </div>

      {/* Compact Clean Filter Bar for Detective Mode */}
      {mode === 'detective' && (
        <div className="flight-filter-bar" aria-label="Bộ lọc hồ sơ hành khách">
          <div className="flight-filter-zones" role="group" aria-label="Lọc theo khoang">
            <button
              type="button"
              className="flight-zone-pill"
              aria-pressed={zoneFilter === 'ALL'}
              onClick={() => {
                setZoneFilter('ALL')
                onFilterInteraction?.()
              }}
            >
              Tất cả ({passengers.length})
            </button>
            {zones.map((z) => (
              <button
                key={z}
                type="button"
                className="flight-zone-pill"
                aria-pressed={zoneFilter === z}
                onClick={() => {
                  setZoneFilter((cur) => (cur === z ? 'ALL' : z))
                  onFilterInteraction?.()
                }}
              >
                {z}
              </button>
            ))}
          </div>

          <div className="flight-filter-controls">
            <label className="flight-select-wrap">
              <span>Hành lý</span>
              <select
                value={luggageFilter}
                onChange={(e) => {
                  setLuggageFilter(e.target.value)
                  onFilterInteraction?.()
                }}
                aria-label="Lọc theo hành lý"
              >
                <option value="ALL">Mọi hành lý</option>
                {luggageOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="flight-select-wrap">
              <span>Tuyến bay</span>
              <select
                value={routeFilter}
                onChange={(e) => {
                  setRouteFilter(e.target.value)
                  onFilterInteraction?.()
                }}
                aria-label="Lọc theo tuyến bay"
              >
                <option value="ALL">Mọi tuyến bay</option>
                {routeOptions.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </label>

            <label className="flight-select-wrap flight-search-wrap">
              <span>Tìm nhanh</span>
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tên hoặc ghế..."
                aria-label="Tìm nhanh hành khách theo tên hoặc ghế"
              />
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                className="ghost-btn flight-clear-filter-btn"
                onClick={() => {
                  setZoneFilter('ALL')
                  setLuggageFilter('ALL')
                  setRouteFilter('ALL')
                  setSearchText('')
                }}
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fuselage Body with Swept 2D Wings, Side Portholes & 2-2 Aisle */}
      <div className="flight-aircraft-stage">
        <div className="flight-wing wing-left" aria-hidden="true">
          <span className="flight-engine-pod" />
        </div>
        <div className="flight-wing wing-right" aria-hidden="true">
          <span className="flight-engine-pod" />
        </div>

        <div className="flight-fuselage-body">
          <div className="flight-porthole-rail left" aria-hidden="true">
            {Array.from({ length: 8 }, (_, idx) => (
              <span key={idx} />
            ))}
          </div>
          <div className="flight-porthole-rail right" aria-hidden="true">
            {Array.from({ length: 8 }, (_, idx) => (
              <span key={idx} />
            ))}
          </div>

          {groupedByZone.length === 0 ? (
            <div className="flight-empty-filter">
              Không có hành khách khớp bộ lọc. Hãy bấm <b>Xóa lọc</b>.
            </div>
          ) : (
            <div className="flight-zones-stack">
              {groupedByZone.map(([zoneName, list]) => {
                const rows = chunkRows(list)
                return (
                  <section key={zoneName} className="flight-zone-section" aria-label={zoneName}>
                    <header className="flight-zone-heading">
                      <span className="flight-zone-tag">{zoneName}</span>
                      <span className="flight-zone-count">{list.length} ghế</span>
                    </header>

                    <div className="flight-aisle-rows">
                      {rows.map((row) => (
                        <div key={`${zoneName}-${row.rowLabel}`} className="flight-cabin-row">
                          <div className={`flight-row-side${row.left.length <= 1 ? ' is-single' : ''}`}>
                            {row.left.map((p) => renderSeat(p))}
                          </div>
                          <div className="flight-aisle-marker" aria-hidden="true">
                            <span>{row.rowLabel}</span>
                          </div>
                          <div className={`flight-row-side${row.right.length <= 1 ? ' is-single' : ''}`}>
                            {row.right.map((p) => renderSeat(p))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tail Cone & Horizontal Stabilizers */}
      <div className="flight-fuselage-tail" aria-hidden="true">
        <span className="flight-tail-wing left" />
        <span className="flight-tail-fin" />
        <span className="flight-tail-wing right" />
      </div>
    </div>
  )
}
