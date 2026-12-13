import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { isAspectId } from '../constants/aspects'
import { savePreferences, usePreferences, usePreferencesSaved } from '../lib/preferences'
import { ErrorBoundary } from './ErrorBoundary'
import { PreferenceDialog } from './PreferenceDialog'
import type { ShellContext } from './shellContext'

// 게임 화면의 탭. 순서와 구성은 화면 기준(v3)과 같다. 탭 이름은 이 목록 한 곳에서만 고친다.
// v3의 '속성별 평가'는 '요소별 평가'로 적는다(FE 담당자 결정 2026-12-12: 화면에 보이는 말은 '요소'로 통일. 주소와 내부 이름은 그대로)
// keepAspect: 이 두 탭은 지금 고른 요소를 주소(?aspect=)로 함께 쓴다. 둘 사이를 오가면 같은 요소를 이어서 본다(설계서 4-3절)
const TABS: { path: string; label: string; keepAspect?: boolean }[] = [
  { path: '', label: '게임 요약' },
  { path: '/aspects', label: '요소별 평가', keepAspect: true },
  { path: '/situations', label: '상황별 리뷰' },
  { path: '/detail', label: '상세 분석', keepAspect: true },
  { path: '/proscons', label: '장단점 상세' },
]

/** 추천 화면의 기록 상태(history state)에 두는 값 */
export interface RecommendNavState {
  /** 처음 기준을 고른 뒤라서 결과가 준비되면 결과 제목으로 초점을 옮긴다 */
  focusResults?: boolean
  /** 더 보기를 펼칠 때의 선호도 키. 뒤로 가기·새로고침 때 지금 선호도와 다르면 접는다(2단계 보완 A) */
  moreFor?: string
}

/** 모든 화면이 같이 쓰는 머리줄과 틀. 선호도 고르기 창도 여기서 띄운다. */
export function Shell() {
  const preferences = usePreferences()
  const saved = usePreferencesSaved()
  // 창을 연 화면의 주소. 뒤로 가기 등으로 다른 화면에 가면 창도 닫힌다
  const [requestedAt, setRequestedAt] = useState<string | null>(null)
  const { pathname, search } = useLocation()
  if (requestedAt !== null && requestedAt !== pathname) setRequestedAt(null)
  const open = requestedAt === pathname
  const navigate = useNavigate()
  const onRecommend = pathname === '/'
  const gameMatch = useMatch('/games/:appId/*')
  const appId = gameMatch?.params.appId
  // 요소별 평가·상세 분석에서 고른 요소. 두 탭의 주소에 실어 보낸다. 주소의 값이 올바른 요소일 때만
  const aspectParam = new URLSearchParams(search).get('aspect')
  const onAspectTab = /\/(aspects|detail)$/.test(pathname)
  const carriedAspect = onAspectTab && isAspectId(aspectParam) ? aspectParam : null
  const [query, setQuery] = useState('')

  // 좁은 화면에서 탭 줄은 가로로 넘긴다(v4.css, 스크롤 막대 없음). 주소가 바뀌면 지금 탭이 보이게 탭 줄만 옮긴다.
  // 375px에서 '장단점 상세'가 화면 밖에 있어 지금 어느 탭인지 보이지 않던 문제(8단계 통합 검증, ISSUE-076). 넓은 화면에서는 넘칠 일이 없어 움직이지 않는다
  const tabsRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = tabsRef.current
    const current = nav?.querySelector<HTMLElement>('a[aria-current="page"]')
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return
    // 탭 줄 안에서의 위치(스크롤된 만큼 더함)
    const left = current.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft
    if (left < nav.scrollLeft || left + current.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = left + current.offsetWidth - nav.clientWidth / 2 - current.offsetWidth / 2
    }
  }, [pathname])

  // 화면 스타일(v4.css)이 body 클래스로 추천 화면을 구분한다
  useEffect(() => {
    document.body.classList.toggle('onrec', onRecommend)
    return () => document.body.classList.remove('onrec')
  }, [onRecommend])

  return (
    <>
      <header>
        <div className="in">
          <Link className="logo" to="/" aria-label="SETUP 게임 추천 화면으로 이동">
            SETUP_
          </Link>
          {appId !== undefined && (
            <nav className="tabs" aria-label="게임 화면" ref={tabsRef}>
              {TABS.map((tab) => (
                <NavLink
                  key={tab.path}
                  to={`/games/${appId}${tab.path}${tab.keepAspect && carriedAspect ? `?aspect=${carriedAspect}` : ''}`}
                  end
                >
                  {tab.label}
                </NavLink>
              ))}
            </nav>
          )}
          <span className="gnav">
            {!onRecommend && (
              <input
                type="search"
                className="hsearch"
                placeholder="게임 검색"
                autoComplete="off"
                aria-label="게임 이름으로 검색"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  const value = query.trim()
                  if (event.key !== 'Enter' || !value) return
                  setQuery('')
                  navigate(`/?q=${encodeURIComponent(value)}`)
                }}
              />
            )}
            {(preferences !== null || !onRecommend) && (
              <button type="button" className="prefbtn" onClick={() => setRequestedAt(pathname)}>
                {preferences ? '선호도 변경' : '내 기준 고르기'}
              </button>
            )}
          </span>
        </div>
      </header>
      <main>
        {!saved && preferences && (
          // 적용은 됐지만 브라우저에 보관하지 못했을 때만 보인다
          <p className="savewarn" role="status">
            고른 기준은 지금 화면에 반영됐어요. 다만 이 브라우저에 저장하지 못해, 새로고침하면 다시 골라야 할 수 있어요.
          </p>
        )}
        <ErrorBoundary resetKey={pathname}>
          <Outlet context={{ openPreferences: () => setRequestedAt(pathname) } satisfies ShellContext} />
        </ErrorBoundary>
        <p className="foot">
          SETUP · Steam 한국어 리뷰 분석 서비스 · 개발 단계라 테스트 데이터가 섞여 있을 수 있어요.
          {/* v22처럼 아래쪽에 관리자 화면 링크를 둔다(2026-12-13 관리자 화면) */}
          <Link className="adminlink" to="/admin">
            관리자 화면
          </Link>
        </p>
      </main>
      {open && (
        <PreferenceDialog
          saved={preferences}
          // 지금은 사용자가 단추를 눌렀을 때만 창이 열리므로 늘 닫을 수 있다.
          // 처음 접속 때 창을 띄우는 방식이 바뀌면 이 값만 고친다
          dismissible
          onClose={() => setRequestedAt(null)}
          onApply={(next) => {
            const first = preferences === null
            savePreferences(next)
            setRequestedAt(null)
            // 처음 고르면 어디서 골랐든 추천 목록을 보여 준다(FE 담당자 결정 2026-12-12 저녁).
            // 이미 고른 기준을 바꾸면 지금 화면에 머문다: 추천 화면은 목록을 새로 받고, 게임 화면은 그 게임에 바뀐 기준을 반영한다
            if (first) {
              const state: RecommendNavState = { focusResults: true }
              // 추천 화면에서 처음 고르면 기록을 쌓지 않고 검색어(?q=)도 그대로 둔다
              navigate({ pathname: '/', search: onRecommend ? search : '' }, { replace: onRecommend, state })
            }
          }}
        />
      )}
    </>
  )
}
