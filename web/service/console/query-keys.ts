import type { RouterUtils } from '@orpc/tanstack-query'
import type { ConsoleClient } from './index'
import { createTanstackQueryUtils } from '@orpc/tanstack-query'

function unreachableClient(): object {
  return new Proxy(
    () => {
      throw new Error(
        'Policies may only build Console query keys; call operations from a component.',
      )
    },
    { get: (_target, member) => (typeof member === 'string' ? unreachableClient() : undefined) },
  )
}

/**
 * Builds any Console query key from its path alone. Policies use it instead of `consoleQuery`,
 * which would keep every operation in the bundle.
 */
export const consoleQueryKeys = createTanstackQueryUtils(unreachableClient() as ConsoleClient, {
  path: ['console'],
}) as RouterUtils<ConsoleClient>
