import { Fragment, useRef, useState } from 'react'
import type { Sentiment } from '../../api/types'
import { ASPECT_GROUPS, ASPECTS, type AspectId } from '../../constants/aspects'
import { PATTERN_RULE } from '../../constants/patternPolicy'
import { ALL_ASPECT_IDS, sentimentRecord, totalEvaluated, type AnalysisModel, type AspectSeries, type BinInfo } from '../../lib/analysisBins'
import { findPatterns, judgeable, judgeAspect, rateSpan, type AspectVerdict, type Pattern, type PatternTone } from '../../lib/analysisPatterns'
import type { Preferences } from '../../lib/preferences'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { ratePercent } from '../../lib/rates'
import { Icon } from '../Icon'
import { SENTIMENT_LABEL } from '../reviews/labels'
import { ReviewCard } from '../reviews/ReviewCard'
import { ReviewList, type SentimentFilter } from '../reviews/ReviewList'
import { useReviews } from '../reviews/useReviews'
import { LineChart, StackChart, TripleChart } from './charts'
import { SENTIMENTS, toCriteria, type Criterion } from './criteria'
import { Breakdown, Legend, PreferencePrompt, SortSelect, StackBar, Switch } from './shared'

type View = 'line' | 'stack'
type PersonalSort = 'priority' | 'count' | 'span'
type ExploreSort = 'category' | 'count' | 'span'
type Source = 'personal' | 'discovery' | 'explore'

interface Selection {
  source: Source
  id: AspectId
  bin: number
  sentiment: SentimentFilter
}

interface Props {
  appId: number
  model: AnalysisModel
  preferences: Preferences | null
  onOpenPreferences: () => void
}

const HELD_NOTE = '일부 구간의 평가 건수가 적어 특징 판정을 보류했어요.'
const NONE_NOTE = '현재 기준을 충족하는 뚜렷한 평가 특징은 없어요.'

function verdictNote(verdict: AspectVerdict): string {
  if (verdict.status === 'held') return `판정 보류 · ${HELD_NOTE}`
  if (verdict.status === 'none') return `패턴 없음 · ${NONE_NOTE}`
  if (verdict.status === 'no_evaluation') return '평가 없음 · 이 속성을 평가한 리뷰가 없어요.'
  if (verdict.status === 'unresolved') return '확인 불가 · 평가 정보를 확인하지 못했어요.'
  return ''
}

