import { useEffect, useRef, useState } from 'react'
import type { AnalysisAspect } from '../../api/types'
import { ASPECTS } from '../../constants/aspects'
import { NEUTRAL_PHRASES_ON } from '../../constants/features'
import { reviewPlan } from '../../lib/reviewList'
import { AllReviews } from './AllReviews'
import { CrossLines, type CrossTarget } from './CrossLines'
import { PhraseSection } from './PhraseSection'
import { DEFAULT_FILTERS, type ReviewFilters } from './reviewFilters'

/**
 * 요소별 평가의 아래쪽(4단계): '추천한 사람도…' 문장 → 근거 구절 모음 → 고른 구절의 원문 → 리뷰 전체보기(v3 570행의 순서).
 * 무엇을 요청할지는 분석 응답의 건수로 정한다(lib/reviewList의 reviewPlan). 평가 0건이면 아무것도 그리지 않고 요청도 보내지 않는다.
 * 요소가 바뀌면 부모가 이 컴포넌트를 새로 만든다(key). 그래서 거르기, 펼침, 고른 구절은 요소마다 처음으로 돌아간다.
 */
export function AspectReviews({ appId, aspect, initialOpen = false }: { appId: number; aspect: AnalysisAspect; initialOpen?: boolean }) {
  const plan = reviewPlan(aspect.overall, NEUTRAL_PHRASES_ON)
  // 상세 분석의 '리뷰 보기 →'로 들어오면 펼친 채 시작한다(v3 619행, 설계서 4-3절)
  const [open, setOpen] = useState(initialOpen)
  const [filters, setFilters] = useState<ReviewFilters>(DEFAULT_FILTERS)
  // '이 리뷰 보기'를 누른 횟수. 누를 때마다 리뷰 전체보기로 화면을 옮긴다
  const [jump, setJump] = useState(0)
  const allRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (jump > 0) allRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [jump])

  if (!plan.all) return null

  const openCross = (target: CrossTarget) => {
    // 그 문장이 말한 리뷰만 보이게 거르기를 맞추고 편다. 정렬은 보던 그대로 둔다(v3 627행)
    setFilters((current) => ({ ...current, sentiment: target.sentiment, recommended: target.recommended }))
    setOpen(true)
    setJump((count) => count + 1)
  }

  return (
    <>
      {plan.cross && <CrossLines appId={appId} aspectId={aspect.aspect_id} onOpen={openCross} />}
      <PhraseSection appId={appId} aspectId={aspect.aspect_id} plan={plan} />
      <div ref={allRef}>
        <AllReviews
          appId={appId}
          aspectId={aspect.aspect_id}
          name={ASPECTS[aspect.aspect_id].name}
          open={open}
          filters={filters}
          onToggle={() => setOpen((value) => !value)}
          onFilter={setFilters}
        />
      </div>
    </>
  )
}
