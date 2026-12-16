import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { RecommendationItem } from '../api/types'
import { GameImage } from '../components/GameImage'
import { Icon } from '../components/Icon'
import { RankScore } from '../components/RankScore'
import type { RecommendNavState } from '../components/Shell'
import { AreaMessage } from '../components/StatusMessage'
import { useShell } from '../components/shellContext'
import { ASPECTS, isAspectId } from '../constants/aspects'
import { formatPrice, formatScore } from '../lib/format'
import { usePreferences, type Preferences } from '../lib/preferences'
import { filterByName, keepMoreOpen, prefsKeyOf, sampleBasisLabel, splitByRank, unrankedReason } from '../lib/recommendList'
import { IntroScreen } from './IntroScreen'
import { useRecommendations } from './useRecommendations'

/** 처음에 보이는 게임 수. 더 보기를 누르면 전부 보인다(v3와 같음) */
const FIRST_SHOWN = 4

/** 추천·검색 화면. 선호도가 없으면 시작 화면을 보이고 추천을 요청하지 않는다 */
export function RecommendationPage() {
  const preferences = usePreferences()
  return preferences === null ? <StartScreen /> : <RecommendationList preferences={preferences} />
}

/**
 * 처음 온 사람에게 보이는 화면. 2026-12-13 FE 담당자 결정으로 소개 화면(IntroScreen)으로 바꿨다.
 * 이전: v4.1의 시작 화면("어떤 게임을 찾고 있나요?", 단계 안내 세 줄, "내 기준 고르기").
 * 버튼을 누르면 기존 선호도 선택 창이 열리는 것과, 선호도가 없으면 추천을 요청하지 않는 것은 그대로다
 */
function StartScreen() {
  const { openPreferences } = useShell()
  const [params] = useSearchParams()
  const query = params.get('q')?.trim()
  return <IntroScreen onStart={openPreferences} query={query || undefined} />
}

function RecommendationList({ preferences }: { preferences: Preferences }) {
  const { state, retry } = useRecommendations(preferences)
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const titleRef = useRef<HTMLHeadingElement>(null)

  // 검색어: 입력 칸은 바로 바뀌고 주소(?q=)는 기록을 쌓지 않고 따라 적는다. 머리줄 검색으로 주소가 바뀌면 칸도 따라간다
  const urlQuery = params.get('q') ?? ''
  const [text, setText] = useState(urlQuery)
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery)
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery)
    setText(urlQuery)
  }
  const navState = location.state as RecommendNavState | null
  const moreFor = navState?.moreFor

  const updateParams = (change: (next: URLSearchParams) => void, nextState: unknown = location.state) => {
    const next = new URLSearchParams(params)
    change(next)
    setParams(next, { replace: true, state: nextState })
  }
  const stateWithMoreFor = (key: string | undefined): RecommendNavState => ({ ...navState, moreFor: key })

  // 더 보기 펼침: 펼칠 때의 선호도(moreFor)를 기록 상태에 남긴다. 지금 선호도와 다르면 접는다
  // (뒤로 가기로 돌아왔을 때나 이 화면에서 선호도를 바꿨을 때). 기록이 없으면(새 탭에서 주소를 연 경우) 펼친 채 둔다(2단계 보완 A)
  const prefsKey = prefsKeyOf(preferences)
  const moreInUrl = params.get('more') === '1'
  const showAll = moreInUrl && keepMoreOpen(moreFor, prefsKey)
  useEffect(() => {
    if (!moreInUrl) return
    if (!showAll) updateParams((next) => next.delete('more'), stateWithMoreFor(undefined))
    // 주소로 바로 연 펼침은 지금 선호도를 적어 둔다. 그래야 이 화면에서 선호도를 바꾸면 접힌다
    else if (moreFor === undefined) updateParams(() => {}, stateWithMoreFor(prefsKey))
    // 펼침 여부와 선호도가 바뀐 때만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moreInUrl, showAll, moreFor, prefsKey])

  // 처음 기준을 고른 뒤에는 결과가 준비되면(목록이나 오류 안내) 결과 제목으로 초점을 한 번 옮긴다
  const focusRequested = navState?.focusResults === true
  const settled = state.status === 'ready' || state.status === 'error'
  useEffect(() => {
    if (!focusRequested || !settled) return
    titleRef.current?.focus()
    // 새로고침·뒤로 가기에서 다시 옮기지 않도록 표시를 지운다. 더 보기 기록(moreFor)은 남긴다
    const keep: RecommendNavState | null = moreFor === undefined ? null : { moreFor }
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: keep })
  }, [focusRequested, settled, navigate, location.pathname, location.search, moreFor])

  const searching = text.trim() !== ''
  return (
    <section className="recpage">
      <h1 className="rh1">어떤 게임을 찾고 있나요?</h1>
      <p className="rlead">내가 중요하게 생각하는 요소를 바탕으로 새로운 게임을 찾아보세요.</p>
      <input
        type="search"
        className="rsearch"
        placeholder="게임 이름으로 검색"
        autoComplete="off"
        aria-label="게임 이름으로 검색"
        value={text}
        onChange={(event) => {
          const value = event.target.value
          setText(value)
          setSeenUrlQuery(value)
          updateParams((next) => {
            if (value) next.set('q', value)
            else next.delete('q')
            next.delete('more')
          })
        }}
      />
      <Criteria preferences={preferences} />
      <div className="rhead">
        <h2 id="recTitle" ref={titleRef} tabIndex={-1}>
          {searching ? '게임 검색 결과' : '나에게 추천하는 게임'}
        </h2>
        <p>선택한 네 가지 요소의 평가를 종합한 추천 순위예요 · 추천 점수 높은 순</p>
      </div>
      {state.status === 'loading' && <AreaMessage title="추천 게임을 불러오는 중이에요" loading />}
      {state.status === 'error' && (
        <AreaMessage title="추천 게임을 불러오지 못했어요" detail={state.message}>
          {state.retryable && (
            <button type="button" className="retry" onClick={retry}>
              다시 시도
            </button>
          )}
        </AreaMessage>
      )}
      {state.status === 'ready' && (
        <RecommendationResults
          items={state.data.items}
          query={text}
          showAll={showAll}
          onToggle={() =>
            showAll ? updateParams((next) => next.delete('more'), stateWithMoreFor(undefined)) : updateParams((next) => next.set('more', '1'), stateWithMoreFor(prefsKey))
          }
        />
      )}
      <ScoreMethod />
    </section>
  )
}

