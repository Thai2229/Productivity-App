// The order the person has dragged their habits into. It is saved on this device only
// (like the menu order), so nothing goes to the server. Must stay dependency-free (node:test runs it).

export const HABIT_ORDER_KEY = 'habitOrder'

// Saved ids first, in saved order; habits that are not saved yet go at the end; ids of deleted habits drop out
export function applyHabitOrder<T extends { id: string }>(habits: T[], savedIds: unknown): T[] {
  if (!Array.isArray(savedIds)) {
    return [...habits]
  }
  const byId = new Map<string, T>()
  for (const habit of habits) {
    byId.set(habit.id, habit)
  }
  const placed = new Set<string>()
  const result: T[] = []
  for (const id of savedIds) {
    if (typeof id === 'string' && byId.has(id) && !placed.has(id)) {
      placed.add(id)
      result.push(byId.get(id) as T)
    }
  }
  for (const habit of habits) {
    if (!placed.has(habit.id)) {
      result.push(habit)
    }
  }
  return result
}

// Takes fromId out and puts it where toId is (like arrayMove); unknown ids change nothing
export function moveHabitId(ids: string[], fromId: string, toId: string): string[] {
  const next = [...ids]
  const from = next.indexOf(fromId)
  const to = next.indexOf(toId)
  if (from === -1 || to === -1 || from === to) {
    return next
  }
  next.splice(from, 1)
  next.splice(to, 0, fromId)
  return next
}

export function parseSavedHabitOrder(raw: string | null): string[] {
  try {
    const saved: unknown = JSON.parse(raw || 'null')
    if (!Array.isArray(saved)) {
      return []
    }
    return saved.filter((id): id is string => typeof id === 'string')
  } catch {
    return []
  }
}
