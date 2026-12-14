import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { AnalysisAspect, AspectCounts, AspectTags, GameAnalysis } from '../../api/types'
import { Donut } from '../../components/charts/Donut'
import { Icon } from '../../components/Icon'
import { AreaMessage } from '../../components/StatusMessage'
import { ASPECTS, type AspectId } from '../../constants/aspects'
import { MIN_EVALUATED, MIN_FOR_SUMMARY } from '../../constants/thresholds'
import { shownTagsOf, summaryStateOf, tagList, tierOf, type SummaryState } from '../../lib/aspectStats'
import { ALL_NEUTRAL_TEXT, mineBadges, shownSide, usableCounts, wantTieOf, WANT_TEXT, WORRY_TEXT, wantVerdictOf, worryVerdictOf, type Section } from '../../lib/fit'
import { buildFitSummary, type FitPreferences, type Piece } from '../../lib/fitSummary'
import { formatCount } from '../../lib/format'
import { ratePercent } from '../../lib/rates'
import { analysisNotice } from '../analysisNotice'
import type { ResourceState } from '../useResource'

const UNAVAILABLE = '현재 평가 정보를 표시할 수 없어요.'

/**
 * 게임 요약의 '내 기준으로 본 평가'(5단계). /analysis 응답이 오면 문단과 카드 4장을 보인다.
 * 선호도가 없으면 안내와 단추만 보인다(설계서 4-4절).
 */
export function MyCriteria({
  appId,
  preferences,
  analysis,
  onRetry,
  onPick,
}: {
  appId: number
  preferences: FitPreferences | null
  analysis: ResourceState<GameAnalysis>
  onRetry: () => void
  onPick: () => void
}) {
  if (preferences === null) {
    return (
      <div className="summary myslot">
        <span className="eyebrow">내 기준으로 본 평가</span>
        <p>기준을 고르면 내 기준으로 본 평가를 볼 수 있어요.</p>
        <button type="button" className="retry" onClick={onPick}>
          내 기준 고르기
        </button>
      </div>
    )
  }
  if (analysis.status === 'idle' || analysis.status === 'loading') {
    return (
      <div className="summary myslot">
        <span className="eyebrow">내 기준으로 본 평가</span>
        <AreaMessage title="내 기준으로 본 평가를 불러오는 중이에요" loading />
      </div>
    )
  }
  if (analysis.status === 'error') {
    return (
      <div className="summary myslot">
        <span className="eyebrow">내 기준으로 본 평가</span>
        <AreaMessage title="내 기준으로 본 평가를 불러오지 못했어요" detail={analysis.message}>
          {analysis.retryable && (
            <button type="button" className="retry" onClick={onRetry}>
              다시 시도
            </button>
          )}
        </AreaMessage>
      </div>
    )
  }
  // 게임 정보와 집계 응답의 분석 상태가 다른 경우(받는 사이에 바뀜 등). 데이터를 지어내지 않고 안내만 보인다
  if (analysis.data.aspects === null) {
    const notice = analysisNotice(analysis.data.analysis_status)
    return (
      <div className="summary myslot">
        <span className="eyebrow">내 기준으로 본 평가</span>
        <AreaMessage title={notice.title} detail={notice.detail} />
      </div>
    )
  }
  return <MyCriteriaView appId={appId} preferences={preferences} aspects={analysis.data.aspects} />
}

