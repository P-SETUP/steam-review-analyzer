import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { AnalysisAspect, AnalysisBin, AspectBinCounts, BinId, GameAnalysis } from '../api/types'
import { AspectPicker } from '../components/AspectPicker'
import { Icon } from '../components/Icon'
import { InfoTip } from '../components/InfoTip'
import { AreaMessage } from '../components/StatusMessage'
import { ASPECTS, isAspectId, type AspectId } from '../constants/aspects'
import { MIN_EVALUATED, TENTATIVE } from '../constants/thresholds'
import { aspectBinsOf, basisText, BIN_ROLES, binName, binRate, trendSentence, unbinnedCount } from '../lib/playtime'
import { usePreferences } from '../lib/preferences'
import { analysisNotice } from './analysisNotice'
import { BinReviews } from './detail/BinReviews'
import { ShareTable, type BinCountsByAspect } from './detail/ShareTable'
import { BinReadout, TrendChart } from './detail/TrendChart'
import { useGameContext } from './gameContext'

const ALL_IDS = Object.keys(ASPECTS) as AspectId[]

/** 상세 분석의 '리뷰 보기 →'가 요소별 평가로 넘기는 값(설계서 4-3절). 주소에는 넣지 않는다 */
export interface AspectsNavState {
  openAllReviews?: boolean
}

/**
 * 상세 분석(7단계, v3 475·640~712행). /analysis 응답의 구간(bins)과 요소별 구간 건수로 그린다. 추가 요청은 구간을 누를 때만.
 * 요소별 평가와 같은 주소 값(?aspect=)을 쓴다.
 */
export function DetailPage() {
  const { game, analysis, retryAnalysis } = useGameContext()
  const preferences = usePreferences()
  const [params, setParams] = useSearchParams()
  const mine: AspectId[] = preferences ? [...preferences.positive, ...preferences.negative] : []
  const requested = params.get('aspect')
  const selected: AspectId = isAspectId(requested) ? requested : (mine[0] ?? ALL_IDS[0])
  const select = (id: AspectId) => setParams({ aspect: id }, { replace: true })

  if (analysis.status === 'idle' || analysis.status === 'loading') return <AreaMessage title="구간 집계를 불러오는 중이에요" loading />
  if (analysis.status === 'error') {
    return (
      <AreaMessage title="구간 집계를 불러오지 못했어요" detail={analysis.message}>
        {analysis.retryable && (
          <button type="button" className="retry" onClick={retryAnalysis}>
            다시 시도
          </button>
        )}
      </AreaMessage>
    )
  }
  return <DetailView appId={game.app_id} data={analysis.data} mine={mine} worried={preferences?.negative} selected={selected} onSelect={select} />
}

interface ViewProps {
  appId: number
  data: GameAnalysis
  mine: AspectId[]
  /** 선호도에서 '구매할 때 걱정하는 요소'로 고른 요소. 그래프 위 문장의 한 분기에서만 쓴다(보완 3) */
  worried?: readonly AspectId[]
  selected: AspectId
  onSelect: (id: AspectId) => void
}

