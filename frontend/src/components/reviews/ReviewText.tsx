import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { checkEvidence, cutPieces, markSegments, markSegmentsByTone, plainPhrase, type MarkTone, type Piece } from '../../lib/evidence'
import { NO_SPOILERS, openSpoilersFor, parseSteamMarkup, type Revealed } from '../../lib/steamMarkup'
import type { Evidence } from '../../api/types'

export type Tone = MarkTone

/** 구절마다 색이 다른 강조(상황별 리뷰). key는 그 구절의 요소 코드로, 강조에 data-asp로 단다 */
export interface ToneLabelInput {
  evidence: Evidence
  tone: Tone
  key: string
}

interface Props {
  text: string
  /** 강조할 근거 구절(명세 1-10). 없으면 원문만 보여 준다 */
  evidence?: Evidence[]
  /** 주면 evidence·tone 대신 이것으로 칠한다. 구절마다 색이 다르다(설계서 4-8절 (마) 상황별 리뷰) */
  labels?: ToneLabelInput[]
  /** p 태그에 덧붙일 클래스 */
  className?: string
  tone?: Tone
  /**
   * 고른 구절. 그 구절의 강조에만 picked 클래스를 더한다(v3 577행). 'all'이면 모든 강조에 더한다(보통 구절 줄).
   * 위치가 없거나 틀린 구절이면 아무것도 더하지 않는다(위치를 지어내지 않는다)
   */
  picked?: Evidence | 'all'
}

const NONE: Evidence[] = []

/**
 * 리뷰 원문. Steam 마크업을 안전하게 그리고, 서버가 준 근거 구절 위치(start·end, 마크업을 지우기 전 원문 기준)로 강조한다(명세 1-10절).
 * 글자로 원문을 다시 찾지 않는다. 같은 구절이 여러 번 있어도 서버가 준 한 곳만 칠한다.
 * 위치가 null인 구절과 위치가 맞지 않는 구절은 강조하지 않고 구절만 따로 적는다. 위치가 맞지 않으면 콘솔에도 남긴다.
 * 스포일러는 펼치기 전까지 글자를 화면에 넣지 않는다. 스포일러가 있는 리뷰에서는 따로 적는 구절도 글자 대신 개수만 적는다.
 */
export function ReviewText({ text, evidence = NONE, labels, tone = 'neutral', className, picked }: Props) {
  // 펼침 기록에 리뷰 글을 함께 둔다. 같은 자리에서 다른 리뷰로 바뀌면 첫 화면부터 닫혀 있다(ISSUE-058)
  const [revealed, setRevealed] = useState<Revealed>({ text, ids: NO_SPOILERS })
  const open = openSpoilersFor(revealed, text)
  return (
    <ReviewTextView
      text={text}
      evidence={evidence}
      labels={labels}
      tone={tone}
      className={className}
      picked={picked}
      open={open}
      onReveal={(spoiler) => setRevealed((current) => ({ text, ids: new Set(openSpoilersFor(current, text)).add(spoiler) }))}
    />
  )
}

interface ViewProps extends Props {
  /** 펼쳐진 스포일러 묶음 번호 */
  open: ReadonlySet<number>
  onReveal: (spoiler: number) => void
}

