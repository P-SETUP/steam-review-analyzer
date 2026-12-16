import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameDetail, GameUpdateItem, GameUpdates, UpdateRequestItem, UpdateRequestPage } from '../api/types'
import { UpdateRequest } from '../components/UpdateRequest'
import { formatKst } from '../lib/format'
import { AdminPage, AdminView, type AdminViewProps } from './AdminPage'
import { AdminLoginView, type AdminLoginViewProps } from './admin/AdminLogin'
import type { QueryState } from './admin/useAdminQuery'
import { GameHero } from './summary/GameHero'

// 관리자 화면(2026-12-13 FE 담당자 요청): 화면 구성은 v22 프로토타입의 관리자 부분,
// 모양은 지금 SETUP 프론트. FE 담당자 결정(2026-12-13): 로그인 화면 없이 안내만, 처리 상태는 보기만, 게임 화면 위쪽에 업데이트 요청 줄.
// 2026-12-15 바뀜(서현 요청, 백엔드와 협의한 두 기능): 관리자 로그인과 요청 상태 변경(experiments/admin-api-spec.md).
// 그래서 '로그인 없음'·'보기만'을 확인하던 시험 3개를 새 동작을 확인하는 시험으로 바꿨다(기록 docs/TASKS.md 2026-12-15).
// 정적 렌더링으로 글자와 구조를 본다. 누름·요청·화면 너비는 브라우저 검사에서 따로 본다. 값은 FE가 지어낸 시험용이다.

const noop = () => {}
// 정적 렌더링은 작은따옴표와 &를 문자 참조로 적는다. 글자만 볼 때는 되돌린다
const textOf = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const countOf = (html: string, part: string) => html.split(part).length - 1

function game(over: Partial<GameUpdateItem> = {}): GameUpdateItem {
  return {
    app_id: 1627720,
    name_ko: 'P의 거짓',
    last_collected_at: '2026-12-12T05:28:45+09:00',
    last_published_at: '2026-12-12T05:40:00+09:00',
    last_new_review_count: 42,
    last_run_result: 'failed',
    open_request_count: 1,
    recent_runs: [
      { run_at: '2026-12-13T03:00:00+09:00', result: 'failed', new_review_count: 0, error_summary: '[시험] 수집 응답 시간 초과' },
      { run_at: '2026-12-12T05:20:00+09:00', result: 'success', new_review_count: 42, error_summary: null },
    ],
    ...over,
  }
}
const never = game({
  app_id: 9999002,
  name_ko: '[테스트] 분석 전 게임',
  last_collected_at: null,
  last_published_at: null,
  last_new_review_count: 0,
  last_run_result: null,
  open_request_count: 0,
  recent_runs: [],
})
const updates = (items: GameUpdateItem[] = [game(), never]): GameUpdates => ({
  kpi: { managed_game_count: 9, failed_game_count: 1, open_request_count: 3 },
  items,
})
function request(id: string, over: Partial<UpdateRequestItem> = {}): UpdateRequestItem {
  return { request_id: id, app_id: 578080, name_ko: '배틀그라운드', requested_at: '2026-12-06T21:10:00+09:00', requester_type: 'anonymous', status: 'pending', ...over }
}
const page = (items: UpdateRequestItem[], total = items.length, pageNo = 1): UpdateRequestPage => ({ total, page: pageNo, page_size: 10, items })
const ready = <T,>(data: T): QueryState<T> => ({ status: 'ready', data })

function view(over: Partial<AdminViewProps> = {}) {
  const props: AdminViewProps = {
    tab: 'games',
    onTab: noop,
    games: ready(updates()),
    requests: null,
    search: '',
    onSearch: noop,
    filter: '',
    onFilter: noop,
    expanded: null,
    onToggle: noop,
    page: 1,
    onPage: noop,
    mine: new Set<string>(),
    onRetry: noop,
    onLogout: noop,
    onStatusChange: noop,
    statusSaving: null,
    statusNote: null,
    ...over,
  }
  return renderToStaticMarkup(
    <MemoryRouter>
      <AdminView {...props} />
    </MemoryRouter>,
  )
}
const requestsView = (requests: QueryState<UpdateRequestPage>, over: Partial<AdminViewProps> = {}) => view({ tab: 'requests', requests, ...over })

