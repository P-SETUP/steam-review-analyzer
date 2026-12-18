import { useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { savePreferences, usePreferences, usePreferencesSaved } from '../lib/preferences'
import { ErrorBoundary } from './ErrorBoundary'
import { Icon } from './Icon'
import { PreferenceDialog } from './PreferenceDialog'
import type { ShellContext } from './shellContext'

/** 모든 화면이 같이 쓰는 위·아래 틀. 선호도 조사 대화상자도 여기서 띄운다. */
export function Shell() {
  const preferences = usePreferences()
  const saved = usePreferencesSaved()
  // 사용자가 조사를 연 화면의 주소. 뒤로 가기 등으로 다른 화면에 가면 대화상자도 닫힌다
  const [requestedAt, setRequestedAt] = useState<string | null>(null)
  const { pathname } = useLocation()
  // 떠난 화면의 요청은 지운다. 남겨 두면 앞으로 가기로 돌아왔을 때 대화상자가 다시 열린다
  if (requestedAt !== null && requestedAt !== pathname) setRequestedAt(null)
  const requested = requestedAt === pathname
  const setRequested = (value: boolean) => setRequestedAt(value ? pathname : null)
  const navigate = useNavigate()
  const onSearchPage = pathname === '/'
  // 추천 화면에 처음 왔고 저장된 선호도가 없으면 조사를 먼저 연다
  const forced = onSearchPage && preferences === null
  const open = requested || forced

  return (
    <>
      <header className="topbar">
        <nav className="nav" aria-label="주 메뉴">
          <Link className="brand" to="/" aria-label="SETUP 게임 검색으로 이동">
            SETUP<span>_</span>
          </Link>
          <div className="nav-actions">
            {!onSearchPage && (
              <Link className="nav-link" to="/">
                <Icon name="search" />
                게임 검색
              </Link>
            )}
            <button type="button" className="nav-link" onClick={() => setRequested(true)}>
              <Icon name="sliders" />
              {preferences ? '선호도 수정' : '선호도 조사'}
            </button>
          </div>
        </nav>
      </header>
      <main className="container">
        {!saved && preferences && (
          // 적용은 됐지만 브라우저에 보관하지 못했을 때만 보인다. 다음 저장이 성공하면 사라진다
          <p className="notice" role="status">
            선호도는 지금 추천에 반영됐어요. 다만 이 브라우저에 저장하지 못해, 새로고침하면 다시 설정해야 하거나 이전에 저장한 선호도로 돌아갈 수
            있어요.
          </p>
        )}
        <ErrorBoundary resetKey={pathname}>
          <Outlet context={{ openPreferences: () => setRequested(true) } satisfies ShellContext} />
        </ErrorBoundary>
        <footer className="footer">
          <strong>SETUP</strong> · Steam 한국어 리뷰 분석 서비스
          <br />
          개발 단계 · 실제 Steam 리뷰 기반 분석 데이터와 기능 검증용 가상 데이터를 함께 사용하고 있습니다.
        </footer>
      </main>
      {open && (
        <PreferenceDialog
          saved={preferences}
          dismissible={!forced}
          onClose={() => setRequested(false)}
          onApply={(next) => {
            savePreferences(next)
            setRequested(false)
            if (!onSearchPage) navigate('/')
          }}
        />
      )}
    </>
  )
}
