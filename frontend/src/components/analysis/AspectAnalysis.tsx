import { useRef, useState } from 'react'
import { ASPECT_GROUPS, ASPECTS, type AspectId } from '../../constants/aspects'
import { ALL_ASPECT_IDS, exactRate, sentimentRecord, sumBins, type AnalysisModel, type Counts } from '../../lib/analysisBins'
import type { Preferences } from '../../lib/preferences'
import { Icon } from '../Icon'
import { ReviewList, type SentimentFilter } from '../reviews/ReviewList'
import { toCriteria, type Criterion } from './criteria'
import { Breakdown, IndividualBars, Legend, PreferencePrompt, SortSelect, StackBar, Switch } from './shared'

type View = 'stack' | 'count' | 'bar'
type Sort = 'priority' | 'category' | 'count' | 'positive' | 'negative' | 'neutral'
type Area = 'personal' | 'remaining'

const VIEWS: [View, string][] = [
  ['stack', '감성 비율'],
  ['count', '평가 건수'],
  ['bar', '개별 막대'],
]
const VIEW_NOTE: Record<View, string> = {
  stack: '긍정·보통·부정의 구성 비율을 비교해요.',
  count: '막대 길이로 실제 평가 건수와 감성별 규모를 비교해요.',
  bar: '각 감성의 비율을 독립적인 막대로 비교해요.',
}
const COMMON_SORTS: [Sort, string][] = [
  ['count', '평가 건수 많은 순'],
  ['positive', '긍정률 높은 순'],
  ['negative', '부정률 높은 순'],
  ['neutral', '보통 비율 높은 순'],
]

interface Props {
  appId: number
  model: AnalysisModel
  preferences: Preferences | null
  onOpenPreferences: () => void
}

interface Selection {
  id: AspectId
  sentiment: SentimentFilter
}