describe('관리자 화면의 틀', () => {
  const html = view()

  it('위쪽 줄: SETUP_ 로고와 ADMIN 표시, 사용자 화면으로 돌아가는 링크', () => {
    expect(html).toMatch(/<header class="adminhead">[\s\S]*<a class="logo" href="\/"[^>]*>SETUP_<\/a>/)
    expect(textOf(html)).toContain('ADMIN')
    expect(html).toMatch(/<a class="adminback" href="\/"[^>]*>사용자 화면으로<\/a>/)
  })

  it('제목과 설명(v22 문구, 모든 시각은 KST)', () => {
    expect(html).toContain('<h1>서비스 운영 관리</h1>')
    expect(textOf(html)).toContain('게임별 리뷰 분석 업데이트와 사용자 요청을 확인해요. 모든 시각은 한국시간(KST)이에요.')
  })

  it('로그인한 뒤의 관리 화면: 위쪽 줄에 로그아웃 단추 하나, 로그인 상태 안내. 비밀번호 칸이나 테스트 계정은 없다', () => {
    expect(html).toMatch(/<header class="adminhead">[\s\S]*<button type="button" class="adminout">로그아웃<\/button>[\s\S]*<\/header>/)
    expect(countOf(html, '로그아웃</button>')).toBe(1)
    expect(textOf(html)).toContain('관리자로 로그인했어요. 이 창을 닫거나 로그아웃하면 다시 로그인해야 해요.')
    expect(textOf(html)).not.toContain('관리자 인증이 없어요')
    expect(html).not.toContain('type="password"')
    expect(html).not.toContain('demo1234')
  })

  it('KPI 3개는 응답의 kpi 값 그대로(검색·필터와 관계없는 전체 기준)', () => {
    const kpis = [...html.matchAll(/<div class="kpi[^"]*"><small>([^<]+)<\/small><strong>(\d+)<span>([^<]+)<\/span><\/strong><p>([^<]+)<\/p><\/div>/g)].map((m) => m.slice(1).join('|'))
    expect(kpis).toEqual(['관리 대상 게임|9|개|관리 대상 전체', '최근 실행 실패|1|개|마지막 실행 기준', '미처리 요청|3|건|접수·처리 중'])
  })

  it('실패한 게임이 있으면 그 KPI에 표시(class), 없으면 표시 없음', () => {
    expect(html).toContain('<div class="kpi warn"><small>최근 실행 실패</small>')
    const none = view({ games: ready({ ...updates(), kpi: { managed_game_count: 9, failed_game_count: 0, open_request_count: 0 } }) })
    expect(none).toContain('<div class="kpi"><small>최근 실행 실패</small>')
  })

  it('탭 2개(v22 이름), 지금 탭만 aria-pressed="true"', () => {
    expect(html).toMatch(/<nav class="admintabs" aria-label="관리 메뉴"><button type="button" aria-pressed="true">게임 업데이트 관리<\/button><button type="button" aria-pressed="false">사용자 요청 관리<\/button><\/nav>/)
    const other = requestsView(ready(page([])))
    expect(other).toContain('<button type="button" aria-pressed="false">게임 업데이트 관리</button><button type="button" aria-pressed="true">사용자 요청 관리</button>')
  })

  it('요청 탭에서도 KPI는 게임별 현황 응답으로 보인다', () => {
    const other = requestsView(ready(page([])))
    expect(textOf(other)).toContain('관리 대상 게임9개')
  })

  it('KPI를 아직 못 받았거나 실패하면 숫자 대신 줄표(지어내지 않는다)', () => {
    const loading = view({ games: { status: 'loading', previous: null } })
    expect(countOf(loading, '<strong>—<span>')).toBe(3)
    const failed = view({ games: { status: 'error', message: '서버에 연결할 수 없어요.', retryable: true } })
    expect(countOf(failed, '<strong>—<span>')).toBe(3)
  })
})

describe('게임 업데이트 관리 탭', () => {
  const html = view()

  it('패널 제목과 설명(v22)', () => {
    expect(html).toContain('<h2>게임별 업데이트 현황</h2>')
    expect(textOf(html)).toContain('최근 수집 성공과 분석 반영을 구분해 확인해요.')
  })

  it('검색 칸과 실행 결과 필터. 필터 값은 API의 result 값', () => {
    expect(html).toMatch(/<input type="search"[^>]*placeholder="게임 이름 또는 App ID"[^>]*aria-label="게임 이름 또는 App ID로 검색"/)
    expect(html).toMatch(/<select aria-label="최근 실행 결과로 거르기">(<option[^>]*>[^<]+<\/option>){3}<\/select>/)
    expect(html).toContain('<option value="" selected="">전체 결과</option><option value="success">성공</option><option value="failed">실패</option>')
  })

  it('표 머리줄(v22와 같은 7칸)', () => {
    const heads = [...html.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1])
    expect(heads).toEqual(['게임명', '최근 수집 성공', '최근 분석 반영', '최근 성공 신규 리뷰', '최근 실행', '미처리 요청', '업데이트 이력'])
  })

  it('게임 한 줄: 이름과 App ID, 두 시각(KST), 신규 리뷰, 실행 결과, 미처리 요청, 이력 단추', () => {
    const row = html.slice(html.indexOf('<tr data-app="1627720"'), html.indexOf('</tr>', html.indexOf('<tr data-app="1627720"')))
    expect(row).toContain('<td class="aname" data-label="게임명">P의 거짓<small>App ID 1627720</small></td>')
    expect(row).toContain(`<td class="atime" data-label="최근 수집 성공">${formatKst('2026-12-12T05:28:45+09:00')}</td>`)
    expect(row).toContain(`<td class="atime" data-label="최근 분석 반영">${formatKst('2026-12-12T05:40:00+09:00')}</td>`)
    expect(row).toContain('<td data-label="최근 성공 신규 리뷰">42건</td>')
    expect(row).toContain('<td data-label="최근 실행"><span class="astate fail">실패</span></td>')
    expect(row).toContain('<td data-label="미처리 요청">1건</td>')
    expect(row).toMatch(/<button type="button" class="ahist" aria-expanded="false" aria-controls="runs-1627720">이력 보기<\/button>/)
  })

  it('실행한 적이 없는 게임: 시각·신규 리뷰는 줄표, 실행은 기록 없음, 이력 단추 대신 기록 없음', () => {
    const start = html.indexOf('<tr data-app="9999002"')
    const row = html.slice(start, html.indexOf('</tr>', start))
    expect(countOf(row, '>—</td>')).toBe(3)
    expect(row).toContain('<span class="astate">기록 없음</span>')
    expect(row).not.toContain('<button')
    expect(row).toContain('<td data-label="업데이트 이력"><span class="muted">기록 없음</span></td>')
  })

  it('목록 순서는 응답 순서 그대로(다시 정렬하지 않는다)', () => {
    const order = [...html.matchAll(/<tr data-app="(\d+)"/g)].map((m) => m[1])
    expect(order).toEqual(['1627720', '9999002'])
    const reversed = view({ games: ready(updates([never, game()])) })
    expect([...reversed.matchAll(/<tr data-app="(\d+)"/g)].map((m) => m[1])).toEqual(['9999002', '1627720'])
  })

  it('이력을 펴면 바로 아래 줄에 최근 실행(최대 3건): 실행 시각, 결과와 실패 사유, 신규 리뷰', () => {
    const open = view({ expanded: 1627720 })
    expect(open).toContain('aria-expanded="true" aria-controls="runs-1627720">이력 닫기</button>')
    const start = open.indexOf('<tr class="arunsrow" id="runs-1627720"')
    expect(start).toBeGreaterThan(open.indexOf('<tr data-app="1627720"'))
    expect(start).toBeLessThan(open.indexOf('<tr data-app="9999002"'))
    const runs = open.slice(start, open.indexOf('</tr>', start))
    expect(runs).toContain('<td colSpan="7">')
    expect(textOf(runs)).toContain('업데이트 실행 이력 (최근 2건)')
    expect(countOf(runs, 'class="arun"')).toBe(2)
    expect(textOf(runs)).toContain(`실행 시각${formatKst('2026-12-13T03:00:00+09:00')}`)
    expect(runs).toContain('<span class="astate fail">실패</span>')
    expect(textOf(runs)).toContain('[시험] 수집 응답 시간 초과')
    expect(textOf(runs)).toContain('신규 리뷰0건')
    expect(textOf(runs)).toContain('신규 리뷰42건')
    // 실행마다의 수집 완료·분석 반영 시각은 API에 없어 적지 않는다(v22에는 있음)
    expect(textOf(runs)).not.toContain('수집 완료')
  })

  it('표 아래 안내(명세 v0.1 3-8: 실패해도 이전 시각 유지)', () => {
    expect(textOf(html)).toContain('최근 실행에 실패해도 마지막으로 성공한 수집 시각과 분석 반영 시각은 그대로예요.')
  })

  it('조건에 맞는 게임이 없으면 안내 한 줄', () => {
    const empty = view({ games: ready(updates([])), search: '없는게임' })
    expect(empty).toContain('<td colSpan="7" class="aempty">조건에 맞는 게임이 없어요.</td>')
  })

  it('처음 불러오는 중에는 표 대신 안내, 다시 거르는 중에는 이전 표를 두고 aria-busy', () => {
    const first = view({ games: { status: 'loading', previous: null } })
    expect(first).toContain('class="areamsg loading"')
    expect(first).not.toContain('<table')
    const again = view({ games: { status: 'loading', previous: updates() } })
    expect(again).toMatch(/<table class="admintable" aria-busy="true">/)
    expect(again).toContain('<tr data-app="1627720"')
  })

  it('불러오지 못하면 안내와 다시 시도 단추(다시 해 볼 만할 때만)', () => {
    const failed = view({ games: { status: 'error', message: '서버에 연결할 수 없어요.', retryable: true } })
    expect(textOf(failed)).toContain('관리자 정보를 불러오지 못했어요')
    expect(textOf(failed)).toContain('서버에 연결할 수 없어요.')
    expect(failed).toContain('<button type="button" class="retry">다시 시도</button>')
    const fixed = view({ games: { status: 'error', message: '요청 정보를 확인할 수 없어요.', retryable: false } })
    expect(fixed).not.toContain('class="retry"')
  })
})

