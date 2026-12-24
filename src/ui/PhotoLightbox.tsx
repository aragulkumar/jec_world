import { useEffect, useRef, useState } from 'react'
import { photoUrl, type BuildingPhoto } from '../data/campus'
import { CloseIcon, NextIcon, PreviousIcon } from './icons'

interface PhotoLightboxProps {
  photos: BuildingPhoto[]
  startIndex: number
  title: string
  onClose: () => void
}

const SWIPE_PX = 48

export function PhotoLightbox({ photos, startIndex, title, onClose }: PhotoLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const swipeStart = useRef<number | null>(null)
  const [index, setIndex] = useState(startIndex)
  const photo = photos[index]
  const step = (delta: number) => setIndex((current) => (current + delta + photos.length) % photos.length)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="lightbox"
      aria-label={`Photos of ${title}`}
      data-testid="photo-lightbox"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') step(-1)
        if (event.key === 'ArrowRight') step(1)
      }}
    >
      <figure className="lightbox__figure">
        <img
          src={photoUrl(photo.src)}
          alt={photo.alt}
          draggable={false}
          onPointerDown={(event) => {
            swipeStart.current = event.clientX
          }}
          onPointerUp={(event) => {
            const start = swipeStart.current
            swipeStart.current = null
            if (start === null || photos.length < 2) return
            const moved = event.clientX - start
            if (Math.abs(moved) > SWIPE_PX) step(moved > 0 ? -1 : 1)
          }}
        />
        <figcaption aria-live="polite">
          {photo.caption ?? title}
          <span>
            {index + 1} of {photos.length}
          </span>
        </figcaption>
      </figure>
      <div className="lightbox__controls">
        {photos.length > 1 && (
          <button type="button" className="icon-button" onClick={() => step(-1)} aria-label="Previous photo" data-testid="lightbox-prev">
            <PreviousIcon />
          </button>
        )}
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close photo viewer" data-testid="lightbox-close">
          <CloseIcon />
        </button>
        {photos.length > 1 && (
          <button type="button" className="icon-button" onClick={() => step(1)} aria-label="Next photo" data-testid="lightbox-next">
            <NextIcon />
          </button>
        )}
      </div>
    </dialog>
  )
}
