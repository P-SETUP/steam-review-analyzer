import { useEffect, useRef, useState } from 'react'
import { ASPECTS, ASPECT_GROUPS, type AspectId } from '../constants/aspects'
import { draftFrom, draftToPreferences, emptyDraft, toggleDraft, type Draft, type Side } from '../lib/preferenceDraft'
import type { Preferences } from '../lib/preferences'
import { Icon } from './Icon'

const QUESTIONS: { side: Side; title: string; hint: string; slot: string }[] = [
  {
    side: 'positive',
    title: '어떤 부분에서 좋은 평가를 받으면 끌리나요?',
    hint: '좋은 평가를 중요하게 보는 속성 2개를 중요도 순서대로 선택하세요.',
    slot: '중요하게 생각하는 요소',
  },
  {
    side: 'negative',
    title: '어떤 부분에 불만이 많으면 구매를 망설이나요?',
    hint: '불만을 특히 피하고 싶은 속성 2개를 중요도 순서대로 선택하세요.',
    slot: '구매를 망설이는 요소',
  },
]

interface Props {
  /** 저장된 선호도. 없으면 첫 조사다 */
  saved: Preferences | null
  /** 닫기·취소·Esc로 나갈 수 있는지. 추천 화면의 첫 조사만 닫을 수 없다(추천을 보려면 선호도가 필요하다) */
  dismissible: boolean
  onApply: (preferences: Preferences) => void
  onClose: () => void
}

/** 선호도 조사. 열 때마다 새로 만들어 쓴다(부모가 조건부로 렌더링). */
export function PreferenceDialog({ saved, dismissible, onApply, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const first = saved === null
  const [draft, setDraft] = useState<Draft>(() => draftFrom(saved))

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    // 브라우저 기본 모달: 배경 조작 차단과 초점 가두기를 맡긴다
    if (!dialog.open) dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
      if (dialog.open) dialog.close()
    }
  }, [])

  const toggle = (side: Side, id: AspectId) => setDraft((current) => toggleDraft(current, side, id))

  const count = draft.positive.length + draft.negative.length
  const complete = draftToPreferences(draft)
  const apply = () => {
    if (complete) onApply(complete)
  }

  return (
    <dialog
      ref={dialogRef}
      className="pref-dialog"
      aria-labelledby="pref-title"
      onCancel={(event) => {
        // Esc: 추천 화면의 첫 조사는 닫을 수 없다
        event.preventDefault()
        if (dismissible) onClose()
      }}
    >
      <div className="pref-shell">
        <header className="pref-header">
          <div>
            <div className="pref-kicker">SETUP / 게임 선호도 조사</div>
            <h2 id="pref-title">나의 게임 선택 기준</h2>
            <p>각 질문에서 2개씩 선택해 주세요. 선택한 순서가 1·2순위가 돼요.</p>
          </div>
          {dismissible && (
            <button type="button" className="icon-button" onClick={onClose} aria-label="닫기">
              <Icon name="x" />
            </button>
          )}
        </header>

        <div className="pref-body">
          {QUESTIONS.map(({ side, title, hint }) => {
            const selected = draft[side]
            const other = side === 'positive' ? draft.negative : draft.positive
            return (
              <section className={`pref-section ${side}`} key={side} aria-label={title}>
                <div className="pref-section-head">
                  <h3>{title}</h3>
                  <span className="pref-count">{selected.length} / 2</span>
                </div>
                <p className="pref-hint">{hint}</p>
                <div className="pref-groups">
                  {ASPECT_GROUPS.map((group) => (
                    <div className="pref-group" key={group.name}>
                      <h4>{group.name}</h4>
                      {group.ids.map((id) => {
                        const order = selected.indexOf(id)
                        const taken = other.includes(id)
                        return (
                          <button
                            type="button"
                            className="pref-option"
                            key={id}
                            aria-pressed={order >= 0}
                            disabled={order < 0 && (selected.length === 2 || taken)}
                            onClick={() => toggle(side, id)}
                          >
                            <Icon name={ASPECTS[id].icon} />
                            <span>{ASPECTS[id].name}</span>
                            {order >= 0 && <span className="pref-order">{order + 1}순위</span>}
                            {order < 0 && taken && <span className="pref-taken">다른 질문에서 선택</span>}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>

        <footer className="pref-footer">
          <div className="pref-selected">
            {QUESTIONS.map(({ side, slot }) => (
              <div key={side}>
                <small>{slot}</small>
                <div className="pref-slots">
                  {[0, 1].map((index) => {
                    const id = draft[side][index]
                    return (
                      <span className={`pref-slot ${side}`} key={index}>
                        <b>{index + 1}순위</b>
                        {id ? (
                          <>
                            {ASPECTS[id].name}
                            <button type="button" onClick={() => toggle(side, id)} aria-label={`${ASPECTS[id].name} 선택 해제`}>
                              <Icon name="x" />
                            </button>
                          </>
                        ) : (
                          '미선택'
                        )}
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <p className="pref-notice">한 속성은 한 질문에서만 고를 수 있어요. 순서를 바꾸려면 선택을 해제한 뒤 다시 선택하세요.</p>
          <div className="pref-actions">
            <div className="pref-reset-group">
              <button type="button" className="btn-outline" disabled={count === 0} onClick={() => setDraft(emptyDraft())}>
                <Icon name="refresh" />
                전체 초기화
              </button>
              <small aria-live="polite">{complete ? '4개 선택 완료' : `총 ${count}/4개 선택`}</small>
            </div>
            <div className="pref-buttons">
              {dismissible && (
                <button type="button" className="btn-outline" onClick={onClose}>
                  취소
                </button>
              )}
              <button type="button" className="pref-apply" disabled={!complete} onClick={apply}>
                {first ? '추천 게임 보기' : '변경 사항 적용'}
                <Icon name="right" />
              </button>
            </div>
          </div>
        </footer>
      </div>
    </dialog>
  )
}