describe('사용자 요청 관리 탭', () => {
  const items = [
    request('r-new', { app_id: 9999003, name_ko: '[테스트] 패턴 확인용 액션 게임', requested_at: '2026-12-13T18:00:00+09:00' }),
    request('r-2', { app_id: 1627720, name_ko: 'P의 거짓', status: 'progress', requested_at: '2026-12-06T09:20:00+09:00' }),
    request('r-3', { status: 'done', requested_at: '2026-12-02T14:00:00+09:00' }),
  ]
  const html = requestsView(ready(page(items, 12)), { mine: new Set(['r-new']) })

  it('패널 제목과 설명(v22), 상태 필터는 API의 status 값', () => {
    expect(html).toContain('<h2>사용자 업데이트 요청</h2>')
    expect(textOf(html)).toContain('게임별 요청 접수 시각과 처리 상태를 확인해요.')
    expect(html).toContain('<select aria-label="처리 상태로 거르기"><option value="" selected="">전체 상태</option><option value="pending">접수</option><option value="progress">처리 중</option><option value="done">완료</option></select>')
  })

  it('표 머리줄 5칸. 마지막 칸이 상태 변경이고, 줄마다 상태 고르기 칸이 하나씩(명세 3절의 세 값)', () => {
    const heads = [...html.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1])
    expect(heads).toEqual(['게임명', '요청 시각', '요청자', '처리 상태', '상태 변경'])
    const table = html.slice(html.indexOf('<table'), html.indexOf('</table>'))
    expect(countOf(table, '<select')).toBe(3)
    expect(table).toContain(
      '<td class="astatus" data-label="상태 변경"><select aria-label="P의 거짓 요청의 처리 상태 바꾸기"><option value="pending">접수</option><option value="progress" selected="">처리 중</option><option value="done">완료</option></select></td>',
    )
  })

  it('요청 한 줄: 게임 이름과 App ID, 요청 시각(KST), 요청자, 처리 상태', () => {
    const start = html.indexOf('<tr data-request="r-2"')
    const row = html.slice(start, html.indexOf('</tr>', start))
    expect(row).toContain('<td class="aname" data-label="게임명">P의 거짓<small>App ID 1627720</small></td>')
    expect(row).toContain(`<td class="atime" data-label="요청 시각">${formatKst('2026-12-06T09:20:00+09:00')}</td>`)
    expect(row).toContain('<td data-label="요청자">비회원</td>')
    expect(row).toContain('<td data-label="처리 상태"><span class="astate progress">처리 중</span></td>')
  })

  it('상태 표시: 접수(색 없음), 처리 중, 완료', () => {
    expect(html).toContain('<span class="astate">접수</span>')
    expect(html).toContain('<span class="astate progress">처리 중</span>')
    expect(html).toContain('<span class="astate ok">완료</span>')
  })

  it('이 브라우저에서 보낸 요청은 요청자 칸에 표시한다(사용자 화면과의 연동 확인용)', () => {
    const start = html.indexOf('<tr data-request="r-new"')
    const row = html.slice(start, html.indexOf('</tr>', start))
    expect(row).toContain('<td data-label="요청자">비회원 · 이 브라우저에서 보냄</td>')
    expect(row).toContain('class="mine"')
    expect(countOf(html, '이 브라우저에서 보냄</td>')).toBe(1)
  })

  it('목록 순서는 응답 순서 그대로(서버가 최신순으로 준다)', () => {
    expect([...html.matchAll(/<tr data-request="([^"]+)"/g)].map((m) => m[1])).toEqual(['r-new', 'r-2', 'r-3'])
  })

  it('쪽 넘기기: 범위 글자와 이전·다음 단추. 첫 쪽이면 이전이 꺼짐', () => {
    expect(html).toMatch(/<nav class="apager" aria-label="요청 목록 쪽">/)
    expect(textOf(html)).toContain('전체 12건 중 1–3번째')
    expect(html).toContain('<button type="button" disabled="">이전</button>')
    expect(html).toContain('<button type="button">다음</button>')
    expect(textOf(html)).toContain('1 / 2쪽')
  })

  it('마지막 쪽이면 다음이 꺼짐', () => {
    const last = requestsView(ready(page(items.slice(0, 2), 12, 2)), { page: 2 })
    expect(last).toContain('<button type="button">이전</button>')
    expect(last).toContain('<button type="button" disabled="">다음</button>')
    expect(textOf(last)).toContain('전체 12건 중 11–12번째')
  })

  it('한 쪽에 다 들어가면 쪽 넘기기 단추를 그리지 않는다', () => {
    const one = requestsView(ready(page(items)))
    expect(one).not.toContain('class="apager"')
    expect(textOf(one)).toContain('전체 3건 중 1–3번째')
  })

  it('표 아래 안내: 상태 변경 칸, 완료로 바꿔도 수집·분석이 실행되지 않음(명세 3절), 로그인 없이 요청', () => {
    const text = textOf(html)
    expect(text).not.toContain('상태는 보기만 해요')
    expect(text).toContain("처리 상태는 '상태 변경' 칸에서 바꿔요. 완료로 바꿔도 수집·분석은 실행되지 않고, 수집·반영 시각도 그대로예요.")
    expect(text).toContain('요청을 받아도 수집·분석이 자동으로 실행되지는 않아요.')
    expect(text).toContain('일반 사용자는 로그인 없이 요청할 수 있어요.')
    expect(text).toContain("'이 브라우저에서 보냄'은 이 창에서 보낸 요청에만 붙고, 새로고침하면 사라져요.")
  })

  it('조건에 맞는 요청이 없으면 안내 한 줄', () => {
    const empty = requestsView(ready(page([])))
    expect(empty).toContain('<td colSpan="5" class="aempty">조건에 맞는 요청이 없어요.</td>')
  })

  it('요청 목록을 불러오지 못하면 안내(게임 현황 KPI는 그대로)', () => {
    const failed = requestsView({ status: 'error', message: '일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.', retryable: true })
    expect(textOf(failed)).toContain('관리자 정보를 불러오지 못했어요')
    expect(textOf(failed)).toContain('관리 대상 게임9개')
  })
})

