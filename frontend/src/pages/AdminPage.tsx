import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, fetchGameUpdates, fetchUpdateRequests, patchUpdateRequestStatus } from '../api/client'
import type { AdminKpi, GameUpdates, RequestStatus, RunResult, UpdateRequestItem, UpdateRequestPage } from '../api/types'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { AreaMessage } from '../components/StatusMessage'
import { ADMIN_PAGE_SIZE, REQUEST_STATUS_LABEL, statusChangeErrorMessage, tabOf, type AdminTab } from '../lib/admin'
import { clearAdminSession, readAdminSession, saveAdminSession, type AdminSession } from '../lib/adminAuth'
import { sentRequestIds } from '../lib/updateRequests'
import { AdminHeader } from './admin/AdminHeader'
import { AdminLogin } from './admin/AdminLogin'
import { GameUpdatesTable } from './admin/GameUpdatesTable'
import { RequestsPager, RequestsTable, type StatusNote } from './admin/RequestsTable'
import { dataOf, useAdminQuery, type QueryState } from './admin/useAdminQuery'

// 관리자 화면(/admin). 2026-12-13 FE 담당자 요청: 화면 구성은 v22 프로토타입의 관리자 부분,
// 모양은 지금 SETUP 프론트(v4.css). API는 명세 v0.3 3-6·3-7("v0.2와 같다"), 응답 모양은 v0.1 3-8과 팀 Mock으로 확인했다.
// v22와 다르게 하는 것(FE 담당자 결정 2026-12-13):
// - 로그인 화면이 없다. 로그인 API(P1)가 없고 관리자 인증은 공개 배포 전 협의라, 인증이 없다는 안내만 둔다
// - 요청의 처리 상태는 보기만 한다. 상태 변경 API(PATCH, P1)가 없다
// - 검색·필터·쪽은 서버(q, result, status, page)에 맡긴다. 줄 순서는 응답 순서 그대로다(v22는 FE가 정렬)
// 2026-12-15 바뀜(서현 요청, 백엔드와 협의한 두 기능, experiments/admin-api-spec.md): 위 두 줄 대신
// - 관리자 로그인. /admin은 로그인해야 목록을 보인다(명세 5절 A안 기준. B안 서버에서도 그대로 동작). 토큰은 sessionStorage
// - 요청 목록의 '상태 변경' 칸에서 처리 상태를 바꾼다(PATCH). 성공하면 그 줄만 응답으로 바꾸고 KPI를 다시 받는다(명세 3절)
// - 관리자 API가 401을 주면 토큰을 지우고 로그인 화면으로 돌아간다(명세 1절)

const SEARCH_DELAY_MS = 300

const RESULT_OPTIONS: { value: '' | RunResult; label: string }[] = [
  { value: '', label: '전체 결과' },
  { value: 'success', label: '성공' },
  { value: 'failed', label: '실패' },
]
const STATUS_OPTIONS: { value: '' | RequestStatus; label: string }[] = [
  { value: '', label: '전체 상태' },
  ...(['pending', 'progress', 'done'] as const).map((value) => ({ value, label: REQUEST_STATUS_LABEL[value] })),
]

export interface AdminViewProps {
  tab: AdminTab
  onTab: (tab: AdminTab) => void
  /** 게임별 현황. KPI도 이 응답에서 읽는다(요청 탭에서도) */
  games: QueryState<GameUpdates>
  /** 요청 목록. 게임 탭에서는 null */
  requests: QueryState<UpdateRequestPage> | null
  search: string
  onSearch: (value: string) => void
  /** '' = 전체 */
  filter: string
  onFilter: (value: string) => void
  expanded: number | null
  onToggle: (appId: number) => void
  page: number
  onPage: (page: number) => void
  /** 이 브라우저에서 보낸 요청 번호 */
  mine: ReadonlySet<string>
  onRetry: () => void
  onLogout: () => void
  /** 요청 처리 상태 바꾸기(요청 탭) */
  onStatusChange: (item: UpdateRequestItem, status: RequestStatus) => void
  /** 지금 상태를 바꾸는 요청 번호 */
  statusSaving: string | null
  statusNote: StatusNote | null
}

