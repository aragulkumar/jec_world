import type { ReactNode } from 'react'

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const ListIcon = () => (
  <Icon>
    <path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5" />
  </Icon>
)
export const ResetIcon = () => (
  <Icon>
    <path d="M4 12a8 8 0 0 1 13.7-5.6M18 3.5v3.2h-3.2M20 12a8 8 0 0 1-13.7 5.6M6 20.5v-3.2h3.2" />
    <circle cx="12" cy="12" r="2.2" />
  </Icon>
)
export const InfoIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="8.2" />
    <path d="M12 10.6v5.2M12 7.6v.2" />
  </Icon>
)
export const CloseIcon = () => (
  <Icon>
    <path d="m6 6 12 12M18 6 6 18" />
  </Icon>
)
export const PreviousIcon = () => (
  <Icon>
    <path d="m14.5 5-7 7 7 7" />
  </Icon>
)
export const NextIcon = () => (
  <Icon>
    <path d="m9.500 5 7 7-7 7" />
  </Icon>
)
export const DetailIcon = () => (
  <Icon>
    <path d="m12 4 8 4-8 4-8-4ZM4 12.500l8 4 8-4M4 16.500l8 4 8-4" />
  </Icon>
)
