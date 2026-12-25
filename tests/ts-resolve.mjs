/** Lets Node load the extensionless relative imports that Vite and tsc accept. */
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier) && context.parentURL?.includes('/src/')) {
      return next(`${specifier}.ts`, context)
    }
    return next(specifier, context)
  },
})