function KpiCard({ label, value, unit, note, warn = false }: { label: string; value: number | null; unit: string; note: string; warn?: boolean }) {
  return (
    <div className={warn ? 'kpi warn' : 'kpi'}>
      <small>{label}</small>
      <strong>
        {value === null ? '—' : value.toLocaleString('ko-KR')}
        <span>{unit}</span>
      </strong>
      <p>{note}</p>
    </div>
  )
}

/** KPI 3개. 응답의 kpi 그대로(검색·필터와 관계없는 전체 기준). 아직 없거나 실패하면 숫자 대신 줄표 */
function KpiRow({ kpi }: { kpi: AdminKpi | null }) {
  return (
    <div className="kpis">
      <KpiCard label="관리 대상 게임" value={kpi?.managed_game_count ?? null} unit="개" note="관리 대상 전체" />
      <KpiCard label="최근 실행 실패" value={kpi?.failed_game_count ?? null} unit="개" note="마지막 실행 기준" warn={(kpi?.failed_game_count ?? 0) > 0} />
      <KpiCard label="미처리 요청" value={kpi?.open_request_count ?? null} unit="건" note="접수·처리 중" />
    </div>
  )
}

/** 표 자리: 처음 받는 중이면 안내, 실패면 안내와 다시 시도, 받은 값(받는 중이면 이전 값)이 있으면 표 */
function PanelBody<T>({ state, onRetry, children }: { state: QueryState<T>; onRetry: () => void; children: (data: T, busy: boolean) => ReactNode }) {
  if (state.status === 'error') {
    return (
      <AreaMessage title="관리자 정보를 불러오지 못했어요" detail={state.message}>
        {state.retryable && (
          <button type="button" className="retry" onClick={onRetry}>
            다시 시도
          </button>
        )}
      </AreaMessage>
    )
  }
  const data = dataOf(state)
  if (data === null) return <AreaMessage title="관리자 정보를 불러오는 중이에요" loading />
  return <>{children(data, state.status === 'loading')}</>
}

/** 관리자 화면 전체(조회 결과와 조작을 받아 그리기만 한다) */
export function AdminView(props: AdminViewProps) {
  const { tab, games, requests, search, filter, onRetry } = props
  const onGames = tab === 'games'
  const options = onGames ? RESULT_OPTIONS : STATUS_OPTIONS
  return (
    <div className="adminpage">
      <AdminHeader onLogout={props.onLogout} />
      <main className="admin">
        <h1>서비스 운영 관리</h1>
        <p className="muted">게임별 리뷰 분석 업데이트와 사용자 요청을 확인해요. 모든 시각은 한국시간(KST)이에요.</p>
        <p className="adminnote" role="note">
          관리자로 로그인했어요. 이 창을 닫거나 로그아웃하면 다시 로그인해야 해요.
        </p>
        <KpiRow kpi={dataOf(games)?.kpi ?? null} />
        <nav className="admintabs" aria-label="관리 메뉴">
          <button type="button" aria-pressed={onGames} onClick={() => props.onTab('games')}>
            게임 업데이트 관리
          </button>
          <button type="button" aria-pressed={!onGames} onClick={() => props.onTab('requests')}>
            사용자 요청 관리
          </button>
        </nav>
        <section className="adminpanel">
          <div className="apanelhead">
            <div>
              <h2>{onGames ? '게임별 업데이트 현황' : '사용자 업데이트 요청'}</h2>
              <p className="muted">{onGames ? '최근 수집 성공과 분석 반영을 구분해 확인해요.' : '게임별 요청 접수 시각과 처리 상태를 확인해요.'}</p>
            </div>
            <div className="atools">
              <input
                type="search"
                value={search}
                onChange={(event) => props.onSearch(event.target.value)}
                autoComplete="off"
                placeholder="게임 이름 또는 App ID"
                aria-label="게임 이름 또는 App ID로 검색"
              />
              <select value={filter} onChange={(event) => props.onFilter(event.target.value)} aria-label={onGames ? '최근 실행 결과로 거르기' : '처리 상태로 거르기'}>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {onGames ? (
            <PanelBody state={games} onRetry={onRetry}>
              {(data, busy) => <GameUpdatesTable items={data.items} busy={busy} expanded={props.expanded} onToggle={props.onToggle} />}
            </PanelBody>
          ) : (
            requests && (
              <PanelBody state={requests} onRetry={onRetry}>
                {(data, busy) => (
                  <>
                    <RequestsTable
                      items={data.items}
                      busy={busy}
                      mine={props.mine}
                      onStatus={props.onStatusChange}
                      saving={props.statusSaving}
                      note={props.statusNote}
                    />
                    <RequestsPager total={data.total} page={props.page} pageSize={ADMIN_PAGE_SIZE} shown={data.items.length} onPage={props.onPage} />
                  </>
                )}
              </PanelBody>
            )
          )}
          {onGames ? (
            <p className="afoot">최근 실행에 실패해도 마지막으로 성공한 수집 시각과 분석 반영 시각은 그대로예요.</p>
          ) : (
            <div className="afoot">
              <p>처리 상태는 '상태 변경' 칸에서 바꿔요. 완료로 바꿔도 수집·분석은 실행되지 않고, 수집·반영 시각도 그대로예요.</p>
              <p>요청을 받아도 수집·분석이 자동으로 실행되지는 않아요.</p>
              <p>일반 사용자는 로그인 없이 요청할 수 있어요. '이 브라우저에서 보냄'은 이 창에서 보낸 요청에만 붙고, 새로고침하면 사라져요.</p>
            </div>
          )}
        </section>
        <p className="foot">SETUP · 관리자 화면 · 개발 단계라 테스트 데이터가 섞여 있을 수 있어요.</p>
      </main>
    </div>
  )
}