/** 문단(v3 472행 구조) + 카드 4장. 문장은 lib/fitSummary가 만든 조각을 그리기만 한다 */
export function MyCriteriaView({ appId, preferences, aspects }: { appId: number; preferences: FitPreferences; aspects: AnalysisAspect[] }) {
  const summary = buildFitSummary(preferences, aspects)
  const countsOf = (id: AspectId): AspectCounts | null => {
    return usableCounts(aspects.find((aspect) => aspect.aspect_id === id)?.overall)
  }
  const mine = [...preferences.positive, ...preferences.negative]
  const badges = mineBadges(mine.flatMap((id) => {
    const counts = countsOf(id)
    return counts ? [{ id, counts }] : []
  }))
  const missing = mine.filter((id) => countsOf(id) === null).join(', ')

  useEffect(() => {
    if (missing) console.warn(`[내 기준으로 본 평가] 응답에 없거나 건수가 맞지 않는 요소: ${missing}`)
  }, [missing])

  // 카드 오른쪽의 요약과 태그: 요소별 평가와 같은 규칙(lib/aspectStats)으로 정한다. 요약은 3건부터, 태그는 10건부터이고 서로 따로 판단한다.
  // 건수가 맞지 않으면 요약도 태그도 쓰지 않는다
  const summaryOf = (id: AspectId): SummaryState => {
    const found = aspects.find((aspect) => aspect.aspect_id === id)
    const counts = countsOf(id)
    return found && counts ? summaryStateOf({ overall: counts, summary: typeof found.summary === 'string' ? found.summary : null }) : { kind: 'none' }
  }
  const tagsOf = (id: AspectId): AspectTags | null => {
    const found = aspects.find((aspect) => aspect.aspect_id === id)
    const counts = countsOf(id)
    return found && counts ? shownTagsOf({ overall: counts, tags: found.tags }) : null
  }
  const card = (id: AspectId, section: Section) => (
    <FitCard key={id} appId={appId} id={id} section={section} counts={countsOf(id)} summary={summaryOf(id)} tags={tagsOf(id)} badge={badges.best === id ? 'best' : badges.worst === id ? 'worst' : null} />
  )
  return (
    <>
      <div className="summary">
        <span className="eyebrow">내 기준으로 본 평가</span>
        {/* 큰 문장 두 개는 늘 위아래 두 줄. 줄 사이만 아주 살짝 넓힌다(2026-12-13 FE 담당자 결정, 상단 배치) */}
        <p className="lead">
          <span className="leadline">
            <Pieces pieces={summary.lead[0]} />
          </span>
          <span className="leadline">
            <Pieces pieces={summary.lead[1]} />
          </span>
        </p>
        {/* 선호 문단만 살짝 내려 걱정 문단과의 간격을 좁힌다(걱정 문단 위치는 그대로. 2026-12-13 FE 담당자 결정, 상단 보완). 간격은 styles/app.css */}
        <p className="summarybody">
          <Pieces pieces={summary.want} />
        </p>
        <p className="summarybody">
          <Pieces pieces={summary.worry} />
        </p>
        {/* 맨 아래 '선택 기준 · …' 줄은 위 문단이 이미 설명한 네 요소를 다시 늘어놓아 그리지 않는다(2026-12-13 FE 담당자 결정). summary.basis는 lib에 그대로 둔다 */}
      </div>
      <h2>중요하게 보는 요소</h2>
      <div className="grid">{preferences.positive.map((id) => card(id, 'want'))}</div>
      <h2>구매할 때 걱정하는 요소</h2>
      <div className="grid">{preferences.negative.map((id) => card(id, 'worry'))}</div>
      {/* 배지는 임시 기준(v3 예시 값)이라 화면에 적는다(설계서 4-8절 (바)) */}
      {(badges.best !== null || badges.worst !== null) && <p className="muted fitnote">'내가 고른 것 중 가장 좋은·아쉬운 평가' 표시는 예시 기준이에요.</p>}
    </>
  )
}

/** 문장 조각을 span으로 그린다. 태그는 글자일 뿐이다(단추·링크가 아니다) */
function Pieces({ pieces }: { pieces: Piece[] }) {
  return (
    <>
      {pieces.map((piece, i) => {
        if (piece.kind === 'aspect') {
          return (
            <b key={i} className="pick">
              <span className="pickicon" aria-hidden="true">
                <Icon name={ASPECTS[piece.id].icon} className="ic" />
              </span>
              {piece.text}
            </b>
          )
        }
        if (piece.kind === 'num') {
          return (
            <b key={i} className={piece.tone}>
              {piece.text}
            </b>
          )
        }
        if (piece.kind === 'tag') {
          return (
            <span key={i} className="fittag">
              {piece.text}
            </span>
          )
        }
        return <span key={i}>{piece.text}</span>
      })}
    </>
  )
}

/**
 * 내가 고른 요소 카드 한 장. 누르면 그 요소의 요소별 평가(근거 리뷰)로 간다.
 * 모양(게임 요약 보완): 왼쪽 원 그래프, 오른쪽 서버 요약과 태그, 아래 평가 건수 줄.
 * 요약은 평가 3건부터, 태그와 퍼센트는 10건부터 보인다(명세 v0.3.1 1-5절, 2026-12-13 팀 결정). 그래서 3~9건은 퍼센트·태그 없이 요약만 있는 카드가 정상이다.
 * 서버 요약이 없으면 요약을 지어내지 않고 판정 문장과 건수를 그 자리에 둔다. 서버가 준 태그는 요약이 없어도 그 아래에 보인다.
 * 안내 문구: 0건 "아직 이 요소를 평가한 리뷰가 없어요." 한 번, 1~2건 "평가 3건부터 요약을 보여줘요.",
 * 3~9건에서 요약이 보이면 "평가 10건부터 비율을 보여줘요."(비율에 한정), 3건 이상인데 서버 요약이 없으면 이유를 적지 않는다.
 */