describe('요청 상태 변경(admin-api-spec.md 3절, 2026-12-15)', () => {
  const items = [request('r-1', { status: 'pending' }), request('r-2', { app_id: 1627720, name_ko: 'P의 거짓', status: 'done' })]
  const rowOf = (html: string, id: string) => {
    const start = html.indexOf(`<tr data-request="${id}"`)
    return html.slice(start, html.indexOf('</tr>', start))
  }

  it('바꾸는 중에는 모든 줄의 고르기 칸이 꺼지고, 그 줄에만 진행 안내. 처리 상태 표시는 서버 값 그대로', () => {
    const html = requestsView(ready(page(items)), { statusSaving: 'r-1' })
    expect(countOf(html, '<select disabled=""')).toBe(2)
    expect(rowOf(html, 'r-1')).toContain('<small class="anote" role="status">바꾸는 중…</small>')
    expect(rowOf(html, 'r-1')).toContain('<span class="astate">접수</span>')
    expect(rowOf(html, 'r-2')).not.toContain('바꾸는 중')
  })

  it('목록을 다시 받는 중(aria-busy)에도 고르기 칸이 꺼진다', () => {
    const html = requestsView({ status: 'loading', previous: page(items) })
    expect(countOf(html, '<select disabled=""')).toBe(2)
  })

  it('실패 안내는 그 줄에만 경고로(role="alert")', () => {
    const html = requestsView(ready(page(items)), { statusNote: { requestId: 'r-2', kind: 'error', text: '같은 게임에 처리하지 않은 다른 요청이 있어 완료를 되돌릴 수 없어요.' } })
    expect(rowOf(html, 'r-2')).toContain('<small class="anote err" role="alert">같은 게임에 처리하지 않은 다른 요청이 있어 완료를 되돌릴 수 없어요.</small>')
    expect(rowOf(html, 'r-2')).toContain('<span class="astate ok">완료</span>')
    expect(rowOf(html, 'r-1')).not.toContain('class="anote')
  })

  it('성공 안내는 그 줄에만(role="status")', () => {
    const html = requestsView(ready(page(items)), { statusNote: { requestId: 'r-1', kind: 'ok', text: "처리 상태를 '처리 중'으로 바꿨어요." } })
    expect(rowOf(html, 'r-1')).toContain('<small class="anote" role="status">처리 상태를 &#x27;처리 중&#x27;으로 바꿨어요.</small>')
  })

  it('게임 탭에는 상태 고르기 칸이 없다', () => {
    const html = view()
    const table = html.slice(html.indexOf('<table'), html.indexOf('</table>'))
    expect(table).not.toContain('<select')
  })
})

