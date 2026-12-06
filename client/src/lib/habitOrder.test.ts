import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { HABIT_ORDER_KEY, applyHabitOrder, moveHabitId, parseSavedHabitOrder } from './habitOrder.ts'

function habits(...ids: string[]) {
  return ids.map((id) => ({ id, name: 'Habit ' + id }))
}

function idsOf(list: { id: string }[]) {
  return list.map((habit) => habit.id)
}

describe('HABIT_ORDER_KEY', () => {
  test('is a stable non-empty storage key', () => {
    assert.equal(HABIT_ORDER_KEY, 'habitOrder')
  })
})

describe('applyHabitOrder', () => {
  test('empty habits give empty list for any saved value', () => {
    assert.deepEqual(applyHabitOrder([], ['a']), [])
    assert.deepEqual(applyHabitOrder([], null), [])
    assert.deepEqual(applyHabitOrder([], []), [])
  })

  test('empty saved list keeps the original order', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b', 'c'), [])), ['a', 'b', 'c'])
  })

  test('saved ids come first in saved order', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b', 'c'), ['c', 'a', 'b'])), ['c', 'a', 'b'])
  })

  test('returns the same habit objects, not copies', () => {
    const list = habits('a', 'b')
    const result = applyHabitOrder(list, ['b', 'a'])
    assert.equal(result[0], list[1])
    assert.equal(result[1], list[0])
  })

  test('a deleted habit id in the saved list is dropped', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'c'), ['c', 'gone', 'a'])), ['c', 'a'])
  })

  test('a new habit not in the saved list is appended', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b', 'new'), ['b', 'a'])), ['b', 'a', 'new'])
  })

  test('several new habits are appended in their original order', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('n1', 'a', 'n2', 'b', 'n3'), ['b', 'a'])), ['b', 'a', 'n1', 'n2', 'n3'])
  })

  test('duplicate saved ids are ignored (first one wins)', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b', 'c'), ['b', 'a', 'b', 'a'])), ['b', 'a', 'c'])
  })

  test('non-string entries in the saved list are ignored', () => {
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b'), [null, 5, { id: 'a' }, 'b', undefined])), ['b', 'a'])
  })

  for (const bad of [null, undefined, 'abc', 42, true, {}, { 0: 'b' }]) {
    test('non-array saved value ' + JSON.stringify(bad) + ' returns the original order', () => {
      assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b', 'c'), bad)), ['a', 'b', 'c'])
    })
  }

  test('never changes the input list or the saved list, and returns a new array', () => {
    const list = habits('a', 'b', 'c')
    const saved = ['c', 'x', 'c', 'a']
    const listCopy = [...list]
    const savedCopy = [...saved]
    const result = applyHabitOrder(list, saved)
    assert.deepEqual(list, listCopy)
    assert.deepEqual(saved, savedCopy)
    assert.notEqual(result, list)
    assert.notEqual(applyHabitOrder(list, null), list)
  })

  test('stable: applying the saved order to its own result changes nothing', () => {
    const saved = ['c', 'a']
    const once = applyHabitOrder(habits('a', 'b', 'c'), saved)
    const twice = applyHabitOrder(once, idsOf(once))
    assert.deepEqual(idsOf(twice), idsOf(once))
    assert.deepEqual(idsOf(applyHabitOrder(habits('a', 'b', 'c'), saved)), idsOf(once))
  })

  test('handles 5,000 habits fast, reversed by the saved order', () => {
    const ids: string[] = []
    for (let i = 0; i < 5000; i++) {
      ids.push('h' + i)
    }
    const started = Date.now()
    const result = applyHabitOrder(habits(...ids), [...ids].reverse())
    assert.ok(Date.now() - started < 1000)
    assert.equal(result.length, 5000)
    assert.equal(result[0].id, 'h4999')
    assert.equal(result[4999].id, 'h0')
  })
})

describe('moveHabitId', () => {
  test('moves forward to the target index (like arrayMove)', () => {
    assert.deepEqual(moveHabitId(['a', 'b', 'c', 'd'], 'a', 'c'), ['b', 'c', 'a', 'd'])
  })

  test('moves backward to the target index', () => {
    assert.deepEqual(moveHabitId(['a', 'b', 'c', 'd'], 'd', 'b'), ['a', 'd', 'b', 'c'])
  })

  test('moves to the first and last place', () => {
    assert.deepEqual(moveHabitId(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b'])
    assert.deepEqual(moveHabitId(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a'])
  })

  test('neighbour swap', () => {
    assert.deepEqual(moveHabitId(['a', 'b', 'c'], 'a', 'b'), ['b', 'a', 'c'])
  })

  test('same id returns an unchanged copy', () => {
    const ids = ['a', 'b']
    const result = moveHabitId(ids, 'a', 'a')
    assert.deepEqual(result, ['a', 'b'])
    assert.notEqual(result, ids)
  })

  test('unknown ids return an unchanged copy', () => {
    const ids = ['a', 'b']
    for (const [from, to] of [['x', 'a'], ['a', 'x'], ['x', 'y'], ['', 'a']]) {
      const result = moveHabitId(ids, from, to)
      assert.deepEqual(result, ['a', 'b'])
      assert.notEqual(result, ids)
    }
  })

  test('empty list gives empty list', () => {
    assert.deepEqual(moveHabitId([], 'a', 'b'), [])
  })

  test('does not change the input', () => {
    const ids = ['a', 'b', 'c']
    moveHabitId(ids, 'a', 'c')
    assert.deepEqual(ids, ['a', 'b', 'c'])
  })

  test('handles 5,000 ids', () => {
    const ids: string[] = []
    for (let i = 0; i < 5000; i++) {
      ids.push('h' + i)
    }
    const result = moveHabitId(ids, 'h0', 'h4999')
    assert.equal(result.length, 5000)
    assert.equal(result[4999], 'h0')
    assert.equal(result[0], 'h1')
  })
})

describe('parseSavedHabitOrder', () => {
  test('null gives []', () => {
    assert.deepEqual(parseSavedHabitOrder(null), [])
  })

  test('empty string and bad JSON give []', () => {
    assert.deepEqual(parseSavedHabitOrder(''), [])
    assert.deepEqual(parseSavedHabitOrder('{not json'), [])
    assert.deepEqual(parseSavedHabitOrder('["a",'), [])
  })

  test('valid array of strings is returned in order', () => {
    assert.deepEqual(parseSavedHabitOrder('["b","a","c"]'), ['b', 'a', 'c'])
    assert.deepEqual(parseSavedHabitOrder('[]'), [])
  })

  for (const raw of ['{"a":1}', '"abc"', '42', 'true', 'null']) {
    test('non-array JSON ' + raw + ' gives []', () => {
      assert.deepEqual(parseSavedHabitOrder(raw), [])
    })
  }

  test('non-string entries are dropped, strings kept in order', () => {
    assert.deepEqual(parseSavedHabitOrder('["a", 1, null, {"x":1}, ["b"], "c", true]'), ['a', 'c'])
  })

  test('unicode ids survive', () => {
    assert.deepEqual(parseSavedHabitOrder(JSON.stringify(['日本', '🔥', "a'b"])), ['日本', '🔥', "a'b"])
  })

  test('round-trips with JSON.stringify of a large list', () => {
    const ids: string[] = []
    for (let i = 0; i < 5000; i++) {
      ids.push('h' + i)
    }
    assert.deepEqual(parseSavedHabitOrder(JSON.stringify(ids)), ids)
  })
})
