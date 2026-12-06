import React, { useMemo, useState } from 'react'
import type { FlightPassengerPublic } from '../../../../packages/contracts/index.ts'
import { ExplorerAvatar, GameIcon } from './GameIcons.tsx'

export interface FlightCabinMapProps {
  passengers: ReadonlyArray<FlightPassengerPublic>
  mode: 'projector' | 'detective'
  selectedSuspectIds?: ReadonlyArray<string>
  revealedSpyIds?: ReadonlyArray<string>
  suspectVoteCounts?: Record<string, number>
  disabled?: boolean
  compact?: boolean
  onToggleSuspect?: (passengerId: string) => void
}

export function FlightCabinMap({
  passengers,
  mode,
  selectedSuspectIds = [],
  revealedSpyIds,
  suspectVoteCounts,
  disabled = false,
  compact = false,
  onToggleSuspect,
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

  return (
    <div
      className={`flight-cabin-shell mode-${mode}${compact ? ' is-compact' : ''}${spySet.size > 0 ? ' is-revealed' : ''}`}
      data-testid={mode === 'projector' ? 'projector-flight-cabin' : 'detective-flight-cabin'}
    >
      {/* 2D Illustrated Sky & Fuselage Header */}
      <div className="flight-fuselage-nose" aria-hidden="true">
        <div className="flight-cloud cloud-a" />
        <div className="flight-cloud cloud-b" />
        <div className="flight-cockpit-arch">
          <div className="flight-cockpit-windows">
            <span />
            <span />
            <span />
          </div>
          <div className="flight-fuselage-emblem">
            <GameIcon name="plane" size={16} />
            <span>CHUYẾN BAY HÒA BÌNH · {passengers.length} HÀNH KHÁCH</span>
          </div>
        </div>
      </div>

      {/* Detective Filter Bar (essential for 50-student classes on 390x844 mobile) */}
      {mode === 'detective' && (
        <div className="flight-filter-bar" aria-label="Bộ lọc hồ sơ hành khách">
          <div className="flight-filter-zones" role="group" aria-label="Lọc theo khoang">
            <button
              type="button"
              className="flight-zone-pill"
              aria-pressed={zoneFilter === 'ALL'}
              onClick={() => setZoneFilter('ALL')}
            >
              Tất cả ({passengers.length})
            </button>
            {zones.map((z) => (
              <button
                key={z}
                type="button"
                className="flight-zone-pill"
                aria-pressed={zoneFilter === z}
                onClick={() => setZoneFilter((cur) => (cur === z ? 'ALL' : z))}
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
                onChange={(e) => setLuggageFilter(e.target.value)}
                aria-label="Lọc theo hành lý"
              >
                <option value="ALL">Mọi vật phẩm</option>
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
                onChange={(e) => setRouteFilter(e.target.value)}
                aria-label="Lọc theo tuyến bay"
              >
                <option value="ALL">Mọi tuyến nối chuyến</option>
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
                placeholder="Tên, ghế (1A)..."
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

      {/* Fuselage Body with Wings & Cabin Zones */}
      <div className="flight-fuselage-body">
        <div className="flight-wing wing-left" aria-hidden="true" />
        <div className="flight-wing wing-right" aria-hidden="true" />

        {groupedByZone.length === 0 ? (
          <div className="flight-empty-filter">
            Không có hành khách nào khớp bộ lọc hiện tại. Hãy bấm <b>Xóa lọc</b> để xem lại toàn khoang.
          </div>
        ) : (
          <div className="flight-zones-stack">
            {groupedByZone.map(([zoneName, list]) => (
              <section key={zoneName} className="flight-zone-section" aria-label={zoneName}>
                <header className="flight-zone-heading">
                  <span className="flight-zone-tag">{zoneName}</span>
                  <span className="flight-zone-count">{list.length} ghế</span>
                </header>

                <div className="flight-seats-grid">
                  {list.map((p) => {
                    const isSelected = selectedSet.has(p.passengerId)
                    const isSpy = spySet.has(p.passengerId)
                    const votes = suspectVoteCounts?.[p.passengerId] ?? 0
                    const seatClasses = [
                      'flight-seat-card',
                      isSelected ? 'is-selected' : '',
                      isSpy ? 'is-spy' : '',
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
                                {p.isNpc ? 'Đại biểu đoàn' : 'Hành khách lớp'}
                              </span>
                            </div>
                            {isSelected && (
                              <span className="flight-suspect-badge">
                                <GameIcon name="radar" size={12} />
                                Nghi phạm
                              </span>
                            )}
                          </div>
                          <div className="flight-dossier-tags">
                            <span className="flight-dossier-pill">
                              <GameIcon name="luggage" size={12} />
                              {p.luggage}
                            </span>
                            <span className="flight-dossier-pill">
                              <GameIcon name="ticket" size={12} />
                              {p.route}
                            </span>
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
                          {isSpy && (
                            <span className="flight-spy-reveal-pill">
                              <GameIcon name="shield-alert" size={12} />
                              GIÁN ĐIỆP
                            </span>
                          )}
                        </div>
                        {suspectVoteCounts && (votes > 0 || isSpy) && (
                          <div className="flight-seat-votes">
                            {votes} phiếu chỉ điểm
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Tail Fin */}
      <div className="flight-fuselage-tail" aria-hidden="true">
        <span className="flight-tail-fin" />
      </div>
    </div>
  )
}
