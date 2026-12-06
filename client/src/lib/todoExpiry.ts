// Must stay dependency-free (no imports) so node:test can run it.
// A task in Past clears 24 hours after completedAt; keep in step with server/src/lib/todoExpiry.ts
const EXPIRY_MS = 24 * 60 * 60 * 1000
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

export type ExpiryTodo = {
  status: 'CURRENT' | 'PAST'
  completedAt: string | null
}

// Milliseconds left before the task clears; null when it has no countdown
export function msUntilExpiry(todo: ExpiryTodo, now: Date): number | null {
  if (todo.status !== 'PAST' || todo.completedAt === null) {
    return null
  }
  const done = new Date(todo.completedAt).getTime()
  if (Number.isNaN(done)) {
    return null
  }
  return Math.max(0, done + EXPIRY_MS - now.getTime())
}

export function isExpiredTodo(todo: ExpiryTodo, now: Date): boolean {
  return msUntilExpiry(todo, now) === 0
}

export function visibleTodos<T extends ExpiryTodo>(todos: T[], now: Date): T[] {
  return todos.filter((todo) => !isExpiredTodo(todo, now))
}

export function expiryLabel(ms: number): string {
  if (ms >= HOUR) {
    return 'clears in ' + Math.floor(ms / HOUR) + 'h'
  }
  if (ms >= MINUTE) {
    return 'clears in ' + Math.floor(ms / MINUTE) + 'm'
  }
  return 'clears in under 1m'
}
