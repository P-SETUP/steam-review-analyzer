import { useRef, useState, type FormEvent } from 'react'
import { adminLogin } from '../../api/client'
import { loginErrorMessage, type AdminSession } from '../../lib/adminAuth'
import { AdminHeader } from './AdminHeader'

// 관리자 로그인 화면(2026-12-15 서현 요청, experiments/admin-api-spec.md 1·2절).
// 디자인 시안 없이 지금 관리자 화면의 틀(위쪽 줄, 패널, 입력칸)을 그대로 쓴다. 회원가입·비밀번호 찾기 등은 만들지 않는다.
// 성공 여부는 서버(POST /api/admin/login)만 판단한다. 아이디·비밀번호를 코드에 두거나 미리 채우지 않는다.

export interface AdminLoginViewProps {
  loginId: string
  password: string
  /** 보내는 중 */
  busy: boolean
  /** 로그인 실패 안내 */
  error: string | null
  /** 로그아웃·만료처럼 로그인 화면으로 돌아온 까닭 */
  notice: string | null
  onLoginId: (value: string) => void
  onPassword: (value: string) => void
  onSubmit: () => void
}

/** 로그인 화면(입력값과 조작을 받아 그리기만 한다) */
export function AdminLoginView(props: AdminLoginViewProps) {
  const { loginId, password, busy, error, notice } = props
  const ready = loginId !== '' && password !== ''
  return (
    <div className="adminpage">
      <AdminHeader />
      <main className="admin adminlogin">
        <h1>관리자 로그인</h1>
        <p className="muted">서비스 운영 관리 화면은 관리자만 볼 수 있어요.</p>
        {notice && (
          <p className="adminnote" role="status">
            {notice}
          </p>
        )}
        <form
          className="adminpanel aloginform"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            if (ready && !busy) props.onSubmit()
          }}
        >
          <label>
            아이디
            <input name="login_id" autoComplete="username" value={loginId} disabled={busy} onChange={(event) => props.onLoginId(event.target.value)} />
          </label>
          <label>
            비밀번호
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={(event) => props.onPassword(event.target.value)}
            />
          </label>
          {error && (
            <p className="aerror" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="aloginbtn" disabled={busy || !ready}>
            {busy ? '로그인 중…' : '로그인'}
          </button>
        </form>
      </main>
    </div>
  )
}

/** 로그인 입력과 서버 호출. 성공하면 받은 토큰과 만료 시각을 넘긴다. 보내는 중에는 다시 보내지 않는다 */
export function AdminLogin({ notice, onLoggedIn }: { notice: string | null; onLoggedIn: (session: AdminSession) => void }) {
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sending = useRef(false)

  const submit = async () => {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setError(null)
    try {
      const result = await adminLogin(loginId, password)
      if (typeof result.access_token !== 'string' || result.access_token === '') throw new Error('토큰 없음')
      setPassword('')
      onLoggedIn({ token: result.access_token, expiresAt: typeof result.expires_at === 'string' ? result.expires_at : '' })
    } catch (cause) {
      setError(loginErrorMessage(cause))
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <AdminLoginView
      loginId={loginId}
      password={password}
      busy={busy}
      error={error}
      notice={error ? null : notice}
      onLoginId={setLoginId}
      onPassword={setPassword}
      onSubmit={() => void submit()}
    />
  )
}