function FitCard({
  appId,
  id,
  section,
  counts,
  summary,
  tags,
  badge,
}: {
  appId: number
  id: AspectId
  section: Section
  counts: AspectCounts | null
  summary: SummaryState
  tags: AspectTags | null
  badge: 'best' | 'worst' | null
}) {
  const aspect = ASPECTS[id]
  const tier = counts ? tierOf(counts.evaluated_count) : 'none'
  return (
    <Link className={`card jump withdonut${tier === 'enough' ? '' : ' fewcard'}`} to={`/games/${appId}/aspects?aspect=${id}`}>
      {/* 제목(h3)을 담으므로 span이 아니라 div로 둔다. 모양(.cardhead)은 같다 */}
      <div className="cardhead">
        <span className="aicon">
          <Icon name={aspect.icon} className="ic" />
        </span>
        <h3>{aspect.name}</h3>
        {badge === 'best' && <span className="besttag pos">내가 고른 것 중 가장 좋은 평가</span>}
        {badge === 'worst' && <span className="besttag neg">내가 고른 것 중 가장 아쉬운 평가</span>}
        <span className="chev" aria-hidden="true">
          ›
        </span>
      </div>
      {counts === null ? (
        <span className="csum few">
          <b>{UNAVAILABLE}</b>
        </span>
      ) : (
        <FitCardBody section={section} counts={counts} summary={summary} tags={tags} />
      )}
    </Link>
  )
}

/** 카드의 태그 줄: 서버 태그를 그대로, 긍정 먼저 부정 다음. 글자일 뿐이다(단추·링크가 아니다). 색만으로 구분하지 않게 화면 읽기용 이름을 붙인다 */
function CardTags({ tags }: { tags: AspectTags | null }) {
  const positive = tagList(tags?.positive)
  const negative = tagList(tags?.negative)
  if (positive.length === 0 && negative.length === 0) return null
  return (
    <span className="rtags">
      {positive.length > 0 && <span className="sr-only">좋게 본 점: </span>}
      {positive.map((tag, i) => (
        <span className="pos" key={`p${i}`}>
          {tag}
        </span>
      ))}
      {negative.length > 0 && <span className="sr-only">아쉽게 본 점: </span>}
      {negative.map((tag, i) => (
        <span className="neg" key={`n${i}`}>
          {tag}
        </span>
      ))}
    </span>
  )
}

/** 카드의 작은 안내 한 줄(정보 그림 + 글자). 무엇에 대한 기준인지 글자에 적는다 */
function CardNote({ text }: { text: string }) {
  return (
    <small className="nosum">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
      {text}
    </small>
  )
}

/**
 * 평가 1~2건 카드의 안내: 요약이 보이지 않는 것은 요약 기준(MIN_FOR_SUMMARY, 3건) 때문이라는 사실만 적는다.
 * "리뷰가 적어서 만들지 못했다"처럼 이유를 단정하지 않는다(2026-12-13 FE 담당자 결정). 3건 이상인데 요약이 없으면 이 안내도 적지 않는다(이유를 알 수 없다)
 */
const SUMMARY_FROM_NOTE = `평가 ${MIN_FOR_SUMMARY}건부터 요약을 보여줘요.`
/** 평가 3~9건 카드에 요약이 보일 때의 안내: 작은 표본 안내가 요약이 아니라 비율을 가리킨다는 것을 분명히 한다(2026-12-13 FE 담당자 요청) */
const RATIO_FROM_NOTE = `평가 ${MIN_EVALUATED}건부터 비율을 보여줘요.`