/** 펼침 상태를 밖에서 받는 그리기 부분. 상태가 없어 펼친 뒤의 모습도 그대로 시험할 수 있다 */
export function ReviewTextView({ text, evidence: plainEvidence = NONE, labels, tone = 'neutral', className, picked, open, onReveal }: ViewProps) {
  const { pieces, unmatched, hiddenCount, shown, invalid, hasSpoiler, pickedRange } = useMemo(() => {
    const segments = parseSteamMarkup(text)
    // 구절마다 색이 있으면 그 구절들로 위치를 대어 본다. 위치가 없거나 틀린 구절의 처리는 한 가지 색일 때와 같다
    const evidence = labels ? labels.map((label) => label.evidence) : plainEvidence
    const check = checkEvidence(text, evidence)
    // 위치가 틀린 구절도 칠할 수 없으므로 위치 없는 구절과 같이 따로 적는다(받은 순서대로)
    const unmatched = evidence.filter((item) => check.unplaced.includes(item) || check.invalid.some((bad) => bad.evidence === item))
    // 마크업 기호를 빼고 적는다. 구절 자체에 스포일러 태그가 있으면 글자를 적지 않는다(null)
    const notes = unmatched.map((item) => plainPhrase(item.text))
    // 고른 구절이 '위치가 맞는 구절'일 때만 그 범위를 쓴다. 받은 구절 가운데 바로 그 구절이어야 한다
    // (위치 숫자만 같은 다른 구절로 대신하지 않는다: 위치가 틀린 구절을 골랐을 때 엉뚱한 곳에 표시하지 않게)
    const pickedRange = picked === undefined || picked === 'all' ? null : (check.placed.find((item) => item.evidence === picked)?.range ?? null)
    const marked = labels
      ? markSegmentsByTone(segments, placedLabels(labels, check.placed.map((item) => item.evidence)).map((label, index) => ({ range: check.placed[index].range, tone: label.tone, key: label.key })))
      : markSegments(
          segments,
          check.placed.map((item) => item.range),
        )
    return {
      // 겹치거나 맞닿은 구절은 한 덩어리로 칠해지므로, 고른 구절의 경계에서 한 번 더 잘라 그 자리만 표시한다
      pieces: pickedRange ? cutPieces(marked, pickedRange) : marked,
      unmatched,
      hiddenCount: notes.filter((note) => note === null).length,
      shown: notes.filter((note): note is string => note !== null && note.trim() !== ''),
      invalid: check.invalid,
      hasSpoiler: segments.some((segment) => segment.spoiler !== null),
      pickedRange,
    }
  }, [text, plainEvidence, labels, picked])
  const isPicked = (piece: Piece) =>
    piece.marked && (picked === 'all' || (pickedRange !== null && piece.sourceStart !== null && piece.sourceStart >= pickedRange[0] && piece.sourceStart < pickedRange[1]))

  useEffect(() => {
    // 구절 글자는 리뷰 내용이라 남기지 않는다(스포일러일 수 있음). 이유와 위치만 남긴다
    for (const { evidence: item, reason } of invalid) console.warn(`[근거 구절 위치 이상] ${reason}: start=${item.start}, end=${item.end}, 원문 길이 ${text.length}`)
  }, [invalid, text.length])

  const nodes: ReactNode[] = []
  for (let index = 0; index < pieces.length; ) {
    const spoiler = pieces[index].spoiler
    if (spoiler === null) {
      nodes.push(<PieceView key={index} piece={pieces[index]} tone={tone} picked={isPicked(pieces[index])} />)
      index += 1
      continue
    }
    const start = index
    while (index < pieces.length && pieces[index].spoiler === spoiler) index += 1
    if (open.has(spoiler)) {
      nodes.push(
        <span key={start} className="spoiler-open">
          {pieces.slice(start, index).map((piece, offset) => (
            <PieceView key={offset} piece={piece} tone={tone} picked={isPicked(piece)} />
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
          onClick={() => onReveal(spoiler)}
        >
          스포일러 · 눌러서 보기
        </button>,
      )
    }
  }

  return (
    <>
      <p className={className ? `review-text ${className}` : 'review-text'}>{nodes}</p>
      {unmatched.length > 0 && (
        <p className="evidence-unmatched">
          {hasSpoiler ? (
            // 찾지 못한 구절이 스포일러 안의 내용일 수 있어서 글자를 따로 보여 주지 않는다
            <>원문에서 위치를 찾지 못한 근거 구절이 {unmatched.length}개 있어요. 스포일러가 있는 리뷰라 구절은 표시하지 않아요.</>
          ) : (
            <>
              {shown.length > 0 && (
                <>
                  원문에서 위치를 찾지 못해 강조하지 않은 근거 구절:{' '}
                  {shown.map((phrase, index) => (
                    <Fragment key={index}>
                      {index > 0 && ', '}
                      <q>{phrase}</q>
                    </Fragment>
                  ))}
                </>
              )}
              {/* 구절 글자에 스포일러 태그가 있으면 숨긴 내용일 수 있어 글자를 적지 않는다 */}
              {hiddenCount > 0 && <>{shown.length > 0 && ' · '}스포일러 표시가 들어 있는 근거 구절 {hiddenCount}개는 표시하지 않아요.</>}
            </>
          )}
        </p>
      )}
    </>
  )
}

/**
 * 칠할 수 있는 구절(받은 순서)마다 그 라벨을 짝짓는다. 구절 객체로 찾지 않고 순서대로 짝짓는다:
 * 같은 구절 객체를 두 라벨이 함께 써도 두 라벨이 모두 남는다(마지막 라벨로 덮이지 않게)
 */
function placedLabels(labels: readonly ToneLabelInput[], placed: readonly Evidence[]): ToneLabelInput[] {
  const result: ToneLabelInput[] = []
  let from = 0
  for (const evidence of placed) {
    while (labels[from].evidence !== evidence) from += 1
    result.push(labels[from])
    from += 1
  }
  return result
}

function PieceView({ piece, tone, picked }: { piece: Piece; tone: Tone; picked: boolean }) {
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
  // 구절마다 색이 있으면(상황별 리뷰) 그 색과 요소 코드를 쓴다
  const color = piece.tone ?? tone
  return piece.marked ? (
    <mark className={picked ? `${color} picked` : color} data-asp={piece.keys?.join(' ')}>
      {body}
    </mark>
  ) : (
    <>{body}</>
  )
}
