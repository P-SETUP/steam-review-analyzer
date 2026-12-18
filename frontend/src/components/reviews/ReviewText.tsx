import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { findEvidence, markSegments, type Piece } from '../../lib/evidence'
import { parseSteamMarkup, toPlainText } from '../../lib/steamMarkup'

export type Tone = 'positive' | 'neutral' | 'negative'

interface Props {
  text: string
  /** 강조할 근거 구절. 없으면 원문만 보여 준다 */
  evidence?: string[]
  tone?: Tone
}

/** 리뷰 원문. Steam 마크업을 안전하게 그리고, 근거 구절을 원문 안에서 찾았을 때만 강조한다. */
export function ReviewText({ text, evidence = [], tone = 'neutral' }: Props) {
  const { pieces, unmatched, hasSpoiler } = useMemo(() => {
    const segments = parseSteamMarkup(text)
    const match = findEvidence(toPlainText(segments), evidence)
    return {
      pieces: markSegments(segments, match.ranges),
      unmatched: match.unmatched,
      hasSpoiler: segments.some((segment) => segment.spoiler !== null),
    }
  }, [text, evidence])
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set())

  const nodes: ReactNode[] = []
  for (let index = 0; index < pieces.length; ) {
    const spoiler = pieces[index].spoiler
    if (spoiler === null) {
      nodes.push(<PieceView key={index} piece={pieces[index]} tone={tone} />)
      index += 1
      continue
    }
    const start = index
    while (index < pieces.length && pieces[index].spoiler === spoiler) index += 1
    if (revealed.has(spoiler)) {
      nodes.push(
        <span key={start} className="spoiler-open">
          {pieces.slice(start, index).map((piece, offset) => (
            <PieceView key={offset} piece={piece} tone={tone} />
          ))}
        </span>,
      )
    } else {
      // 가린 동안에는 스포일러 글자를 화면에 아예 넣지 않는다
      nodes.push(
        <button
          key={start}
          type="button"
          className="spoiler"
          onClick={() => setRevealed((current) => new Set(current).add(spoiler))}
        >
          스포일러 · 눌러서 보기
        </button>,
      )
    }
  }

  return (
    <>
      <p className="review-text">{nodes}</p>
      {unmatched.length > 0 && (
        <p className="evidence-unmatched">
          {hasSpoiler ? (
            // 찾지 못한 구절이 스포일러 안의 내용일 수 있어서 글자를 따로 보여 주지 않는다
            <>원문에서 위치를 찾지 못한 근거 구절이 {unmatched.length}개 있어요. 스포일러가 있는 리뷰라 구절은 표시하지 않아요.</>
          ) : (
            <>
              원문에서 위치를 찾지 못해 강조하지 않은 근거 구절:{' '}
              {unmatched.map((phrase, index) => (
                <Fragment key={index}>
                  {index > 0 && ', '}
                  <q>{phrase}</q>
                </Fragment>
              ))}
            </>
          )}
        </p>
      )}
    </>
  )
}

function PieceView({ piece, tone }: { piece: Piece; tone: Tone }) {
  const classes = [
    piece.bold && 'rt-b',
    piece.italic && 'rt-i',
    piece.underline && 'rt-u',
    piece.strike && 'rt-s',
    piece.heading && 'rt-h',
    piece.code && 'rt-code',
    piece.quote && 'rt-quote',
  ].filter(Boolean)
  const body = classes.length > 0 ? <span className={classes.join(' ')}>{piece.text}</span> : piece.text
  return piece.marked ? <mark className={tone}>{body}</mark> : <>{body}</>
}
