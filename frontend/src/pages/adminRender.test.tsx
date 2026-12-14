import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameDetail, GameUpdateItem, GameUpdates, UpdateRequestItem, UpdateRequestPage } from '../api/types'
import { UpdateRequest } from '../components/UpdateRequest'
import { formatKst } from '../lib/format'
import { AdminView, type AdminViewProps } from './AdminPage'
import type { QueryState } from './admin/useAdminQuery'
import { GameHero } from './summary/GameHero'

// 관리자 화면(2026-12-13 FE 담당자 요청): 화면 구성은 v22 프로토타입의 관리자 부분,
// 모양은 지금 SETUP 프론트. FE 담당자 결정(2026-12-13): 로그인 화면 없이 안내만, 처리 상태는 보기만, 게임 화면 위쪽에 업데이트 요청 줄.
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

  it('로그인 화면 없이(FE 담당자 결정) 인증이 없다는 안내만 있다. 비밀번호 칸이나 테스트 계정은 없다', () => {
    expect(textOf(html)).toContain('개발 단계라 관리자 인증이 없어요. 로그인과 권한 검사는 공개 배포 전에 정해요(협의 중).')
    expect(html).not.toContain('type="password"')
    expect(html).not.toContain('demo1234')
    expect(html).not.toContain('로그인</button>')
    expect(html).not.toContain('로그아웃')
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

  it('표 머리줄 4칸. 상태 변경 칸은 없다(FE 담당자 결정: 처리 상태는 보기만)', () => {
    const heads = [...html.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1])
    expect(heads).toEqual(['게임명', '요청 시각', '요청자', '처리 상태'])
    expect(html).not.toContain('상태 변경')
    const table = html.slice(html.indexOf('<table'), html.indexOf('</table>'))
    expect(table).not.toContain('<select')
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

  it('표 아래 안내: 상태는 보기만, 상태를 바꿔도 수집·분석이 실행되지 않음, 로그인 없이 요청', () => {
    const text = textOf(html)
    expect(text).toContain('처리 상태를 바꾸는 API가 아직 없어 상태는 보기만 해요.')
    expect(text).toContain('요청을 받아도 수집·분석이 자동으로 실행되지는 않아요.')
    expect(text).toContain('일반 사용자는 로그인 없이 요청할 수 있어요.')
    expect(text).toContain("'이 브라우저에서 보냄'은 이 창에서 보낸 요청에만 붙고, 새로고침하면 사라져요.")
  })

  it('조건에 맞는 요청이 없으면 안내 한 줄', () => {
    const empty = requestsView(ready(page([])))
    expect(empty).toContain('<td colSpan="4" class="aempty">조건에 맞는 요청이 없어요.</td>')
  })

  it('요청 목록을 불러오지 못하면 안내(게임 현황 KPI는 그대로)', () => {
    const failed = requestsView({ status: 'error', message: '일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.', retryable: true })
    expect(textOf(failed)).toContain('관리자 정보를 불러오지 못했어요')
    expect(textOf(failed)).toContain('관리 대상 게임9개')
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
