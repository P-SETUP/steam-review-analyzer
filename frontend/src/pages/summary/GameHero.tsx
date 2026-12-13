import { useEffect, useState, type ReactNode } from 'react'
import type { GameDetail } from '../../api/types'
import { GameImage } from '../../components/GameImage'
import { RankScore } from '../../components/RankScore'
import { UpdateRequestButton, UpdateRequestStatus } from '../../components/UpdateRequest'
import { formatPrice } from '../../lib/format'
import type { RankInfo } from '../../lib/recommendList'
import { steamRateOf } from '../../lib/steamScore'

// 게임 정보 펼침의 아이콘. 화면 기준(v3)의 아이콘 그대로다(장르, 플레이 방식, 가격, 한국어, 게임패드)
const FACT_ICONS: Record<'genre' | 'mode' | 'price' | 'korean' | 'pad', ReactNode> = {
  genre: (
    <>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7.5" cy="7.5" r="1.2" />
    </>
  ),
  mode: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  price: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h13v4" />
      <path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z" />
      <circle cx="16.5" cy="14.5" r="1" />
    </>
  ),
  korean: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" />
    </>
  ),
  pad: (
    <>
      <path d="M7 7h10a5 5 0 0 1 5 5v1a4 4 0 0 1-7.2 2.4L14 14h-4l-.8 1.4A4 4 0 0 1 2 13v-1a5 5 0 0 1 5-5z" />
      <path d="M7 10v3M5.5 11.5h3" />
      <circle cx="16" cy="10.5" r=".6" />
      <circle cx="18" cy="12.5" r=".6" />
    </>
  ),
}

/** 표본 기준 문구(명세 339행): "최근 {years_used}년 리뷰 {population_count}건 중 {review_count}건 기준". 분석 전이면 null */
function sampleBasis(game: GameDetail): string | null {
  const s = game.stats_sample
  if (!s) return null
  return `최근 ${s.years_used}년 리뷰 ${s.population_count.toLocaleString('ko-KR')}건 중 ${s.review_count.toLocaleString('ko-KR')}건 기준`
}

/** 목록이 비면 '정보 없음'. 빈 값을 지어내지 않는다 */
function listText(values: string[]): string {
  return values.length > 0 ? values.join(' · ') : '정보 없음'
}

/**
 * 게임 요약 맨 위: 이름, 대표 이미지, 장르·표본 기준, 게임 정보 펼침(소개, 장르, 플레이 방식, 가격, 한국어, 게임패드, 사양).
 * 게임 요약 보완(2026-12-13 FE 담당자):
 * - rank: 지금 선호도로 받은 추천 목록에서 이 게임의 순위·점수. 영어 제목 오른쪽에 추천 목록과 같은 글자로 순위만 붙인다
 *   (점수 숫자는 2026-12-13 FE 담당자 결정으로 뺐다). 없으면(선호도 없음, 받는 중, 실패, 목록에 없음) 그리지 않는다.
 * - Steam 추천율: 게임 정보 자리(장르·표본 줄 아래). 한국어 리뷰 기준이고 기준을 함께 적는다.
 *   한국어·전체 중 어느 기준인지는 팀 미정(정해야할것 82번)이라 임시다.
 * 업데이트 요청 줄(2026-12-13 FE 담당자 결정, v22 위치. v3에는 없음): 마지막 분석 반영 시각과 업데이트 요청 단추. 분석 전 게임에도 있다(명세 3-6).
 * 상단 배치(2026-12-13 FE 담당자 결정): 왼쪽은 제목·순위·게임 정보·마지막 분석 반영 시각, 오른쪽은 대표 이미지.
 *   '업데이트 요청' 단추는 이미지 바로 위, 오른쪽 끝을 이미지와 맞춘다. 접수·중복·오류 안내는 단추 바로 아래(같은 날 보완 결정).
 *   안내는 이미지 너비 안에서 줄을 바꾸고 이미지를 가리지 않는다. 좁은 화면에서도 같다.
 */
