import { createClient } from '@supabase/supabase-js'
import seed from './products.json'

export type Product = {
  id: string; slug: string; name: string; category: string; description: string
  price: number | null; image: string; active: boolean; in_stock: boolean; sort: number
}
export type Status = 'new' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled'
export type OrderItem = { id: number; product_id: string | null; name: string; qty: number; unit_price: number | null }
export type Order = {
  id: string; order_no: number; customer_name: string; phone: string; address: string; district: string
  note: string; status: Status; delivery_fee: number | null; created_at: string; order_items: OrderItem[]
}
export type SaleRow = Pick<Order, 'status' | 'created_at'> & { order_items: Pick<OrderItem, 'name' | 'qty' | 'unit_price'>[] }
export type NewOrder = {
  requestId: string; name: string; phone: string; address: string; district: string; note: string
  items: { product_id: string; qty: number }[]
}
export type ProductInput = Omit<Product, 'id' | 'sort'>

interface Api {
  products(): Promise<Product[]>
  placeOrder(o: NewOrder): Promise<number>
  session(): Promise<boolean>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  orders(): Promise<Order[]>
  recentOrderIds(): Promise<string[]>
  sales(from: Date | null): Promise<SaleRow[]>
  updateOrder(id: string, patch: Partial<Pick<Order, 'status' | 'delivery_fee'>>): Promise<void>
  updateItemPrice(id: number, unit_price: number | null): Promise<void>
  updateProduct(id: string, patch: Partial<ProductInput>): Promise<void>
  addProduct(p: ProductInput): Promise<void>
  uploadImage(file: File): Promise<string>
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** 'live' uses Supabase. 'preview' is local development only and keeps everything in this browser. */
export const mode: 'live' | 'preview' | 'unconfigured' = url && key ? 'live' : import.meta.env.DEV ? 'preview' : 'unconfigured'

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('Could not read that photo'))), 'image/jpeg', 0.82))
}

const bundled: Product[] = seed.map((p, i) => ({
  ...p, id: `p${i}`, price: null, image: `/products/${p.slug}.webp`, active: true, in_stock: true, sort: i,
}))

function liveApi(): Api {
  const sb = createClient(url!, key!)
  const check = (error: { message: string } | null) => { if (error) throw new Error(error.message) }
  // Row-level security silently skips rows you may not edit, so confirm a row really changed.
  const changed = (r: { data: unknown[] | null; error: { message: string } | null }) => {
    check(r.error)
    if (!r.data?.length) throw new Error('Not saved. Your account may not be an admin.')
  }
  return {
    async products() {
      const { data, error } = await sb.from('products').select('*').order('sort').order('created_at', { ascending: false })
      check(error)
      return data as Product[]
    },
    async placeOrder(o) {
      const { data, error } = await sb.rpc('place_order', {
        p_request_id: o.requestId, p_name: o.name, p_phone: o.phone, p_address: o.address,
        p_district: o.district, p_note: o.note, p_items: o.items,
      })
      check(error)
      return data as number
    },
    async session() {
      const { data } = await sb.auth.getSession()
      if (!data.session) return false
      const { data: admin, error } = await sb.rpc('is_admin')
      check(error)
      return admin === true
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      check(error)
      const { data: admin, error: e2 } = await sb.rpc('is_admin')
      if (e2 || !admin) {
        await sb.auth.signOut()
        throw new Error(e2?.message ?? 'This account is not an admin. See step 3 in README.md.')
      }
    },
    async signOut() { check((await sb.auth.signOut()).error) },
    async orders() {
      const { data, error } = await sb.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(300)
      check(error)
      return data as Order[]
    },
    async recentOrderIds() {
      const { data, error } = await sb.from('orders').select('id').order('created_at', { ascending: false }).limit(20)
      check(error)
      return data!.map(o => o.id as string)
    },
    async sales(from) {
      const rows: SaleRow[] = [], size = 1000 // Supabase returns at most 1000 rows per request
      for (;;) {
        let q = sb.from('orders').select('status, created_at, order_items(name, qty, unit_price)').order('order_no').range(rows.length, rows.length + size - 1)
        if (from) q = q.gte('created_at', from.toISOString())
        const { data, error } = await q
        check(error)
        rows.push(...data as SaleRow[])
        if (data!.length < size) return rows
      }
    },
    async updateOrder(id, patch) { changed(await sb.from('orders').update(patch).eq('id', id).select('id')) },
    async updateItemPrice(id, unit_price) { changed(await sb.from('order_items').update({ unit_price }).eq('id', id).select('id')) },
    async updateProduct(id, patch) { changed(await sb.from('products').update(patch).eq('id', id).select('id')) },
    async addProduct(p) { check((await sb.from('products').insert({ ...p, sort: -1 })).error) },
    async uploadImage(file) {
      const path = `${crypto.randomUUID()}.jpg`
      const { error } = await sb.storage.from('product-images').upload(path, await shrink(file), { contentType: 'image/jpeg', cacheControl: '31536000' })
      check(error)
      return sb.storage.from('product-images').getPublicUrl(path).data.publicUrl
    },
  }
}

function previewApi(): Api {
  type Db = { products: Product[]; orders: Order[] }
  const load = (): Db => JSON.parse(localStorage.getItem('mv-preview') ?? 'null') ?? { products: bundled, orders: [] }
  const edit = (fn: (db: Db) => void) => { const db = load(); fn(db); localStorage.setItem('mv-preview', JSON.stringify(db)) }
  return {
    async products() { return load().products },
    async placeOrder(o) {
      let no = 0
      edit(db => {
        no = 1001 + db.orders.length
        db.orders.unshift({
          id: o.requestId, order_no: no, customer_name: o.name, phone: o.phone, address: o.address, district: o.district,
          note: o.note, status: 'new', delivery_fee: null, created_at: new Date().toISOString(),
          order_items: o.items.map((i, n) => {
            const p = db.products.find(x => x.id === i.product_id)!
            return { id: no * 100 + n, product_id: p.id, name: p.name, qty: i.qty, unit_price: p.price }
          }),
        })
      })
      return no
    },
    async session() { return true },
    async signIn() {},
    async signOut() {},
    async orders() { return load().orders },
    async recentOrderIds() { return load().orders.slice(0, 20).map(o => o.id) },
    async sales(from) { return load().orders.filter(o => !from || new Date(o.created_at) >= from) },
    async updateOrder(id, patch) { edit(db => Object.assign(db.orders.find(o => o.id === id)!, patch)) },
    async updateItemPrice(id, unit_price) { edit(db => { db.orders.flatMap(o => o.order_items).find(i => i.id === id)!.unit_price = unit_price }) },
    async updateProduct(id, patch) { edit(db => Object.assign(db.products.find(p => p.id === id)!, patch)) },
    async addProduct(p) { edit(db => db.products.unshift({ ...p, id: crypto.randomUUID(), sort: -1 })) },
    async uploadImage(file) {
      const b = await shrink(file)
      return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b) })
    },
  }
}

const off = async () => { throw new Error('Ordering is not set up yet. Please check back soon.') }
export const api: Api = mode === 'live' ? liveApi() : mode === 'preview' ? previewApi() : {
  products: async () => bundled, session: async () => false, placeOrder: off, signIn: off, signOut: off,
  orders: off, recentOrderIds: off, sales: off, updateOrder: off, updateItemPrice: off, updateProduct: off, addProduct: off, uploadImage: off,
}