/**
 * 추천 점수 계산 설명(명세 v0.3.2 3-1절 325~329줄). 식은 서버가 계산하는 그대로 적고, FE는 계산하지 않는다.
 * 2026-12-14: 표본 보정이 팀 결정으로 들어가 '임시 기준' 문장을 빼고 보정 문장을 더했다(문구는 서현 결정: 쉬운 말 + 예시).
 * 예시 55점 = 50 + (100 − 50) × 1 ÷ 10
 */
export function ScoreMethod() {
  return (
    <details className="rmethod">
      <summary>추천 점수는 어떻게 계산하나요?</summary>
      <p>선호 요소의 긍정률은 높을수록, 구매를 망설이게 하는 요소의 부정률은 낮을수록 점수가 높아져요.</p>
      <p>추천 점수 = 선호 1순위 긍정률 × 0.30 + 선호 2순위 긍정률 × 0.20 + (100 − 비선호 1순위 부정률) × 0.30 + (100 − 비선호 2순위 부정률) × 0.20</p>
      <p>평가가 10건 미만인 요소는 건수가 적을수록 50점에 가깝게 계산해요. 예를 들어 평가 1건에 긍정률 100%면 55점으로 넣어요.</p>
      <p>100점 만점이고 서버가 소수 첫째 자리까지 계산해요. 고른 요소 중 하나라도 평가가 없으면 점수를 내지 않아요.</p>
    </details>
  )
}

