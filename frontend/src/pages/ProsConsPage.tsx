import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AnalysisAspect } from '../api/types'
import { Icon } from '../components/Icon'
import { AreaMessage } from '../components/StatusMessage'
import { ASPECTS, isAspectId, type AspectId } from '../constants/aspects'
import { MIN_EVALUATED } from '../constants/thresholds'
import { usableCounts } from '../lib/fit'
import { formatCount } from '../lib/format'
import { usePreferences } from '../lib/preferences'
import { prosConsGroups, sideCount, type ProsConsEntry, type ProsConsKind, type ProsConsSort } from '../lib/prosCons'
import { ratePercent } from '../lib/rates'
import { analysisNotice } from './analysisNotice'
import { useGameContext } from './gameContext'

/**
 * 장단점 상세(5단계). /analysis의 건수로 FE가 요소를 세 묶음으로 나눈다(설계서 4-8절 (다), 화면 기준 v3 716~729행).
 * 추가 요청은 없다. 묶는 계산은 lib/prosCons.ts에 있다.
 */
export function ProsConsPage() {
  const { game, analysis, retryAnalysis } = useGameContext()
  const preferences = usePreferences()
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
    const notice = analysisNotice(analysis.data.analysis_status)
    return <AreaMessage title={notice.title} detail={notice.detail} />
  }
  return <ProsConsView appId={game.app_id} aspects={aspects} mine={preferences ? [...preferences.positive, ...preferences.negative] : []} />
}

export function ProsConsView({ appId, aspects, mine }: { appId: number; aspects: AnalysisAspect[]; mine: AspectId[] }) {
  const [sort, setSort] = useState<Record<ProsConsKind, ProsConsSort>>({ pos: 'rate', neg: 'rate' })
  const [open, setOpen] = useState<Record<ProsConsKind, boolean>>({ pos: false, neg: false })
  // 화면이 모르는 요소 id, 두 번째로 온 같은 요소, 건수를 쓸 수 없는 요소는 빼고 콘솔에 남긴다(2단계 보완 H와 같은 방식). 값을 고쳐 쓰지 않는다
  const known = aspects.filter((aspect) => isAspectId(aspect.aspect_id))
  const firsts = known.filter((aspect, i) => known.findIndex((other) => other.aspect_id === aspect.aspect_id) === i)
  const entries: ProsConsEntry<AspectId>[] = firsts.flatMap((aspect) => {
    const counts = usableCounts(aspect.overall)
    return counts ? [{ id: aspect.aspect_id, counts }] : []
  })
  const unknown = aspects
    .filter((aspect) => !isAspectId(aspect.aspect_id))
    .map((aspect) => String(aspect.aspect_id))
    .join(', ')
  const repeated = [...new Set(known.filter((aspect) => !firsts.includes(aspect)).map((aspect) => aspect.aspect_id))].join(', ')
  const invalid = firsts.filter((aspect) => usableCounts(aspect.overall) === null)
  const invalidIds = invalid.map((aspect) => aspect.aspect_id).join(', ')

  useEffect(() => {
    if (unknown) console.warn(`[장단점 상세 표시 제외] 모르는 요소 id ${unknown}`)
    if (repeated) console.warn(`[장단점 상세 표시 제외] 응답에 두 번 온 요소(첫 번째만 씀): ${repeated}`)
    if (invalidIds) console.warn(`[장단점 상세 표시 제외] 건수를 쓸 수 없는 요소: ${invalidIds}`)
  }, [unknown, repeated, invalidIds])

  return (
    <section className="prosconspage" id="proscons">
      <div className="pcgrid">
        {(['pos', 'neg'] as const).map((kind) => (
          <ProsConsColumn
            key={kind}
            appId={appId}
            kind={kind}
            entries={entries}
            mine={mine}
            sort={sort[kind]}
            onSort={(value) => setSort((before) => ({ ...before, [kind]: value }))}
            open={open[kind]}
            onToggle={(value) => setOpen((before) => (before[kind] === value ? before : { ...before, [kind]: value }))}
          />
        ))}
      </div>
      <p className="muted pcnote">위쪽 목록은 그쪽 평가가 {MIN_EVALUATED}건 이상이고 반대쪽보다 많은 요소예요. 요소를 누르면 요소별 평가로 이동해요. ★는 내가 고른 요소예요.</p>
      {invalid.length > 0 && <p className="muted pcnote">평가 정보를 표시할 수 없는 요소 {invalid.length}개는 목록에서 뺐어요.</p>}
    </section>
  )
}

