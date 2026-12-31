import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, BellRing, ChartColumn, Check, ClipboardList, Copy, Eye, EyeOff, ImagePlus, LogOut, Package, Pencil, Phone, Plus, RefreshCw, Search, TriangleAlert, X } from 'lucide-react'
import { api, mode, type Order, type Product, type ProductInput, type Status } from './api'
import Sales from './Sales'
import { useOrders } from './alerts'
import { CATEGORIES, NEXT, OPEN, customerChat, due, errorText, findOrder, parcel, taka } from './util'
import WhatsAppIcon from './WhatsAppIcon'

const STATUSES: Status[] = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled']
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export default function Admin() {
  const [auth, setAuth] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [show, setShow] = useState(false)
  useEffect(() => { document.title = 'Admin | Motovance'; api.session().then(setAuth, e => { setError(errorText(e)); setAuth(false) }) }, [])
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setError('')
    try { await api.signIn(String(f.get('email')), String(f.get('password'))); setAuth(true) } catch (err) { setError(errorText(err)) }
  }
  return <>
    <header className="top"><div className="wrap">
      <Link to="/" className="logo"><img src="/logo-full.webp" width="998" height="200" alt="Motovance shop, advancing the world of motoring" /></Link>
      {auth && mode === 'live' && <button className="cartlink" onClick={() => api.signOut().then(() => setAuth(false), e => setError(errorText(e)))}><LogOut aria-hidden="true" />Sign out</button>}
    </div></header>
    <main className="wrap admin">
      {auth === null ? <p className="state">Loading…</p> : !auth
        ? <form className="login" onSubmit={signIn}>
            <h1>Admin sign in</h1>
            {mode === 'unconfigured' && <p className="notice">Supabase is not connected yet. Follow README.md first.</p>}
            <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
            <div className="field"><label htmlFor="password">Password</label><div className="secret"><input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required />
              <button type="button" aria-label="Show password" aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></div></div>
            {error && <p className="err" role="alert">{error}</p>}
            <button className="btn wide">Sign in</button>
          </form>
        : <Panel error={error} />}
    </main>
  </>
}

const TABS = [['orders', 'Orders', ClipboardList], ['sales', 'Sales', ChartColumn], ['products', 'Products', Package]] as const

function Panel({ error }: { error: string }) {
  const [tab, setTab] = useState<'orders' | 'sales' | 'products'>('orders')
  const [said, setSaid] = useState('')
  const [visit, setVisit] = useState(0)
  const orders = useOrders()
  const { fresh, list } = orders
  const waiting = list?.filter(o => o.status === 'new').length ?? 0
  return <>
    <h1 className="vh">Shop admin</h1>
    {mode === 'preview' && <p className="notice">Preview: no sign-in, and changes are saved only in this browser. The live shop needs an admin account.</p>}
    {error && <p className="err" role="alert">{error}</p>}
    <div role="alert">{fresh.length > 0 && <div className="newalert"><BellRing aria-hidden="true" />
      <p><strong>{fresh.length === 1 ? `New order #${fresh[0].order_no}` : `${fresh.length} new orders`}</strong>{fresh.length === 1 ? `${fresh[0].customer_name}, ${fresh[0].district}` : `#${fresh.at(-1)!.order_no} to #${fresh[0].order_no}`}</p>
      <button className="btn" onClick={() => { const id = fresh[0].id; setTab('orders'); setVisit(v => v + 1); orders.clear(); setTimeout(() => document.getElementById(`o-${id}`)?.scrollIntoView({ block: 'center' }), 50) }}>View</button>
      <button className="x" aria-label="Dismiss alert" onClick={orders.clear}><X aria-hidden="true" /></button></div>}</div>
    <div className="adminnav">
      <div className="cats" role="group" aria-label="Section">
        {TABS.map(([t, label, Icon]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}><Icon aria-hidden="true" />{label}{t === 'orders' && waiting > 0 && <b aria-label={`${waiting} new`}>{waiting}</b>}</button>)}
      </div>
      <button className="btn ghost small" aria-pressed={orders.on} onClick={() => orders.toggle().then(setSaid)}>{orders.on ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}<span>{orders.on ? 'Alerts on' : 'Turn on alerts'}</span></button>
    </div>
    <p className="said" role="status">{said}</p>
    {orders.lost && <p className="err" role="alert">Could not check for new orders. Trying again shortly.</p>}
    {tab === 'orders' ? <Orders key={visit} {...orders} /> : tab === 'sales' ? <Sales version={list?.[0]?.id ?? ''} /> : <Products />}
  </>
}

