import type { ReactNode } from 'react'

interface SceneMessageProps {
  title: string
  text: string
  /** errors interrupt screen readers */
  error?: boolean
  /** a button for what can be done instead */
  children?: ReactNode
}

export function SceneMessage({ title, text, error = false, children }: SceneMessageProps) {
  return (
    <div className="stage__fallback" role={error ? 'alert' : 'status'} data-testid={error ? 'scene-error' : 'scene-loading'}>
      <strong>{title}</strong>
      <span>{text}</span>
      {children}
    </div>
  )
}
