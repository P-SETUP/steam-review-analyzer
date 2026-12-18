import { Link } from 'react-router-dom'
import type { RecommendationAspect, RecommendationItem } from '../api/types'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { MIN_EVALUATED_PER_ASPECT, MIN_EVALUATED_TOTAL } from '../constants/evidencePolicy'
import type { EvidenceCheck } from '../lib/evidenceGroups'
import { formatPrice } from '../lib/format'
import { rankLabel } from '../lib/rankLabel'
import { ratePercent } from '../lib/rates'
import { Icon } from './Icon'

function RatingRow({ id, aspect, positive }: { id: AspectId; aspect: RecommendationAspect | null; positive: boolean }) {
  if (aspect === null) {
    // 응답에서 이 속성의 집계를 찾지 못했다. 다른 속성의 값을 대신 보여 주지 않는다
    return (
      <div className="rec-rating-row">
        <span className="rec-rating-name">{ASPECTS[id].name}</span>
        <span className="rec-rating-value">
          <b>확인 불가</b>
          <small className="low">평가 정보를 확인하지 못했어요</small>
        </span>
      </div>
    )
  }
  const count = positive ? aspect.positive_count : aspect.negative_count
  const percent = ratePercent(count, aspect.evaluated_count)
  const low = aspect.evaluated_count < MIN_EVALUATED_PER_ASPECT
  return (
    <div className="rec-rating-row">
      <span className="rec-rating-name">{ASPECTS[id].name}</span>
      <span className="rec-rating-value">
        <b>{percent === null ? '평가 없음' : `${positive ? '긍정' : '부정'} ${percent}%`}</b>
        <small className={low ? 'low' : undefined}>
          평가 {aspect.evaluated_count.toLocaleString('ko-KR')}건{low && aspect.evaluated_count > 0 && ` · ${MIN_EVALUATED_PER_ASPECT}건 미만`}
        </small>
      </span>
    </div>
  )
}

/** selected는 선택한 속성(선호1, 선호2, 비선호1, 비선호2). 집계는 check.rows에서 같은 순서로 읽는다. */
export function RecommendationCard({ item, check, selected }: { item: RecommendationItem; check: EvidenceCheck; selected: AspectId[] }) {
  const meta = item.genres.join(' · ')
  const label = rankLabel(item.rank)
  return (
    <Link className="rec-game" to={`/games/${item.app_id}`} aria-label={`${item.name_ko}, ${label}, 게임 홈 보기`}>
      <div className="rec-visual">
        <div className="rec-art">
          <span className="rec-fallback" aria-hidden="true">
            <Icon name="gamepad" />
          </span>
          <img
            src={item.image_url}
            alt=""
            loading="lazy"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
          />
        </div>
        <div className="rec-rankline">
          <span>
            <Icon name="trophy" /> {label}
          </span>
        </div>
      </div>
      <div className="rec-content">
        <div className="rec-titleline">
          <div className="rec-title">
            <h3>{item.name_ko}</h3>
            <p>{item.name_en}</p>
            {meta && <p>{meta}</p>}
          </div>
          <div className="rec-score">
            <small>추천 점수</small>
            {item.score === null ? (
              <strong className="none">미산정</strong>
            ) : (
              <>
                <strong>{item.score.toFixed(1)}</strong>
                <span>점</span>
              </>
            )}
          </div>
        </div>
        <div className="rec-facts">
          <span>
            <Icon name="wallet" /> {formatPrice(item.price)}
          </span>
          {item.play_modes.length > 0 && (
            <span>
              <Icon name="users" /> {item.play_modes.join(' · ')}
            </span>
          )}
        </div>
        <div className="rec-ratings">
          <div className="rec-rating-col positive">
            <h4>
              <Icon name="like" /> 중요하게 보는 요소
            </h4>
            {selected.slice(0, 2).map((id, index) => (
              <RatingRow key={id} id={id} aspect={check.rows[index]} positive />
            ))}
          </div>
          <div className="rec-rating-col negative">
            <h4>
              <Icon name="dislike" /> 구매를 망설이는 요소
            </h4>
            {selected.slice(2, 4).map((id, index) => (
              <RatingRow key={id} id={id} aspect={check.rows[index + 2]} positive={false} />
            ))}
          </div>
        </div>
        <p className="rec-basis">
          전체 플레이타임 리뷰 기준 · 네 속성 평가 건수 합계 {check.total === null ? '확인 불가' : `${check.total.toLocaleString('ko-KR')}건`}
          {check.group !== 'unscored' && check.totalShort && <span className="low"> · 합계 {MIN_EVALUATED_TOTAL}건 미만</span>}
        </p>
        {check.group === 'insufficient' && (
          <p className="rec-shortfall">
            <Icon name="info" />
            <span>
              평가 근거 부족:{' '}
              {[
                check.unresolved.length > 0 &&
                  `${check.unresolved.map((id) => ASPECTS[id].name).join(', ')} 평가 정보를 확인하지 못함`,
                check.lowAspects.length > 0 &&
                  `${check.lowAspects.map((id) => ASPECTS[id].name).join(', ')} 평가가 ${MIN_EVALUATED_PER_ASPECT}건 미만`,
                check.totalShort && `네 속성 평가 건수 합계가 ${MIN_EVALUATED_TOTAL}건 미만`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
        )}
        {check.group === 'unscored' && (
          <p className="rec-shortfall">
            <Icon name="info" />
            <span>
              {check.rows.flatMap((row) => (row && row.evaluated_count === 0 ? [ASPECTS[row.aspect_id].name] : [])).join(', ') || '선택한 속성'}에 대한
              평가가 없어 점수를 내지 않았어요.
            </span>
          </p>
        )}
        <div className="rec-open">
          게임 홈 보기 <Icon name="right" />
        </div>
      </div>
    </Link>
  )
}
