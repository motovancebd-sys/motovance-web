// Runs the real schema in an in-memory Postgres, with small stand-ins for Supabase's auth and storage.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
const db = new PGlite()
const admin = randomUUID(), stranger = randomUUID()
let product
const as = async (role, uid, fn) => {
  await db.exec(`set role ${role}; select set_config('app.uid', '${uid ?? ''}', false)`)
  try { return await fn() } finally { await db.exec('reset role') }
}
const order = (o = {}) => {
  const v = { id: randomUUID(), name: 'Test Rider', phone: '01712345678', address: 'House 1, Road 2', district: 'Dhaka', items: [{ product_id: product, qty: 2 }], ...o }
  return as('anon', null, async () => (await db.query('select place_order($1,$2,$3,$4,$5,$6,$7) n', [v.id, v.name, v.phone, v.address, v.district, '', JSON.stringify(v.items)])).rows[0].n)
}
before(async () => {
  await db.exec(`create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    create schema storage; create table storage.buckets(id text, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(bucket_id text); alter table storage.objects enable row level security;`)
  await db.exec(fs.readFileSync('supabase/schema.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/seed.sql', 'utf8'))
  await db.exec(`insert into auth.users values ('${admin}'), ('${stranger}'); insert into admins values ('${admin}')`)
  product = (await db.query('select id from products order by sort limit 1')).rows[0].id
})
test('seed has 27 products and can be re-run', async () => {
  await db.exec(fs.readFileSync('supabase/seed.sql', 'utf8'))
  assert.equal((await db.query('select count(*)::int n from products')).rows[0].n, 27)
})
test('order works without a price, and a retry is not saved twice', async () => {
  const id = randomUUID(), a = await order({ id }), b = await order({ id })
  assert.equal(a, b)
  const { rows } = await db.query('select qty, unit_price from order_items i join orders o on o.id = i.order_id where request_id = $1', [id])
  assert.deepEqual(rows, [{ qty: 2, unit_price: null }])
})
test('order uses the database price, not one sent by the browser', async () => {
  await db.query('update products set price = 1500 where id = $1', [product])
  const id = randomUUID()
  await order({ id, phone: '01812345678', items: [{ product_id: product, qty: 1, unit_price: 1 }] })
  const { rows } = await db.query('select unit_price from order_items i join orders o on o.id = i.order_id where request_id = $1', [id])
  assert.equal(rows[0].unit_price, 1500)
})
test('bad orders are rejected and leave nothing behind', async () => {
  const count = async () => (await db.query('select count(*)::int n from orders')).rows[0].n
  const n = await count()
  await assert.rejects(order({ phone: '12345' }), /mobile number/)
  await assert.rejects(order({ items: [] }), /cart is empty/)
  await assert.rejects(order({ items: [{ product_id: product, qty: -1 }] }), /Quantity/)
  await assert.rejects(order({ items: [{ product_id: randomUUID(), qty: 1 }] }), /no longer sold/)
  await db.query('update products set in_stock = false where id = $1', [product])
  await assert.rejects(order(), /out of stock/)
  await db.query('update products set in_stock = true where id = $1', [product])
  assert.equal(await count(), n)
})
test('sixth order in an hour from one phone is refused', async () => {
  for (let i = 0; i < 5; i++) await order({ phone: '01912345678' })
  await assert.rejects(order({ phone: '01912345678' }), /Too many orders/)
})
test('visitors and non-admin users cannot see orders or edit products', async () => {
  await as('anon', null, async () => {
    await assert.rejects(db.query('select * from orders'), /permission denied/)
    await assert.rejects(db.query('select * from order_items'), /permission denied/)
    await assert.rejects(db.query('update products set price = 1'), /permission denied/)
    await assert.rejects(db.query("insert into orders(request_id) values (gen_random_uuid())"), /permission denied/)
  })
  await as('authenticated', stranger, async () => {
    assert.equal((await db.query('select * from orders')).rows.length, 0)
    assert.equal((await db.query('update products set price = 1 returning id')).rows.length, 0)
    await assert.rejects(db.query(`insert into admins values ('${stranger}')`), /permission denied/)
  })
})
test('admin can manage orders and products; hidden products stay hidden', async () => {
  await as('authenticated', admin, async () => {
    assert.ok((await db.query('select * from orders')).rows.length > 0)
    assert.ok((await db.query("update orders set status = 'confirmed', delivery_fee = 60 returning id")).rows.length > 0)
    assert.ok((await db.query('update order_items set unit_price = 900 returning id')).rows.length > 0)
    assert.equal((await db.query('update products set active = false where id = $1 returning id', [product])).rows.length, 1)
    assert.equal((await db.query('select * from products')).rows.length, 27)
  })
  await as('anon', null, async () => assert.equal((await db.query('select * from products')).rows.length, 26))
})
