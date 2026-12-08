import { useRef, useState } from 'react'
import { fetchBeginnerGuide } from '../api/client'
import type { BeginnerAspect, BeginnerGuide, Sentiment } from '../api/types'
import { GameSubHero } from '../components/GameSubHero'
import { Icon } from '../components/Icon'
import { SENTIMENT_LABEL } from '../components/reviews/labels'
import { ReviewList, type SentimentFilter } from '../components/reviews/ReviewList'
import { ASPECT_GROUPS, ASPECTS, type AspectId } from '../constants/aspects'
import { BEGINNER_MIN_EVALUATED } from '../constants/beginnerPolicy'
import { pickSelected } from '../lib/evidenceGroups'
import { formatPlaytime } from '../lib/format'
import { ratePercent } from '../lib/rates'
import { useGameContext } from './gameContext'
import { useResource } from './useResource'

const SENTIMENTS: Sentiment[] = ['positive', 'neutral', 'negative']
/** 화면에 늘어놓는 순서: 명세 1-3의 범주 순 15개 */
const ALL_IDS: AspectId[] = ASPECT_GROUPS.flatMap((group) => group.ids)
const COUNT_KEY = { positive: 'positive_count', neutral: 'neutral_count', negative: 'negative_count' } as const

export function BeginnerGuidePage() {
  const { game } = useGameContext()
  const { state, retry } = useResource(fetchBeginnerGuide, game.app_id)

  return (
    <>
      <GameSubHero
        game={game}
        label="입문 가이드"
        title="이 게임, 처음 시작해도 괜찮을까요?"
        description="리뷰 작성 당시 플레이타임이 2시간 미만인 이용자들의 리뷰를 통해 초반 플레이 경험을 알아보세요."
      />
      {(state.status === 'loading' || state.status === 'idle') && (
        <p className="list-note" role="status">
          입문 가이드를 불러오는 중이에요.
        </p>
      )}
      {state.status === 'error' && (
        <div className="notice sub-state" role="status">
          <p>입문 가이드를 불러오지 못했어요. {state.message}</p>
          {state.retryable && (
            <button type="button" className="btn-outline" onClick={retry}>
              다시 시도
            </button>
          )}
        </div>
      )}
      {state.status === 'ready' &&
        (state.data.aspects === null || state.data.review_count === null ? (
          <p className="notice sub-state">
            {state.data.analysis_status === 'overall_only'
              ? '이 게임은 전체 집계만 있어요. 입문 가이드에 필요한 상세 분석 데이터가 현재 제공되지 않아요.'
              : state.data.analysis_status === 'not_analyzed'
                ? '아직 분석 데이터가 없는 게임이에요. 입문 가이드는 현재 제공되지 않아요.'
                : '입문 구간 분석 정보를 확인하지 못했어요.'}
          </p>
        ) : (
          <GuideBody appId={game.app_id} guide={state.data} aspects={state.data.aspects} reviewCount={state.data.review_count} />
        ))}
    </>
  )
}

interface Selection {
  id: AspectId
  sentiment: SentimentFilter
}

