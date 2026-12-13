/**
 * 한쪽 몫만 색으로 칠한 원 그래프(그래프 층). 받은 값을 그리기만 한다. API, 기준값, 판정은 모른다.
 * 모양은 화면 기준(v3 495~497행·519행): 강조하는 쪽만 색, 나머지는 회색. 가운데에 큰 글자와 작은 설명.
 * share가 null이면(리뷰가 적거나 없어 비율을 보이지 않을 때) 점선 고리만 그린다.
 */
const RADIUS = 38
const AROUND = 2 * Math.PI * RADIUS

/** 칠하는 색: pos 긍정(초록) / neg 부정(빨강) / neu 보통(회색, 전부 보통일 때) */
const STROKE = { pos: '#6fcf9f', neg: '#f08f84', neu: '#8798aa' } as const

export function Donut({ share, tone, center, caption, label }: { share: number | null; tone: 'pos' | 'neg' | 'neu'; center: string; caption: string; label: string }) {
  if (share === null) {
    return (
      <svg className="donut" viewBox="0 0 100 100" role="img" aria-label={label}>
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="#2a3b4f" strokeWidth="12" strokeDasharray="4 5" />
        <text x="50" y="49" className="dn fewn">
          {center}
        </text>
        <text x="50" y="64" className="dl">
          {caption}
        </text>
      </svg>
    )
  }
  const filled = AROUND * Math.min(1, Math.max(0, share))
  return (
    <svg className="donut" viewBox="0 0 100 100" role="img" aria-label={label}>
      <g transform="rotate(-90 50 50)">
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="#33455a" strokeWidth="12" />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke={STROKE[tone]}
          strokeWidth="12"
          strokeDasharray={`${filled.toFixed(2)} ${(AROUND - filled).toFixed(2)}`}
        />
      </g>
      <text x="50" y="49" className={`dn ${tone}`}>
        {center}
      </text>
      <text x="50" y="64" className="dl">
        {caption}
      </text>
    </svg>
  )
}
