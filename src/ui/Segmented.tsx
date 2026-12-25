import type { ReactNode } from 'react'

interface SegmentedProps<T extends string> {
  label: string
  value: T
  /** value, name and a sign for it, which small screens show in place of the name */
  options: ReadonlyArray<readonly [T, string, ReactNode]>
  onChange: (value: T) => void
  testId: string
}

export function Segmented<T extends string>({ label, value, options, onChange, testId }: SegmentedProps<T>) {
  return (
    <div className="segmented card" role="group" aria-label={label} data-testid={testId}>
      {options.map(([option, text, icon]) => (
        <button
          key={option}
          type="button"
          className="segmented__option"
          aria-label={text}
          title={text}
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          data-testid={`${testId}-${option}`}
        >
          <span className="segmented__icon">{icon}</span>
          <span className="segmented__text">{text}</span>
        </button>
      ))}
    </div>
  )
}
