import test from 'node:test'
import assert from 'node:assert/strict'
import { customerChat, due, findOrder, parcel } from '../src/util.ts'

const order = { order_no: 1007, customer_name: 'Karim Ahmed', phone: '01712345678', address: 'House 4, Road 2', district: 'Dhaka', note: '', status: 'new', delivery_fee: 60, order_items: [{ name: 'Alarm Cable Lock', qty: 2, unit_price: 500 }, { name: 'Handlebar Grips', qty: 1, unit_price: 350 }] }
const text = o => decodeURIComponent(customerChat(o).split('?text=')[1])

test('cash to collect includes delivery, and free delivery is not "missing"', () => {
  assert.deepEqual(due(order), { total: 1410, pending: false })
  assert.equal(due({ ...order, delivery_fee: 0 }).pending, false)
  assert.equal(due({ ...order, delivery_fee: null }).pending, true)
  assert.equal(due({ ...order, order_items: [{ name: 'x', qty: 1, unit_price: null }] }).pending, true)
})
test('search finds an order by number, name, product or any way of typing the phone', () => {
  for (const q of ['1007', '#1007', 'karim', 'ahmed dhaka', 'cable lock', '+880 1712-345678', '345678', '০১৭১২৩৪৫৬৭৮']) assert.ok(findOrder(order, q), q)
  for (const q of ['1008', 'rahim', '01812345678', 'karim sylhet']) assert.ok(!findOrder(order, q), q)
})
test('customer message goes to their number and never states an unfinished total', () => {
  assert.match(customerChat(order), /^https:\/\/wa\.me\/8801712345678\?text=/)
  assert.match(text(order), /৳1,410/)
  for (const status of ['new', 'confirmed', 'shipped']) assert.doesNotMatch(text({ ...order, status, delivery_fee: null }), /৳/)
  assert.match(text({ ...order, status: 'shipped' }), /on its way[\s\S]*৳1,410 ready/)
})
test('courier text has name, phone, address and cash', () => {
  assert.equal(parcel(order), 'Karim Ahmed\n01712345678\nHouse 4, Road 2, Dhaka\n2 × Alarm Cable Lock, 1 × Handlebar Grips\nCash to collect: ৳1,410')
})