function GuideBody({ appId, guide, aspects, reviewCount }: { appId: number; guide: BeginnerGuide; aspects: BeginnerAspect[]; reviewCount: number }) {
  // 15개 속성을 aspect_id로 찾는다. 응답에 없거나 두 번 온 속성은 null(확인 불가)이고, 모르는 속성 ID는 쓰지 않는다
  const rows = pickSelected(aspects, ALL_IDS)
  const evaluatedAspects = rows.filter((aspect) => aspect !== null && aspect.evaluated_count > 0).length
  const [selection, setSelection] = useState<Selection | null>(null)
  const itemRefs = useRef(new Map<AspectId, HTMLElement>())
  const limit = `${formatPlaytime(guide.max_playtime_exclusive)} 미만`

  const open = (id: AspectId, sentiment: SentimentFilter) => setSelection({ id, sentiment })
  const toggle = (id: AspectId) => setSelection((current) => (current?.id === id ? null : { id, sentiment: 'all' }))
  const jumpTo = (id: AspectId) => {
    open(id, 'all')
    itemRefs.current.get(id)?.scrollIntoView({ block: 'start', behavior: 'auto' })
    itemRefs.current.get(id)?.querySelector<HTMLElement>('.guide-toggle')?.focus({ preventScroll: true })
  }

  return (
    <>
      <dl className="guide-stats" aria-label="분석 대상 요약">
        <div className="guide-stat">
          <dt>
            <Icon name="clock" />
            분석 구간
          </dt>
          <dd>{limit}</dd>
        </div>
        <div className="guide-stat">
          <dt>
            <Icon name="message" />
            분석 리뷰
          </dt>
          <dd>{reviewCount.toLocaleString('ko-KR')}건</dd>
        </div>
        <div className="guide-stat">
          <dt>
            <Icon name="layers" />
            평가 속성
          </dt>
          <dd>
            {evaluatedAspects}개<small> / {rows.length}개</small>
          </dd>
        </div>
      </dl>

      <ControlCombatCard aspect={rows[ALL_IDS.indexOf('control_combat')]} limit={limit} onJump={() => jumpTo('control_combat')} />

      <section className="section">
        <div className="guide-heading">
          <div>
            <h2>속성별 감성 분포</h2>
            <p className="sub">막대의 색상을 선택하면 해당 평가의 리뷰를 바로 확인할 수 있어요.</p>
          </div>
          <div className="legend" aria-hidden="true">
            {SENTIMENTS.map((sentiment) => (
              <span key={sentiment}>
                <i className={`dot ${sentiment}`} />
                {SENTIMENT_LABEL[sentiment]}
              </span>
            ))}
          </div>
        </div>
        <div className="guide-list">
          {ALL_IDS.map((id, index) => (
            <GuideItem
              key={id}
              appId={appId}
              id={id}
              aspect={rows[index]}
              selection={selection?.id === id ? selection : null}
              onToggle={() => toggle(id)}
              onPick={(sentiment) => open(id, sentiment)}
              itemRef={(element) => {
                if (element) itemRefs.current.set(id, element)
                else itemRefs.current.delete(id)
              }}
            />
          ))}
        </div>
        <p className="hint">
          각 비율은 해당 속성을 평가한 건수(긍정+보통+부정)를 기준으로 계산하며, 한 리뷰에서 여러 속성이 평가될 수 있어요. 평가가 0건인 속성은
          &lsquo;평가 없음&rsquo;으로 표시해요. 평가 {BEGINNER_MIN_EVALUATED}건 미만은 표본이 적어 참고만 해 주세요(임시 기준, 팀 협의 전).
        </p>
      </section>
    </>
  )
}

/** 입문 구간의 조작·전투 긍정 평가 비율. 조작 적응도나 편의성으로 해석하지 않고 집계 값만 보여 준다. */
function ControlCombatCard({ aspect, limit, onJump }: { aspect: BeginnerAspect | null; limit: string; onJump: () => void }) {
  const percent = aspect ? ratePercent(aspect.positive_count, aspect.evaluated_count) : null
  return (
    <section className="exp-card" aria-label="조작·전투 긍정 평가">
      <div className="exp-main">
        <p className="exp-kicker">
          <Icon name="gamepad" />
          조작·전투 긍정 평가
        </p>
        {aspect === null ? (
          <p className="exp-value none">확인 불가</p>
        ) : percent === null ? (
          <p className="exp-value none">평가 없음</p>
        ) : (
          <p className={`exp-value${aspect.evaluated_count < BEGINNER_MIN_EVALUATED ? ' small-sample' : ''}`}>
            {percent}% <small>긍정</small>
          </p>
        )}
      </div>
      <div className="exp-detail">
        {aspect === null ? (
          <p>조작·전투 평가 정보를 확인하지 못했어요.</p>
        ) : percent === null ? (
          <p>{limit} 구간에서 조작·전투를 평가한 리뷰가 없어요.</p>
        ) : (
          <>
            <p>
              {limit} 구간에서 조작·전투를 평가한 {aspect.evaluated_count.toLocaleString('ko-KR')}건 중{' '}
              {aspect.positive_count.toLocaleString('ko-KR')}건이 긍정 평가예요.
            </p>
            {aspect.evaluated_count < BEGINNER_MIN_EVALUATED && (
              <p className="low">평가 {BEGINNER_MIN_EVALUATED}건 미만이라 표본이 적어요. 참고만 해 주세요.</p>
            )}
          </>
        )}
        {aspect !== null && percent !== null && (
          <button type="button" className="btn-outline" onClick={onJump}>
            관련 평가 및 리뷰 보기
            <Icon name="down" />
          </button>
        )}
      </div>
    </section>
  )
}

