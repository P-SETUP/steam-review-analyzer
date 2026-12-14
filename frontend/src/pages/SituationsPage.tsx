import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchSituations } from '../api/client'
import type { Evidence, ReferenceUpdate, SituationGroup, SituationId, SituationReview, Situations } from '../api/types'
import { Chips } from '../components/Chips'
import { Icon } from '../components/Icon'
import { ReviewCard } from '../components/reviews/ReviewCard'
import { AreaMessage } from '../components/StatusMessage'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { formatCount } from '../lib/format'
import {
  SITUATION_FIRST,
  SITUATION_STEP,
  SITUATION_TITLE,
  groupCondition,
  groupRangeLine,
  hiddenUpdateNote,
  knownGroups,
  labelsOf,
  rankJump,
  rankNote,
  shortNote,
  showRefundBadge,
  topAspectsOf,
} from '../lib/situations'
import { analysisNotice } from './analysisNotice'
import { useGameContext } from './gameContext'
import { useResource } from './useResource'

/**
 * 상황별 리뷰(6단계, 명세 3-5절, 설계서 4-6절 ⑤). 들어올 때 /situations를 한 번 받아 묶음을 모두 그린다.
 * 고른 묶음은 주소의 ?group=에 둔다. 없거나 틀리면 첫 묶음(설계서 262행). 화면 안에서 바꾸면 기록을 쌓지 않는다(4-3절).
 */
export function SituationsPage() {
  const { game } = useGameContext()
  const { state, retry } = useResource(fetchSituations, game.app_id)
  const [params, setParams] = useSearchParams()
  const select = (id: SituationId) => setParams({ group: id }, { replace: true })

  if (state.status === 'idle' || state.status === 'loading') return <AreaMessage title="상황별 리뷰를 불러오는 중이에요" loading />
  if (state.status === 'error') {
    return (
      <AreaMessage title="상황별 리뷰를 불러오지 못했어요" detail={state.message}>
        {state.retryable && (
          <button type="button" className="retry" onClick={retry}>
            다시 시도
          </button>
        )}
      </AreaMessage>
    )
  }
  // 안내에 쓰는 기준 업데이트와 표본 기간은 이미 불러온 게임 정보(/games)를 그대로 쓴다. 게임이 바뀌면 useResource가 이전 응답을 버린다
  return <SituationsView data={state.data} update={game.reference_update} yearsUsed={game.stats_sample?.years_used ?? null} selected={params.get('group')} onSelect={select} />
}

interface ViewProps {
  data: Situations
  /** 게임 정보(/games)의 기준 업데이트. 업데이트 이후 묶음의 날짜와 전체 건수에 쓴다 */
  update: ReferenceUpdate | null
  /** 게임 정보의 stats_sample.years_used. 업데이트 이후 묶음을 숨긴 이유 안내(before_sample_period)에 쓴다 */
  yearsUsed?: number | null
  /** 주소의 묶음 */
  selected: string | null
  onSelect: (id: SituationId) => void
}

/** 응답을 받은 뒤의 화면. 상태가 없어 정적 렌더링으로 시험한다 */
export function SituationsView({ data, update, yearsUsed = null, selected, onSelect }: ViewProps) {
  // 서버 순서 그대로. 모르는 묶음·겹친 묶음만 뺀다(콘솔 기록은 응답이 바뀔 때만)
  const groups = useMemo(() => (data.groups === null ? null : knownGroups(data.groups)), [data.groups])
  // 업데이트 이후 묶음이 없을 때의 안내(2026-12-13 FE 담당자 결정, A안). 콘솔 기록도 값이 바뀔 때만
  const updateNote = useMemo(() => (groups === null ? null : hiddenUpdateNote(update, groups, yearsUsed)), [groups, update, yearsUsed])
  if (groups === null) {
    const notice = analysisNotice(data.analysis_status)
    return <AreaMessage title={notice.title} detail={notice.detail} />
  }
  if (groups.length === 0) return <AreaMessage title="상황별 리뷰 묶음이 응답에 없어요" />
  const current = groups.find((group) => group.situation_id === selected) ?? groups[0]

  return (
    <section className="situationspage" id="situations">
      <h2>어떤 경험이 궁금한가요?</h2>
      <Chips
        id="situationChoices"
        label="리뷰 묶음"
        options={groups.map((group) => ({ id: group.situation_id, label: SITUATION_TITLE[group.situation_id] }))}
        selected={current.situation_id}
        onSelect={onSelect}
      />
      {/* 버튼 줄 바로 아래 한 번만. 묶음 영역(key로 새로 만듦) 밖에 두어 묶음을 바꿔도 자리가 그대로다 */}
      {updateNote && (
        <p id="updateNote" className="muted updatenote">
          {updateNote}
        </p>
      )}
      {/* 묶음이 바뀌면 이 영역을 새로 만든다: 보이는 개수와 고른 요소가 처음으로 돌아간다(v3 630행) */}
      <div id="situationBody" key={current.situation_id}>
        <SituationBody group={current} update={update} />
      </div>
    </section>
  )
}

