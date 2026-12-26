/** Lets Node load the extensionless relative imports and the plain JSON imports that Vite and tsc accept. */
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('.') || !context.parentURL?.includes('/src/')) return next(specifier, context)
    if (specifier.endsWith('.json')) return { ...next(specifier, context), importAttributes: { ...context.importAttributes, type: 'json' } }
    return next(/\.[a-z]+$/.test(specifier) ? specifier : `${specifier}.ts`, context)
  },
})
