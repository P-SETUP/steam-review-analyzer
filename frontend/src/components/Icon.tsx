// 프로토타입(v22)의 아이콘 경로 가운데 게임 홈에서 쓰는 것만 옮겼다.

const PATHS = {
  home: <><path d="m3 10 9-7 9 7v10H3z" /><path d="M9 20v-7h6v7" /></>,
  chart: <path d="M3 3v18h18M7 15l4-5 4 3 6-7" />,
  book: <path d="M12 7C8 3 4 4 2 5v15c4-2 7-1 10 1 3-2 6-3 10-1V5c-2-1-6-2-10 2zM12 7v14" />,
  message: <path d="M4 4h16v13H8l-4 4zM12 7v4m0 3h.01" />,
  sliders: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="white" /><circle cx="15" cy="17" r="2" fill="white" /></>,
  wallet: <><rect x="3" y="5" width="18" height="15" rx="3" /><path d="M3 9h18m-6 4h6v4h-6z" /></>,
  languages: <path d="M3 5h12M9 3v2m3 0c-1 5-4 8-8 10M6 8c2 3 5 5 8 6m0 7 4-10 4 10m-6-4h4" />,
  gamepad: <path d="M6 7h12c2 0 3 2 4 8s-3 5-6 1H8c-3 4-7 5-6-1s2-8 4-8zM6 10v5m-2-2h5m7-2h.01m3 3h.01" />,
  palette: <><path d="M12 3a9 9 0 1 0 0 18c2 0 3-2 2-3s-1-3 1-3h3c5 0 4-12-6-12z" /><circle cx="7" cy="10" r=".8" /><circle cx="11" cy="7" r=".8" /><circle cx="16" cy="8" r=".8" /><circle cx="6" cy="15" r=".8" /></>,
  layers: <path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5" />,
  layout: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" /></>,
  cpu: <><rect x="5" y="5" width="14" height="14" rx="2" /><rect x="9" y="9" width="6" height="6" /><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3" /></>,
  headphones: <path d="M3 14v-3a9 9 0 0 1 18 0v3M3 13h4v7H5a2 2 0 0 1-2-2zm14 0h4v5a2 2 0 0 1-2 2h-2z" />,
  refresh: <path d="M20 7a9 9 0 0 0-15-2L3 9m0-6v6h6m-5 8a9 9 0 0 0 15 2l2-4m0 6v-6h-6" />,
  like: <path d="M7 10v11H3V10zm0 0 5-8 2 1v6h5a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7" />,
  dislike: <path d="M7 14V3H3v11zm0 0 5 8 2-1v-6h5a2 2 0 0 0 2-2l-2-8a2 2 0 0 0-2-2H7" />,
  alert: <path d="m12 3 10 18H2zM12 9v5m0 3h.01" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  down: <path d="m6 9 6 6 6-6" />,
  right: <path d="m9 6 6 6-6 6" />,
  left: <path d="m15 6-6 6 6 6" />,
  trophy: <path d="M8 3h8v7a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v5m-5 2h10" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-9h.01" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></>,
  x: <path d="m6 6 12 12M18 6 6 18" />,
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `icon ${className}` : 'icon'} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}
