import { Link } from 'react-router-dom'
import { checkEvidence } from '../lib/evidenceGroups'
import { usePreferences } from '../lib/preferences'
import { rankLabel } from '../lib/rankLabel'
import { useRecommendations } from '../pages/useRecommendations'
import { Icon } from './Icon'

/** 게임 홈 위쪽의 '내 취향 맞춤 추천' 배지. 저장된 선호도로 추천 목록을 불러 이 게임을 찾는다. */
export function RankBadge({ appId }: { appId: number }) {
  const preferences = usePreferences()
  const { state } = useRecommendations(preferences)
  // 선호도가 없거나, 불러오는 중·실패했거나, 추천 목록에 없는 게임(분석 전)이면 배지를 두지 않는다
  if (state.status !== 'ready' || !preferences) return null
  const item = state.data.items.find((entry) => entry.app_id === appId)
  if (!item) return null
  const check = checkEvidence(item, [...preferences.positive, ...preferences.negative])
  return (
    <Link className="rank" to="/" aria-label={`내 취향 맞춤 추천 ${rankLabel(item.rank)}, 추천 목록 보기`}>
      <Icon name="trophy" />
      내 취향 맞춤 추천 · {rankLabel(item.rank)}
      {check.group === 'insufficient' && <span className="rank-note">평가 근거 부족</span>}
    </Link>
  )
}
