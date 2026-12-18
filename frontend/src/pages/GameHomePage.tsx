import { useRef, useState } from 'react'
import type { GameDetail, HelpfulReview } from '../api/types'
import { BeginnerSummarySection } from '../components/BeginnerSummarySection'
import { EvidenceDrawer, type HomeItem } from '../components/EvidenceDrawer'
import { Icon } from '../components/Icon'
import { RankBadge } from '../components/RankBadge'
import { UpdateRequest } from '../components/UpdateRequest'
import { ReviewText } from '../components/reviews/ReviewText'
import { ASPECTS } from '../constants/aspects'
import { formatKst, formatPlaytime, formatPrice } from '../lib/format'
import { ratePercent } from '../lib/rates'
import { useGameContext } from './gameContext'

/** 게임 홈. 게임 조회와 상태 화면은 GameLayout이 맡는다. */
export function GameHomePage() {
  const { game, openPreferences } = useGameContext()
  return <GameHome game={game} onOpenPreferences={openPreferences} />
}

function GameHome({ game, onOpenPreferences }: { game: GameDetail; onOpenPreferences: () => void }) {
  const meta = [...game.genres, ...game.play_modes].join(' · ')
  const analyzed = game.analysis_status !== 'not_analyzed'
  return (
    <>
      <section aria-label="게임 소개">
        <RankBadge appId={game.app_id} />
        <div className="hero">
          <div className="hero-copy">
            <h1>
              {game.name_ko} <span>{game.name_en}</span>
            </h1>
            {meta && <p className="genre">{meta}</p>}
            {game.headline && <h2 className="hook">{game.headline}</h2>}
            {game.description && <p className="description">{game.description}</p>}
            <div className="facts">
              <Fact icon="wallet" label="가격" value={formatPrice(game.price)} />
              <Fact icon="languages" label="한국어" value={game.korean_supported ? '지원' : '미지원'} />
              <Fact icon="gamepad" label="게임패드" value={game.gamepad_support ? '지원' : '미지원'} />
            </div>
          </div>
          <figure className="hero-image">
            <div className="update" role="group" aria-label="리뷰 분석 업데이트">
              <span className="update-time">
                <Icon name="clock" />
                {game.last_published_at ? (
                  <span>
                    마지막 분석 업데이트{' '}
                    <time dateTime={game.last_published_at}>{formatKst(game.last_published_at)} KST</time>
                  </span>
                ) : (
                  <span>{analyzed ? '분석 업데이트 시각 정보가 없어요' : '아직 분석 결과가 없어요'}</span>
                )}
              </span>
              <UpdateRequest key={game.app_id} appId={game.app_id} />
            </div>
            <img src={game.image_url} alt={`${game.name_ko} 대표 이미지`} />
          </figure>
        </div>
        <Spec minimum={game.requirements.minimum} recommended={game.requirements.recommended} />
      </section>

      {analyzed && (
        <BeginnerSummarySection appId={game.app_id} analysisStatus={game.analysis_status} onOpenPreferences={onOpenPreferences} />
      )}

      {analyzed ? (
        <>
          <ProsCons game={game} />
          <section className="section">
            <h2>가장 유용한 리뷰</h2>
            <p className="sub">다른 이용자들에게 도움이 되었다고 평가된 리뷰예요.</p>
            {game.helpful_reviews ? (
              <div className="two">
                <HelpfulCard tone="pos" review={game.helpful_reviews.recommended} />
                <HelpfulCard tone="neg" review={game.helpful_reviews.not_recommended} />
              </div>
            ) : (
              <p className="notice">유용한 리뷰 정보가 없어요.</p>
            )}
          </section>
        </>
      ) : (
        <section className="section">
          <h2>이 게임의 장점과 주의사항</h2>
          <p className="notice">
            아직 분석 데이터가 없는 게임이에요. 장점과 주의사항, 유용한 리뷰는 현재 제공되지 않아요.
          </p>
        </section>
      )}
    </>
  )
}