describe('관리자 로그인 화면(admin-api-spec.md 1·2절, 2026-12-15)', () => {
  function loginView(over: Partial<AdminLoginViewProps> = {}) {
    const props: AdminLoginViewProps = { loginId: '', password: '', busy: false, error: null, notice: null, onLoginId: noop, onPassword: noop, onSubmit: noop, ...over }
    return renderToStaticMarkup(
      <MemoryRouter>
        <AdminLoginView {...props} />
      </MemoryRouter>,
    )
  }
  const html = loginView()

  it('관리 화면과 같은 위쪽 줄(로고, ADMIN, 사용자 화면으로). 로그아웃 단추는 없다', () => {
    expect(html).toMatch(/<header class="adminhead">[\s\S]*<a class="logo" href="\/"[^>]*>SETUP_<\/a>/)
    expect(textOf(html)).toContain('ADMIN')
    expect(html).toMatch(/<a class="adminback" href="\/"[^>]*>사용자 화면으로<\/a>/)
    expect(html).not.toContain('로그아웃')
  })

  it('제목, 아이디 칸, 비밀번호 칸(가려 보임), 로그인 단추. 미리 채운 계정은 없다', () => {
    expect(html).toContain('<h1>관리자 로그인</h1>')
    const inputs = [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0])
    expect(inputs).toHaveLength(2)
    for (const part of ['name="login_id"', 'autoComplete="username"', 'value=""']) expect(inputs[0]).toContain(part)
    expect(inputs[0]).not.toContain('type="password"')
    for (const part of ['type="password"', 'name="password"', 'autoComplete="current-password"', 'value=""']) expect(inputs[1]).toContain(part)
    expect(html).toMatch(/<button type="submit"[^>]*>로그인<\/button>/)
  })

  it('둘 중 하나라도 비었으면 로그인 단추가 꺼진다. 둘 다 있으면 켜진다', () => {
    expect(html).toContain('<button type="submit" class="aloginbtn" disabled="">로그인</button>')
    expect(loginView({ loginId: 'a', password: '' })).toContain('disabled="">로그인</button>')
    expect(loginView({ loginId: 'a', password: 'b' })).toContain('<button type="submit" class="aloginbtn">로그인</button>')
  })

  it('보내는 중에는 단추와 칸이 꺼지고 글자가 바뀐다(두 번 보내지 않게)', () => {
    const busy = loginView({ loginId: 'a', password: 'b', busy: true })
    expect(busy).toContain('<button type="submit" class="aloginbtn" disabled="">로그인 중…</button>')
    expect(countOf(busy, 'disabled=""')).toBe(3)
  })

  it('실패 안내는 경고로, 만료·로그아웃 안내는 상태 알림으로', () => {
    expect(loginView({ error: '아이디 또는 비밀번호가 올바르지 않아요' })).toContain('<p class="aerror" role="alert">아이디 또는 비밀번호가 올바르지 않아요</p>')
    expect(loginView({ notice: '로그인이 만료됐어요. 다시 로그인해 주세요.' })).toContain('<p class="adminnote" role="status">로그인이 만료됐어요. 다시 로그인해 주세요.</p>')
    expect(html).not.toContain('role="alert"')
  })

  it('/admin은 저장된 로그인 정보가 없으면 로그인 화면을 보이고 관리 목록을 그리지 않는다', () => {
    const page = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminPage />
      </MemoryRouter>,
    )
    expect(page).toContain('<h1>관리자 로그인</h1>')
    expect(page).not.toContain('<h1>서비스 운영 관리</h1>')
    expect(page).not.toContain('class="kpis"')
    expect(page).not.toContain('<table')
  })
})

