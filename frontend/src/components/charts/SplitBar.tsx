/**
 * 긍정·보통·부정을 한 줄로 나눈 막대(그래프 층). 받은 몫(0~1, 반올림 전 값)을 그리기만 한다.
 * API, 기준값, 문구는 모른다. 몫을 계산하는 곳은 lib/aspectStats.ts의 sharesOf다.
 * 모양은 화면 기준(v3)의 요소별 평가 막대(.bar.vbar). 가운데 흰 선은 50% 자리다.
 * 세 칸 모두 실제 몫의 너비로 그리고, 0인 칸은 그리지 않는다. 칸 사이 틈과 최소 너비는 없다(2단계 보완 E, 모양은 app.css).
 */
export function SplitBar({ shares, label }: { shares: { positive: number; neutral: number; negative: number }; label: string }) {
  const parts = [
    { key: 'p', className: undefined, share: shares.positive },
    { key: 'u', className: 'u', share: shares.neutral },
    { key: 'n', className: 'n', share: shares.negative },
  ].filter((part) => part.share > 0)
  return (
    <div className="bar vbar" role="img" aria-label={label}>
      <b className="half" aria-hidden="true" />
      {parts.map((part) => (
        <i key={part.key} className={part.className} style={{ width: `${part.share * 100}%` }} />
      ))}
    </div>
  )
}