export function GameHero({ game, rank = null }: { game: GameDetail; rank?: RankInfo | null }) {
  const [open, setOpen] = useState(false)
  const basis = sampleBasis(game)
  const steam = steamRateOf(game.steam_score?.korean)
  // 값이 왔는데 건수가 맞지 않아 그리지 못한 경우만 콘솔에 남긴다(값을 고쳐 쓰지 않는다)
  const steamProblem = Boolean(game.steam_score?.korean) && !steam && game.steam_score?.korean.total_count !== 0
  useEffect(() => {
    if (steamProblem) console.warn(`[Steam 추천율] 게임 ${game.app_id}: 건수가 맞지 않아 표시하지 않았어요`)
  }, [steamProblem, game.app_id])
  const facts: { key: keyof typeof FACT_ICONS; term: string; value: string }[] = [
    { key: 'genre', term: '장르', value: listText(game.genres) },
    { key: 'mode', term: '플레이 방식', value: listText(game.play_modes) },
    { key: 'price', term: '가격', value: formatPrice(game.price) },
    { key: 'korean', term: '한국어', value: game.korean_supported ? '지원' : '미지원' },
    { key: 'pad', term: '게임패드', value: game.gamepad_support ? '지원' : '미지원' },
  ]
  return (
    <>
      <div className="hero">
        <div>
          {/* 영어 제목과 순위는 한 줄. 좁으면 순위가 다음 줄로 내려간다. 점수 숫자는 여기 적지 않는다(추천 목록에만) */}
          <div className="heroname">
            <span className="eyebrow">{game.name_en}</span>
            {rank && (
              <span className="herorank">
                <RankScore rank={rank.rank} score={rank.score} showScore={false} />
              </span>
            )}
          </div>
          <h1>{game.name_ko}</h1>
          <p className="muted">{[game.genres.join(' · '), basis].filter(Boolean).join(' · ')}</p>
          {steam && (
            <p className="steamrate">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
              </svg>
              <span>
                Steam 추천율 <b>{steam.percent}%</b>
              </span>
              <small>한국어 리뷰 {steam.total.toLocaleString('ko-KR')}개 기준</small>
            </p>
          )}
          <UpdateRequestStatus publishedAt={game.last_published_at} />
          <button type="button" className="gibtn" aria-expanded={open} aria-controls="gameInfo" onClick={() => setOpen((value) => !value)}>
            <span className="infolabel">{open ? '게임 정보 닫기' : '게임 정보 보기'}</span>
            <span className="chev" aria-hidden="true">
              ▾
            </span>
          </button>
        </div>
        <div className="heromedia">
          <UpdateRequestButton appId={game.app_id} />
          <GameImage
            className="gameimage"
            src={game.image_url}
            alt={`${game.name_ko} 대표 이미지`}
            fallback={
              <div className="gameimage gimgfb" role="img" aria-label={`${game.name_ko} 대표 이미지를 불러오지 못했어요`}>
                {game.name_en}
              </div>
            }
          />
        </div>
      </div>
      <div className={open ? 'gameinfo open' : 'gameinfo'} id="gameInfo" aria-hidden={!open} inert={!open}>
        <div className="gi-in">
          <div className="gi-box">
            {game.headline && <p className="gi-hook">{game.headline}</p>}
            {game.description && <p className="gi-desc">{game.description}</p>}
            <dl className="gi-facts">
              {facts.map((fact) => (
                <div className="gi-fact" key={fact.key}>
                  <svg className="gi-ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {FACT_ICONS[fact.key]}
                  </svg>
                  <div className="gi-tx">
                    <dt>{fact.term}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <dl className="gi-req">
              <div>
                <dt>최소 사양</dt>
                {/* 명세 3-2절은 requirements를 객체로 적지만 null이거나 빠져도 화면을 깨지 않고 그 칸만 '정보 없음'(2단계 보완 F) */}
                <dd>{game.requirements?.minimum || '정보 없음'}</dd>
              </div>
              <div>
                <dt>권장 사양</dt>
                <dd>{game.requirements?.recommended || '정보 없음'}</dd>
              </div>
            </dl>
            <p className="gi-note">한국어는 화면 글자·자막·음성 중 하나라도 있으면 '지원'으로 표시해요.</p>
          </div>
        </div>
      </div>
    </>
  )
}
