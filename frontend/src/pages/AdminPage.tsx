import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchGameUpdates, fetchUpdateRequests } from '../api/client'
import type { AdminKpi, GameUpdates, RequestStatus, RunResult, UpdateRequestPage } from '../api/types'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { AreaMessage } from '../components/StatusMessage'
import { ADMIN_PAGE_SIZE, REQUEST_STATUS_LABEL, tabOf, type AdminTab } from '../lib/admin'
import { sentRequestIds } from '../lib/updateRequests'
import { GameUpdatesTable } from './admin/GameUpdatesTable'
import { RequestsPager, RequestsTable } from './admin/RequestsTable'
import { dataOf, useAdminQuery, type QueryState } from './admin/useAdminQuery'

// 관리자 화면(/admin). 2026-12-13 FE 담당자 요청: 화면 구성은 v22 프로토타입의 관리자 부분,
// 모양은 지금 SETUP 프론트(v4.css). API는 명세 v0.3 3-6·3-7("v0.2와 같다"), 응답 모양은 v0.1 3-8과 팀 Mock으로 확인했다.
// v22와 다르게 하는 것(FE 담당자 결정 2026-12-13):
// - 로그인 화면이 없다. 로그인 API(P1)가 없고 관리자 인증은 공개 배포 전 협의라, 인증이 없다는 안내만 둔다
// - 요청의 처리 상태는 보기만 한다. 상태 변경 API(PATCH, P1)가 없다
// - 검색·필터·쪽은 서버(q, result, status, page)에 맡긴다. 줄 순서는 응답 순서 그대로다(v22는 FE가 정렬)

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
      <header className="adminhead">
        <div className="in">
          <Link className="logo" to="/">
            SETUP_
          </Link>
          <span className="adminmark">ADMIN</span>
          <span className="gnav">
            <Link className="adminback" to="/">
              사용자 화면으로
            </Link>
          </span>
        </div>
      </header>
      <main className="admin">
        <h1>서비스 운영 관리</h1>
        <p className="muted">게임별 리뷰 분석 업데이트와 사용자 요청을 확인해요. 모든 시각은 한국시간(KST)이에요.</p>
        <p className="adminnote" role="note">
          개발 단계라 관리자 인증이 없어요. 로그인과 권한 검사는 공개 배포 전에 정해요(협의 중).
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
                    <RequestsTable items={data.items} busy={busy} mine={props.mine} />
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
              <p>처리 상태를 바꾸는 API가 아직 없어 상태는 보기만 해요. 요청을 받아도 수집·분석이 자동으로 실행되지는 않아요.</p>
              <p>일반 사용자는 로그인 없이 요청할 수 있어요. '이 브라우저에서 보냄'은 이 창에서 보낸 요청에만 붙고, 새로고침하면 사라져요.</p>
            </div>
          )}
        </section>
        <p className="foot">SETUP · 관리자 화면 · 개발 단계라 테스트 데이터가 섞여 있을 수 있어요.</p>
      </main>
    </div>
  )
}

/** /admin. 탭은 주소(?tab=requests)에 둔다. 검색어는 잠깐 멈추면 보내고, 탭을 바꾸면 검색·필터·쪽을 처음으로 돌린다(v22와 같음) */
export function AdminPage() {
  const [params, setParams] = useSearchParams()
  const tab = tabOf(params.get('tab'))
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<number | null>(null)

  // 탭 제목(v22와 같음). 사용자 화면으로 돌아가면 원래 제목으로
  useEffect(() => {
    const before = document.title
    document.title = 'SETUP — 관리자'
    return () => {
      document.title = before
    }
  }, [])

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
    useCallback((signal: AbortSignal) => fetchGameUpdates({ q: gamesQuery, result }, signal), [gamesQuery, result]),
    `games:${gamesQuery}:${result ?? ''}`,
  )
  const requests = useAdminQuery(
    useCallback((signal: AbortSignal) => fetchUpdateRequests({ q: query, status, page, pageSize: ADMIN_PAGE_SIZE }, signal), [query, status, page]),
    onGames ? null : `requests:${query}:${status ?? ''}:${page}`,
  )

  const reset = () => {
    setSearch('')
    setQuery('')
    setFilter('')
    setPage(1)
    setExpanded(null)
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
        requests={onGames ? null : requests.state}
        search={search}
        onSearch={setSearch}
        filter={filter}
        onFilter={(value) => {
          setFilter(value)
          setPage(1)
        }}
        expanded={expanded}
        onToggle={(appId) => setExpanded((current) => (current === appId ? null : appId))}
        page={page}
        onPage={setPage}
        mine={sentRequestIds()}
        onRetry={() => {
          // 지금 탭의 표를 다시 받는다. 요청 탭에서 KPI(게임별 현황)도 실패했으면 함께 다시 받는다
          if (onGames || games.state.status === 'error') games.retry()
          if (!onGames) requests.retry()
        }}
      />
    </ErrorBoundary>
  )
}
