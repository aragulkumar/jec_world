interface SceneMessageProps {
  title: string
  text: string
  /** errors offer a reload and interrupt screen readers */
  error?: boolean
}

export function SceneMessage({ title, text, error = false }: SceneMessageProps) {
  return (
    <div className="stage__fallback" role={error ? 'alert' : 'status'} data-testid={error ? 'scene-error' : 'scene-loading'}>
      <strong>{title}</strong>
      <span>{text}</span>
      {error && (
        <button type="button" className="button card" onClick={() => window.location.reload()}>
          Reload
        </button>
      )}
    </div>
  )
}
