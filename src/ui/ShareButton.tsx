import { useEffect, useState } from 'react'
import { ShareIcon } from './icons'

export function ShareButton() {
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 4000)
    return () => window.clearTimeout(timer)
  }, [message])

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}`
    try {
      if (navigator.share) await navigator.share({ title: 'JEC World', url })
      else {
        await navigator.clipboard.writeText(url)
        setMessage('Link copied')
      }
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof Error && error.name === 'AbortError') return
      setMessage(`Copy this link: ${url}`)
    }
  }

  return (
    <div className="share">
      <button type="button" className="button card" onClick={share} data-testid="share">
        <ShareIcon />
        <span>Share</span>
      </button>
      <p className="share__status" role="status" data-testid="share-status">
        {message}
      </p>
    </div>
  )
}