/** Number box with an Update button. Enter and leaving the box save too, so nothing typed is lost. Empty means "not set". */
function Money({ value, label, onSave, min = 1, chain }: { chain?: boolean; value: number | null; label: string; onSave(n: number | null): Promise<void>; min?: number }) {
  const [v, setV] = useState(value?.toString() ?? '')
  const [state, setState] = useState('')
  useEffect(() => setV(value?.toString() ?? ''), [value])
  const saving = useRef(false)
  async function save() {
    if (saving.current) return // leaving the box and pressing Update arrive together
    const n = v.trim() === '' ? null : Number(v)
    if (n === value) return setState('')
    if (n !== null && (!Number.isInteger(n) || n < min)) return setState('Whole taka only')
    saving.current = true
    setState('Saving…')
    try { await onSave(n); setState('Saved') } catch (e) { setState(errorText(e)) } finally { saving.current = false }
  }
  const busy = state === 'Saving…', bad = state !== '' && state !== 'Saved' && !busy
  const changed = v.trim() !== (value?.toString() ?? '')
  return <span className="money"><span className={`cash${v ? '' : ' empty'}`}><span aria-hidden="true">৳</span>
    <input inputMode="numeric" aria-label={label} aria-invalid={bad} placeholder="Not set" value={v} onChange={e => { setV(e.target.value); setState('') }} onBlur={save} onKeyDown={e => {
      if (e.key !== 'Enter') return
      const all = [...document.querySelectorAll<HTMLInputElement>('.plist .money input')], next = chain && all[all.indexOf(e.currentTarget) + 1]
      if (next) { next.focus(); next.select() } else e.currentTarget.blur()
    }} /></span>
    {(chain || changed || state === 'Saved') && <button type="button" className={`upd${state === 'Saved' && !changed ? ' done' : ''}`} aria-label={`Update ${label}`} disabled={!changed || busy} onClick={save}>{busy ? 'Saving…' : state === 'Saved' && !changed ? <><Check aria-hidden="true" />Saved</> : 'Update'}</button>}
    <small role="status" className={bad ? 'err' : 'vh'}>{busy ? '' : state}</small></span>
}

function useList<T>(load: () => Promise<T[]>) {
  const [list, setList] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  const reload = () => load().then(l => { setList(l); setError('') }, e => setError(errorText(e)))
  useEffect(() => { reload() }, [])
  return { list, setList, error, setError, reload }
}

function Find({ value, onChange, label }: { value: string; onChange(v: string): void; label: string }) {
  return <div className="find"><Search aria-hidden="true" /><input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} /></div>
}

function Chips<T extends string>({ label, value, onPick, options }: { label: string; value: T; onPick(v: T): void; options: [T, string, number][] }) {
  return <div className="cats chips" role="group" aria-label={label}>
    {options.map(([k, name, n]) => <button key={k} aria-pressed={value === k} onClick={() => onPick(k)}>{name} <span>{n}</span></button>)}
  </div>
}

