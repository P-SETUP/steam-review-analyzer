import { useEffect } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import type { AnalysisAspect } from '../api/types'
import { AspectPicker } from '../components/AspectPicker'
import { SplitBar } from '../components/charts/SplitBar'
import { Icon } from '../components/Icon'
import { AreaMessage } from '../components/StatusMessage'
import { ASPECTS, isAspectId, type AspectId } from '../constants/aspects'
import { MIN_EVALUATED } from '../constants/thresholds'
import { countsProblem, gapPointsOf, sharesOf, shownTagsOf, summaryStateOf, tierOf, verdictOf, type VerdictKey } from '../lib/aspectStats'
import { formatCount } from '../lib/format'
import { usePreferences } from '../lib/preferences'
import { ratePercent } from '../lib/rates'
import { analysisNotice } from './analysisNotice'
import { AspectReviews } from './aspects/AspectReviews'
import type { AspectsNavState } from './DetailPage'
import { useGameContext } from './gameContext'

const ALL_IDS = Object.keys(ASPECTS) as AspectId[]

/**
 * 요소별 평가. 위쪽(요소 고르기, 평가 건수, 요약, 판정, 막대, 숫자)은 /analysis 응답으로 그린다(2단계).
 * 아래쪽('추천한 사람도…' 문장, 근거 구절, 원문, 리뷰 전체보기)은 /reviews 응답으로 그린다(4단계, aspects/AspectReviews).
 */
export function AspectsPage() {
  const { game, analysis, retryAnalysis, openPreferences } = useGameContext()
  const preferences = usePreferences()
  const [params, setParams] = useSearchParams()
  // 상세 분석의 '리뷰 보기 →'로 왔는지. 화면 안에서 요소를 바꾸면(replace) 이 값이 사라져 접힌 채로 돌아간다
  const openAllReviews = (useLocation().state as AspectsNavState | null)?.openAllReviews === true
  const mine: AspectId[] = preferences ? [...preferences.positive, ...preferences.negative] : []
  // 주소의 요소가 없거나 틀리면 기본 요소(내 선호 1순위, 없으면 명세 순서의 첫 요소)로 본다. 주소는 고쳐 쓰지 않는다(뒤로 가기가 꼬이지 않게)
  const requested = params.get('aspect')
  const selected: AspectId = isAspectId(requested) ? requested : (mine[0] ?? ALL_IDS[0])
  // 화면 안에서 요소를 바꾸면 기록을 쌓지 않는다(설계서 4-3절)
  const select = (id: AspectId) => setParams({ aspect: id }, { replace: true })

  if (analysis.status === 'idle' || analysis.status === 'loading') return <AreaMessage title="요소별 집계를 불러오는 중이에요" loading />
  if (analysis.status === 'error') {
    return (
      <AreaMessage title="요소별 집계를 불러오지 못했어요" detail={analysis.message}>
        {analysis.retryable && (
          <button type="button" className="retry" onClick={retryAnalysis}>
            다시 시도
          </button>
        )}
      </AreaMessage>
    )
  }
  const { aspects } = analysis.data
  if (aspects === null) {
    // 게임 정보와 집계 응답의 분석 상태가 다른 경우(받는 사이에 바뀜 등). 데이터를 지어내지 않고 안내만 보인다
    const notice = analysisNotice(analysis.data.analysis_status)
    return <AreaMessage title={notice.title} detail={notice.detail} />
  }
  const aspect = aspects.find((item) => item.aspect_id === selected)

  return (
    <section className="aspectspage" id="aspects">
      <h2>궁금한 요소를 골라보세요</h2>
      <AspectPicker mine={mine} selected={selected} onSelect={select} />
      {!preferences && (
        <p className="muted pickhint">
          기준을 고르면 내가 고른 요소가 앞에 나와요.{' '}
          <button type="button" className="linkbtn" onClick={openPreferences}>
            내 기준 고르기
          </button>
        </p>
      )}
      {/* 요소가 바뀌면 이 영역을 통째로 새로 만든다(설계서 4-4절) */}
      <div id="aspectBody" key={selected}>
        {aspect ? <AspectOverview aspect={aspect} /> : <AreaMessage title="이 요소의 집계가 응답에 없어요" detail="다른 요소를 골라 주세요." />}
        {aspect && <AspectReviews appId={game.app_id} aspect={aspect} initialOpen={openAllReviews} />}
      </div>
    </section>
  )
}

