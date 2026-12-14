import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReferenceUpdate, SituationGroup, Situations } from '../api/types'
import { SituationsView } from './SituationsPage'

// 상황별 리뷰: '업데이트 이후에 쓴 리뷰' 묶음이 숨겨졌을 때의 안내 자리(2026-12-13 FE 담당자 결정, A안).
// 안내는 묶음 버튼 줄 바로 아래에 한 번만 두고, 묶음을 바꿔도 같은 자리에 있다(묶음 영역 밖). 값은 FE가 지어낸 시험용 값이다.

const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const noop = () => {}

function group(situation_id: SituationGroup['situation_id']): SituationGroup {
  return { situation_id, review_count: 0, years_used: 1, is_short: true, threshold_minutes: null, top_aspects: [], reviews: [] }
}
const three = [group('beginner'), group('top_playtime'), group('refunded')]
const hidden: ReferenceUpdate = { date: '2026-11-25T18:00:00+09:00', title: '패치', before_count: 529, after_count: 14, display: false, hidden_reason: 'too_few_after' }
const shown: ReferenceUpdate = { date: '2025-06-07T07:34:24+09:00', title: '패치', before_count: 13, after_count: 587, display: true, hidden_reason: null }

function data(groups: SituationGroup[]): Situations {
  return { app_id: 7, analysis_status: 'ready', last_published_at: null, groups }
}
function render(groups: SituationGroup[], update: ReferenceUpdate | null, selected: string | null = null, yearsUsed: number | null = 1) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <SituationsView data={data(groups)} update={update} yearsUsed={yearsUsed} selected={selected} onSelect={noop} />
    </MemoryRouter>,
  )
}

afterEach(() => vi.restoreAllMocks())

describe('업데이트 이후 묶음이 숨겨졌을 때의 안내 자리', () => {
  it('묶음 버튼 줄 바로 아래, 묶음 영역 앞에 한 번만 있다', () => {
    const html = render(three, hidden)
    const note = '업데이트 이후 리뷰가 아직 적어요 · 2026.11.25 업데이트 이후 리뷰 14건'
    expect(textOf(html).split(note)).toHaveLength(2)
    const chips = html.indexOf('id="situationChoices"')
    const at = html.indexOf('id="updateNote"')
    const body = html.indexOf('id="situationBody"')
    expect(chips).toBeGreaterThanOrEqual(0)
    expect(at).toBeGreaterThan(chips)
    expect(body).toBeGreaterThan(at)
    expect(html).not.toContain('업데이트 이후에 쓴 리뷰</button>')
  })

  it('다른 묶음을 골라도 같은 자리에 같은 안내가 있다', () => {
    const html = render(three, hidden, 'refunded')
    // 2026-12-14: 제목 옆에 분류 조건(작은 글씨)이 붙는다
    expect(html).toMatch(/<h3>환불한 사람의 리뷰 <small class="sitcond">\(Steam 환불 표시\)<\/small><\/h3>/)
    expect(html.indexOf('id="updateNote"')).toBeLessThan(html.indexOf('id="situationBody"'))
    expect(html.match(/id="updateNote"/g)).toHaveLength(1)
  })

  it('숨겨진 묶음의 주소(?group=after_update)로 들어오면 첫 묶음이 열리고 안내가 보인다', () => {
    const html = render(three, hidden, 'after_update')
    expect(html).toMatch(/<h3>처음 시작한 사람의 리뷰 <small class="sitcond">\(작성 당시 플레이 2시간 미만\)<\/small><\/h3>/)
    expect(html).toContain('id="updateNote"')
  })

  it('묶음이 보이는 게임에는 안내가 없다', () => {
    const html = render([...three, group('after_update')], shown)
    expect(html).toContain('업데이트 이후에 쓴 리뷰</button>')
    expect(html).not.toContain('id="updateNote"')
  })

  it('기준 업데이트 정보가 없으면 안내가 없다', () => {
    expect(render(three, null)).not.toContain('id="updateNote"')
  })

  it('숨김 사유가 없거나(null) 모르는 값이면 안내 문장도 그 자리(여백)도 없다', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const reason of [null, 'admin_off' as never]) {
      const html = render(three, { ...hidden, hidden_reason: reason })
      expect(html).not.toContain('id="updateNote"')
      expect(html).not.toContain('updatenote')
      expect(textOf(html)).not.toContain('업데이트 이후에 쓴 리뷰')
      // 버튼 줄 바로 뒤에 묶음 영역이 온다(사이에 빈 문단이 없다)
      expect(html).toMatch(/id="situationChoices"[\s\S]*?<\/div><div[^>]*id="situationBody"/)
    }
  })
})