type View = 'open' | 'all' | Status
function Orders({ list, error, setError, reload }: Pick<ReturnType<typeof useOrders>, 'list' | 'error' | 'setError' | 'reload'>) {
  const [view, setView] = useState<View>('open')
  const [query, setQuery] = useState('')
  const [moved, setMoved] = useState<{ order: Order; to: Status } | null>(null)
  const act = async (p: Promise<void>) => { await p; await reload() }
  async function move(order: Order, to: Status, undo = false) {
    try { await act(api.updateOrder(order.id, { status: to })); setMoved(undo ? null : { order, to }) } catch (e) { setError(errorText(e)) }
  }
  if (!list) return <p className="state">{error || 'Loading orders…'}</p>
  const inView = (o: Order, v: View) => v === 'all' || (v === 'open' ? OPEN.includes(o.status) : o.status === v)
  const count = (v: View) => list.filter(o => inView(o, v)).length
  const q = query.trim()
  // A search looks through every order, so a finished one is never missed.
  const shown = list.filter(o => q ? findOrder(o, q) : inView(o, view))
  const road = list.filter(o => o.status === 'shipped')
  return <section>
    <div className="bar"><h2>Orders</h2>
      <Find label="Name, phone, order number" value={query} onChange={setQuery} />
      <button className="btn ghost small" onClick={reload}><RefreshCw aria-hidden="true" />Refresh</button></div>
    {q ? <p className="hint" role="status">{shown.length} found in all orders</p>
      : <Chips<View> label="Show orders" value={view} onPick={setView} options={[['open', 'To do', count('open')], ...STATUSES.map(s => [s, cap(s), count(s)] as [View, string, number]), ['all', 'All', list.length]]} />}
    {!q && road.length > 0 && (view === 'open' || view === 'shipped') && <p className="hint">Cash on the way: <strong>{taka(road.reduce((t, o) => t + due(o).total, 0))}</strong> from {road.length} shipped {road.length === 1 ? 'order' : 'orders'}{road.some(o => due(o).pending) && ', some prices missing'}</p>}
    {error && <p className="err" role="alert">{error}</p>}
    {!shown.length && <p className="state">{q ? 'No order matches that search.' : !list.length ? 'No orders yet. New orders appear here.' : view === 'open' ? 'All done. No orders are waiting.' : 'No orders with this status.'}</p>}
    {shown.map(o => <OrderCard key={o.id} o={o} past={list.filter(x => x.phone === o.phone && x.order_no < o.order_no)} act={act} move={move} />)}
    <div role="status">{moved && <div className="toast"><Check aria-hidden="true" /><span>#{moved.order.order_no} is now {moved.to}</span>
      <button onClick={() => move(moved.order, moved.order.status, true)}>Undo</button>
      <button className="x" aria-label="Dismiss" onClick={() => setMoved(null)}><X aria-hidden="true" /></button></div>}</div>
  </section>
}

function waited(since: string) {
  const m = Math.floor((Date.now() - new Date(since).getTime()) / 6e4)
  const [n, unit] = m < 60 ? [m, 'minute'] : m < 1440 ? [Math.floor(m / 60), 'hour'] : [Math.floor(m / 1440), 'day']
  return n < 1 ? 'Just in' : `Waiting ${n} ${unit}${n === 1 ? '' : 's'}`
}

