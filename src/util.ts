/** Packages are ordinary products in this category. They get their own section on the home page. */
export const PACKAGES = 'Packages'
export const CATEGORIES = [PACKAGES, 'Lights', 'Locks', 'Tyres & air', 'Riding gear', 'Cleaning & care', 'Styling']
/** Shop's WhatsApp number, shown to customers. */
export const WHATSAPP = '+880 1680-622993'
export const whatsapp = (text: string) => `https://wa.me/${WHATSAPP.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
export const taka = (n: number) => `৳${n.toLocaleString('en-IN')}`
export const errorText = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e)
  return /fetch|network|load failed/i.test(m) ? 'Could not connect. Check your internet and try again.' : m
}
/** Accepts +880, spaces, dashes and Bangla digits. Returns 01XXXXXXXXX, or null if it is not a BD mobile number. */
export function cleanPhone(s: string): string | null {
  const d = s.replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09e6)).replace(/\D/g, '').replace(/^(00)?88(?=01)/, '')
  return /^01[3-9]\d{8}$/.test(d) ? d : null
}
/** Known total plus whether any price is still to be confirmed. */
export function sum(lines: { price: number | null; qty: number }[]) {
  return { total: lines.reduce((t, l) => t + (l.price ?? 0) * l.qty, 0), pending: lines.some(l => l.price == null), none: lines.every(l => l.price == null) }
}

export type Period = 'today' | '7' | '30' | 'month' | 'all'
type SaleOrder = { status: string; created_at: string; order_items: { name: string; qty: number; unit_price: number | null }[] }
const DAY = 864e5
/** Calendar day in Bangladesh (UTC+6, no daylight saving), as YYYY-MM-DD. */
export const dhakaDay = (t: number | string) => new Date(new Date(t).getTime() + 6 * 36e5).toISOString().slice(0, 10)
const dayStart = (day: string) => new Date(`${day}T00:00:00+06:00`)
export function periodStart(p: Period, now = Date.now()): Date | null {
  if (p === 'all') return null
  return dayStart(p === 'month' ? `${dhakaDay(now).slice(0, 8)}01` : dhakaDay(now - (p === 'today' ? 0 : Number(p) - 1) * DAY))
}
/** Product money only, without delivery charges. Cancelled orders are counted separately and never as sales. */
export function summarize(all: SaleOrder[], p: Period, now = Date.now()) {
  const from = periodStart(p, now)
  const orders = all.filter(o => !from || new Date(o.created_at) >= from)
  const live = orders.filter(o => o.status !== 'cancelled')
  const goods = (o: SaleOrder) => sum(o.order_items.map(i => ({ price: i.unit_price, qty: i.qty })))
  const total = (l: SaleOrder[]) => l.reduce((t, o) => t + goods(o).total, 0)
  const priced = live.filter(o => !goods(o).pending)
  const items = new Map<string, { name: string; qty: number; value: number }>()
  for (const i of live.flatMap(o => o.order_items)) {
    const x = items.get(i.name) ?? { name: i.name, qty: 0, value: 0 }
    x.qty += i.qty; x.value += (i.unit_price ?? 0) * i.qty
    items.set(i.name, x)
  }
  const size = p === 'all' ? 7 : 10 // group by month or by day
  const buckets = new Map<string, { key: string; value: number; orders: number }>()
  const first = from?.getTime() ?? Math.min(now, ...live.map(o => new Date(o.created_at).getTime()))
  for (let t = first; dhakaDay(t) <= dhakaDay(now); t += DAY) { const key = dhakaDay(t).slice(0, size); if (!buckets.has(key)) buckets.set(key, { key, value: 0, orders: 0 }) }
  for (const o of live) { const b = buckets.get(dhakaDay(o.created_at).slice(0, size)); if (b) { b.value += goods(o).total; b.orders++ } }
  const delivered = live.filter(o => o.status === 'delivered'), open = live.filter(o => o.status !== 'delivered')
  return {
    orders: live.length, cancelled: orders.length - live.length, unpriced: live.length - priced.length,
    delivered: { value: total(delivered), count: delivered.length }, open: { value: total(open), count: open.length },
    average: priced.length ? Math.round(total(priced) / priced.length) : null,
    top: [...items.values()].sort((a, b) => b.qty - a.qty || b.value - a.value).slice(0, 5), buckets: [...buckets.values()],
  }
}

type WorkOrder = {
  order_no: number; customer_name: string; phone: string; address: string; district: string; note: string
  status: string; delivery_fee: number | null; order_items: { name: string; qty: number; unit_price: number | null }[]
}
export const OPEN = ['new', 'confirmed', 'shipped']
/** The usual next step for an order, or null when it is finished. */
export const NEXT = { new: ['confirmed', 'Confirm order'], confirmed: ['shipped', 'Mark shipped'], shipped: ['delivered', 'Mark delivered'], delivered: null, cancelled: null } as const
/** Cash to collect, and whether an item price or the delivery charge is still missing. */
export function due(o: WorkOrder) {
  const s = sum(o.order_items.map(i => ({ price: i.unit_price, qty: i.qty })))
  return { total: s.total + (o.delivery_fee ?? 0), pending: s.pending || o.delivery_fee == null }
}
const plain = (s: string) => s.toLowerCase().replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09e6))
/** Every word must appear somewhere in the order. A phone number may be typed with +880, spaces or dashes. */
export function findOrder(o: WorkOrder, query: string) {
  const phone = cleanPhone(query)
  if (phone) return o.phone === phone
  const text = plain([`#${o.order_no}`, o.customer_name, o.phone, o.address, o.district, o.note, ...o.order_items.map(i => i.name)].join(' '))
  return plain(query).split(/\s+/).every(w => text.includes(w))
}
const goods = (o: WorkOrder) => o.order_items.map(i => `${i.qty} × ${i.name}`)
/** Ready-to-send WhatsApp message to the customer, matching the order's status. */
export function customerChat(o: WorkOrder) {
  const d = due(o), cash = d.pending ? '' : taka(d.total)
  const text = {
    new: [`We received your order #${o.order_no}:`, ...goods(o), cash && `Total with delivery: ${cash}, cash on delivery.`, `Delivery address: ${o.address}, ${o.district}`, 'Please reply to confirm your order.'],
    confirmed: [`Your order #${o.order_no} is confirmed:`, ...goods(o), cash && `Total with delivery: ${cash}, cash on delivery.`],
    shipped: [`Your order #${o.order_no} is on its way.`, cash && `Please keep ${cash} ready for the delivery person.`],
    delivered: [`Thank you for your order #${o.order_no}. We hope you like it!`],
    cancelled: [`Your order #${o.order_no} has been cancelled. Reply here if you have a question.`],
  }[o.status] ?? []
  return `https://wa.me/88${o.phone}?text=${encodeURIComponent([`Hello ${o.customer_name}, this is Motovance.`, ...text].filter(Boolean).join('\n'))}`
}
/** Details to paste into a courier's booking form. */
export function parcel(o: WorkOrder) {
  const d = due(o)
  return [o.customer_name, o.phone, `${o.address}, ${o.district}`, goods(o).join(', '), d.pending ? '' : `Cash to collect: ${taka(d.total)}`, o.note && `Note: ${o.note}`].filter(Boolean).join('\n')
}