interface Jump {
  reviewId: string
  /** 이동할 구절. 위치를 알 수 없으면 null(리뷰로 이동) */
  evidence: Evidence | null
  /** 같은 요소를 다시 눌러도 다시 이동하게 */
  seq: number
}

/** 묶음 하나의 상태(보이는 개수, 요소 단추로 이동). 묶음이 바뀌면 부모가 새로 만든다 */
function SituationBody({ group, update }: { group: SituationGroup; update: ReferenceUpdate | null }) {
  const [limit, setLimit] = useState(SITUATION_FIRST)
  const [active, setActive] = useState<AspectId | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [jump, setJump] = useState<Jump | null>(null)

  useEffect(() => {
    // 건수 줄은 서버의 review_count를, 목록 아래 표시 건수는 실제로 받은 리뷰 수를 쓴다. 둘이 다르면 남긴다
    if (group.review_count !== group.reviews.length) {
      console.warn(`[상황별 리뷰] ${group.situation_id}: review_count ${group.review_count}와 받은 리뷰 ${group.reviews.length}건이 달라요`)
    }
  }, [group])

  useEffect(() => {
    if (!jump) return
    const box = document.querySelector<HTMLElement>(`#situationBody [data-review="${CSS.escape(jump.reviewId)}"]`)
    if (!box) return
    // 이동한 구절(picked로 표시됨)이 보이면 그 구절로, 없으면(위치 없음·스포일러 안) 리뷰로 이동한다
    const mark = box.querySelector<HTMLElement>('mark.picked')
    ;(mark ?? box).scrollIntoView({ block: 'center', behavior: 'smooth' })
    box.focus({ preventScroll: true })
  }, [jump])

  const onRank = (aspect: AspectId) => {
    setActive(aspect)
    const target = rankJump(group.reviews, aspect)
    setNote(rankNote(aspect, target))
    if (target === null) {
      setJump(null)
      return
    }
    setLimit((current) => Math.max(current, target.index + 1))
    setJump((current) => ({ reviewId: group.reviews[target.index].review_id, evidence: target.evidence, seq: (current?.seq ?? 0) + 1 }))
  }

  return (
    <SituationGroupView
      group={group}
      update={update}
      limit={limit}
      activeAspect={active}
      note={note}
      expandId={jump?.reviewId ?? null}
      jumpEvidence={jump?.evidence ?? null}
      jumpSeq={jump?.seq ?? 0}
      onMore={() => setLimit((current) => current + SITUATION_STEP)}
      onRank={onRank}
    />
  )
}

interface GroupViewProps {
  group: SituationGroup
  update: ReferenceUpdate | null
  /** 보이는 리뷰 수 */
  limit: number
  /** 눌린 요소 단추 */
  activeAspect: AspectId | null
  /** 요소 단추 아래 안내를 바꿀 문장(이동하지 못했을 때) */
  note: string | null
  /** 요소 단추로 이동한 리뷰. 펼친 채로 그린다 */
  expandId: string | null
  /** 이동한 구절. 그 구절에 picked를 붙인다(v3 613행). 위치를 알 수 없으면 null */
  jumpEvidence?: Evidence | null
  /** 이동할 때마다 늘어나는 수. 같은 리뷰로 다시 이동해도 다시 펼친다(카드는 새로 만들지 않는다) */
  jumpSeq?: number
  onMore: () => void
  onRank: (aspect: AspectId) => void
}

