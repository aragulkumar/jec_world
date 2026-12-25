import type { ReactNode } from 'react'

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="6.200" />
    <path d="m15.700 15.700 4.300 4.300" />
  </Icon>
)
export const SoundOnIcon = () => (
  <Icon>
    <path d="M4 9.500h3.500L12 6v12l-4.500-3.500H4Z" />
    <path d="M15.500 9a4 4 0 0 1 0 6M17.800 6.500a7.500 7.500 0 0 1 0 11" />
  </Icon>
)
export const SoundOffIcon = () => (
  <Icon>
    <path d="M4 9.500h3.500L12 6v12l-4.500-3.500H4Z" />
    <path d="m15.500 9.500 5 5m0-5-5 5" />
  </Icon>
)
export const ShareIcon = () => (
  <Icon>
    <path d="M12 15V4m0 0L8 8m4-4 4 4M6 12v7h12v-7" />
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
