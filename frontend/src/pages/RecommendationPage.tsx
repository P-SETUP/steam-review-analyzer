import { useState } from 'react'
import { Icon } from '../components/Icon'
import { RecommendationCard } from '../components/RecommendationCard'
import { useShell } from '../components/shellContext'
import { StatusMessage } from '../components/StatusMessage'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { MIN_EVALUATED_PER_ASPECT, MIN_EVALUATED_TOTAL } from '../constants/evidencePolicy'
import { EVIDENCE_GROUP_ORDER, groupRecommendations, type EvidenceGroup } from '../lib/evidenceGroups'
import { usePreferences, type Preferences } from '../lib/preferences'
import type { RecommendationItem } from '../api/types'
import { useRecommendations } from './useRecommendations'

const INITIAL_LIMIT = 4
const MORE_STEP = 2

const GROUP_TEXT: Record<EvidenceGroup, { title: string; description: string }> = {
  sufficient: {
    title: '평가 근거 충족',
    description: `선택한 네 속성의 평가가 각각 ${MIN_EVALUATED_PER_ASPECT}건 이상이고, 네 속성 평가 건수 합계가 ${MIN_EVALUATED_TOTAL}건 이상인 게임이에요.`,
  },
  insufficient: {
    title: '평가 근거 부족',
    description: '점수는 나왔지만 평가 건수가 위 기준보다 적은 게임이에요. 점수가 높아도 아래에 보여 줘요.',
  },
  unscored: {
    title: '추천 점수 미산정',
    description: '선택한 속성 중 평가가 없는 항목이 있어 점수와 순위를 내지 않은 게임이에요.',
  },
}

export function RecommendationPage() {
  const preferences = usePreferences()
  const { openPreferences } = useShell()

  return (
    <>
      <section aria-label="게임 추천 및 검색" className="rec-intro">
        <h1>어떤 게임을 찾고 있나요?</h1>
        <p className="rec-lead">내가 중요하게 생각하는 요소를 바탕으로 새로운 게임을 찾아보세요.</p>
      </section>
      {preferences === null ? (
        <section className="status" role="status">
          <p>선호도 조사를 마치면 추천 게임을 볼 수 있어요.</p>
          <button type="button" className="retry" onClick={openPreferences}>
            선호도 조사 시작
          </button>
        </section>
      ) : (
        // 선호도가 바뀌면 검색어·더 보기를 처음으로 되돌린다
        <Results key={`${preferences.positive}|${preferences.negative}`} preferences={preferences} onEdit={openPreferences} />
      )}
    </>
  )
}

function Results({ preferences, onEdit }: { preferences: Preferences; onEdit: () => void }) {
  const { state, retry } = useRecommendations(preferences)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(INITIAL_LIMIT)
  const [view, setView] = useState<'list' | 'card'>('list')

  const criteria = [
    ...preferences.positive.map((id, index) => ({ id, positive: true, order: index + 1 })),
    ...preferences.negative.map((id, index) => ({ id, positive: false, order: index + 1 })),
  ]

  return (
    <>
      <label className="rec-search">
        <Icon name="search" />
        <input
          type="search"
          value={query}
          placeholder="게임 이름으로 검색"
          autoComplete="off"
          aria-label="게임 이름으로 검색"
          onChange={(event) => {
            setQuery(event.target.value)
            setLimit(INITIAL_LIMIT)
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="검색어 지우기"
            onClick={() => {
              setQuery('')
              setLimit(INITIAL_LIMIT)
            }}
          >
            <Icon name="x" />
          </button>
        )}
      </label>

      <section className="rec-criteria" aria-label="내 추천 기준">
        <div className="rec-criteria-head">
          <h2>내 추천 기준</h2>
          <button type="button" className="btn-outline" onClick={onEdit}>
            <Icon name="sliders" />
            선호도 수정
          </button>
        </div>
        <div className="rec-criteria-grid">
          {criteria.map(({ id, positive, order }) => (
            <div className={`rec-chip ${positive ? 'positive' : 'negative'}`} key={id}>
              <Icon name={ASPECTS[id].icon} />
              <span>
                <small>
                  {positive ? '선호' : '비선호'} {order}순위
                </small>
                <strong>{ASPECTS[id].name}</strong>
              </span>
            </div>
          ))}
        </div>
      </section>

      {state.status === 'loading' && <StatusMessage title="추천 게임을 불러오는 중이에요" />}
      {state.status === 'error' && (
        <StatusMessage title="추천 게임을 불러오지 못했어요" detail={state.message}>
          {state.retryable && (
            <button type="button" className="retry" onClick={retry}>
              다시 시도
            </button>
          )}
        </StatusMessage>
      )}
      {state.status === 'ready' && (
        <ResultList items={state.data.items} selected={[...preferences.positive, ...preferences.negative]} query={query} limit={limit} setLimit={setLimit} view={view} setView={setView} />
      )}

      <details className="rec-method">
        <summary>
          <Icon name="info" />
          추천 점수는 어떻게 계산하나요?
          <Icon name="down" />
        </summary>
        <div className="rec-method-body">
          <p>선호 속성의 긍정률은 높을수록, 구매를 망설이게 하는 속성의 부정률은 낮을수록 점수가 높아져요.</p>
          <p>
            <code>
              추천 점수 = 선호 1순위 긍정률 × 0.30 + 선호 2순위 긍정률 × 0.20 + (100 − 비선호 1순위 부정률) × 0.30 + (100 − 비선호 2순위 부정률) × 0.20
            </code>
          </p>
          <p>100점 만점 · 1순위 30%, 2순위 20%씩 적용. 가중치 및 미언급 속성·표본 부족 처리 방식은 팀 협의 전 임시 기준입니다.</p>
          <p>
            점수와 '점수 기준 순위'는 서버가 계산한 값 그대로예요. 목록을 평가 근거 충족·부족으로 나눠 보여 주는 기준(속성별{' '}
            {MIN_EVALUATED_PER_ASPECT}건, 합계 {MIN_EVALUATED_TOTAL}건)은 실험 중인 임시 기준이에요. 합계는 네 속성의 평가 건수를 더한 값이라 한
            리뷰가 여러 번 세어질 수 있어요.
          </p>
        </div>
      </details>
    </>
  )
}

