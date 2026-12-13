import { useEffect, useRef, useState } from 'react'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { draftFrom, draftToPreferences, emptyDraft, toggleDraft, type Draft, type Side } from '../lib/preferenceDraft'
import type { Preferences } from '../lib/preferences'
import { Icon } from './Icon'

// 질문 문구와 창의 모양은 화면 기준(v3)의 선호도 창을 따른다. 스타일은 v4.css의 .pmodal ~ .pfoot
const QUESTIONS: { side: Side; title: string; tone: 'pos' | 'neg' }[] = [
  { side: 'positive', title: '좋은 평가를 받았으면 하는 요소는 무엇인가요?', tone: 'pos' },
  { side: 'negative', title: '구매를 망설이게 하는 요소는 무엇인가요?', tone: 'neg' },
]

// 명세 v0.3 1-3절 순서의 15개
const ASPECT_IDS = Object.keys(ASPECTS) as AspectId[]

interface Props {
  /** 저장된 선호도. 없으면 첫 조사다 */
  saved: Preferences | null
  /** 닫기·취소·Esc·바깥 누르기로 나갈 수 있는지. 값은 창을 띄우는 쪽(Shell)이 정한다 */
  dismissible: boolean
  onApply: (preferences: Preferences) => void
  onClose: () => void
}

/** 선호도 조사. 열 때마다 새로 만들어 쓴다(부모가 조건부로 렌더링). */
export function PreferenceDialog({ saved, dismissible, onApply, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  // 바깥(어두운 배경)에서 누르기 시작했는지. 창 안에서 끌다가 바깥에서 놓은 것은 닫기로 보지 않는다
  const pressedOutside = useRef(false)
  // 처음 고른 기준을 적용하면 초점은 연 단추가 아니라 결과를 보여 주는 화면이 옮긴다(추천 결과 제목). 그래서 되돌리지 않는다
  const skipFocusReturn = useRef(false)
  const first = saved === null
  const [draft, setDraft] = useState<Draft>(() => draftFrom(saved))

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    // 창을 연 단추. 닫으면 초점을 여기로 돌려준다(창이 화면에서 빠진 뒤에 닫히므로 브라우저가 대신 해 주지 않는다)
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // 브라우저 기본 모달: 배경 조작 차단과 초점 가두기를 맡긴다
    if (!dialog.open) dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
      if (dialog.open) dialog.close()
      if (!skipFocusReturn.current && opener?.isConnected) opener.focus()
    }
  }, [])

  const toggle = (side: Side, id: AspectId) => setDraft((current) => toggleDraft(current, side, id))

  const count = draft.positive.length + draft.negative.length
  const complete = draftToPreferences(draft)
  const apply = () => {
    if (!complete) return
    skipFocusReturn.current = first
    onApply(complete)
  }

  return (
    <dialog
      ref={dialogRef}
      className="pmodal"
      aria-labelledby="pref-title"
      onCancel={(event) => {
        // Esc
        event.preventDefault()
        if (dismissible) onClose()
      }}
      onMouseDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (dismissible && pressedOutside.current && event.target === event.currentTarget) onClose()
        pressedOutside.current = false
      }}
    >
      <div className="pbox">
        {dismissible && (
          <button type="button" className="pclose" onClick={onClose} aria-label="닫기">
            ×
          </button>
        )}
        <h2 id="pref-title">나의 게임 선택 기준</h2>
        <p className="plead">각 질문에서 2개씩 선택해 주세요. 선택한 순서가 1·2순위가 돼요.</p>

        {QUESTIONS.map(({ side, title, tone }, index) => {
          const selected = draft[side]
          const other = side === 'positive' ? draft.negative : draft.positive
          return (
            <section className="pq" key={side} aria-label={title}>
              <h3>
                <span className={tone === 'neg' ? 'qn n' : 'qn'}>{index + 1}</span>
                {title}
              </h3>
              <div className="pchips">
                {ASPECT_IDS.map((id) => {
                  const order = selected.indexOf(id)
                  const taken = other.includes(id)
                  return (
                    <button
                      type="button"
                      className={`pchip ${tone}`}
                      key={id}
                      aria-pressed={order >= 0}
                      disabled={order < 0 && (selected.length === 2 || taken)}
                      title={order < 0 && taken ? '다른 질문에서 고른 요소예요' : undefined}
                      onClick={() => toggle(side, id)}
                    >
                      <Icon name={ASPECTS[id].icon} className="rcic" />
                      <span>{ASPECTS[id].name}</span>
                      {order >= 0 && <em>{order + 1}순위</em>}
                      {order < 0 && taken && <span className="sr-only">다른 질문에서 고른 요소</span>}
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}

        <p className="pnote">한 요소는 한 질문에서만 고를 수 있어요. 순서를 바꾸려면 선택을 해제한 뒤 다시 선택하세요.</p>
        <div className="pfoot">
          <button type="button" disabled={count === 0} onClick={() => setDraft(emptyDraft())}>
            전체 초기화
          </button>
          <span aria-live="polite">
            {complete ? '네 가지를 모두 골랐어요.' : `선호 ${draft.positive.length}/2 · 비선호 ${draft.negative.length}/2`}
          </span>
          {dismissible && (
            <button type="button" onClick={onClose}>
              취소
            </button>
          )}
          <button type="button" className="papply" disabled={!complete} onClick={apply}>
            {first ? '추천 게임 보기' : '변경 사항 적용'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