const EXPIRED = '로그인이 만료됐어요. 다시 로그인해 주세요.'
/** '접수로', '처리 중으로', '완료로' */
const TO_PARTICLE: Record<RequestStatus, string> = { pending: '로', progress: '으로', done: '로' }

/** 관리자 API의 401(토큰 없음·만료, 명세 1절)이면 알린 뒤 같은 오류를 그대로 넘긴다 */
function on401<T>(promise: Promise<T>, onExpired: () => void): Promise<T> {
  return promise.catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) onExpired()
    throw error
  })
}

/** 받은 목록에 상태 변경 응답(그 줄)을 덮어 보인다. 목록을 새로 받으면(base가 달라지면) 덮지 않는다 */
function withPatched(state: QueryState<UpdateRequestPage>, patched: { base: UpdateRequestPage; rows: Record<string, UpdateRequestItem> } | null) {
  const data = dataOf(state)
  if (!patched || data === null || data !== patched.base) return state
  const next = { ...data, items: data.items.map((item) => patched.rows[item.request_id] ?? item) }
  return state.status === 'ready' ? { status: 'ready' as const, data: next } : { status: 'loading' as const, previous: next }
}

/**
 * /admin. 저장된 로그인 정보가 없으면 로그인 화면, 있으면 관리 화면.
 * 로그아웃 = 저장한 토큰 지우기(명세 1절: 로그아웃 API 없음). 401이면 지우고 만료 안내와 함께 로그인 화면으로
 */
export function AdminPage() {
  const [session, setSession] = useState<AdminSession | null>(() => readAdminSession())
  const [notice, setNotice] = useState<string | null>(null)

  // 탭 제목(v22와 같음). 사용자 화면으로 돌아가면 원래 제목으로
  useEffect(() => {
    const before = document.title
    document.title = 'SETUP — 관리자'
    return () => {
      document.title = before
    }
  }, [])

  const signOut = useCallback((message: string) => {
    clearAdminSession()
    setSession(null)
    setNotice(message)
  }, [])
  const onLogout = useCallback(() => signOut('로그아웃했어요.'), [signOut])
  const onExpired = useCallback(() => signOut(EXPIRED), [signOut])

  if (session === null) {
    return (
      <AdminLogin
        notice={notice}
        onLoggedIn={(next) => {
          saveAdminSession(next)
          setNotice(null)
          setSession(next)
        }}
      />
    )
  }
  return <AdminConsole token={session.token} onLogout={onLogout} onExpired={onExpired} />
}