/** 플레이타임별 비교: 구간(서로 다른 작성자 집단) 사이의 평가 차이와 임시 기준의 평가 패턴을 본다 */
export function PlaytimeAnalysis({ appId, model, preferences, onOpenPreferences }: Props) {
  const [view, setView] = useState<View>('line')
  const [sort, setSort] = useState<PersonalSort>('priority')
  const [exploreSort, setExploreSort] = useState<ExploreSort>('category')
  const [exploreOpen, setExploreOpen] = useState(false)
  const [exploreId, setExploreId] = useState<AspectId | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [highlight, setHighlight] = useState(true)

  const criteria = toCriteria(preferences)
  const personalIds = new Set(criteria.map((criterion) => criterion.id))
  const otherIds = ALL_ASPECT_IDS.filter((id) => !personalIds.has(id))
  const patterns = findPatterns(model, otherIds)
  const judgeableOthers = otherIds.filter((id) => model.aspects[id] && judgeable(model.aspects[id]) === 'ok').length

  // 상세를 연 요소. 닫을 때 초점을 여기로 돌린다
  const openerRef = useRef<Element | null>(null)
  const close = () => {
    setSelection(null)
    const opener = openerRef.current
    requestAnimationFrame(() => {
      if (opener instanceof HTMLElement || opener instanceof SVGElement) {
        if (opener.isConnected) opener.focus()
      }
    })
  }
  // 내 기준 카드는 넓은 화면에서 두 칸이다. 상세는 고른 카드가 있는 줄의 마지막 카드 뒤에 넣어 읽기 순서와 보이는 순서를 맞춘다
  const oneColumn = useMediaQuery('(max-width: 900px)')
  const select = (source: Source, id: AspectId, bin: number, sentiment: SentimentFilter) => {
    if (!(selection && selection.source === source && selection.id === id)) openerRef.current = document.activeElement
    const counts = model.aspects[id]?.bins[bin]
    // 0건인 감성은 고를 수 없다. 그 구간의 전체 리뷰를 보여 준다
    const safe = sentiment !== 'all' && counts && counts[sentiment] === 0 ? 'all' : sentiment
    setSelection({ source, id, bin, sentiment: safe })
  }
  const panel = (source: Source, id: AspectId, pattern: Pattern | null) =>
    selection && selection.source === source && selection.id === id && model.aspects[id] ? (
      <DetailPanel
        key={`${source}:${id}`}
        appId={appId}
        id={id}
        series={model.aspects[id]}
        bins={model.bins}
        bin={selection.bin}
        sentiment={selection.sentiment}
        pattern={pattern}
        onBin={(bin) => select(source, id, bin, selection.sentiment)}
        onSentiment={(sentiment) => select(source, id, selection.bin, sentiment)}
        onClose={close}
        highlight={highlight}
        onHighlightChange={setHighlight}
      />
    ) : null

  const spanOf = (criterion: Criterion) => rateSpan(model.aspects[criterion.id], criterion.liked ? 'positive' : 'negative') ?? -1
  const countOf = (id: AspectId) => (model.aspects[id] ? totalEvaluated(model.aspects[id]) : -1)
  const ordered =
    sort === 'priority' ? criteria : [...criteria].sort((a, b) => (sort === 'count' ? countOf(b.id) - countOf(a.id) : spanOf(b) - spanOf(a)))

  return (
    <>
      <section className="an-box" aria-label="플레이타임 분석 구간">
        <div className="an-box-head">
          <h2>
            <Icon name="clock" /> 플레이타임 분석 구간
          </h2>
          <small>게임별 상대 구간</small>
        </div>
        <div className="an-bins">
          {model.bins.map((bin) => (
            <div key={bin.id} className="an-bin">
              <small>{bin.name}</small>
              <strong>{bin.range}</strong>
              <small>리뷰 {bin.reviewCount.toLocaleString('ko-KR')}건</small>
            </div>
          ))}
        </div>
        <p className="hint">리뷰 작성 당시 플레이타임 기준 · 구간의 경계는 서버가 게임마다 정한 값이에요.</p>
      </section>

      <p className="notice an-caveat">
        <Icon name="info" />
        <span>
          구간 비교는 <strong>서로 다른 이용자 집단</strong>의 평가 차이예요. 같은 이용자의 평가가 변했다는 뜻이 아니에요. 평가 패턴은{' '}
          <strong>임시 기준(팀 협의 전)</strong>으로 판정해요.
        </span>
      </p>

      <section className="section">
        <h2>내 기준으로 비교하기</h2>
        <p className="sub">
          선호 속성의 긍정률, 비선호 속성의 부정률을 비교해 보세요. 그래프 또는 아래 구간을 선택하면 리뷰를 확인할 수 있어요. 조건을 충족한 평가 특징은 해당 카드에 표시해요.
        </p>
        {criteria.length === 0 ? (
          <PreferencePrompt onOpen={onOpenPreferences} text="선호도를 설정하면 내가 고른 선호·비선호 속성의 구간별 평가를 먼저 비교해 볼 수 있어요. 설정하지 않아도 아래 추가 평가 특징과 전체 속성 탐색에서 15개 속성을 모두 확인할 수 있어요." />
        ) : (
          <>
            <div className="an-tools">
              <div className="an-tools-row">
                <Switch
                  label="내 기준 그래프 유형"
                  options={[
                    ['line', '꺾은선'],
                    ['stack', '누적 막대'],
                  ]}
                  value={view}
                  onChange={setView}
                />
                <SortSelect
                  label="내 기준 정렬"
                  options={[
                    ['priority', '내 우선순위 순'],
                    ['count', '평가 건수 많은 순'],
                    ['span', '구간별 평가 차이가 큰 순'],
                  ]}
                  value={sort}
                  onChange={setSort}
                />
              </div>
              <p className="an-tools-note">
                {view === 'line' ? '관심 감성의 구간별 차이와 패턴을 확인해요.' : '각 구간의 긍정·보통·부정 전체 구성을 비교해요.'}
                {sort === 'span' && ' · 관심 감성의 구간별 최대–최소 차이 기준(판정 보류 속성은 뒤에 둬요)'}
              </p>
            </div>
            <div className="an-cards">
              {ordered.map((criterion, index) => {
                const tone: PatternTone = criterion.liked ? 'positive' : 'negative'
                const verdict = judgeAspect(model, criterion.id, tone)
                // 이 카드가 줄의 마지막이면 그 줄에서 고른 카드의 상세를 뒤에 붙인다
                const rowStart = oneColumn ? index : index - (index % 2)
                const rowEnd = oneColumn ? index : Math.min(rowStart + 1, ordered.length - 1)
                const picked = index === rowEnd ? ordered.slice(rowStart, rowEnd + 1).find((item) => selection?.source === 'personal' && selection.id === item.id) : undefined
                const pickedVerdict = picked ? judgeAspect(model, picked.id, picked.liked ? 'positive' : 'negative') : null
                return (
                  <Fragment key={criterion.id}>
                    <PersonalCard
                      criterion={criterion}
                      series={model.aspects[criterion.id]}
                      bins={model.bins}
                      view={view}
                      verdict={verdict}
                      selection={selection?.source === 'personal' && selection.id === criterion.id ? selection : null}
                      onSelect={(bin, sentiment) => select('personal', criterion.id, bin, sentiment)}
                    />
                    {picked && panel('personal', picked.id, pickedVerdict?.status === 'pattern' ? pickedVerdict.pattern : null)}
                  </Fragment>
                )
              })}
            </div>
          </>
        )}
      </section>

      <section className="section">
        <h2>이 게임의 추가 평가 특징</h2>
        <p className="sub">
          {criteria.length > 0 ? '내가 선택하지 않은 속성에서' : '15개 속성에서'} 조건을 충족한 평가 차이와 공통점을 유형별로 하나씩 보여 줘요. · 임시 기준(팀 협의 전)
        </p>
        {patterns.length === 0 ? (
          <div className="an-box an-empty">
            {judgeableOthers === 0 ? (
              <>
                <strong>판정 보류 · 평가 특징을 판정할 수 있는 속성이 없어요.</strong>
                <p>대상 속성 모두 일부 구간의 평가가 {PATTERN_RULE.minEvaluatedPerBin}건 미만이거나 평가가 없어요. 전체 속성 탐색에서 구간별 건수를 확인할 수 있어요.</p>
              </>
            ) : (
              <>
                <strong>뚜렷한 추가 평가 특징이 발견되지 않았어요.</strong>
                <p>대상 속성 중 현재 기준을 충족하는 평가 패턴이 없어요. 전체 속성 탐색에서 세부 평가를 확인할 수 있어요.</p>
              </>
            )}
          </div>
        ) : (
          <div className="an-patterns">
            {patterns.map((pattern) => {
              const open = selection?.source === 'discovery' && selection.id === pattern.id
              const series = model.aspects[pattern.id] as AspectSeries
              return (
                <div key={pattern.id} className={`an-pattern${open ? ' open' : ''}`}>
                  <button
                    type="button"
                    className="an-pattern-head"
                    aria-expanded={open}
                    onClick={() => (open ? setSelection(null) : select('discovery', pattern.id, pattern.bin, pattern.tone))}
                  >
                    <span className="an-pattern-text">
                      <span className={`an-pattern-label ${pattern.tone}`}>{pattern.label}</span>
                      <strong>
                        <Icon name={ASPECTS[pattern.id].icon} /> {ASPECTS[pattern.id].name} · {SENTIMENT_LABEL[pattern.tone]}률
                      </strong>
                      <span className="an-pattern-desc">{pattern.description}</span>
                    </span>
                    <LineChart name={ASPECTS[pattern.id].name} series={series} bins={model.bins} tone={pattern.tone} mini />
                    <Icon name={open ? 'down' : 'right'} className="chev" />
                  </button>
                  {panel('discovery', pattern.id, pattern)}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="section">
        <button type="button" className="an-all-toggle" aria-expanded={exploreOpen} onClick={() => setExploreOpen((value) => !value)}>
          <Icon name="layers" />
          <span>
            <strong>전체 속성 탐색</strong>
            <small>15개 평가 속성의 구간별 감성 분포를 직접 확인해 보세요.</small>
          </span>
          <Icon name="down" className="chev" />
        </button>
        {exploreOpen && (
          <Explore
            model={model}
            sort={exploreSort}
            onSort={setExploreSort}
            activeId={exploreId}
            onActive={(id) => {
              setExploreId(id)
              setSelection((current) => (current?.source === 'explore' ? null : current))
            }}
            selection={selection?.source === 'explore' ? selection : null}
            onSelect={(id, bin, sentiment) => select('explore', id, bin, sentiment)}
            panel={exploreId ? panel('explore', exploreId, null) : null}
          />
        )}
      </section>

      <details className="an-rules">
        <summary>분석 및 평가 패턴 선정 기준</summary>
        <p>각 구간의 감성 비율 = 해당 감성 건수 / 해당 속성 평가 건수(긍정+보통+부정). 평가가 없는 구간은 0%와 구분해 '평가 없음'으로 표시합니다.</p>
        <p>
          <strong>임시 기준(팀 협의 전, 프로토타입 값):</strong> 네 구간 모두 평가 {PATTERN_RULE.minEvaluatedPerBin}건 이상일 때만 패턴을 판정합니다. ① 모든 구간 긍정률{' '}
          {PATTERN_RULE.allPositiveMin}% 이상이고 구간 간 차이 {PATTERN_RULE.steadyMaxSpan}%p 이하 ② 모든 구간 부정률 {PATTERN_RULE.allNegativeMin}% 이상이고 차이{' '}
          {PATTERN_RULE.steadyMaxSpan}%p 이하 ③ 인접 구간 차이 {PATTERN_RULE.adjacentMinGap}%p 이상 ④ 양 끝 구간보다 중간 두 구간의 긍정률이 {PATTERN_RULE.middleDipMin}%p 이상 낮음 ⑤
          최대–최소 {PATTERN_RULE.trendMinSpan}%p 이상이면서 이웃 구간마다 {PATTERN_RULE.trendMinStep}%p 이상 같은 방향으로 차이. 실제 임계값은 팀 협의 후 결정합니다.
        </p>
        <p>
          규칙은 위 순서대로 적용하며, 한 속성은 먼저 해당한 특징 하나에만 표시합니다. 비교는 반올림하지 않은 비율로 합니다. 내 기준 카드는 표시 중인 감성(선호는 긍정률, 비선호는 부정률)만
          판정하고, 추가 평가 특징은 선택하지 않은 속성에서 유형별 대표 속성 하나씩을 고릅니다.
        </p>
        <p>
          서로 다른 이용자 집단의 평가 차이를 의미하며 동일 이용자의 평가 변화나 인과관계를 뜻하지 않습니다. 오래 플레이한 집단에는 게임에 만족해 계속한 이용자가 많아, 플레이타임이 길수록
          긍정률이 높게 보일 수 있습니다.
        </p>
      </details>
    </>
  )
}

interface CardProps {
  criterion: Criterion
  series: AspectSeries | null
  bins: BinInfo[]
  view: View
  verdict: AspectVerdict
  selection: Selection | null
  onSelect: (bin: number, sentiment: SentimentFilter) => void
}

function PersonalCard({ criterion, series, bins, view, verdict, selection, onSelect }: CardProps) {
  const info = ASPECTS[criterion.id]
  const tone: Sentiment = criterion.liked ? 'positive' : 'negative'
  const hasAny = series !== null && series.bins.some((counts) => counts.evaluated > 0)
  // 패턴이 없어도 상세를 열 수 있게, 평가가 있는 첫 구간을 연다
  const firstBin = series ? series.bins.findIndex((counts) => counts.evaluated > 0) : -1
  return (
      <article className={`an-box an-card${selection ? ' selected' : ''}`}>
        <h3>
          <Icon name={info.icon} /> {info.name}
        </h3>
        <p className={`an-card-caption ${tone}`}>
          {criterion.liked ? '선호' : '비선호'} {criterion.rank}순위 · {SENTIMENT_LABEL[tone]}률
        </p>
        {series === null || !hasAny ? (
          <p className="guide-none an-card-none">{verdictNote(verdict)}</p>
        ) : (
          <>
            {view === 'line' ? (
              <LineChart name={info.name} series={series} bins={bins} tone={tone} selectedBin={selection?.bin ?? null} onPick={(bin) => onSelect(bin, tone)} />
            ) : (
              <>
                <StackChart name={info.name} series={series} bins={bins} selected={selection} onPick={onSelect} />
                <Legend />
              </>
            )}
            <div className="an-binbuttons" role="group" aria-label={`${info.name} 구간 선택`}>
              {bins.map((bin) => {
                const count = series.bins[bin.index].evaluated
                return (
                  <button key={bin.id} type="button" disabled={count === 0} aria-pressed={selection?.bin === bin.index} onClick={() => onSelect(bin.index, tone)}>
                    {bin.name}
                    <small>{count === 0 ? '평가 없음' : `${count.toLocaleString('ko-KR')}건`}</small>
                  </button>
                )
              })}
            </div>
            {verdict.status === 'pattern' ? (
              <p className="an-verdict found">
                <span className={`an-pattern-label ${verdict.pattern.tone}`}>{verdict.pattern.label}</span>
                {verdict.pattern.description}
                <button type="button" className="btn-outline" onClick={() => onSelect(verdict.pattern.bin, tone)}>
                  {verdict.pattern.kind === 'adjacent_gap' ? '두 구간의 리뷰 및 상세 평가' : '상세 평가 및 리뷰 확인'}
                </button>
              </p>
            ) : (
              <p className="an-verdict">
                {verdictNote(verdict)}
                {firstBin >= 0 && (
                  <button type="button" className="btn-outline" onClick={() => onSelect(selection?.bin ?? firstBin, tone)}>
                    상세 평가 및 리뷰 확인
                  </button>
                )}
              </p>
            )}
          </>
        )}
      </article>
  )
}

interface PanelProps {
  appId: number
  id: AspectId
  series: AspectSeries
  bins: BinInfo[]
  bin: number
  sentiment: SentimentFilter
  pattern: Pattern | null
  onBin: (bin: number) => void
  onSentiment: (sentiment: SentimentFilter) => void
  onClose: () => void
  highlight: boolean
  onHighlightChange: (value: boolean) => void
}

/** 고른 속성·구간의 상세: 세 감성 선 그래프, (인접 구간 차이면) 두 구간 리뷰 비교, 분포와 근거 리뷰 */
function DetailPanel({ appId, id, series, bins, bin, sentiment, pattern, onBin, onSentiment, onClose, highlight, onHighlightChange }: PanelProps) {
  const info = ASPECTS[id]
  const current = bins[bin]
  const counts = series.bins[bin]
  return (
    <div className="an-box an-detail" role="region" aria-label={`${info.name} ${current.name} 상세`}>
      <p className="sr-only" role="status">
        {info.name} {current.name} 상세와 리뷰를 열었어요.
      </p>
      <div className="an-detail-head">
        <div>
          <h3>
            <Icon name={info.icon} /> {info.name} · {current.name}
          </h3>
          <p className="an-panel-sub">
            {current.range} · 속성 평가 {counts.evaluated.toLocaleString('ko-KR')}건
          </p>
        </div>
        <button type="button" className="btn-outline" onClick={onClose}>
          <Icon name="x" /> 닫기
        </button>
      </div>
      <div className="an-binbuttons" role="group" aria-label="구간 바꾸기">
        {bins.map((item) => {
          const count = series.bins[item.index].evaluated
          return (
            <button key={item.id} type="button" disabled={count === 0} aria-pressed={item.index === bin} onClick={() => onBin(item.index)}>
              {item.name}
              <small>{count === 0 ? '평가 없음' : `${count.toLocaleString('ko-KR')}건`}</small>
            </button>
          )
        })}
      </div>

      <h4>전체 감성 비율 비교</h4>
      <TripleChart name={info.name} series={series} bins={bins} bin={bin} />
      <div className="an-triple-legend">
        {SENTIMENTS.map((item) => (
          <span key={item}>
            <i className={`line ${item}`} aria-hidden="true" />
            {SENTIMENT_LABEL[item]} {counts.evaluated === 0 ? '평가 없음' : `${ratePercent(counts[item], counts.evaluated)}%`}
          </span>
        ))}
        <small>{current.name}의 수치 · 서로 다른 리뷰 작성자 집단 비교</small>
      </div>

      {pattern?.gapAt != null && <GapCompare appId={appId} id={id} series={series} bins={bins} pattern={pattern} highlight={highlight} />}

      <h4>{current.name} 감성 분포와 리뷰</h4>
      {counts.evaluated === 0 ? (
        <p className="guide-none">평가 없음 · 이 구간에는 이 속성을 평가한 리뷰가 없어요.</p>
      ) : (
        <>
          <StackBar counts={counts} onPick={onSentiment} pressed={sentiment === 'all' ? null : sentiment} name={`${info.name} ${current.name}`} />
          <Breakdown counts={counts} />
          <ReviewList
            key={`${id}:${current.id}`}
            appId={appId}
            aspectId={id}
            initialSentiment="all"
            binIds={[current.id]}
            showAll
            counts={sentimentRecord(counts)}
            sentiment={sentiment}
            onSentimentChange={onSentiment}
            highlight={highlight}
            onHighlightChange={onHighlightChange}
          />
        </>
      )}
    </div>
  )
}

/** 인접 구간 차이 패턴의 두 구간을 나란히: 비율·건수와 그 감성의 첫 리뷰(서버 기본 정렬: 유용함 순) */
function GapCompare({ appId, id, series, bins, pattern, highlight }: { appId: number; id: AspectId; series: AspectSeries; bins: BinInfo[]; pattern: Pattern; highlight: boolean }) {
  const at = pattern.gapAt as number
  return (
    <>
      <h4>차이가 큰 두 구간의 리뷰 비교</h4>
      <div className="an-compare">
        {[at, at + 1].map((index) => (
          <GapSide key={index} appId={appId} id={id} bin={bins[index]} counts={series.bins[index]} tone={pattern.tone} highlight={highlight} />
        ))}
      </div>
    </>
  )
}

function GapSide({ appId, id, bin, counts, tone, highlight }: { appId: number; id: AspectId; bin: BinInfo; counts: AspectSeries['bins'][number]; tone: PatternTone; highlight: boolean }) {
  const { state, retry } = useReviews(appId, { aspectId: id, sentiment: tone, binIds: [bin.id], page: 1, pageSize: 1 })
  const review = state.status === 'ready' ? state.data.items[0] : undefined
  return (
    <div className="an-compare-side">
      <p className="an-compare-head">
        <strong>{bin.name}</strong>
        <span className={`an-compare-rate ${tone}`}>
          {SENTIMENT_LABEL[tone]}률 {ratePercent(counts[tone], counts.evaluated)}%
        </span>
        <small>
          {counts[tone].toLocaleString('ko-KR')}건 / {counts.evaluated.toLocaleString('ko-KR')}건 · {bin.range}
        </small>
      </p>
      {state.status === 'loading' && (
        <p className="list-note" role="status">
          리뷰를 불러오는 중이에요.
        </p>
      )}
      {state.status === 'error' && (
        <div className="list-note" role="status">
          <p>리뷰를 불러오지 못했어요. {state.message}</p>
          {state.retryable && (
            <button type="button" className="btn-outline" onClick={retry}>
              다시 시도
            </button>
          )}
        </div>
      )}
      {state.status === 'ready' &&
        (review ? (
          <ReviewCard
            text={review.text}
            evidence={highlight ? review.evidence : []}
            sentiment={review.sentiment}
            playtimeMinutes={review.playtime_at_review_minutes}
            helpfulVotes={review.helpful_votes}
            steamRecommended={review.steam_recommended}
            createdAt={review.created_at}
          />
        ) : (
          <p className="list-note">이 구간에는 {SENTIMENT_LABEL[tone]} 리뷰가 없어요.</p>
        ))}
    </div>
  )
}

interface ExploreProps {
  model: AnalysisModel
  sort: ExploreSort
  onSort: (sort: ExploreSort) => void
  activeId: AspectId | null
  onActive: (id: AspectId) => void
  selection: Selection | null
  onSelect: (id: AspectId, bin: number, sentiment: SentimentFilter) => void
  panel: React.ReactNode
}

function Explore({ model, sort, onSort, activeId, onActive, selection, onSelect, panel }: ExploreProps) {
  const span = (id: AspectId) => Math.max(rateSpan(model.aspects[id], 'positive') ?? -1, rateSpan(model.aspects[id], 'negative') ?? -1)
  const count = (id: AspectId) => (model.aspects[id] ? totalEvaluated(model.aspects[id]) : -1)
  const state = (id: AspectId): string | null => {
    const series = model.aspects[id]
    if (!series) return '확인 불가'
    const result = judgeable(series)
    return result === 'no_evaluation' ? '평가 없음' : result === 'held' ? '판정 보류' : null
  }
  const button = (id: AspectId) => (
    <button key={id} type="button" className="an-aspect-btn" aria-pressed={activeId === id} onClick={() => onActive(id)}>
      <Icon name={ASPECTS[id].icon} />
      <span>{ASPECTS[id].name}</span>
      {state(id) && <small>{state(id)}</small>}
    </button>
  )
  const active = activeId ? model.aspects[activeId] : null
  return (
    <div className="an-box an-explore">
      <div className="an-tools">
        <div className="an-tools-row">
          <SortSelect
            label="전체 속성 정렬"
            options={[
              ['category', '범주별 보기'],
              ['count', '평가 건수 많은 순'],
              ['span', '구간별 평가 차이가 큰 순'],
            ]}
            value={sort}
            onChange={onSort}
          />
        </div>
        {sort === 'span' && <p className="an-tools-note">긍정률과 부정률 중 더 큰 구간별 최대–최소 차이 기준 · 판정 보류 속성은 뒤에 둬요.</p>}
      </div>
      {sort === 'category' ? (
        ASPECT_GROUPS.map((group) => (
          <div key={group.name} className="an-aspect-group">
            <h3>{group.name}</h3>
            <div className="an-aspect-buttons">{group.ids.map(button)}</div>
          </div>
        ))
      ) : (
        <div className="an-aspect-buttons">{[...ALL_ASPECT_IDS].sort((a, b) => (sort === 'count' ? count(b) - count(a) : span(b) - span(a))).map(button)}</div>
      )}

      {activeId === null && <p className="list-note">속성을 선택하면 구간별 감성 분포를 볼 수 있어요.</p>}
      {activeId !== null && (
        <div className="an-explore-body" role="region" aria-label={`${ASPECTS[activeId].name} 구간별 감성 분포`}>
          <div className="guide-heading">
            <h3>
              <Icon name={ASPECTS[activeId].icon} /> {ASPECTS[activeId].name} · 구간별 감성 분포
            </h3>
            <Legend />
          </div>
          {!active ? (
            <p className="guide-none">확인 불가 · 평가 정보를 확인하지 못했어요.</p>
          ) : (
            <>
              {state(activeId) && (
                <p className="an-verdict">
                  {state(activeId) === '평가 없음' ? '평가 없음 · 이 속성을 평가한 리뷰가 없어요.' : `판정 보류 · ${HELD_NOTE} 구간별 수치는 그대로 볼 수 있어요.`}
                </p>
              )}
              {model.bins.map((bin) => {
                const counts = active.bins[bin.index]
                const picked = selection && selection.id === activeId && selection.bin === bin.index ? selection : null
                return (
                  <div key={bin.id} className="an-bin-row">
                    <button type="button" className="an-bin-name" disabled={counts.evaluated === 0} aria-pressed={picked !== null} onClick={() => onSelect(activeId, bin.index, 'all')}>
                      <strong>{bin.name}</strong>
                      <small>{bin.range}</small>
                    </button>
                    {counts.evaluated === 0 ? (
                      <p className="guide-none">평가 없음</p>
                    ) : (
                      <div className="an-bar-row">
                        <StackBar
                          counts={counts}
                          name={`${ASPECTS[activeId].name} ${bin.name}`}
                          onPick={(sentiment) => onSelect(activeId, bin.index, sentiment)}
                          pressed={picked && picked.sentiment !== 'all' ? picked.sentiment : null}
                        />
                        <p className="guide-count">
                          {counts.evaluated.toLocaleString('ko-KR')}건<small>평가</small>
                        </p>
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
          {panel}
        </div>
      )}
    </div>
  )
}