function FitCardBody({ section, counts, summary, tags }: { section: Section; counts: AspectCounts; summary: SummaryState; tags: AspectTags | null }) {
  const n = counts.evaluated_count
  const tier = tierOf(n)
  const verdict = section === 'want' ? WANT_TEXT[wantVerdictOf(counts)] : WORRY_TEXT[worryVerdictOf(counts)]
  if (tier !== 'enough') {
    return (
      <>
        <span className="cardbody">
          <Donut share={null} tone="pos" center={formatCount(n)} caption={tier === 'none' ? '평가 없음' : '리뷰 적음'} label={tier === 'none' ? '평가 0건' : `평가 ${formatCount(n)}, 리뷰 적음`} />
          {summary.kind === 'ready' ? (
            // 3~9건: 서버 요약은 그대로 보인다. 퍼센트와 태그는 10건부터라 없다. 안내는 비율에 한정한다
            <span className="rsum">
              <span className="rsumtext">{summary.summary}</span>
              <CardNote text={RATIO_FROM_NOTE} />
            </span>
          ) : (
            <span className="csum few">
              {tier === 'none' ? (
                // 0건은 이 문장 하나만 적는다. '평가 없음'은 왼쪽 원 그래프에 이미 있어 제목으로 겹쳐 적지 않는다(2026-12-13 FE 담당자 결정)
                <b>아직 이 요소를 평가한 리뷰가 없어요.</b>
              ) : (
                <>
                  <b>{verdict}</b>
                  <small>{`이 요소를 평가한 리뷰가 ${formatCount(n)}뿐이에요. ${MIN_EVALUATED}건 이상 모이면 비율을 보여드려요.`}</small>
                  {/* 1~2건만 요약 기준을 적는다. 3~9건인데 서버 요약이 없으면 이유를 알 수 없어 적지 않는다 */}
                  {summary.kind === 'below' && <CardNote text={SUMMARY_FROM_NOTE} />}
                </>
              )}
            </span>
          )}
        </span>
        <span className="cardfoot">{tier === 'none' ? '평가 0건 · 요소별 평가 보기' : `평가 ${formatCount(n)} · 긍정 ${counts.positive_count} · 부정 ${counts.negative_count} · 근거 리뷰 보기`}</span>
      </>
    )
  }
  // 원 그래프·라벨·건수는 같은 쪽을 본다. 선호 요소는 많은 쪽(임시 기준), 걱정 요소는 판정 기준인 부정 비율(108번)
  const side = shownSide(counts, section)
  const sideCount = side === 'positive' ? counts.positive_count : counts.negative_count
  const sideWord = side === 'positive' ? '긍정' : '부정'
  // 선호 요소의 동점은 양쪽 건수를, 둘 다 0건이면 '모두 보통'을 적는다(107번)
  const tie = section === 'want' ? wantTieOf(counts) : null
  const title = tie === 'allNeutral' ? ALL_NEUTRAL_TEXT : verdict
  const basis =
    tie === 'allNeutral'
      ? `${formatCount(n)} 모두 보통`
      : tie === 'tie'
        ? `${formatCount(n)} 중 긍정 ${formatCount(counts.positive_count)}, 부정 ${formatCount(counts.negative_count)}`
        : `${formatCount(n)} 중 ${formatCount(sideCount)}이 ${sideWord}`
  return (
    <>
      <span className="cardbody">
        {tie === 'allNeutral' ? (
          // 선호 요소가 전부 보통이면 원 그래프도 보통으로 맞춘다(FE 담당자 결정 2026-12-13). 평가 없음(점선 고리, 0건)과 다르게 꽉 찬 고리다
          <Donut share={1} tone="neu" center={`${ratePercent(counts.neutral_count, n)}%`} caption="보통" label={`보통 ${formatCount(counts.neutral_count)}, 평가 ${formatCount(n)}`} />
        ) : (
          <Donut
            share={sideCount / n}
            tone={side === 'positive' ? 'pos' : 'neg'}
            center={`${ratePercent(sideCount, n)}%`}
            caption={sideWord}
            label={`${sideWord} ${formatCount(sideCount)}, 평가 ${formatCount(n)}`}
          />
        )}
        {summary.kind === 'ready' ? (
          <span className="rsum">
            <span className="rsumtext">{summary.summary}</span>
            <CardTags tags={tags} />
          </span>
        ) : (
          // 10건 이상인데 서버 요약이 없으면 판정 문구와 건수만 보이고 이유는 적지 않는다(이유를 알 수 없다. 2026-12-13 FE 담당자 결정).
          // 서버가 준 태그는 요약이 없어도 그 아래에 보인다(요약과 태그는 따로 판단한다)
          <span className="csum">
            <b>{title}</b>
            <small>{basis}</small>
            <CardTags tags={tags} />
          </span>
        )}
      </span>
      <span className="cardfoot">{`평가 ${formatCount(n)} · 긍정 ${counts.positive_count.toLocaleString('ko-KR')} · 부정 ${counts.negative_count.toLocaleString('ko-KR')} · 근거 리뷰 보기`}</span>
    </>
  )
}
