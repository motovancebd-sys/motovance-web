import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dhakaDay, periodStart, summarize } from '../src/util.ts'
const now = Date.parse('2026-03-10T10:00:00Z')
const o = (created_at, status, ...items) => ({ created_at, status, order_items: items.map(([name, qty, unit_price]) => ({ name, qty, unit_price })) })
const orders = [
  o('2026-03-09T18:30:00Z', 'delivered', ['Lock', 2, 500]),              // 10 March, 00:30 in Dhaka
  o('2026-03-09T17:30:00Z', 'confirmed', ['Light', 1, 300], ['Lock', 1, 500]), // 9 March, 23:30 in Dhaka
  o('2026-03-08T06:00:00Z', 'cancelled', ['Light', 9, 300]),
  o('2026-03-05T06:00:00Z', 'new', ['Foam', 4, null]),
  o('2026-01-20T06:00:00Z', 'delivered', ['Lock', 1, 450]),
]
test('days follow Bangladesh time', () => {
  assert.equal(dhakaDay('2026-03-09T18:30:00Z'), '2026-03-10')
  assert.equal(periodStart('today', now).toISOString(), '2026-03-09T18:00:00.000Z')
  assert.equal(periodStart('month', now).toISOString(), '2026-02-28T18:00:00.000Z')
  assert.deepEqual([summarize(orders, 'today', now).orders, summarize(orders, 'today', now).delivered.value], [1, 1000])
})
test('totals skip cancelled orders and flag missing prices', () => {
  const s = summarize(orders, '7', now)
  assert.deepEqual([s.orders, s.cancelled, s.unpriced, s.average], [3, 1, 1, 900])
  assert.deepEqual([s.delivered, s.open], [{ value: 1000, count: 1 }, { value: 800, count: 2 }])
  assert.deepEqual(s.top.map(t => [t.name, t.qty, t.value]), [['Foam', 4, 0], ['Lock', 3, 1500], ['Light', 1, 300]])
  assert.equal(s.buckets.length, 7)
  assert.equal(s.buckets.reduce((t, b) => t + b.value, 0), s.delivered.value + s.open.value)
})
test('all time groups by month without gaps', () => {
  const s = summarize(orders, 'all', now)
  assert.deepEqual(s.buckets.map(b => [b.key, b.value, b.orders]), [['2026-01', 450, 1], ['2026-02', 0, 0], ['2026-03', 1800, 3]])
  assert.equal(summarize([], 'all', now).average, null)
})