function ProsConsColumn({
  appId,
  kind,
  entries,
  mine,
  sort,
  onSort,
  open,
  onToggle,
}: {
  appId: number
  kind: ProsConsKind
  entries: ProsConsEntry<AspectId>[]
  mine: AspectId[]
  sort: ProsConsSort
  onSort: (sort: ProsConsSort) => void
  open: boolean
  onToggle: (open: boolean) => void
}) {
  const groups = prosConsGroups(entries, kind, sort)
  const word = kind === 'pos' ? '긍정' : '부정'
  const item = (entry: ProsConsEntry<AspectId>, rank: number | null) => <ProsConsItem key={entry.id} appId={appId} kind={kind} entry={entry} rank={rank} starred={mine.includes(entry.id)} />
  return (
    <div className="pclist">
      <div className="pchead">
        <p className="pctitle">{kind === 'pos' ? '좋게 평가받는 요소' : '많이 지적받는 요소'}</p>
        <div className="pcsort" role="group" aria-label={`${word} 목록 정렬`}>
          <button type="button" aria-pressed={sort === 'rate'} onClick={() => onSort('rate')}>
            비율 순
          </button>
          <button type="button" aria-pressed={sort === 'count'} onClick={() => onSort('count')}>
            건수 순
          </button>
        </div>
      </div>
      {groups.rep.length === 0 && <p className="muted pcempty">여기에 해당하는 요소가 없어요.</p>}
      {groups.rep.map((entry, i) => item(entry, i + 1))}
      {groups.more.length > 0 && (
        <>
          <p className="pctitle pcsub">{kind === 'pos' ? '부정이 더 많지만 좋게 본 사람도 있어요' : '긍정이 더 많지만 아쉽다는 사람도 있어요'}</p>
          {groups.more.map((entry) => item(entry, null))}
        </>
      )}
      {groups.few.length > 0 && (
        <details className="pcfew" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
          <summary>{`${word} 평가가 적은 요소 ${groups.few.length}개 · 건수만`}</summary>
          {groups.few.map((entry) => item(entry, null))}
        </details>
      )}
    </div>
  )
}

function ProsConsItem({ appId, kind, entry, rank, starred }: { appId: number; kind: ProsConsKind; entry: ProsConsEntry<AspectId>; rank: number | null; starred: boolean }) {
  const aspect = ASPECTS[entry.id]
  const word = kind === 'pos' ? '긍정' : '부정'
  const count = sideCount(entry.counts, kind)
  const total = entry.counts.evaluated_count
  // 그쪽 건수가 10건 미만이면 비율과 막대 없이 건수만 적는다
  const percent = count >= MIN_EVALUATED ? ratePercent(count, total) : null
  return (
    <Link className={`pcit k${kind}`} to={`/games/${appId}/aspects?aspect=${entry.id}`} aria-label={`${aspect.name} ${word} ${formatCount(count)}, ${starred ? '내가 고른 요소, ' : ''}요소별 평가로 이동`}>
      <span className="pcrk">{rank ?? '·'}</span>
      <span className="pcnm">
        <b>
          <Icon name={aspect.icon} className="ic" />
          <span className="pcnmt">{aspect.name}</span>
          {starred && (
            <span className="pcstar" title="내가 고른 요소">
              ★
            </span>
          )}
        </b>
        {percent !== null && (
          <span className="pcbar">
            <i style={{ width: `${percent}%` }} />
          </span>
        )}
      </span>
      {percent === null ? (
        <span className="pcv few">{formatCount(count)}</span>
      ) : (
        <span className="pcv">
          {`${percent}%`}
          <small>{`${word} ${count.toLocaleString('ko-KR')}/${formatCount(total)}`}</small>
        </span>
      )}
    </Link>
  )
}
