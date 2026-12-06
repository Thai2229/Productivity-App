import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { isExpiredTodo, visibleTodos, msUntilExpiry, expiryLabel, type ExpiryTodo } from './todoExpiry.ts'

const MIN = 60 * 1000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const NOW = new Date('2026-06-15T12:00:00.000Z')

function ago(ms: number) {
  return new Date(NOW.getTime() - ms).toISOString()
}

let counter = 0
function make(status: 'CURRENT' | 'PAST', completedAt: string | null) {
  counter += 1
  return { id: 'id' + counter, title: 'T' + counter, status, completedAt }
}

describe('isExpiredTodo', () => {
  test('PAST exactly 24h old is expired, 1 ms before is not', () => {
    assert.equal(isExpiredTodo(make('PAST', ago(DAY)), NOW), true)
    assert.equal(isExpiredTodo(make('PAST', ago(DAY - 1)), NOW), false)
    assert.equal(isExpiredTodo(make('PAST', ago(DAY + 1)), NOW), true)
  })

  test('CURRENT is never expired, even with an old completedAt', () => {
    assert.equal(isExpiredTodo(make('CURRENT', null), NOW), false)
    assert.equal(isExpiredTodo(make('CURRENT', ago(10 * DAY)), NOW), false)
  })

  test('PAST with null completedAt (legacy) is not expired', () => {
    assert.equal(isExpiredTodo(make('PAST', null), NOW), false)
  })

  test('invalid date string and future completedAt are not expired', () => {
    assert.equal(isExpiredTodo(make('PAST', 'garbage'), NOW), false)
    assert.equal(isExpiredTodo(make('PAST', ago(-HOUR)), NOW), false)
  })

  test('brought back then finished again: fresh completedAt restarts the 24h', () => {
    assert.equal(isExpiredTodo(make('PAST', ago(3 * DAY)), NOW), true)
    assert.equal(isExpiredTodo(make('PAST', ago(HOUR)), NOW), false)
    const later = new Date(NOW.getTime() + 23 * HOUR - 1)
    assert.equal(isExpiredTodo(make('PAST', ago(HOUR)), later), false)
    assert.equal(isExpiredTodo(make('PAST', ago(HOUR)), new Date(NOW.getTime() + 23 * HOUR)), true)
  })

  test('time zone and DST independent (epoch ms only)', () => {
    const original = process.env.TZ
    try {
      for (const tz of ['UTC', 'America/New_York', 'Europe/London', 'Pacific/Auckland']) {
        process.env.TZ = tz
        // spans the US spring-forward change: still exactly 86,400,000 ms
        const now = new Date('2026-03-08T20:00:00.000Z')
        const done = new Date(now.getTime() - 86_400_000).toISOString()
        const almost = new Date(now.getTime() - 86_399_999).toISOString()
        assert.equal(isExpiredTodo(make('PAST', done), now), true, tz)
        assert.equal(isExpiredTodo(make('PAST', almost), now), false, tz)
        assert.equal(msUntilExpiry(make('PAST', almost), now), 1, tz)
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

describe('visibleTodos', () => {
  test('empty list gives empty list', () => {
    assert.deepEqual(visibleTodos([], NOW), [])
  })

  test('drops expired ones, keeps order and extra fields', () => {
    const a = make('CURRENT', null)
    const b = make('PAST', ago(2 * DAY))
    const c = make('PAST', ago(HOUR))
    const d = make('PAST', null)
    const e = make('PAST', ago(DAY))
    assert.deepEqual(visibleTodos([a, b, c, d, e], NOW), [a, c, d])
  })

  test('does not change the input list and returns a new array', () => {
    const list = [make('PAST', ago(2 * DAY)), make('CURRENT', null)]
    const copy = [...list]
    const result = visibleTodos(list, NOW)
    assert.deepEqual(list, copy)
    assert.equal(list.length, 2)
    assert.notEqual(result, list)
    assert.equal(visibleTodos([make('CURRENT', null)], NOW).length, 1)
  })

  test('handles 10,000 todos', () => {
    const list: ExpiryTodo[] = []
    for (let i = 0; i < 10000; i++) {
      list.push(make('PAST', i % 2 === 0 ? ago(2 * DAY) : ago(HOUR)))
    }
    assert.equal(visibleTodos(list, NOW).length, 5000)
  })
})

describe('msUntilExpiry', () => {
  test('null for CURRENT and for legacy PAST without completedAt', () => {
    assert.equal(msUntilExpiry(make('CURRENT', null), NOW), null)
    assert.equal(msUntilExpiry(make('CURRENT', ago(HOUR)), NOW), null)
    assert.equal(msUntilExpiry(make('PAST', null), NOW), null)
  })

  test('counts down from 24h', () => {
    assert.equal(msUntilExpiry(make('PAST', ago(0)), NOW), DAY)
    assert.equal(msUntilExpiry(make('PAST', ago(19 * HOUR)), NOW), 5 * HOUR)
    assert.equal(msUntilExpiry(make('PAST', ago(DAY - 1)), NOW), 1)
  })

  test('0 at exactly 24h and clamped to 0 once past it', () => {
    assert.equal(msUntilExpiry(make('PAST', ago(DAY)), NOW), 0)
    assert.equal(msUntilExpiry(make('PAST', ago(5 * DAY)), NOW), 0)
  })

  test('invalid date gives null', () => {
    assert.equal(msUntilExpiry(make('PAST', 'garbage'), NOW), null)
  })
})

describe('expiryLabel', () => {
  const cases: [number, string][] = [
    [5 * HOUR, 'clears in 5h'],
    [5 * HOUR + 30 * MIN, 'clears in 5h'],
    [24 * HOUR, 'clears in 24h'],
    [HOUR, 'clears in 1h'],
    [HOUR - 1, 'clears in 59m'],
    [42 * MIN, 'clears in 42m'],
    [42 * MIN + 59_999, 'clears in 42m'],
    [MIN, 'clears in 1m'],
    [MIN - 1, 'clears in under 1m'],
    [1, 'clears in under 1m'],
    [0, 'clears in under 1m'],
    [-5000, 'clears in under 1m'],
  ]
  for (const [ms, label] of cases) {
    test(ms + ' ms -> ' + label, () => {
      assert.equal(expiryLabel(ms), label)
    })
  }
})
