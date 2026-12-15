import { Link } from 'react-router-dom'

/** 관리자 화면 위쪽 줄. 로그인 화면과 관리 화면이 같이 쓴다. onLogout이 있으면(로그인한 뒤) 로그아웃 단추를 붙인다 */
export function AdminHeader({ onLogout }: { onLogout?: () => void }) {
  return (
    <header className="adminhead">
      <div className="in">
        <Link className="logo" to="/">
          SETUP_
        </Link>
        <span className="adminmark">ADMIN</span>
        <span className="gnav">
          <Link className="adminback" to="/">
            사용자 화면으로
          </Link>
          {onLogout && (
            <button type="button" className="adminout" onClick={onLogout}>
              로그아웃
            </button>
          )}
        </span>
      </div>
    </header>
  )
}
