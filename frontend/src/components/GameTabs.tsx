import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Icon, type IconName } from './Icon'

// end가 false인 메뉴는 하위 주소(상세 분석의 내부 탭)에서도 선택 표시가 유지된다
const TABS: { path: string; label: string; icon: IconName; end: boolean }[] = [
  { path: '', label: '홈 화면', icon: 'home', end: true },
  { path: '/beginner-guide', label: '입문 가이드', icon: 'book', end: true },
  { path: '/complaints', label: '주요 불만', icon: 'message', end: true },
  { path: '/analysis', label: '상세 분석', icon: 'chart', end: false },
]

/** 게임 화면 사이를 오가는 메뉴. 상세 분석은 A안(메뉴 하나 + 내부 탭)이다. */
export function GameTabs({ appId }: { appId: number }) {
  const navRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  // 좁은 화면에서는 메뉴가 가로로 넘친다. 지금 화면의 메뉴가 가려져 있으면 메뉴 줄 안에서만 밀어 보여 준다(페이지는 움직이지 않는다)
  useEffect(() => {
    const nav = navRef.current
    const active = nav?.querySelector<HTMLElement>('.game-tab.active')
    if (!nav || !active) return
    const box = nav.getBoundingClientRect()
    const item = active.getBoundingClientRect()
    const overRight = item.right - box.right
    const overLeft = box.left - item.left
    if (overRight > 0) nav.scrollLeft += overRight
    else if (overLeft > 0) nav.scrollLeft -= overLeft
  }, [pathname])

  return (
    <nav className="game-tabs" aria-label="게임 상세 메뉴" ref={navRef}>
      {TABS.map((tab) => (
        <NavLink key={tab.path} to={`/games/${appId}${tab.path}`} end={tab.end} className="game-tab">
          <Icon name={tab.icon} />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