/**
 * 묶음 하나(v3 603행): 제목(+분류 조건), 건수, 많이 말한 요소, 고른 기간·정렬, 리뷰 목록, 더 보기.
 * 2026-12-14 FE 담당자 요청(중복 설명 줄이기): 조건은 제목 옆 작은 글씨, 제목 아래는 "리뷰 N건"만,
 * 요소 단추 아래의 단추 설명은 지우고 그 자리에 고른 기간·정렬을 둔다. 단추가 없으면 건수 줄 아래 같은 순서 자리다.
 * 이동하지 못했을 때의 안내(note)는 이전처럼 같은 줄에 대신 보인다.
 */
export function SituationGroupView({ group, update, limit, activeAspect, note, expandId, jumpEvidence = null, jumpSeq = 0, onMore, onRank }: GroupViewProps) {
  const top = topAspectsOf(group)
  const short = group.reviews.length > 0 ? shortNote(group) : null
  const shown = group.reviews.slice(0, limit)
  const title = SITUATION_TITLE[group.situation_id]
  const condition = groupCondition(group, update)
  return (
    <>
      <h3>
        {condition ? `${title} ` : title}
        {condition && <small className="sitcond">{`(${condition})`}</small>}
      </h3>
      <p className="muted groupcount">{`리뷰 ${formatCount(group.review_count)}`}</p>
      {short && <p className="muted shortnote">{short}</p>}
      {top.length > 0 && (
        <div className="groupstats" role="group" aria-label="이 묶음에서 많이 평가한 요소">
          {top.map((item) => {
            const on = item.aspect_id === activeAspect
            return (
              <button type="button" key={item.aspect_id} className={on ? 'rankbtn active' : 'rankbtn'} aria-pressed={on} onClick={() => onRank(item.aspect_id)}>
                <span className="cic">
                  <Icon name={ASPECTS[item.aspect_id].icon} className="ic" />
                </span>
                {`${ASPECTS[item.aspect_id].name} · ${formatCount(item.review_count)}`}
              </button>
            )
          })}
        </div>
      )}
      <p className={note ? 'muted countnote warnnote' : 'muted countnote'} role="status">
        {note ?? groupRangeLine(group, update)}
      </p>
      <div className="review-list">
        {group.reviews.length === 0 ? (
          <p className="empty">이 묶음에 해당하는 리뷰가 없어요.</p>
        ) : (
          shown.map((review) => {
            const target = review.review_id === expandId
            return (
              // 리뷰 번호는 묶음 안에서 겹치지 않게 걸러져 있다(knownGroups). 이동해도 카드를 새로 만들지 않는다
              <div className="sitreview" data-review={review.review_id} tabIndex={-1} key={review.review_id}>
                <SituationReviewCard
                  review={review}
                  situation={group.situation_id}
                  expandSignal={target ? jumpSeq : undefined}
                  picked={target && jumpEvidence ? jumpEvidence : undefined}
                />
              </div>
            )
          })
        )}
      </div>
      {group.reviews.length > limit && (
        <button type="button" className="morereviews" onClick={onMore}>
          이 묶음의 리뷰 더 보기
        </button>
      )}
      {group.reviews.length > 0 && <p className="muted">{`리뷰 ${formatCount(group.reviews.length)} 중 ${formatCount(shown.length)} 표시`}</p>}
    </>
  )
}

/** 묶음 리뷰 한 건. 한 리뷰에 여러 요소가 섞여 감성 표시는 달지 않고, 구절을 라벨마다 그 감성 색으로 칠한다(v3 bundleReview, 설계서 4-8절 (마)) */
function SituationReviewCard({ review, situation, expandSignal, picked }: { review: SituationReview; situation: SituationId; expandSignal?: number; picked?: Evidence }) {
  // 칠할 구절 목록과 카드에 넘기는 리뷰는 리뷰가 같으면 같은 값을 쓴다(다시 그릴 때마다 위치 검사·콘솔 기록이 반복되지 않게)
  const labels = useMemo(() => labelsOf(review), [review])
  const card = useMemo(() => ({ ...review, evidence: NO_EVIDENCE }), [review])
  return <ReviewCard review={card} labels={labels} refundBadge={showRefundBadge(review, situation)} expandSignal={expandSignal} picked={picked} />
}

/** 묶음 리뷰는 라벨(labels)로 칠하므로 한 가지 색 구절은 늘 비어 있다. 같은 빈 배열을 쓴다 */
const NO_EVIDENCE: Evidence[] = []
