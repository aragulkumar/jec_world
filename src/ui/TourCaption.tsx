import { useState, useSyncExternalStore } from 'react'
import { flightCaption } from './flightCaption'

/** Names the place the tour is over, fading in and out. */
export function TourCaption() {
  const caption = useSyncExternalStore(flightCaption.subscribe, flightCaption.get)
  // The last name stays in place while it fades out.
  const [shown, setShown] = useState('')
  if (caption && caption !== shown) setShown(caption)
  return (
    <p className="tour-caption" role="status" data-on={caption !== null} data-testid="tour-caption">
      {shown}
    </p>
  )
}
