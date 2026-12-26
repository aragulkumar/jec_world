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
/** The sun by its place in the sky: rising, high, sinking and on the horizon. */
export const MorningIcon = () => (
  <Icon>
    <path d="M4 18.500h16M7.500 14.500a4.500 4.500 0 0 1 9 0M12 4v3M5.200 7.700l1.900 1.900M18.800 7.700l-1.900 1.900" />
  </Icon>
)
export const NoonIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3.800" />
    <path d="M12 3.500v2.200M12 18.300v2.200M3.500 12h2.200M18.300 12h2.200M6 6l1.500 1.500M16.500 16.500 18 18M18 6l-1.500 1.500M7.500 16.500 6 18" />
  </Icon>
)
export const GoldenIcon = () => (
  <Icon>
    <circle cx="12" cy="11" r="3.800" />
    <path d="M4 19h16M12 3.500v1.500M4.800 11h1.500M17.700 11h1.500M6.900 5.900l1 1M17.100 5.900l-1 1" />
  </Icon>
)
export const SunsetIcon = () => (
  <Icon>
    <path d="M4 15.500h16M8 19.500h8M7.500 15.500a4.500 4.500 0 0 1 9 0M12 4v4m0 0-2-2m2 2 2-2" />
  </Icon>
)
export const NightIcon = () => (
  <Icon>
    <path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500Z" />
  </Icon>
)
