import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { PlayerRoomSnapshot } from '../../../packages/contracts/index.ts'
import './studio.css'
import { RehearsalStudio } from './features/host/RehearsalStudio.tsx'
import { HostAdminScreen, HostRoomConsole } from './features/host/HostAdminAndRoom.tsx'
import { JoinScreen } from './features/join/JoinScreen.tsx'
import { PlayerScreen } from './features/player/PlayerScreen.tsx'
import { ProjectorScreen } from './features/projector/ProjectorScreen.tsx'

function AppRouter() {
  const [loc, setLoc] = useState<{ pathname: string; search: string }>(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }))
  const [bootPlayerSnap, setBootPlayerSnap] = useState<PlayerRoomSnapshot | null>(null)

  useEffect(() => {
    const onPopState = () => {
      setLoc({ pathname: window.location.pathname, search: window.location.search })
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to)
    setLoc({ pathname: window.location.pathname, search: window.location.search })
    window.scrollTo({ top: 0 })
  }, [])

  const { pathname, search } = loc
  const params = new URLSearchParams(search)

  // /admin
  if (pathname === '/admin') {
    return <HostAdminScreen onOpenRoom={(roomId) => navigate(`/host/${encodeURIComponent(roomId)}`)} />
  }

  // /host/:roomId
  const hostMatch = pathname.match(/^\/host\/([^/]+)\/?$/)
  if (hostMatch) {
    const roomId = decodeURIComponent(hostMatch[1]!)
    return <HostRoomConsole roomId={roomId} onBackToAdmin={() => navigate('/admin')} />
  }

  // /screen/:roomId?token=...
  const screenMatch = pathname.match(/^\/screen\/([^/]+)\/?$/)
  if (screenMatch) {
    const roomId = decodeURIComponent(screenMatch[1]!)
    const token = params.get('token')
    return <ProjectorScreen roomId={roomId} screenToken={token} />
  }

  // /join
  if (pathname === '/join') {
    const pin = params.get('pin') ?? ''
    return (
      <JoinScreen
        initialPin={pin}
        onJoined={(roomId, snap) => {
          setBootPlayerSnap(snap)
          navigate(`/play/${encodeURIComponent(roomId)}`)
        }}
      />
    )
  }

  // /play/:roomId
  const playMatch = pathname.match(/^\/play\/([^/]+)\/?$/)
  if (playMatch) {
    const roomId = decodeURIComponent(playMatch[1]!)
    return (
      <PlayerScreen
        roomId={roomId}
        initialSnapshot={bootPlayerSnap?.roomId === roomId ? bootPlayerSnap : null}
        onExitToJoin={() => navigate('/join')}
      />
    )
  }

  // Default `/`: Preserves RehearsalStudio baseline + navigation entrypoints to /admin and /join
  return (
    <RehearsalStudio
      onOpenAdmin={() => navigate('/admin')}
      onOpenJoin={() => navigate('/join')}
    />
  )
}

const rootEl = document.getElementById('root')
if (rootEl) {
  createRoot(rootEl).render(<AppRouter />)
}