/** 속성별 평가: 고른 플레이타임 구간의 건수를 합쳐 15개 속성의 감성 분포와 근거 리뷰를 본다 */
export function AspectAnalysis({ appId, model, preferences, onOpenPreferences }: Props) {
  const [selectedBins, setSelectedBins] = useState<boolean[]>(() => model.bins.map(() => true))
  const [selection, setSelection] = useState<Selection | null>(null)
  const [settings, setSettings] = useState<Record<Area, { view: View; sort: Sort }>>({
    personal: { view: 'stack', sort: 'priority' },
    remaining: { view: 'stack', sort: 'category' },
  })
  const [highlight, setHighlight] = useState(true)

  const criteria = toCriteria(preferences)
  const personalIds = criteria.map((criterion) => criterion.id)
  const remainingIds = ALL_ASPECT_IDS.filter((id) => !personalIds.includes(id))
  const anyBin = selectedBins.some(Boolean)
  const allBins = selectedBins.every(Boolean)
  const sums = {} as Record<AspectId, Counts | null>
  for (const id of ALL_ASPECT_IDS) {
    const series = model.aspects[id]
    sums[id] = series ? sumBins(series, selectedBins) : null
  }
  // 평가 건수 보기는 15개 속성이 같은 축을 쓴다
  const commonMax = Math.max(0, ...ALL_ASPECT_IDS.map((id) => sums[id]?.evaluated ?? 0))
  const binIds = model.bins.filter((bin) => selectedBins[bin.index]).map((bin) => bin.id)
  const rangeLabel = !anyBin ? '선택한 구간 없음' : allBins ? '전체 구간' : model.bins.filter((bin) => selectedBins[bin.index]).map((bin) => bin.name).join(' · ')

  const toggleBin = (index: number) => {
    const next = selectedBins.map((value, position) => (position === index ? !value : value))
    setSelectedBins(next)
    // 범위가 바뀌면 열어 둔 리뷰의 감성 건수도 바뀐다. 고른 감성이 0건이 될 수 있어 전체로 돌린다.
    // 구간을 모두 해제하면 열어 둔 속성도 닫는다(다시 고를 때 저절로 열리지 않게)
    setSelection((current) => (current && next.some(Boolean) ? { id: current.id, sentiment: 'all' } : null))
  }
  const sorted = (ids: AspectId[], sort: Sort): AspectId[] => {
    if (sort === 'priority' || sort === 'category') return ids
    const value = (id: AspectId): number => {
      const counts = sums[id]
      if (!counts) return -2
      if (sort === 'count') return counts.evaluated
      return exactRate(counts, sort) ?? -1
    }
    // 값이 같으면 원래 순서를 유지한다
    return [...ids].sort((a, b) => value(b) - value(a))
  }
  const setArea = (area: Area, patch: Partial<{ view: View; sort: Sort }>) => setSettings((current) => ({ ...current, [area]: { ...current[area], ...patch } }))

  const renderItem = (id: AspectId, area: Area, criterion?: Criterion) => (
    <AspectItem
      key={id}
      appId={appId}
      id={id}
      counts={sums[id]}
      view={settings[area].view}
      commonMax={commonMax}
      criterion={criterion}
      anyBin={anyBin}
      rangeLabel={rangeLabel}
      binIds={binIds}
      binName={binIds.length > 1 ? (binId) => model.bins.find((bin) => bin.id === binId)?.name : undefined}
      selection={selection?.id === id ? selection : null}
      onToggle={() => setSelection((current) => (current?.id === id ? null : { id, sentiment: 'all' }))}
      onPick={(sentiment) => setSelection({ id, sentiment })}
      highlight={highlight}
      onHighlightChange={setHighlight}
    />
  )
  const tools = (area: Area, sorts: [Sort, string][], label: string) => (
    <div className="an-tools">
      <div className="an-tools-row">
        <Switch label={`${label} 그래프 유형`} options={VIEWS} value={settings[area].view} onChange={(view) => setArea(area, { view })} />
        <SortSelect label={`${label} 정렬`} options={sorts} value={settings[area].sort} onChange={(sort) => setArea(area, { sort })} />
      </div>
      <p className="an-tools-note">
        {VIEW_NOTE[settings[area].view]}
        {settings[area].view === 'count' && commonMax > 0 && ` · 공통 건수 축 0–${commonMax.toLocaleString('ko-KR')}건`}
      </p>
    </div>
  )
  const remainingSort = settings.remaining.sort
  const remainingTitle = criteria.length > 0 ? '나머지 공통 속성' : '전체 속성'

  return (
    <>
      <section className="an-box an-bin-picker" aria-label="플레이타임 구간 선택">
        <div className="an-box-head">
          <h2>
            <Icon name="clock" /> 플레이타임 구간 선택
          </h2>
          <button type="button" className="btn-outline" disabled={allBins} onClick={() => { setSelectedBins(model.bins.map(() => true)); setSelection((current) => (current ? { id: current.id, sentiment: 'all' } : null)) }}>
            전체 선택
          </button>
        </div>
        <div className="an-bins" role="group" aria-label="플레이타임 구간">
          {model.bins.map((bin) => (
            <button key={bin.id} type="button" className="an-bin" aria-pressed={selectedBins[bin.index]} onClick={() => toggleBin(bin.index)}>
              <small>
                <span className="an-check" aria-hidden="true">
                  {selectedBins[bin.index] ? '✓' : '○'}
                </span>{' '}
                {bin.name}
              </small>
              <strong>{bin.range}</strong>
              <small>리뷰 {bin.reviewCount.toLocaleString('ko-KR')}건</small>
            </button>
          ))}
        </div>
        <p className="hint">
          복수 선택 가능 · 선택한 구간의 평가 건수를 합산해 감성 비율을 계산합니다. 구간은 리뷰 작성 당시 플레이타임 기준이며 게임마다 달라요.
        </p>
        <p className="sr-only" role="status">
          {anyBin ? `${rangeLabel} 기준으로 보고 있어요.` : '선택한 구간이 없어요.'}
        </p>
      </section>

      {!anyBin && <p className="notice sub-state">플레이타임 구간을 하나 이상 선택하면 속성별 평가를 볼 수 있어요.</p>}

      <section className="section">
        <div className="guide-heading">
          <div>
            <h2>내가 선택한 속성의 평가</h2>
            <p className="sub">선호·비선호 속성을 우선 확인하고, 막대 또는 속성을 클릭해 근거 리뷰를 살펴보세요.</p>
          </div>
          {criteria.length > 0 && <Legend />}
        </div>
        {criteria.length === 0 ? (
          <PreferencePrompt onOpen={onOpenPreferences} text="선호도를 설정하면 내가 고른 선호·비선호 속성을 맨 위에서 먼저 볼 수 있어요. 설정하지 않아도 아래에서 15개 속성을 모두 확인할 수 있어요." />
        ) : (
          <>
            {tools('personal', [['priority', '내 우선순위 순'], ...COMMON_SORTS], '선택한 속성')}
            <div className="an-list">
              {sorted(personalIds, settings.personal.sort).map((id) => renderItem(id, 'personal', criteria.find((criterion) => criterion.id === id)))}
            </div>
          </>
        )}
      </section>

      <section className="section">
        <div className="guide-heading">
          <div>
            <h2>{remainingTitle}</h2>
            <p className="sub">동일한 플레이타임 범위에서 비교합니다.</p>
          </div>
          <Legend />
        </div>
        {tools('remaining', [['category', '범주별 보기'], ...COMMON_SORTS], remainingTitle)}
        {/* 범주별 보기도 같은 목록 안에 범주 제목만 끼워 넣는다. 목록을 따로 만들면 정렬을 바꿀 때 열어 둔 리뷰가 다시 만들어져 1페이지로 돌아간다 */}
        <div className={`an-list${remainingSort === 'category' ? ' grouped' : ''}`}>
          {remainingSort === 'category'
            ? ASPECT_GROUPS.flatMap((group) => {
                const ids = group.ids.filter((id) => remainingIds.includes(id))
                if (ids.length === 0) return []
                return [<h3 key={`group:${group.name}`}>{group.name}</h3>, ...ids.map((id) => renderItem(id, 'remaining'))]
              })
            : sorted(remainingIds, remainingSort).map((id) => renderItem(id, 'remaining'))}
        </div>
      </section>

      <details className="an-rules">
        <summary>감성분석 집계 기준</summary>
        <p>긍정·보통·부정 건수의 합을 분모로 사용하며, 그 속성을 평가하지 않은 리뷰는 제외합니다. 선택한 구간을 합친 뒤 감성별 건수로 비율을 다시 계산합니다.</p>
        <p>플레이타임 구간의 경계는 서버가 게임마다 정한 값을 그대로 보여 줍니다. 평가가 없는 속성은 0%가 아니라 '평가 없음'으로 표시합니다.</p>
      </details>
    </>
  )
}

