let query: MediaQueryList | undefined

/** Whether the visitor asked their device for little motion. Asked for every picture, so one list serves everybody. */
export const wantsCalm = () => (query ??= window.matchMedia('(prefers-reduced-motion: reduce)')).matches
