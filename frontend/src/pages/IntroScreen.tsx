import { GameImage } from '../components/GameImage'
import { INTRO_COLUMNS } from '../constants/introCovers'

interface Props {
  /** 버튼을 누르면 할 일(기존 선호도 선택 창을 연다) */
  onStart: () => void
  /** 주소에 검색어(?q=)를 달고 들어온 경우 */
  query?: string
}

/**
 * 처음 온 사람(저장된 선호도 없음)에게 보이는 소개 화면(2026-12-13 FE 담당자 결정).
 * 제목·설명·버튼 문구는 확정된 것이다. 순서는 제목 → 설명 → 버튼 → 게임 표지(좁은 화면에서도 같다).
 * 글자와 버튼은 서버 응답이나 그림을 기다리지 않는다. 표지는 예시 그림이라 누를 수 없고 순위·점수를 붙이지 않는다.
 * 바깥 클래스 onb는 이전 시작 화면과 같은 이름을 쓴다(검사가 이 이름으로 첫 화면을 찾는다). 모양은 app.css의 .onb.intro.
 * 2026-12-14 서현 결정: 첫 화면만 다른 화면(1060px)보다 넓게, 머리줄 아래 화면 높이를 채우고 글은 세로 가운데,
 * 오른쪽은 세로 표지 15장을 세 줄로 엇갈려 쌓는다(참고 캡처 `SETUP 최종발표/캔바준비자료_2026-12-14/화면 캡처 2026-12-14 225142.png`).
 */
export function IntroScreen({ onStart, query }: Props) {
  return (
    <section className="recpage">
      <div className="onb intro">
        <div className="introtext">
          {/* 2026-12-14 서현 결정: 첫 화면에서는 상단바를 숨기고(app.css) 로고 글자를 제목 바로 위에 둔다. 같은 화면으로 가는 링크라 누를 수 없는 글자로 둔다 */}
          <p className="introbrand">
            SETUP<span aria-hidden="true">_</span>
          </p>
          {/* 두 줄이 될 때 뜻이 이어지는 덩어리로 끊기도록 둘로 나눈다(덩어리 안에서는 줄을 바꾸지 않는다) */}
          <h1 className="introtitle">
            <span>내 취향에 맞는 게임,</span> <span>리뷰로 찾자</span>
          </h1>
          <p className="introdesc">
            <span>스토리는 중요하고, 최적화는 걱정된다면?</span> <span>내가 고른 요소에 대한 Steam 리뷰를 바탕으로 게임을 추천해 드려요.</span>{' '}
            <span>추천 이유는 실제 리뷰에서 확인할 수 있어요.</span>
          </p>
          <div className="onbbtns">
            <button type="button" className="papply" onClick={onStart}>
              내 기준으로 게임 찾기
            </button>
          </div>
          {query && <p className="onbq">‘{query}’ 검색 결과는 기준을 고른 뒤에 보여드려요.</p>}
        </div>
        {/* 2026-12-14 서현 결정: 참고 캡처처럼 세로 표지를 세 줄로 엇갈려 쌓는다. 묶음 밖으로 나간 칸은 잘려 보인다 */}
        <div className="introcovers" role="group" aria-label="SETUP에서 리뷰를 분석한 게임 예시">
          {INTRO_COLUMNS.map((column, index) => (
            <div className="introcol" key={index}>
              {column.map((cover) => (
                <div className="introcover" key={cover.appId}>
                  <GameImage src={cover.src} alt={cover.name} fallback={<span className="introfb">{cover.nameEn}</span>} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