function ProsCons({ game }: { game: GameDetail }) {
  const strengths: HomeItem[] = (game.strengths ?? []).map((item) => ({ kind: 'strength', item }))
  const cautions: HomeItem[] = (game.cautions ?? []).map((item) => ({ kind: 'caution', item }))
  const items = [...strengths, ...cautions]
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const triggers = useRef(new Map<number, HTMLButtonElement>())
  const lastTrigger = useRef<number | null>(null)

  const close = () => {
    setActiveIndex(null)
    // 닫으면 눌렀던 항목으로 초점을 돌려준다
    if (lastTrigger.current !== null) triggers.current.get(lastTrigger.current)?.focus({ preventScroll: true })
  }
  const toggle = (index: number) => {
    if (activeIndex === index) return close()
    lastTrigger.current = index
    setActiveIndex(index)
  }

  const renderGroup = (list: HomeItem[], offset: number, source: unknown[] | null, emptyText: string) => {
    if (source === null) return <p className="empty">정보가 없어요.</p>
    if (list.length === 0) return <p className="empty">{emptyText}</p>
    return list.map((entry, position) => {
      const index = offset + position
      return (
        <AspectRow
          key={entry.item.aspect_id}
          entry={entry}
          expanded={activeIndex === index}
          onClick={() => toggle(index)}
          buttonRef={(element) => {
            if (element) triggers.current.set(index, element)
            else triggers.current.delete(index)
          }}
        />
      )
    })
  }

  return (
    <section className="section">
      <h2>이 게임의 장점과 주의사항</h2>
      <p className="sub">
        전체 플레이타임 리뷰 기준 · 긍정률 상위 3개와 부정률 상위 3개 속성(주의사항과 겹치는 속성·평가 10건 미만 제외) ·
        임시 규칙, 팀 협의 전
      </p>
      {game.analysis_status === 'overall_only' && (
        <p className="notice">
          이 게임은 전체 집계만 있어요. 항목을 누르면 대표 리뷰 1건을 볼 수 있어요. 리뷰 목록 등 상세 분석 데이터는 현재 제공되지 않아요.
        </p>
      )}
      <div className="two">
        <article className="group positive">
          <h3>
            <Icon name="like" />
            주요 장점
          </h3>
          {renderGroup(strengths, 0, game.strengths, '조건에 맞는 장점이 없어요.')}
        </article>
        <article className="group negative">
          <h3>
            <Icon name="alert" />
            구매 전 주의사항
          </h3>
          {renderGroup(cautions, strengths.length, game.cautions, '조건에 맞는 주의사항이 없어요.')}
        </article>
      </div>
      {items.length > 0 && <p className="hint">궁금한 장점이나 주의사항을 선택하면 관련 리뷰 근거를 확인할 수 있어요.</p>}
      {activeIndex !== null && (
        <EvidenceDrawer
          appId={game.app_id}
          analysisStatus={game.analysis_status}
          items={items}
          activeIndex={activeIndex}
          onMove={(step) =>
            // 빠르게 여러 번 눌러도 한 칸씩 정확히 움직이도록 직전 값 기준으로 계산한다
            setActiveIndex((current) => (current === null ? current : Math.min(items.length - 1, Math.max(0, current + step))))
          }
          onClose={close}
        />
      )}
    </section>
  )
}

function Fact({ icon, label, value }: { icon: 'wallet' | 'languages' | 'gamepad'; label: string; value: string }) {
  return (
    <div className="fact">
      <Icon name={icon} />
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  )
}

function Spec({ minimum, recommended }: { minimum: string; recommended: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="spec">
      <button
        type="button"
        className="spec-toggle"
        aria-expanded={open}
        aria-controls="spec-content"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="cpu" />
        최소·권장 시스템 사양
        <Icon name="down" className="chev" />
      </button>
      <div className="spec-content" id="spec-content" hidden={!open}>
        <dl>
          <div>
            <dt>최소 사양</dt>
            <dd>{minimum}</dd>
          </div>
          <div>
            <dt>권장 사양</dt>
            <dd>{recommended ?? '정보 없음'}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

function AspectRow({
  entry,
  expanded,
  onClick,
  buttonRef,
}: {
  entry: HomeItem
  expanded: boolean
  onClick: () => void
  buttonRef: (element: HTMLButtonElement | null) => void
}) {
  const positive = entry.kind === 'strength'
  const count = entry.kind === 'strength' ? entry.item.positive_count : entry.item.negative_count
  const percent = ratePercent(count, entry.item.evaluated_count)
  const aspect = ASPECTS[entry.item.aspect_id]
  return (
    <button
      type="button"
      className="aspect"
      aria-expanded={expanded}
      aria-controls="evidence-drawer"
      onClick={onClick}
      ref={buttonRef}
    >
      <Icon name={aspect.icon} />
      <span className="aspect-text">
        <strong>{aspect.name}</strong>
        <span>{entry.item.summary}</span>
      </span>
      {percent === null ? (
        <em className="aspect-rate none">평가 없음</em>
      ) : (
        <em className="aspect-rate">
          {percent}%
          <small>
            {positive ? '긍정' : '부정'} · {count.toLocaleString('ko-KR')}/
            {entry.item.evaluated_count.toLocaleString('ko-KR')}건
          </small>
        </em>
      )}
      <Icon name="right" className="chev" />
    </button>
  )
}

function HelpfulCard({ tone, review }: { tone: 'pos' | 'neg'; review: HelpfulReview | null }) {
  return (
    <article className="review">
      <div className={`review-label ${tone}`}>
        <Icon name={tone === 'pos' ? 'like' : 'dislike'} />
        {tone === 'pos' ? '추천 리뷰' : '비추천 리뷰'}
      </div>
      {review ? (
        <>
          <ReviewText text={review.text} />
          <div className="review-meta">
            <span>
              <Icon name="clock" />
              작성 당시 {formatPlaytime(review.playtime_at_review_minutes)} 플레이
            </span>
            <span>
              <Icon name="like" />
              도움됨 {review.helpful_votes.toLocaleString('ko-KR')}
            </span>
          </div>
        </>
      ) : (
        <p className="empty">해당하는 리뷰가 없어요.</p>
      )}
    </article>
  )
}
