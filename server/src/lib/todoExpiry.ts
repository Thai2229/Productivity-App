// A task in Past is deleted once it has been there 24 hours, counted from completedAt
export const EXPIRY_MS = 24 * 60 * 60 * 1000

export type ExpiryTodo = {
  status: string
  completedAt: string | Date | null
}

export type TodoExpiryStore = {
  // Deletes only rows owned by userId with status PAST and completedAt <= cutoff; returns the count
  deleteExpired(userId: string, cutoff: Date): Promise<number>
}

export function expiryCutoff(now: Date): Date {
  return new Date(now.getTime() - EXPIRY_MS)
}

export function isExpiredTodo(todo: ExpiryTodo, now: Date): boolean {
  if (todo.status !== 'PAST' || todo.completedAt === null) {
    return false
  }
  const done = new Date(todo.completedAt).getTime()
  return !Number.isNaN(done) && done <= expiryCutoff(now).getTime()
}

export async function purgeExpiredTodos(
  store: TodoExpiryStore,
  userId: string,
  now: Date,
): Promise<{ count: number }> {
  // A missing user id would make Prisma drop the userId filter and delete everyone's expired rows
  if (typeof userId !== 'string' || userId === '') {
    return { count: 0 }
  }
  return { count: await store.deleteExpired(userId, expiryCutoff(now)) }
}