function GuideItem({
  appId,
  id,
  aspect,
  selection,
  onToggle,
  onPick,
  itemRef,
}: {
  appId: number
  id: AspectId
  /** 응답에서 확인하지 못했으면 null */
  aspect: BeginnerAspect | null
  selection: Selection | null
  onToggle: () => void
  onPick: (sentiment: SentimentFilter) => void
  itemRef: (element: HTMLElement | null) => void
}) {
  const info = ASPECTS[id]
  const expandedId = `guide-expanded-${id}`
  const toggleRef = useRef<HTMLButtonElement>(null)

  if (aspect === null || aspect.evaluated_count === 0) {
    return (
      <article className="guide-item" ref={itemRef}>
        <div className="guide-row">
          <div className="guide-name">
            <Icon name={info.icon} />
            <span>{info.name}</span>
          </div>
          <p className="guide-none">{aspect === null ? '확인 불가 · 평가 정보를 확인하지 못했어요' : '평가 없음'}</p>
        </div>
      </article>
    )
  }

  const total = aspect.evaluated_count
  const open = selection !== null
  return (
    <article className={`guide-item${open ? ' open' : ''}`} ref={itemRef}>
      <div className="guide-row">
        <button type="button" className="guide-name guide-toggle" aria-expanded={open} aria-controls={open ? expandedId : undefined} onClick={onToggle} ref={toggleRef}>
          <Icon name={info.icon} />
          <span>{info.name}</span>
          <Icon name="down" className="chev" />
        </button>
        <div className="guide-bar-row">
          <div className="guide-bar" role="group" aria-label={`${info.name} 감성 분포`}>
            {SENTIMENTS.map((sentiment) => {
              const count = aspect[COUNT_KEY[sentiment]]
              if (count === 0) return null
              const percent = ratePercent(count, total)
              return (
                <button
                  key={sentiment}
                  type="button"
                  className={`guide-segment ${sentiment}`}
                  style={{ flexGrow: count }}
                  aria-pressed={open && selection.sentiment === sentiment}
                  aria-label={`${SENTIMENT_LABEL[sentiment]} ${percent}% ${count.toLocaleString('ko-KR')}건 리뷰 보기`}
                  title={`${SENTIMENT_LABEL[sentiment]} ${percent}% · ${count.toLocaleString('ko-KR')}건`}
                  onClick={() => onPick(sentiment)}
                >
                  {/* 좁은 조각은 숫자가 넘치므로 숨긴다. 값은 aria-label과 title에 있다 */}
                  {count * 100 >= total * 12 && <span>{percent}%</span>}
                </button>
              )
            })}
          </div>
          <p className="guide-count">
            {total.toLocaleString('ko-KR')}건{total < BEGINNER_MIN_EVALUATED && <small className="low">{BEGINNER_MIN_EVALUATED}건 미만</small>}
          </p>
        </div>
      </div>
      {open && (
        <div className="guide-expanded" id={expandedId}>
          <h3>
            <Icon name="message" />
            {info.name} 입문 리뷰
          </h3>
          <ReviewList
            // 막대 조각과 목록의 필터는 같은 선택을 쓴다
            appId={appId}
            aspectId={id}
            initialSentiment={selection.sentiment}
            sentiment={selection.sentiment}
            onSentimentChange={onPick}
            maxPlaytimeExclusive={120}
            showAll
            counts={{ positive: aspect.positive_count, neutral: aspect.neutral_count, negative: aspect.negative_count }}
          />
          <button
            type="button"
            className="guide-collapse"
            onClick={() => {
              onToggle()
              // 접으면 이 버튼이 사라지므로 초점을 속성 이름 버튼으로 돌려준다
              toggleRef.current?.focus({ preventScroll: true })
            }}
          >
            접기
          </button>
        </div>
      )}
    </article>
  )
}