function OrderCard({ o, past, act, move }: { o: Order; past: Order[]; act(p: Promise<void>): Promise<void>; move(o: Order, to: Status): Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')
  const d = due(o), next = NEXT[o.status]
  const did = (s: Status) => past.filter(x => x.status === s).length
  const history = [did('delivered') && `${did('delivered')} delivered`, did('cancelled') && `${did('cancelled')} cancelled`].filter(Boolean).join(', ')
  async function go(to: Status) {
    setBusy(true)
    // The pause stops a double tap from skipping a step.
    await Promise.all([move(o, to), new Promise(r => setTimeout(r, 700))])
    setBusy(false)
  }
  const copy = () => navigator.clipboard.writeText(parcel(o)).then(() => setCopied('Copied'), () => setCopied('Could not copy'))
  return <article className={`order is-${o.status}`} id={`o-${o.id}`}>
    <div className="orderhead">
      <h3>#{o.order_no} <span>{new Date(o.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></h3>
      {o.status === 'new' && <em className="wait">{waited(o.created_at)}</em>}
      <select className={`status s-${o.status}`} aria-label={`Status of order ${o.order_no}`} value={o.status} disabled={busy} onChange={e => go(e.target.value as Status)}>
        {STATUSES.map(x => <option key={x} value={x} className={`s-${x}`}>{cap(x)}</option>)}
      </select>
    </div>
    <div className="orderbody">
      <div>
        <address><strong>{o.customer_name}</strong><span>{o.phone}</span><span>{o.address}, {o.district}</span>{o.note && <q>{o.note}</q>}</address>
        {past.length > 0 && <p className={did('cancelled') ? 'past bad' : 'past'}>{past.length} earlier {past.length === 1 ? 'order' : 'orders'}{history && `: ${history}`}</p>}
        <div className="reach">
          <a href={`tel:${o.phone}`} aria-label={`Call ${o.customer_name}`}><Phone aria-hidden="true" />Call</a>
          <a className="chat" href={customerChat(o)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${o.customer_name}`}><WhatsAppIcon />WhatsApp</a>
          <button onClick={copy}><Copy aria-hidden="true" /><span aria-live="polite">{copied || 'Copy for courier'}</span></button>
        </div>
      </div>
      <ul>
        {o.order_items.map(i => <li key={i.id}><span>{i.qty} × {i.name}</span><Money value={i.unit_price} label={`Unit price of ${i.name}, order ${o.order_no}`} onSave={n => act(api.updateItemPrice(i.id, n))} /></li>)}
        <li><span>Delivery charge</span><Money min={0} value={o.delivery_fee} label={`Delivery charge, order ${o.order_no}`} onSave={n => act(api.updateOrder(o.id, { delivery_fee: n }))} /></li>
        <li className="sum"><span>{d.pending ? 'Total so far' : 'Cash to collect'}</span><strong>{taka(d.total)}</strong></li>
      </ul>
    </div>
    {next && <div className="step">
      {d.pending && <p><TriangleAlert aria-hidden="true" />Fill in every price and the delivery charge (0 if free)</p>}
      <button className="btn" disabled={busy} onClick={() => go(next[0])}>{next[1]}<ArrowRight aria-hidden="true" /></button>
    </div>}
  </article>
}

type Shelf = 'all' | 'unpriced' | 'out' | 'hidden'
const onShelf: Record<Shelf, (p: Product) => boolean> = { all: () => true, unpriced: p => p.price == null, out: p => !p.in_stock, hidden: p => !p.active }

function Products() {
  const { list, setList, error, setError, reload } = useList<Product>(api.products)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [shelf, setShelf] = useState<Shelf>('all')
  const [kept, setKept] = useState<Set<string>>(new Set())
  const [top, setTop] = useState(0)
  const patch = async (id: string, p: Partial<ProductInput>) => { await api.updateProduct(id, p); setList(l => l && l.map(x => x.id === id ? { ...x, ...p } : x)); setError('') }
  const toggle = (id: string, p: Partial<ProductInput>) => patch(id, p).catch(e => setError(errorText(e)))
  useEffect(() => { window.scrollTo(0, editing ? 0 : top) }, [editing])
  if (!list) return <p className="state">{error || 'Loading products…'}</p>
  if (editing) return <Editor product={editing === 'new' ? null : editing} onClose={() => { setEditing(null); reload() }} />
  const edit = (p: Product | 'new') => { setTop(scrollY); setEditing(p) }
  const count = (s: Shelf) => list.filter(onShelf[s]).length
  const words = query.toLowerCase().split(/\s+/)
  // Rows stay put after you fix them, so the list does not jump while you type prices.
  const shown = list.filter(p => (shelf === 'all' || kept.has(p.id) || onShelf[shelf](p)) && words.every(w => `${p.name} ${p.category}`.toLowerCase().includes(w)))
  return <section>
    <div className="bar"><h2>Products</h2>
      <Find label="Search products" value={query} onChange={setQuery} />
      <button className="btn small" onClick={() => edit('new')}><Plus aria-hidden="true" />Add product</button></div>
    <Chips label="Show products" value={shelf} onPick={s => { setShelf(s); setKept(new Set(list.filter(onShelf[s]).map(p => p.id))) }} options={[['all', 'All', list.length], ['unpriced', 'No price', count('unpriced')], ['out', 'Out of stock', count('out')], ['hidden', 'Hidden', count('hidden')]]} />
    {count('unpriced') > 0 && <p className="hint">Type a price, then press Update. Or press Enter to save it and go to the next one.</p>}
    {error && <p className="err" role="alert">{error}</p>}
    {!shown.length && <p className="state">No products here.</p>}
    {shown.length > 0 && <div className="phead" aria-hidden="true"><span>Photo</span><span>Product</span><span>Price</span><span>In stock</span><span>Show in shop</span><span>Edit</span></div>}
    <ul className="plist">{shown.map(p => <li key={p.id} className={p.active ? '' : 'hidden'}>
      <img src={p.image.startsWith('/products/') ? p.image.replace('.webp', '-640.webp') : p.image} alt="" width="56" height="56" loading="lazy" />
      <div><button className="text name" onClick={() => edit(p)}>{p.name}</button><small>{p.category}</small></div>
      <Money chain value={p.price} label={`Price of ${p.name}`} onSave={n => patch(p.id, { price: n })} />
      <label><input type="checkbox" role="switch" checked={p.in_stock} onChange={e => toggle(p.id, { in_stock: e.target.checked })} /><span>In stock</span></label>
      <label><input type="checkbox" role="switch" checked={p.active} onChange={e => toggle(p.id, { active: e.target.checked })} /><span>Show in shop</span></label>
      <button className="edit" aria-label={`Edit ${p.name}`} onClick={() => edit(p)}><Pencil aria-hidden="true" />Edit</button>
    </li>)}</ul>
  </section>
}

function Editor({ product, onClose }: { product: Product | null; onClose(): void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState(product?.image ?? '')
  useEffect(() => () => { if (photo.startsWith('blob:')) URL.revokeObjectURL(photo) }, [photo])
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const name = String(f.get('name')).trim(), price = String(f.get('price')).trim(), file = f.get('photo') as File
    setError('')
    if (!name) return setError('Enter a product name')
    if (price && !/^[1-9]\d*$/.test(price)) return setError('Price must be whole taka, or empty')
    if (!product && !file.size) return setError('Choose a photo')
    setBusy(true)
    try {
      const image = file.size ? await api.uploadImage(file) : product!.image
      const base = { name, category: String(f.get('category')), description: String(f.get('description')).trim(), price: price ? Number(price) : null, image }
      if (product) await api.updateProduct(product.id, base)
      else {
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product'
        await api.addProduct({ ...base, slug: `${slug}-${crypto.randomUUID().slice(0, 4)}`, active: true, in_stock: true })
      }
      onClose()
    } catch (err) { setError(errorText(err)); setBusy(false) }
  }
  return <form className="login editor" onSubmit={save} noValidate>
    <h2>{product ? 'Edit product' : 'Add product'}</h2>
    <div className="field drop">
      <input id="ph" name="photo" type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; setPhoto(f ? URL.createObjectURL(f) : product?.image ?? '') }} />
      <label htmlFor="ph">{photo ? <img src={photo} alt="" /> : <ImagePlus aria-hidden="true" />}<span>{photo ? 'Change photo' : 'Choose a photo'}</span></label>
      <small>A square photo looks best. Large photos are made smaller for you.</small>
    </div>
    <div className="fields">
      <div className="field"><label htmlFor="n">Name</label><input id="n" name="name" maxLength={120} autoComplete="off" defaultValue={product?.name} /></div>
      <div className="pair">
        <div className="field"><label htmlFor="c">Category</label><select id="c" name="category" defaultValue={product?.category}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></div>
        <div className="field"><label htmlFor="pr">Price</label><span className="cash"><span aria-hidden="true">৳</span><input id="pr" name="price" inputMode="numeric" autoComplete="off" placeholder="Not set" aria-describedby="prh" defaultValue={product?.price ?? ''} /></span></div>
      </div>
      <small id="prh">Whole taka. Leave the price empty to show “Price on request”.</small>
      <div className="field"><label htmlFor="d">Description</label><textarea id="d" name="description" rows={5} defaultValue={product?.description} /></div>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="actions"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button>{product?.active && <Link className="text" to={`/p/${product.slug}`} target="_blank">See it in the shop</Link>}</div>
    </div>
  </form>
}