export function DetailView({ appId, data, mine, worried, selected, onSelect }: ViewProps) {
  const { bins, aspects } = data
  const usable = bins !== null && aspects !== null && bins.length === 3
  // 요소마다 구간 순서로 맞춘 건수. 응답이 같으면 다시 계산하지 않는다(건수 이상 경고가 그릴 때마다 찍히지 않게)
  const binCounts = useMemo<BinCountsByAspect>(() => {
    const result: BinCountsByAspect = {}
    if (bins !== null && aspects !== null && bins.length === 3) for (const aspect of aspects) result[aspect.aspect_id] = aspectBinsOf(aspect, bins)
    return result
  }, [aspects, bins])
  const unbinned = useMemo(() => (bins !== null && bins.length === 3 ? unbinnedCount(data.review_count, bins) : 0), [data.review_count, bins])
  const trendRef = useRef<HTMLDivElement>(null)
  const [scrollSeq, setScrollSeq] = useState(0)

  useEffect(() => {
    if (bins !== null && aspects !== null && bins.length !== 3) console.warn(`[상세 분석] 구간이 ${bins.length}개 왔어요(명세는 3개)`)
  }, [bins, aspects])
  useEffect(() => {
    // 표의 줄을 누르면 그래프가 보이게 옮긴다(v3 701행)
    if (scrollSeq > 0) trendRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [scrollSeq])

  if (bins === null || aspects === null) {
    const notice = analysisNotice(data.analysis_status)
    return <AreaMessage title={notice.title} detail={notice.detail} />
  }
  if (!usable) return <AreaMessage title="구간 정보를 표시할 수 없어요" detail="플레이타임 구간 응답이 예상과 달라요." />

  const aspect = aspects.find((item) => item.aspect_id === selected)
  const pickFromTable = (id: AspectId) => {
    onSelect(id)
    setScrollSeq((count) => count + 1)
  }

  return (
    <section className="detailpage" id="detail">
      {/* 제목은 상세 분석 보완 2(2026-12-13 FE 담당자)에서 바꿨다. v3는 "플레이타임에 따라 어떻게 달라질까요?" */}
      <InfoTip level={2} title="플레이타임 구간별 리뷰 분석" label="구간을 나눈 방법 설명" id="detailBasis">
        {basisText(bins)}
      </InfoTip>
      {unbinned > 0 && <p className="muted unbinned">플레이 시간 정보가 없는 리뷰 {unbinned.toLocaleString('ko-KR')}건은 구간에 넣지 않았어요</p>}

      <div className="dblock">
        <InfoTip level={3} title="구간별 요소 언급 비율" label="언급 비율 설명" id="shareInfo">
          각 구간의 리뷰 중 그 요소를 평가한(긍정·보통·부정) 리뷰의 비율이에요. 긍정률이 아니에요. 줄을 누르면 아래 그래프가 그 요소로 바뀌어요.
        </InfoTip>
        <ShareTable aspects={aspects} bins={bins} binCounts={binCounts} mine={mine} selected={selected} onSelect={pickFromTable} />
      </div>

      <div className="dblock" ref={trendRef}>
        <InfoTip level={3} title="구간별 긍정·부정 비율" label="긍정·부정 비율 설명" id="trendInfo">
          요소를 하나 골라 보세요. 그 요소를 평가한 리뷰 중 긍정, 부정의 비율이에요.
        </InfoTip>
        <AspectPicker mine={mine} selected={selected} onSelect={onSelect} />
        {/* 요소가 바뀌면 카드를 새로 만든다: 연 구간과 구간 리뷰 거르기가 처음으로 돌아간다(설계서 4-4절) */}
        {aspect ? (
          <TrendCard key={selected} appId={appId} aspect={aspect} bins={bins} counts={binCounts[selected] ?? [null, null, null]} isMine={mine.includes(selected)} isWorried={worried?.includes(selected) ?? false} />
        ) : (
          <AreaMessage title="이 요소의 집계가 응답에 없어요" detail="다른 요소를 골라 주세요." />
        )}
      </div>
    </section>
  )
}

interface CardProps {
  appId: number
  aspect: AnalysisAspect
  bins: AnalysisBin[]
  counts: (AspectBinCounts | null)[]
  isMine: boolean
  isWorried: boolean
}

function TrendCard({ appId, aspect, bins, counts, isMine, isWorried }: CardProps) {
  const meta = ASPECTS[aspect.aspect_id]
  const navigate = useNavigate()
  const [openBin, setOpenBin] = useState<BinId | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const rates = counts.map((item) => (item ? binRate(item) : null))
  const sentence = trendSentence(counts, { name: meta.name, worried: isWorried })
  const openIndex = openBin ? bins.findIndex((bin) => bin.bin_id === openBin) : -1
  const open = openIndex >= 0 ? bins[openIndex] : undefined

  const close = () => {
    const id = openBin
    setOpenBin(null)
    // 닫으면 그 구간 단추로 포커스를 돌려준다(설계서 접근성)
    if (id) cardRef.current?.querySelector<SVGGElement>(`[data-bin-id="${id}"]`)?.focus()
  }
  const toggle = (id: BinId) => (openBin === id ? close() : setOpenBin(id))
  const goReviews = () => {
    const state: AspectsNavState = { openAllReviews: true }
    navigate(`/games/${appId}/aspects?aspect=${aspect.aspect_id}`, { state })
  }

  return (
    <div className="trendcard" ref={cardRef}>
      <div className={open ? 'trendsplit open' : 'trendsplit'}>
        <div className="trendmain">
          <h3>
            <span className="aicon">
              <Icon name={meta.icon} className="ic" />
            </span>
            {meta.name}
            {isMine && <span className="minetag">내가 고른 요소</span>}
          </h3>
          {/* 그래프 위에는 한 문장만(상세 분석 보완 2) */}
          <p className={sentence.weak ? 'trendsay muted' : 'trendsay'}>{sentence.text}</p>
          <p className="lclegend">
            <span>
              <i className="pos" aria-hidden="true" />
              긍정 비율
            </span>
            <span>
              <i className="neg" aria-hidden="true" />
              부정 비율
            </span>
          </p>
          {/* 분모를 기본 화면에 한 번 밝힌다(7단계 보완). 표의 언급 비율과 분모가 달라 앞 구절만 다르게 적는다(보완 2) */}
          <p className="muted ratiobasis">이 요소를 평가한 리뷰 중 긍정·부정 비율이에요.</p>
          <TrendChart name={meta.name} bins={bins} counts={counts} rates={rates} openBin={openBin} onBin={toggle} />
          {open && <BinReadout role={BIN_ROLES[openIndex]} bin={open} counts={counts[openIndex] ?? null} />}
          <p className="binhint muted">구간을 누르면 시간 범위와 건수, 리뷰를 볼 수 있어요</p>
        </div>
        {/* 여닫는 너비 움직임 때문에 칸은 늘 두고, 열렸을 때만 이름 붙은 영역으로 알린다 */}
        <div className="trendside" role={open ? 'region' : undefined} aria-label={open ? '구간 리뷰' : undefined}>
          {open && <BinReviews key={open.bin_id} appId={appId} aspectId={aspect.aspect_id} name={meta.name} binId={open.bin_id} binLabel={binName(open)} onClose={close} />}
        </div>
      </div>
      <div className="trendfoot">
        <span className="muted">
          {`평가 ${MIN_EVALUATED}건 미만인 구간은 점 없이 건수만 보여요 · 위 문장은 세 구간의 비율 차이가 ${TENTATIVE.trend.gap}%p 이상일 때 다른 구간을 짚어요(예시 기준)`}
        </span>
        {/* 평가 0건이면 요소별 평가에 펼칠 리뷰가 없다 */}
        {aspect.overall.evaluated_count > 0 && (
          <button type="button" className="linkbtn" onClick={goReviews}>
            {meta.name} 리뷰 보기 →
          </button>
        )}
      </div>
    </div>
  )
}