describe('게임 화면의 업데이트 요청 줄(FE 담당자 결정: 게임 화면 제목 옆, v22 위치)', () => {
  const detail = (extra: Partial<GameDetail> = {}): GameDetail => ({
    app_id: 1627720,
    analysis_status: 'ready',
    last_published_at: '2026-12-12T05:40:00+09:00',
    name_ko: 'P의 거짓',
    name_en: 'Lies of P',
    image_url: '',
    genres: ['액션'],
    play_modes: [],
    price: { is_free: false, amount: 64800, currency: 'KRW' },
    korean_supported: true,
    gamepad_support: true,
    requirements: { minimum: '', recommended: null },
    headline: null,
    description: null,
    stats_sample: null,
    reference_update: null,
    steam_score: null,
    strengths: null,
    cautions: null,
    ...extra,
  })
  const hero = (game: GameDetail) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <GameHero game={game} />
      </MemoryRouter>,
    )

  it('마지막 분석 반영 시각(KST)과 업데이트 요청 단추', () => {
    const html = renderToStaticMarkup(<UpdateRequest appId={7} publishedAt="2026-12-12T05:40:00+09:00" />)
    expect(html).toContain(`마지막 분석 반영 <time dateTime="2026-12-12T05:40:00+09:00">${formatKst('2026-12-12T05:40:00+09:00')}</time> KST`)
    expect(html).toMatch(/<button type="button" class="update-btn"[^>]*>.*업데이트 요청<\/button>/)
  })

  it('반영한 적이 없으면(null) 시각을 지어내지 않는다', () => {
    const html = renderToStaticMarkup(<UpdateRequest appId={7} publishedAt={null} />)
    expect(textOf(html)).toContain('아직 분석을 반영한 기록이 없어요')
    expect(html).not.toContain('<time')
    expect(textOf(html)).toContain('업데이트 요청')
  })

  it('시각 줄 → 단추 순서. 시각을 넘기지 않으면 예전처럼 단추만', () => {
    const html = renderToStaticMarkup(<UpdateRequest appId={7} publishedAt="2026-12-12T05:40:00+09:00" />)
    expect(html.indexOf('class="update-time"')).toBeLessThan(html.indexOf('class="update-btn"'))
    const plain = renderToStaticMarkup(<UpdateRequest appId={7} />)
    expect(plain).not.toContain('update-time')
    expect(plain).toContain('class="update-btn"')
  })

  // 2026-12-13 FE 담당자 결정(게임 요약 상단 배치): '업데이트 요청' 단추는 대표 이미지 바로 위(오른쪽 칸).
  // 같은 날 보완 결정: 접수·중복·오류 안내도 단추 바로 아래(같은 오른쪽 칸)로 옮기고, '마지막 분석 반영' 시각만 왼쪽 게임 정보에 둔다.
  // 이전 테스트는 안내가 왼쪽에 있다고 보았다(요구사항이 바뀜)
  it('마지막 분석 반영 시각은 왼쪽(장르·표본 줄 아래, 게임 정보 보기 단추 위)에 들어간다', () => {
    const html = hero(detail())
    const at = ['<h1>P의 거짓</h1>', 'class="update-time"', 'class="gibtn"', 'class="heromedia"'].map((part) => html.indexOf(part))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(textOf(html)).toContain('마지막 분석 반영')
  })

  it('접수·중복·오류 안내는 오른쪽 칸에서 단추 바로 아래, 대표 이미지 위(왼쪽 칸에는 없다)', () => {
    for (const image_url of ['https://example.com/p.jpg', '']) {
      const html = hero(detail({ image_url }))
      const media = html.slice(html.indexOf('class="heromedia"'))
      expect(countOf(html, 'class="update-feedback"')).toBe(1)
      expect(html.slice(0, html.indexOf('class="heromedia"'))).not.toContain('class="update-feedback"')
      const at = ['class="update-btn"', 'class="update-feedback"', 'class="gameimage'].map((part) => media.indexOf(part))
      expect(at.every((i) => i > 0)).toBe(true)
      expect(at).toEqual([...at].sort((a, b) => a - b))
      expect(media).toContain('role="status"')
    }
  })

  it("'업데이트 요청' 단추는 대표 이미지 바로 위(같은 오른쪽 칸, 단추가 먼저)", () => {
    const html = hero(detail({ image_url: 'https://example.com/p.jpg' }))
    const media = html.slice(html.indexOf('class="heromedia"'))
    expect(countOf(html, 'class="update-btn"')).toBe(1)
    expect(media.indexOf('class="update-btn"')).toBeGreaterThan(0)
    expect(media.indexOf('class="update-btn"')).toBeLessThan(media.indexOf('class="gameimage"'))
    // 단추 설명(화면 낭독용)은 단추와 함께 한 번만
    expect(countOf(html, 'id="update-hint-1627720"')).toBe(1)
    expect(html).toContain('aria-describedby="update-hint-1627720"')
    // 왼쪽 칸에는 단추가 없다
    expect(html.slice(0, html.indexOf('class="heromedia"'))).not.toContain('class="update-btn"')
  })

  it('이미지를 불러오지 못해도 단추는 대체 표지 위에 있다', () => {
    const html = hero(detail({ image_url: '' }))
    const media = html.slice(html.indexOf('class="heromedia"'))
    expect(media.indexOf('class="update-btn"')).toBeGreaterThan(0)
  })

  it('분석 전 게임에도 단추가 있다(명세 3-6: 있는 게임이면 요청 가능)', () => {
    const html = hero(detail({ analysis_status: 'not_analyzed', last_published_at: null }))
    expect(textOf(html)).toContain('아직 분석을 반영한 기록이 없어요')
    expect(html).toContain('class="update-btn"')
  })
})
