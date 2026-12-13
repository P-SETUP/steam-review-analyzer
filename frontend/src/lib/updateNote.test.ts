import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReferenceUpdate, SituationGroup } from '../api/types'
import { hiddenUpdateNote } from './situations'

// 상황별 리뷰: '업데이트 이후에 쓴 리뷰' 묶음이 없을 때 버튼 줄 아래에 적는 안내(2026-12-13 FE 담당자 결정, A안).
// before_sample_period·too_few_after의 앞 문장은 팀 명세(api-spec.md 401~405행)의 '안내 문구 예' 그대로다. 값은 FE가 지어낸 시험용 값이다.

function update(over: Partial<ReferenceUpdate>): ReferenceUpdate {
  return { date: '2025-04-01T08:06:11+09:00', title: '패치', before_count: 0, after_count: 600, display: false, hidden_reason: 'before_sample_period', ...over }
}
function group(situation_id: SituationGroup['situation_id']): SituationGroup {
  return { situation_id, review_count: 1, years_used: 1, is_short: true, threshold_minutes: null, top_aspects: [], reviews: [] }
}
const three = [group('beginner'), group('top_playtime'), group('refunded')]

afterEach(() => vi.restoreAllMocks())

describe('업데이트 이후 묶음을 숨긴 이유 안내', () => {
  it('no_major_update: 주요 업데이트 공지가 없어 묶음이 없다고 적는다', () => {
    const u = update({ date: null, title: null, before_count: null, after_count: null, hidden_reason: 'no_major_update' })
    expect(hiddenUpdateNote(u, three, 1)).toBe("이 게임은 주요 업데이트로 분류된 공지가 없어서 '업데이트 이후에 쓴 리뷰' 묶음이 없어요.")
  })

  it('before_sample_period: 명세 예시 그대로(표본 기간과 마지막 주요 업데이트 날짜)', () => {
    expect(hiddenUpdateNote(update({}), three, 1)).toBe('리뷰를 모은 기간(최근 1년)에는 주요 업데이트가 없었어요 · 마지막 주요 업데이트 2025.04.01')
    expect(hiddenUpdateNote(update({}), three, 3)).toBe('리뷰를 모은 기간(최근 3년)에는 주요 업데이트가 없었어요 · 마지막 주요 업데이트 2025.04.01')
  })

  it('before_sample_period: 표본 기간이나 날짜를 모르면 그 부분만 뺀다(지어내지 않는다)', () => {
    expect(hiddenUpdateNote(update({}), three, null)).toBe('리뷰를 모은 기간에는 주요 업데이트가 없었어요 · 마지막 주요 업데이트 2025.04.01')
    expect(hiddenUpdateNote(update({}), three, 0)).toBe('리뷰를 모은 기간에는 주요 업데이트가 없었어요 · 마지막 주요 업데이트 2025.04.01')
    expect(hiddenUpdateNote(update({ date: null }), three, 1)).toBe('리뷰를 모은 기간(최근 1년)에는 주요 업데이트가 없었어요')
    expect(hiddenUpdateNote(update({ date: '날짜 아님' }), three, 1)).toBe('리뷰를 모은 기간(최근 1년)에는 주요 업데이트가 없었어요')
  })

  it('too_few_after: 명세 예시 문장 뒤에 업데이트 날짜와 이후 리뷰 수', () => {
    const u = update({ date: '2026-11-25T18:00:00+09:00', before_count: 529, after_count: 14, hidden_reason: 'too_few_after' })
    expect(hiddenUpdateNote(u, three, 1)).toBe('업데이트 이후 리뷰가 아직 적어요 · 2026.11.25 업데이트 이후 리뷰 14건')
    expect(hiddenUpdateNote({ ...u, date: null }, three, 1)).toBe('업데이트 이후 리뷰가 아직 적어요 · 업데이트 이후 리뷰 14건')
    expect(hiddenUpdateNote({ ...u, after_count: null }, three, 1)).toBe('업데이트 이후 리뷰가 아직 적어요')
  })

  // 2026-12-13 FE 담당자 결정으로 바뀐 요구사항: 처음에는 일반 문장을 적었으나, 사용자 화면에는 아무것도 적지 않고 콘솔에만 남긴다
  it('사유가 없거나 모르는 값이면 사용자 화면에는 안내하지 않고(null) 콘솔에만 남긴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(hiddenUpdateNote(update({ hidden_reason: null }), three, 1)).toBeNull()
    expect(hiddenUpdateNote(update({ hidden_reason: 'admin_off' as never }), three, 1)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(2)
    expect(String(warn.mock.calls[0][0])).toContain('없어요')
    expect(String(warn.mock.calls[1][0])).toContain('admin_off')
  })

  it('묶음이 응답에 있으면 안내하지 않는다. 숨김 사유가 같이 와도 묶음을 그대로 두고 콘솔에만 남긴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const withAfter = [...three, group('after_update')]
    expect(hiddenUpdateNote(update({ display: true, hidden_reason: null }), withAfter, 1)).toBeNull()
    expect(warn).not.toHaveBeenCalled()
    expect(hiddenUpdateNote(update({ display: true, hidden_reason: 'too_few_after' }), withAfter, 1)).toBeNull()
    expect(hiddenUpdateNote(update({ display: false, hidden_reason: 'too_few_after' }), withAfter, 1)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('기준 업데이트 정보가 없거나 보이기로 했는데 묶음만 없으면 안내하지 않는다(이유를 지어내지 않는다)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(hiddenUpdateNote(null, three, 1)).toBeNull()
    expect(hiddenUpdateNote(update({ display: true, hidden_reason: null }), three, 1)).toBeNull()
  })
})