/** 로그인한 뒤의 관리 화면. 탭은 주소(?tab=requests)에 둔다. 검색어는 잠깐 멈추면 보내고, 탭을 바꾸면 검색·필터·쪽을 처음으로 돌린다(v22와 같음) */
function AdminConsole({ token, onLogout, onExpired }: { token: string; onLogout: () => void; onExpired: () => void }) {
  const [params, setParams] = useSearchParams()
  const tab = tabOf(params.get('tab'))
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const savingRef = useRef(false)
  const [note, setNote] = useState<StatusNote | null>(null)
  const [patched, setPatched] = useState<{ base: UpdateRequestPage; rows: Record<string, UpdateRequestItem> } | null>(null)

  // 입력을 잠깐 멈추면 검색한다. 지울 때도 같다. 검색어가 바뀌면 요청 목록은 첫 쪽부터
  useEffect(() => {
    if (search === query) return
    const timer = window.setTimeout(() => {
      setQuery(search)
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [search, query])

  const onGames = tab === 'games'
  const result = onGames && filter ? (filter as RunResult) : undefined
  const status = !onGames && filter ? (filter as RequestStatus) : undefined
  const gamesQuery = onGames ? query : ''
  const games = useAdminQuery(
    useCallback((signal: AbortSignal) => on401(fetchGameUpdates({ q: gamesQuery, result }, signal, token), onExpired), [gamesQuery, result, token, onExpired]),
    `games:${gamesQuery}:${result ?? ''}`,
  )
  const requests = useAdminQuery(
    useCallback(
      (signal: AbortSignal) => on401(fetchUpdateRequests({ q: query, status, page, pageSize: ADMIN_PAGE_SIZE }, signal, token), onExpired),
      [query, status, page, token, onExpired],
    ),
    onGames ? null : `requests:${query}:${status ?? ''}:${page}`,
  )

  const reset = () => {
    setSearch('')
    setQuery('')
    setFilter('')
    setPage(1)
    setExpanded(null)
    setNote(null)
  }

  // 상태 바꾸기(명세 3절). 한 번에 하나만 보낸다. 성공 응답이 와야 그 줄을 바꾸고 KPI(미처리 요청 수)를 다시 받는다.
  // 실패하면 줄은 서버 값 그대로 두고 그 줄에 안내한다. 401이면 로그인 화면으로
  const changeStatus = async (item: UpdateRequestItem, next: RequestStatus) => {
    if (savingRef.current) return
    const base = dataOf(requests.state)
    if (base === null) return
    savingRef.current = true
    setSaving(item.request_id)
    setNote(null)
    try {
      const updated = await patchUpdateRequestStatus(item.request_id, next, token)
      setPatched((before) => ({ base, rows: { ...(before?.base === base ? before.rows : {}), [updated.request_id]: updated } }))
      setNote({ requestId: item.request_id, kind: 'ok', text: `처리 상태를 '${REQUEST_STATUS_LABEL[updated.status]}'${TO_PARTICLE[updated.status]} 바꿨어요.` })
      games.retry()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onExpired()
        return
      }
      setNote({ requestId: item.request_id, kind: 'error', text: statusChangeErrorMessage(error) })
    } finally {
      savingRef.current = false
      setSaving(null)
    }
  }

  return (
    <ErrorBoundary resetKey={tab}>
      <AdminView
        tab={tab}
        onTab={(next) => {
          if (next === tab) return
          reset()
          setParams(next === 'requests' ? { tab: 'requests' } : {})
        }}
        games={games.state}
        requests={onGames ? null : withPatched(requests.state, patched)}
        search={search}
        onSearch={setSearch}
        filter={filter}
        onFilter={(value) => {
          setFilter(value)
          setPage(1)
          setNote(null)
        }}
        expanded={expanded}
        onToggle={(appId) => setExpanded((current) => (current === appId ? null : appId))}
        page={page}
        onPage={(next) => {
          setPage(next)
          setNote(null)
        }}
        mine={sentRequestIds()}
        onLogout={onLogout}
        onStatusChange={(item, next) => void changeStatus(item, next)}
        statusSaving={saving}
        statusNote={note}
        onRetry={() => {
          // 지금 탭의 표를 다시 받는다. 요청 탭에서 KPI(게임별 현황)도 실패했으면 함께 다시 받는다
          if (onGames || games.state.status === 'error') games.retry()
          if (!onGames) requests.retry()
        }}
      />
    </ErrorBoundary>
  )
}
