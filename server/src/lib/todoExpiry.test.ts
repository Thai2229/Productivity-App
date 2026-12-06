import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  EXPIRY_MS,
  expiryCutoff,
  isExpiredTodo,
  purgeExpiredTodos,
  type ExpiryTodo,
  type TodoExpiryStore,
} from './todoExpiry.js'

const HOUR = 60 * 60 * 1000
const NOW = new Date('2026-06-15T12:00:00.000Z')

function todo(status: string, completedAt: string | Date | null): ExpiryTodo {
  return { status, completedAt }
}

function ago(ms: number) {
  return new Date(NOW.getTime() - ms)
}

describe('EXPIRY_MS and expiryCutoff', () => {
  test('is exactly 24 hours in milliseconds', () => {
    assert.equal(EXPIRY_MS, 86_400_000)
  })

  test('cutoff is now minus 24h and does not change now', () => {
    const now = new Date(NOW.getTime())
    assert.equal(expiryCutoff(now).toISOString(), '2026-06-14T12:00:00.000Z')
    assert.equal(now.getTime(), NOW.getTime())
  })

  test('cutoff is a new Date object', () => {
    assert.notEqual(expiryCutoff(NOW), NOW)
  })

  test('is 24h of epoch time across a DST change in any time zone', () => {
    const original = process.env.TZ
    try {
      for (const tz of ['UTC', 'America/New_York', 'Europe/London', 'Australia/Lord_Howe', 'Pacific/Auckland']) {
        process.env.TZ = tz
        // US spring-forward day: 2026-03-08
        const now = new Date('2026-03-08T20:00:00.000Z')
        assert.equal(now.getTime() - expiryCutoff(now).getTime(), 86_400_000, tz)
        assert.equal(expiryCutoff(now).toISOString(), '2026-03-07T20:00:00.000Z', tz)
        // US fall-back day: 2026-11-01
        const fall = new Date('2026-11-01T20:00:00.000Z')
        assert.equal(fall.getTime() - expiryCutoff(fall).getTime(), 86_400_000, tz)
      }
    } finally {
      if (original === undefined) {
        delete process.env.TZ
      } else {
        process.env.TZ = original
      }
    }
  })
})

describe('isExpiredTodo', () => {
  test('PAST completed exactly 24h ago is expired (inclusive)', () => {
    assert.equal(isExpiredTodo(todo('PAST', ago(24 * HOUR)), NOW), true)
  })

  test('PAST completed 1 ms short of 24h is not expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', ago(24 * HOUR - 1)), NOW), false)
  })

  test('PAST completed 24h and 1 ms ago is expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', ago(24 * HOUR + 1)), NOW), true)
  })

  test('PAST completed long ago is expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', '2020-01-01T00:00:00.000Z'), NOW), true)
  })

  test('PAST completed just now is not expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', NOW), NOW), false)
  })

  test('completedAt in the future (clock skew) is not expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', new Date(NOW.getTime() + HOUR)), NOW), false)
  })

  test('CURRENT is never expired, whatever completedAt says', () => {
    assert.equal(isExpiredTodo(todo('CURRENT', null), NOW), false)
    assert.equal(isExpiredTodo(todo('CURRENT', ago(100 * 24 * HOUR)), NOW), false)
    assert.equal(isExpiredTodo(todo('CURRENT', ago(24 * HOUR)), NOW), false)
  })

  test('PAST with null completedAt (legacy row) is not expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', null), NOW), false)
  })

  test('unknown status is not expired', () => {
    assert.equal(isExpiredTodo(todo('ARCHIVED', ago(48 * HOUR)), NOW), false)
  })

  test('completedAt as an ISO string and as a Date give the same answer', () => {
    const exact = ago(24 * HOUR)
    const short = ago(24 * HOUR - 1)
    assert.equal(isExpiredTodo(todo('PAST', exact.toISOString()), NOW), true)
    assert.equal(isExpiredTodo(todo('PAST', exact), NOW), true)
    assert.equal(isExpiredTodo(todo('PAST', short.toISOString()), NOW), false)
    assert.equal(isExpiredTodo(todo('PAST', short), NOW), false)
  })

  test('an invalid date string is not expired', () => {
    assert.equal(isExpiredTodo(todo('PAST', 'not a date'), NOW), false)
  })

  test('moved back to CURRENT then to PAST again: the fresh completedAt restarts the clock', () => {
    // first completion was 3 days ago, but the todo was brought back and finished again 2h ago
    const firstCompletion = ago(72 * HOUR)
    assert.equal(isExpiredTodo(todo('PAST', firstCompletion), NOW), true)
    assert.equal(isExpiredTodo(todo('CURRENT', null), NOW), false)
    const secondCompletion = ago(2 * HOUR)
    assert.equal(isExpiredTodo(todo('PAST', secondCompletion), NOW), false)
    // and it expires a further 24h after the second completion
    const later = new Date(secondCompletion.getTime() + 24 * HOUR)
    assert.equal(isExpiredTodo(todo('PAST', secondCompletion), new Date(later.getTime() - 1)), false)
    assert.equal(isExpiredTodo(todo('PAST', secondCompletion), later), true)
  })

  test('uses epoch time only: same answer in every time zone, across DST', () => {
    const original = process.env.TZ
    try {
      for (const tz of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata']) {
        process.env.TZ = tz
        const now = new Date('2026-03-08T20:00:00.000Z')
        const done = new Date(now.getTime() - 86_400_000)
        assert.equal(isExpiredTodo(todo('PAST', done), now), true, tz)
        assert.equal(isExpiredTodo(todo('PAST', new Date(done.getTime() + 1)), now), false, tz)
        assert.equal(isExpiredTodo(todo('PAST', done.toISOString()), now), true, tz)
      }
    } finally {
      if (original === undefined) {
        delete process.env.TZ
      } else {
        process.env.TZ = original
      }
    }
  })

  test('does not change the todo', () => {
    const item = todo('PAST', ago(48 * HOUR))
    const copy = { ...item }
    isExpiredTodo(item, NOW)
    assert.deepEqual(item, copy)
  })
})