/** 내 추천 기준 4개(선호 1·2순위, 비선호 1·2순위) */
function Criteria({ preferences }: { preferences: Preferences }) {
  const list = [
    ...preferences.positive.map((id, i) => ({ id, label: `선호 ${i + 1}순위`, tone: 'p' })),
    ...preferences.negative.map((id, i) => ({ id, label: `비선호 ${i + 1}순위`, tone: 'n' })),
  ]
  return (
    <div className="rcrit">
      <h2>내 추천 기준</h2>
      <div className="rchips">
        {list.map(({ id, label, tone }) => (
          <span className={`rchip ${tone}`} key={id}>
            <Icon name={ASPECTS[id].icon} className="rcic" />
            <span>
              <small>{label}</small>
              <strong>{ASPECTS[id].name}</strong>
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function RecommendationResults({ items, query, showAll, onToggle }: { items: RecommendationItem[]; query: string; showAll: boolean; onToggle: () => void }) {
  const found = filterByName(items, query)
  if (found.length === 0) {
    return (
      <p className="rempty" role="status">
        {query.trim() ? '검색 결과가 없어요. 다른 게임 이름으로 검색해 보세요.' : '추천할 게임이 없어요.'}
      </p>
    )
  }
  const shown = showAll ? found : found.slice(0, FIRST_SHOWN)
  const { ranked, unranked } = splitByRank(shown)
  return (
    <>
      <div className="rres">
        {ranked.map((item) => (
          <GameCard key={item.app_id} item={item} />
        ))}
        {unranked.length > 0 && (
          <div className={ranked.length > 0 ? 'rgroup' : 'rgroup first'}>
            <h3>
              점수를 내지 못한 게임 <small>{unranked.length}개</small>
            </h3>
            <p>고른 네 가지 요소 중 평가가 없는 것이 있거나 아직 분석하지 않은 게임이에요. 추천 순위에는 들어가지 않아요.</p>
          </div>
        )}
        {unranked.map((item) => (
          <GameCard key={item.app_id} item={item} />
        ))}
      </div>
      <div className="rctrl">
        {found.length > FIRST_SHOWN && (
          <button type="button" onClick={onToggle} aria-expanded={showAll}>
            {showAll ? '추가 게임 접기' : '추천 게임 더 보기'}
          </button>
        )}
        <p aria-live="polite">
          {shown.length} / {found.length}개 게임 표시
        </p>
      </div>
    </>
  )
}

/** 게임 카드. 카드 전체가 게임 화면으로 가는 링크다(키보드 Tab·Enter, 새 탭 열기도 된다) */
function GameCard({ item }: { item: RecommendationItem }) {
  const ranked = item.rank !== null
  // 화면이 모르는 요소 id는 카드에 적지 않고 콘솔에만 남긴다(2단계 보완 H)
  const unknownIds = (item.aspects ?? []).filter((aspect) => !isAspectId(aspect.aspect_id)).map((aspect) => aspect.aspect_id).join(', ')
  useEffect(() => {
    if (unknownIds) console.warn(`[모르는 요소 id] 게임 ${item.app_id}: ${unknownIds}`)
  }, [unknownIds, item.app_id])
  const kind = [...item.genres, formatPrice(item.price), ...item.play_modes].join(' · ')
  // 순위 있는 카드의 표본 근거 문구(명세 v0.3.2 3-1절). v3의 "전체 플레이타임 리뷰 기준" 자리에 둔다(2026-12-14 서현 결정)
  const basis = ranked ? sampleBasisLabel(item.aspects) : null
  const label = [item.name_ko, ranked ? `추천 ${item.rank}위` : '순위 없음', item.score !== null ? `추천 점수 ${formatScore(item.score)}점` : null, basis, '게임 상세 보기']
    .filter(Boolean)
    .join(', ')
  return (
    <Link to={`/games/${item.app_id}`} className={ranked ? 'rgame' : 'rgame norank'} data-go="" aria-label={label}>
      <div className="rimg">
        {/* 영문 이름은 이미지가 없거나 못 불러왔을 때만 보인다. v3처럼 늘 깔아 두면 흐린 이미지(순위 없음 카드) 위로 글자가 비친다 */}
        <GameImage src={item.image_url} alt="" lazy fallback={<span className="rfb">{item.name_en}</span>} />
      </div>
      <div className="rbody">
        <div className="rtop">
          <RankScore rank={item.rank} score={item.score} />
        </div>
        <h3>{item.name_ko}</h3>
        <p className="rkind">{kind}</p>
        {ranked ? basis && <p className="rbasis">{basis}</p> : <p className="rbasis">{unrankedReason(item)}</p>}
        <span className="rlink">게임 상세 보기 →</span>
      </div>
    </Link>
  )
}