interface ItemProps {
  appId: number
  id: AspectId
  /** 응답에서 확인하지 못했으면 null */
  counts: Counts | null
  view: View
  commonMax: number
  criterion?: Criterion
  anyBin: boolean
  rangeLabel: string
  binIds: Parameters<typeof ReviewList>[0]['binIds']
  binName?: Parameters<typeof ReviewList>[0]['binName']
  selection: Selection | null
  onToggle: () => void
  onPick: (sentiment: SentimentFilter) => void
  highlight: boolean
  onHighlightChange: (value: boolean) => void
}

function AspectItem({ appId, id, counts, view, commonMax, criterion, anyBin, rangeLabel, binIds, binName, selection, onToggle, onPick, highlight, onHighlightChange }: ItemProps) {
  const info = ASPECTS[id]
  const toggleRef = useRef<HTMLButtonElement>(null)
  const badge = criterion && <span className={`an-rank ${criterion.liked ? 'liked' : 'avoided'}`}>{criterion.liked ? '선호' : '비선호'} {criterion.rank}순위</span>

  if (counts === null || counts.evaluated === 0) {
    return (
      <article className="an-item">
        <div className="an-row">
          <div className="an-name">
            <Icon name={info.icon} />
            <span>{info.name}</span>
            {badge}
          </div>
          <p className="guide-none">
            {counts === null ? '확인 불가 · 평가 정보를 확인하지 못했어요' : anyBin ? '평가 없음 · 선택 구간의 평가가 없습니다.' : '구간을 선택해 주세요'}
          </p>
        </div>
      </article>
    )
  }

  const open = selection !== null
  const panelId = `an-panel-${id}`
  // 접으면 접기 단추가 사라진다. 초점을 속성 단추로 돌려 키보드 위치를 잃지 않게 한다
  const collapse = () => {
    onToggle()
    toggleRef.current?.focus()
  }
  const pressed = open && selection.sentiment !== 'all' ? selection.sentiment : null
  return (
    <article className={`an-item${open ? ' open' : ''}`}>
      <div className={`an-row${view === 'bar' ? ' tall' : ''}`}>
        <button type="button" ref={toggleRef} className="an-name an-toggle" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={onToggle}>
          <Icon name={info.icon} />
          <span>{info.name}</span>
          {badge}
          <Icon name="down" className="chev" />
        </button>
        {view === 'bar' ? (
          <IndividualBars counts={counts} onPick={onPick} pressed={pressed} />
        ) : (
          <div className="an-bar-row">
            <StackBar counts={counts} mode={view === 'count' ? 'count' : 'percent'} scaleMax={view === 'count' ? commonMax : undefined} onPick={onPick} pressed={pressed} name={info.name} />
            <p className="guide-count">
              {counts.evaluated.toLocaleString('ko-KR')}건<small>평가</small>
            </p>
          </div>
        )}
      </div>
      {open && (
        <div className="an-panel" id={panelId} role="region" aria-label={`${info.name} 관련 리뷰`}>
          <h3>
            <Icon name="message" /> {info.name} · 관련 리뷰
          </h3>
          <p className="an-panel-sub">
            {rangeLabel} 통합 · 속성 평가 {counts.evaluated.toLocaleString('ko-KR')}건
          </p>
          <Breakdown counts={counts} />
          <ReviewList
            key={`${id}:${binIds?.join(',')}`}
            appId={appId}
            aspectId={id}
            initialSentiment="all"
            binIds={binIds}
            showAll
            counts={sentimentRecord(counts)}
            sentiment={selection.sentiment}
            onSentimentChange={onPick}
            highlight={highlight}
            onHighlightChange={onHighlightChange}
            binName={binName}
          />
          <button type="button" className="guide-collapse" onClick={collapse}>
            접기
          </button>
        </div>
      )}
    </article>
  )
}
