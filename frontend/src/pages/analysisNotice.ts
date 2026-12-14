import type { AnalysisStatus } from '../api/types'

/**
 * 분석 데이터가 없는 게임의 안내 문구(명세 1-7절).
 * - overall_only: 게임 전체 집계만 있음. 게임 정보(/games)는 다 오지만 요소별 집계(/analysis)와 상황별 리뷰는 데이터가 null이다
 * - not_analyzed: 아직 분석 전. 게임 정보는 기본 정보만 오고 분석 필드는 null이다
 * 명세에 없는 값이 오면 분석 전과 같이 다룬다(없는 데이터를 있다고 보이지 않는다).
 */
export function analysisNotice(status: AnalysisStatus | string): { title: string; detail: string } {
  if (status === 'overall_only') {
    return { title: '아직 요소별 분석이 없는 게임이에요', detail: '지금은 게임 전체 집계만 있어서 요소별 평가와 리뷰를 보여드릴 수 없어요.' }
  }
  return { title: '아직 분석하지 않은 게임이에요', detail: '리뷰 분석이 끝나면 요소별 평가와 리뷰를 볼 수 있어요.' }
}
