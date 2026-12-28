/** Which key was pressed. Keyboards drawn on a screen, and some remote ones, only tell what a key writes. */
export const codeOf = ({ code, key }: KeyboardEvent) =>
  code && code !== 'Unidentified' ? code : key === ' ' ? 'Space' : key.length === 1 ? `Key${key.toUpperCase()}` : key
