import type { GameDetail } from '../api/types'

/** 입문 가이드·주요 불만 화면의 머리 영역 */
export function GameSubHero({ game, label, title, description }: { game: GameDetail; label: string; title: string; description: string }) {
  return (
    <section className="hero sub-hero" aria-label={`${label} 소개`}>
      <div className="hero-copy">
        <p className="genre">
          {game.name_ko} ({game.name_en}) · {label}
        </p>
        <h1>{title}</h1>
        <p className="description">{description}</p>
      </div>
      <figure className="hero-image">
        <img src={game.image_url} alt={`${game.name_ko} 대표 이미지`} />
      </figure>
    </section>
  )
}