interface ResultListProps {
  items: RecommendationItem[]
  /** 선택한 속성: 선호1, 선호2, 비선호1, 비선호2 */
  selected: AspectId[]
  query: string
  limit: number
  setLimit: (limit: number) => void
  view: 'list' | 'card'
  setView: (view: 'list' | 'card') => void
}

function ResultList({ items, selected, query, limit, setLimit, view, setView }: ResultListProps) {
  const keyword = query.trim().toLowerCase()
  // 검색은 받은 목록 안에서 이름으로 거른다(추천 API에 검색어 조건이 없다). 순위·점수는 그대로다
  const filtered = keyword ? items.filter((item) => `${item.name_ko} ${item.name_en}`.toLowerCase().includes(keyword)) : items
  const ordered = groupRecommendations(filtered, selected)
  const shown = ordered.slice(0, limit)
  const noSufficient = items.length > 0 && !groupRecommendations(items, selected).some((entry) => entry.check.group === 'sufficient')

  return (
    <section aria-label="추천 게임 목록" className="rec-list">
      <div className="rec-heading">
        <div>
          <h2>{keyword ? '게임 검색 결과' : '나에게 추천하는 게임'}</h2>
          <p>
            {keyword
              ? `${filtered.length}개의 게임을 찾았어요. 기존 추천 순위를 유지해요.`
              : '선택한 네 가지 속성의 평가를 종합한 추천 순위예요.'}
          </p>
          <p>평가 근거 충족 게임 먼저 · 묶음 안에서는 추천 점수 높은 순</p>
        </div>
        <div className="rec-view" role="group" aria-label="게임 보기 방식">
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            <Icon name="list" />
            리스트형
          </button>
          <button type="button" aria-pressed={view === 'card'} onClick={() => setView('card')}>
            <Icon name="grid" />
            카드형
          </button>
        </div>
      </div>

      {noSufficient && (
        <p className="notice" role="note">
          선택한 기준에서 평가 근거를 충족한 게임이 아직 없어요. 아래 게임은 평가 건수가 적거나 점수를 내지 못한 게임이니 참고용으로 봐 주세요.
        </p>
      )}

      {items.length === 0 ? (
        <div className="rec-empty">
          <strong>추천할 게임이 아직 없어요.</strong>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rec-empty">
          <Icon name="search" />
          <strong>검색 결과가 없어요.</strong>
          <p>다른 게임 이름으로 검색해 보세요.</p>
        </div>
      ) : (
        EVIDENCE_GROUP_ORDER.map((group) => {
          const entries = shown.filter((entry) => entry.check.group === group)
          if (entries.length === 0) return null
          const total = ordered.filter((entry) => entry.check.group === group).length
          return (
            <section className={`rec-group ${group}`} key={group} aria-label={GROUP_TEXT[group].title}>
              <div className="rec-group-head">
                <h3>
                  {GROUP_TEXT[group].title} <span>{total}개</span>
                </h3>
                <p>{GROUP_TEXT[group].description}</p>
              </div>
              <div className={view === 'card' ? 'rec-results card-view' : 'rec-results'}>
                {entries.map(({ item, check }) => (
                  <RecommendationCard key={item.app_id} item={item} check={check} selected={selected} />
                ))}
              </div>
            </section>
          )
        })
      )}

      {filtered.length > 0 && (
        <div className="rec-controls">
          {filtered.length > INITIAL_LIMIT && (
            <button
              type="button"
              className="btn-outline"
              onClick={() => setLimit(limit < filtered.length ? limit + MORE_STEP : INITIAL_LIMIT)}
            >
              {limit < filtered.length ? '추천 게임 더 보기' : '추가 게임 접기'}
              <Icon name="down" className={limit < filtered.length ? undefined : 'flip'} />
            </button>
          )}
          <p aria-live="polite">
            {Math.min(limit, filtered.length)} / {filtered.length}개 게임 표시
          </p>
        </div>
      )}
    </section>
  )
}
