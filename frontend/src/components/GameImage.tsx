import { useState, type ReactNode } from 'react'

interface Props {
  src: string
  alt: string
  className?: string
  /** 이미지를 못 불러왔을 때(주소가 비었거나 실패) 대신 보일 것. 없으면 아무것도 보이지 않는다 */
  fallback?: ReactNode
  lazy?: boolean
}

/** 게임 대표 이미지. 못 불러오면 깨진 그림 대신 fallback을 보인다(설계서 4-9절: 실패하면 게임 영문 이름) */
export function GameImage({ src, alt, className, fallback = null, lazy = false }: Props) {
  // 실패한 주소를 기억한다. 주소가 바뀌면(다른 게임) 다시 불러 본다
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) return <>{fallback}</>
  return <img className={className} src={src} alt={alt} loading={lazy ? 'lazy' : undefined} onError={() => setFailedSrc(src)} />
}
