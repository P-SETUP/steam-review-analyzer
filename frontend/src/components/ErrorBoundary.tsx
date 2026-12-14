import { Component, type ErrorInfo, type ReactNode } from 'react'
import { StatusMessage } from './StatusMessage'

/**
 * 화면을 그리다 예외가 나면 화면 전체가 비는 대신 안내를 보여 준다(ISSUE-024).
 * 위·아래 틀(메뉴, 게임 검색)은 그대로 남아 다른 화면으로 옮길 수 있다.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean; failedAt: string | null }> {
  state = { failed: false, failedAt: null }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // 다른 주소로 옮기면 안내에서 벗어난다. key로 다시 만들면 화면을 옮길 때마다 하위 화면 전체가 새로 만들어져 조회를 반복한다
  static getDerivedStateFromProps(props: { resetKey: string }, state: { failed: boolean; failedAt: string | null }) {
    if (!state.failed) return state.failedAt === null ? null : { failedAt: null }
    if (state.failedAt === null) return { failedAt: props.resetKey }
    return state.failedAt === props.resetKey ? null : { failed: false, failedAt: null }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[화면 표시 오류]', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <StatusMessage title="화면을 표시하지 못했어요" detail="받은 정보를 화면에 나타내는 중에 문제가 생겼어요. 새로고침하거나 잠시 후 다시 시도해 주세요.">
        <button type="button" className="btn-outline" onClick={() => window.location.reload()}>
          새로고침
        </button>
      </StatusMessage>
    )
  }
}