const VERDICT_TEXT: Record<VerdictKey, string> = {
  pos2: '긍정이 압도적이에요',
  pos1: '긍정이 우세해요',
  even: '긍정과 부정이 비슷비슷해요',
  neg1: '부정이 우세해요',
  neg2: '부정이 압도적이에요',
}
const VERDICT_STEPS: [VerdictKey, string][] = [
  ['neg2', '부정 압도적'],
  ['neg1', '부정 우세'],
  ['even', '비슷'],
  ['pos1', '긍정 우세'],
  ['pos2', '긍정 압도적'],
]

/** 요소 하나의 위쪽: 이름과 평가 건수, 요약, 판정, 막대, 숫자. 평가 0건·1~9건·10건 이상을 나눠 보인다(명세 1-5절) */
export function AspectOverview({ aspect }: { aspect: AnalysisAspect }) {
  const meta = ASPECTS[aspect.aspect_id]
  const c = aspect.overall
  const n = c.evaluated_count
  const tier = tierOf(n)
  const verdict = verdictOf(c)
  const shares = sharesOf(c)
  const gap = gapPointsOf(c)
  // 요약(3건부터)과 태그(10건부터)는 따로 판단한다. 한쪽이 없다고 다른 쪽을 숨기지 않는다(명세 v0.3.1 1-5절, 2026-12-13 팀 결정)
  const summary = summaryStateOf(aspect)
  const tags = shownTagsOf(aspect)
  const unexpected = summary.kind === 'missing'
  const problem = countsProblem(c)

  useEffect(() => {
    // 3건 이상인데 요약이 없으면 서버 응답을 확인할 일이다. 화면에는 안내만 보이고 콘솔에 남긴다(설계서 4-8절 (나))
    if (!problem && unexpected) console.warn(`[요약 없음] ${aspect.aspect_id}: 평가 ${n}건인데 summary가 null이에요`)
  }, [problem, unexpected, aspect.aspect_id, n])

  useEffect(() => {
    // 건수가 맞지 않으면 고쳐 쓰지 않고 이 자리에 안내만 보인다(2단계 보완 G)
    if (problem) console.warn(`[건수 이상] ${aspect.aspect_id}: ${problem}`)
  }, [problem, aspect.aspect_id])

  const head = (
    <div className="asphead">
      <span className="aicon big">
        <Icon name={meta.icon} className="ic" />
      </span>
      <h2>{meta.name}</h2>
      {!problem && <span className="aspcount">평가 {formatCount(n)}</span>}
    </div>
  )

  if (problem) {
    return (
      <>
        {head}
        <div className="verdict v-few">
          <p className="vtext">현재 평가 정보를 표시할 수 없어요.</p>
        </div>
      </>
    )
  }

  return (
    <>
      {head}

      {/* 요약 상자: 평가 3건 이상이면 둔다. 1~2건은 요약 기준 미만이라 상자가 없다(서버가 줘도 보이지 않는다).
          3건 이상인데 서버가 요약을 주지 않았으면 지어내지 않고, 리뷰가 적어서라고도 하지 않는다(이유를 알 수 없다. 2단계 보완 C).
          태그는 10건 이상이고 서버가 줬을 때 요약 문장 아래에 둔다. 요약이 없어도 태그는 보인다 */}
      {(summary.kind === 'ready' || summary.kind === 'missing') && (
        <div className={summary.kind === 'ready' ? 'asum' : 'asum few'}>
          <span className="asumtag">리뷰 요약</span>
          {/* 응답은 정상인데 요약만 비어 있을 때의 문구(2026-12-13 FE 담당자 결정. 이전: "현재 리뷰 요약을 제공할 수 없어요."). API 오류 안내와는 다른 자리다 */}
          <p>{summary.kind === 'ready' ? summary.summary : '아직 이 요소의 리뷰 요약이 없어요.'}</p>
          {tags && (
            <p className="atags">
              {tags.positive.map((tag, i) => (
                <span className="atag pos" key={`p${i}`}>
                  {tag}
                </span>
              ))}
              {tags.negative.map((tag, i) => (
                <span className="atag neg" key={`n${i}`}>
                  {tag}
                </span>
              ))}
            </p>
          )}
          {summary.kind === 'ready' && <small>AI가 리뷰를 읽고 만든 요약 · 평가 {formatCount(n)} 기준</small>}
        </div>
      )}

      {tier === 'none' && (
        <div className="verdict v-few">
          <p className="vtext">
            평가 없음<small>이 요소를 평가한 리뷰가 없어요.</small>
          </p>
        </div>
      )}
      {tier === 'few' && (
        <>
          <div className="verdict v-few">
            {summary.kind === 'ready' ? (
              // 3~9건에서 요약이 위에 보일 때: 작은 표본 안내가 요약이 아니라 비율을 가리킨다는 것을 분명히 적는다(2026-12-13 FE 담당자 요청).
              // 문구는 FE 담당자 결정(같은 날): "이 요소의 평가는 N건이에요. 비율은 10건부터 표시해요."
              <p className="vtext">
                이 요소의 평가는 {formatCount(n)}이에요.
                <small>비율은 {MIN_EVALUATED}건부터 표시해요.</small>
              </p>
            ) : (
              <p className="vtext">
                표본이 부족해서 평가하기 어려워요
                <small>
                  평가가 {MIN_EVALUATED}건 이상 모이면 비율과 판정을 보여드려요.
                </small>
              </p>
            )}
          </div>
          <p className="statcounts">
            긍정 {formatCount(c.positive_count)} · 보통 {formatCount(c.neutral_count)} · 부정 {formatCount(c.negative_count)}
          </p>
        </>
      )}
      {tier === 'enough' && verdict && shares && (
        <>
          <div className={`verdict v-${verdict}`}>
            <p className="vtext">
              {VERDICT_TEXT[verdict]}
              <small>
                긍정 {formatCount(c.positive_count)} · 부정 {formatCount(c.negative_count)}
                {gap ? ` · ${gap}%p 차이` : ''} · 판정은 예시 기준이에요
              </small>
            </p>
            <div className="vscale" role="img" aria-label={`다섯 단계 중 ${VERDICT_STEPS.find(([key]) => key === verdict)?.[1]}`}>
              {VERDICT_STEPS.map(([key, text]) => (
                <span key={key} className={key === verdict ? `${key} on` : key}>
                  {text}
                </span>
              ))}
            </div>
          </div>
          <SplitBar shares={shares} label={`긍정 ${c.positive_count}건, 부정 ${c.negative_count}건, 보통 ${c.neutral_count}건`} />
          <div className={`statlabel v-${verdict}`}>
            <span className="pos">
              긍정 <strong className="rate">{ratePercent(c.positive_count, n)}<small>%</small></strong> <span className="statcount">{formatCount(c.positive_count)}</span>
            </span>
            <span className="neg">
              부정 <strong className="rate">{ratePercent(c.negative_count, n)}<small>%</small></strong> <span className="statcount">{formatCount(c.negative_count)}</span>
            </span>
            <span>보통 {formatCount(c.neutral_count)}</span>
          </div>
        </>
      )}
    </>
  )
}