function fakeStore(count: number) {
  const calls: { userId: string; cutoff: Date }[] = []
  const store: TodoExpiryStore = {
    async deleteExpired(userId, cutoff) {
      calls.push({ userId, cutoff })
      return count
    },
  }
  return { store, calls }
}

describe('purgeExpiredTodos', () => {
  test('calls deleteExpired exactly once with the user and the cutoff, and returns the count', async () => {
    const { store, calls } = fakeStore(7)
    const result = await purgeExpiredTodos(store, 'me', NOW)
    assert.deepEqual(result, { count: 7 })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].userId, 'me')
    assert.equal(calls[0].cutoff.toISOString(), '2026-06-14T12:00:00.000Z')
  })

  test('nothing expired: count 0', async () => {
    const { store, calls } = fakeStore(0)
    assert.deepEqual(await purgeExpiredTodos(store, 'me', NOW), { count: 0 })
    assert.equal(calls.length, 1)
  })

  test('a store failure propagates (route can answer 500)', async () => {
    const store: TodoExpiryStore = {
      async deleteExpired() {
        throw new Error('db down')
      },
    }
    await assert.rejects(() => purgeExpiredTodos(store, 'me', NOW), /db down/)
  })

  test('works against an in-memory store that honours userId and the PAST/lte rule', async () => {
    const rows = [
      { id: 'a', userId: 'me', status: 'PAST', completedAt: ago(30 * HOUR) },
      { id: 'b', userId: 'me', status: 'PAST', completedAt: ago(24 * HOUR) },
      { id: 'c', userId: 'me', status: 'PAST', completedAt: ago(24 * HOUR - 1) },
      { id: 'd', userId: 'me', status: 'PAST', completedAt: null as Date | null },
      { id: 'e', userId: 'me', status: 'CURRENT', completedAt: ago(90 * HOUR) },
      { id: 'f', userId: 'other', status: 'PAST', completedAt: ago(90 * HOUR) },
    ]
    const store: TodoExpiryStore = {
      async deleteExpired(userId, cutoff) {
        let deleted = 0
        for (let i = rows.length - 1; i >= 0; i--) {
          const row = rows[i]
          if (
            row.userId === userId &&
            row.status === 'PAST' &&
            row.completedAt !== null &&
            row.completedAt.getTime() <= cutoff.getTime()
          ) {
            rows.splice(i, 1)
            deleted += 1
          }
        }
        return deleted
      },
    }
    const result = await purgeExpiredTodos(store, 'me', NOW)
    assert.equal(result.count, 2)
    assert.deepEqual(rows.map((row) => row.id), ['c', 'd', 'e', 'f'])
    // the store rule and the pure rule agree
    assert.equal(isExpiredTodo(todo('PAST', ago(24 * HOUR)), NOW), true)
  })
})

describe('purgeExpiredTodos with a missing user id', () => {
  test('deletes nothing and never calls the store', async () => {
    let calls = 0
    const store = {
      async deleteExpired() {
        calls += 1
        return 5
      },
    }
    for (const bad of ['', undefined, null, 7] as unknown[]) {
      assert.deepEqual(await purgeExpiredTodos(store, bad as string, NOW), { count: 0 })
    }
    assert.equal(calls, 0)
  })
})
