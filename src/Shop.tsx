import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Backpack, Banknote, CircleCheck, Gauge, Gem, Lightbulb, Lock, MapPin, Package, Phone, PhoneCall, Plus, Search, ShoppingBag, ShoppingCart, SprayCan, Tag, Trash2, type LucideIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { api, mode, type Product } from './api'
import { CATEGORIES, PACKAGES, cleanPhone, errorText, sum, taka, WHATSAPP, whatsapp } from './util'
import WhatsAppIcon from './WhatsAppIcon'

type CartMap = Record<string, number>
type Shop = {
  products: Product[] | null; error: string; reload(): void
  cart: CartMap; setQty(id: string, qty: number): void; clear(): void; count: number
}
const Ctx = createContext<Shop>(null!)
const useShop = () => useContext(Ctx)
const readCart = (): CartMap => { try { return JSON.parse(localStorage.getItem('mv-cart') ?? '{}') } catch { return {} } }

export function ShopProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState('')
  const [cart, setCart] = useState<CartMap>(readCart)
  const reload = () => { setError(''); api.products().then(p => setProducts(p.filter(x => x.active)), e => setError(errorText(e))) }
  useEffect(reload, [])
  useEffect(() => localStorage.setItem('mv-cart', JSON.stringify(cart)), [cart])
  const setQty = (id: string, qty: number) => setCart(c => {
    const next = { ...c }
    if (qty < 1) delete next[id]; else next[id] = Math.min(50, qty)
    return next
  })
  // Only count items that can still be bought.
  const count = products ? products.reduce((n, p) => n + (p.in_stock ? cart[p.id] ?? 0 : 0), 0) : 0
  return <Ctx.Provider value={{ products, error, reload, cart, setQty, clear: () => setCart({}), count }}>{children}</Ctx.Provider>
}

const catUrl = (c: string) => `/?c=${encodeURIComponent(c)}`
const ICONS: Record<string, LucideIcon> = { [PACKAGES]: Package, Lights: Lightbulb, Locks: Lock, 'Tyres & air': Gauge, 'Riding gear': Backpack, 'Cleaning & care': SprayCan, Styling: Gem }
const CatIcon = ({ c }: { c: string }) => { const I = ICONS[c] ?? Tag; return <I aria-hidden="true" /> }
const useTitle = (t: string) => useEffect(() => { document.title = t }, [t])

export function Layout() {
  const { count } = useShop()
  const { pathname, search, hash } = useLocation()
  const nav = useNavigate()
  const params = new URLSearchParams(search)
  const home = pathname === '/', cat = home ? params.get('c') ?? '' : '', q = home ? params.get('q') ?? '' : ''
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q, pathname])
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView(); else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, cat, hash])
  const find = (v: string) => nav(v ? `/?q=${encodeURIComponent(v)}` : '/', { replace: home })
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="top"><div className="wrap">
      <Link to="/" className="logo"><img src="/logo-full.webp" width="998" height="200" alt="Motovance home, advancing the world of motoring" /></Link>
      <form role="search" onSubmit={e => { e.preventDefault(); find(text.trim()) }}>
        <Search aria-hidden="true" />
        <input type="search" placeholder="Search lights, locks, chain care…" aria-label="Search products" value={text}
          onChange={e => { setText(e.target.value); if (home) find(e.target.value) }} />
      </form>
      <Link to="/cart" className="cartlink"><ShoppingCart aria-hidden="true" />Cart <b key={count} aria-label={`${count} items`}>{count}</b></Link>
    </div>
    <nav aria-label="Categories"><div className="wrap">
      {CATEGORIES.map(c => <Link key={c} to={catUrl(c)} aria-current={cat === c ? 'page' : undefined}><CatIcon c={c} />{c}</Link>)}
    </div></nav></header>
    <main id="main"><Outlet /></main>
    <footer><div className="wrap">
      <div className="about">
        <img src="/logo-full.webp" width="998" height="200" alt="Motovance, advancing the world of motoring" loading="lazy" />
        <p>Motorcycle lights, locks, care and styling, plus ready-made packages. Delivered across Bangladesh, cash on delivery.</p>
      </div>
      <nav aria-label="Shop"><h2>Shop</h2>{CATEGORIES.map(c => <Link key={c} to={catUrl(c)}>{c}</Link>)}</nav>
      <nav aria-label="Ordering"><h2>Ordering</h2><Link to="/#how">How to order</Link><Link to="/#products">All products</Link><Link to="/cart">Your cart</Link></nav>
      <div className="contact"><h2>Contact</h2>
        <a href={`tel:${WHATSAPP.replace(/[^+\d]/g, '')}`}><Phone aria-hidden="true" />{WHATSAPP}</a>
        <a className="wa" href={whatsapp('Hello Motovance, I have a question.')} target="_blank" rel="noreferrer"><WhatsAppIcon />Chat on WhatsApp</a>
      </div>
      <small>© {new Date().getFullYear()} Motovance</small>
    </div></footer>
    {pathname !== '/cart' && !pathname.startsWith('/p/') && <a className="wa float" href={whatsapp('Hello Motovance, I have a question.')} target="_blank" rel="noreferrer" aria-label="WhatsApp us"><WhatsAppIcon /><span>WhatsApp us</span></a>}
  </>
}

const small = (src: string) => src.startsWith('/products/') ? src.replace('.webp', '-640.webp') : src
const Price = ({ p }: { p: Product }) => p.price == null ? <span className="price ask">Price on request</span> : <span className="price">{taka(p.price)}</span>

function Loading() {
  const { error, reload } = useShop()
  return error
    ? <div className="wrap state" role="alert"><h1>Products didn’t load</h1><p>{error}</p><button className="btn" onClick={reload}>Try again</button></div>
    : <p className="wrap state">Loading products…</p>
}

function Card({ p, eager }: { p: Product; eager?: boolean }) {
  const { cart, setQty } = useShop()
  const qty = cart[p.id] ?? 0
  const pack = p.category === PACKAGES
  return <li className={pack ? 'card pack' : 'card'}>
    <Link to={`/p/${p.slug}`}>
      <div className="shot"><img src={small(p.image)} srcSet={small(p.image) !== p.image ? `${small(p.image)} 640w, ${p.image} ${pack ? 1400 : 1000}w` : undefined}
        sizes="(max-width: 820px) 60vw, 400px" alt="" width="640" height="640" loading={eager ? 'eager' : 'lazy'} /></div>
      <h3>{p.name}</h3>
      {pack && <p>{p.description.split('\n')[0]}</p>}
    </Link>
    <div className="buy">
      <Price p={p} />
      {!p.in_stock ? <span className="out">Out of stock</span>
        : qty ? <Qty value={qty} onChange={n => setQty(p.id, n)} label={p.name} />
        : <button className="btn small" onClick={() => setQty(p.id, 1)} aria-label={`Add ${p.name} to cart`}><Plus aria-hidden="true" />Add</button>}
    </div>
  </li>
}

function Qty({ value, onChange, label, min = 0 }: { value: number; onChange(n: number): void; label: string; min?: number }) {
  return <div className="qty" role="group" aria-label={`Quantity of ${label}`}>
    <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="One less">−</button>
    <output>{value}</output>
    <button type="button" onClick={() => onChange(value + 1)} disabled={value >= 50} aria-label="One more">+</button>
  </div>
}

function Night({ lights }: { lights: Product[] }) {
  const rail = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: false })
  useEffect(() => {
    const el = rail.current
    if (!el) return
    const update = () => setEnds({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', update); ro.disconnect() }
  }, [lights.length])
  const slide = (dir: 1 | -1) => {
    const el = rail.current, card = el?.querySelector('li')
    if (!el || !card) return
    const step = card.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)
    el.scrollBy({ left: dir * step * Math.max(1, Math.floor(el.clientWidth / step) - 1), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return <section className="night"><div className="wrap">
    <div className="sechead"><h2>Be seen after dark</h2><div className="railnav">
      <Link to={catUrl('Lights')}>All lights</Link>
      <button aria-label="Previous lights" aria-disabled={ends.start} onClick={() => slide(-1)}><ChevronLeft aria-hidden="true" /></button>
      <button aria-label="Next lights" aria-disabled={ends.end} onClick={() => slide(1)}><ChevronRight aria-hidden="true" /></button>
    </div></div>
    <ul className="rail" ref={rail} tabIndex={0} aria-label="Lights">{lights.map(p => <Card key={p.id} p={p} />)}</ul>
  </div></section>
}

/** backdrop continues the edge colours of the photo, so label and product share one surface. Update it when changing a photo. */
const TILES: [category: string, photo: string, line: string, backdrop: string][] = [
  ['Lights', 'led-valve-lights', 'Strobes, indicators, valve lights and devil eyes',
    'linear-gradient(90deg,#bbbbbf,#c9c9cd,#dbdadf,#e5e7e9,#e7e9ed,#dfe2ea,#d5d7dc,#c7c8cc,#bbbbbf)'],
  ['Cleaning & care', 'microfibre-cloth', 'Foam, polish, chain lube and brushes',
    'linear-gradient(180deg,#c3c4cc,#c3c5ce,#cbccd5,#cdced9,#dcdee6,#f7f6fb,#eaeaf2,#d2d3de,#c9cbd5)'],
  ['Locks', 'alarm-cable-lock', 'With and without alarm',
    'linear-gradient(90deg,#b1b0b5,#bfbec3,#cbcacf,#d6d5da,#d6d6d8,#d9d8dd,#cdccd1,#bdbcc1,#b0b0b5)'],
  ['Tyres & air', 'digital-tyre-inflator', 'Inflators for the road',
    'linear-gradient(90deg,#e7e7f5,#ebebf8,#f1f0fb,#ebebf6,#e3e3f0,#e4e4f0,#eeeffa,#ebebf8,#e8e9f6)'],
  ['Riding gear', 'matte-black-sunglasses', 'Backpack, shades, mirrors and visor film',
    'linear-gradient(180deg,#bbbbc6,#b6b7c2,#b6b7c0,#cacbd5,#c1c2cc,#d0d0dc,#d1d2dc,#c9c9d5,#bcbdc8)'],
  ['Styling', 'dragon-figure-pair', 'Dragons, grips and gem valve caps',
    'linear-gradient(180deg,#babbc6,#c1c1cc,#c8c8d4,#c8c8d4,#c9c9d5,#c7c7d2,#c9c9d5,#c7c7d2,#c0c0cb)'],
]

export function Home() {
  const { products } = useShop()
  const [params, setParams] = useSearchParams()
  const cat = params.get('c') ?? '', q = params.get('q') ?? ''
  useTitle(cat ? `${cat} | Motovance` : 'Motovance | Motorcycle accessories')
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = products?.filter(p => (!cat || p.category === cat) && words.every(w => `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(w)))
  const grid = !list ? <Loading /> : list.length
    ? <ul className="grid">{list.map((p, i) => <Card key={p.id} p={p} eager={(!!cat || !!q) && i < 4} />)}</ul>
    : <div className="state"><p>No products match{q && ` “${q}”`}.</p><button className="btn ghost" onClick={() => setParams({}, { replace: true })}>Show all products</button></div>

  if (cat || q.trim()) return <section className="wrap results">
    <div className="sechead"><h1>{cat ? <CatIcon c={cat} /> : <Search aria-hidden="true" />}{cat || `Results for “${q.trim()}”`}</h1><Link to="/">All products</Link></div>
    {grid}
  </section>

  const shown = (slug: string) => products?.find(p => p.slug === slug)
  const slab = (slug: string, photo: string, cls: string) => {
    const p = shown(slug)
    const inner = <><i /><img src={photo} alt="" /></>
    return p ? <Link to={`/p/${slug}`} className={`slab ${cls}`} aria-label={p.name}>{inner}</Link> : <div className={`slab ${cls}`}>{inner}</div>
  }
  // The hero layers shift slightly with the pointer, so the products sit in front of the panels.
  const tilt = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return
    const b = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', String((e.clientX - b.left) / b.width - 0.5))
    e.currentTarget.style.setProperty('--my', String((e.clientY - b.top) / b.height - 0.5))
  }
  const lights = products?.filter(p => p.category === 'Lights') ?? []
  const lock = shown('alarm-disc-lock')
  const packs = products?.filter(p => p.category === PACKAGES) ?? []
  const singles = list?.filter(p => p.category !== PACKAGES)
  return <>
    <section className="hero" onPointerMove={tilt}>
      <div className="slabs">{slab('led-eyes-backpack', '/hero-backpack.webp', 'red')}{slab('digital-tyre-inflator', '/hero-inflator.webp', 'white')}</div>
      <div className="wrap"><div className="pitch">
        <h1><span>Make your bike</span> <span>impossible to miss</span></h1>
        <p>Lights, locks, care and styling for your motorcycle. Pay cash when it reaches your door.</p>
        <div className="actions"><a className="btn" href="#products">Shop all products</a><Link className="btn line" to={catUrl('Lights')}>See the lights</Link></div>
      </div></div>
    </section>

    <section className="wrap block">
      <h2>What does your bike need?</h2>
      <ul className="tiles">{TILES.filter(([c]) => !products || products.some(p => p.category === c)).map(([c, photo, line, backdrop]) => <li key={c}>
        <Link to={catUrl(c)} style={{ background: backdrop }}><img src={`/products/${photo}.webp`} alt="" loading="lazy" width="1000" height="1000" />
          <span><CatIcon c={c} /><strong>{c}</strong><em>{line}</em></span></Link>
      </li>)}</ul>
    </section>

    {packs.length > 0 && <section className="wrap block packs">
      <div className="sechead"><h2>Ready-made packages</h2><Link to={catUrl(PACKAGES)}>All {packs.length} packages</Link></div>
      <ul className="grid">{packs.slice(0, 6).map(p => <Card key={p.id} p={p} />)}</ul>
    </section>}

    {lights.length > 0 && <Night lights={lights} />}

    {lock && <section className="spot">
      <div className="spotimg"><img src={lock.image} alt="" loading="lazy" width="1000" height="1000" /></div>
      <div className="wrap"><div>
        <h2>Touch the bike, wake the street</h2>
        <p>This disc lock has a 110 dB alarm built in. The neon cable reminds you to take it off before you ride.</p>
        <Price p={lock} />
        <Link className="btn dark" to={`/p/${lock.slug}`}>See the alarm lock</Link>
      </div></div>
    </section>}

    <section className="wrap block" id="products">
      <div className="sechead"><h2>Everything in the shop</h2>{singles && <span>{singles.length} products</span>}</div>
      {singles ? <ul className="grid">{singles.map(p => <Card key={p.id} p={p} />)}</ul> : <Loading />}
    </section>

    <section className="how" id="how"><div className="wrap">
      <h2>How to order</h2>
      <ol>
        <li><ShoppingBag aria-hidden="true" /><h3>Choose</h3><p>Add products or a ready-made package to your cart.</p></li>
        <li><MapPin aria-hidden="true" /><h3>Tell us where</h3><p>Enter your name, mobile number and full address. No account needed.</p></li>
        <li><PhoneCall aria-hidden="true" /><h3>We call you</h3><p>We confirm the price, delivery charge and delivery time before anything ships.</p></li>
        <li><Banknote aria-hidden="true" /><h3>Pay at the door</h3><p>Pay in cash when your parcel arrives.</p></li>
      </ol>
    </div></section>
  </>
}

export function ProductPage() {
  const { slug } = useParams()
  const { products, cart, setQty } = useShop()
  const nav = useNavigate()
  const [qty, setLocal] = useState(1)
  useEffect(() => setLocal(1), [slug])
  const p = products?.find(x => x.slug === slug)
  useTitle(p ? `${p.name} | Motovance` : 'Motovance')
  if (!products) return <Loading />
  if (!p) return <NotFound />
  const inCart = cart[p.id] ?? 0
  const related = products.filter(x => x.category === p.category && x.id !== p.id).slice(0, 4)
  return <div className="wrap">
    <p className="crumb"><Link to="/">Products</Link> / <Link to={`/?c=${encodeURIComponent(p.category)}`}>{p.category}</Link></p>
    <div className={p.category === PACKAGES ? 'detail pack' : 'detail'}>
      <img src={p.image} alt={p.name} width="1000" height="1000" />
      <div>
        <h1>{p.name}</h1>
        <Price p={p} />
        {p.price == null && <p className="hint">You can order now. We call you with the price first, and nothing ships until you agree.</p>}
        {p.in_stock ? <>
          <Qty value={qty} onChange={setLocal} label={p.name} min={1} />
          <div className="actions">
            <button className="btn" onClick={() => { setQty(p.id, Math.max(inCart, qty)); nav('/cart') }}><ShoppingBag aria-hidden="true" />Order now</button>
            <button className="btn ghost" onClick={() => setQty(p.id, inCart + qty)}><Plus aria-hidden="true" />Add to cart</button>
          </div>
          <p className="hint" role="status">{inCart > 0 && <>{inCart} in your cart. <Link to="/cart">View cart</Link></>}</p>
        </> : <p className="out">Out of stock</p>}
        <a className="wa" href={whatsapp(`Hello Motovance, I am interested in: ${p.name}\n${location.origin}/p/${p.slug}`)} target="_blank" rel="noreferrer"><WhatsAppIcon />Ask about this on WhatsApp</a>
        {p.description && <p className="desc">{p.description}</p>}
      </div>
    </div>
    {related.length > 0 && <section><h2>More in {p.category.toLowerCase()}</h2><ul className="grid">{related.map(r => <Card key={r.id} p={r} />)}</ul></section>}
  </div>
}

export function Cart() {
  useTitle('Your cart | Motovance')
  const { products, cart, setQty, clear } = useShop()
  const [done, setDone] = useState<{ no: number; phone: string } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [fail, setFail] = useState('')
  const [busy, setBusy] = useState(false)
  // Same id until the order changes, so a retry after a dropped connection cannot create a second order.
  const request = useRef({ id: '', body: '' })
  if (done) return <div className="wrap state">
    <CircleCheck aria-hidden="true" />
    <h1>Order #{done.no} received</h1>
    <p>We’ll call {done.phone} to confirm the price, delivery charge and delivery time. You pay in cash when it arrives.</p>
    <Link className="btn" to="/">Keep shopping</Link>
  </div>
  if (!products) return <Loading />
  const lines = products.filter(p => cart[p.id]).map(p => ({ p, qty: cart[p.id] }))
  const ok = lines.filter(l => l.p.in_stock)
  if (!lines.length) return <div className="wrap state"><ShoppingCart aria-hidden="true" /><h1>Your cart is empty</h1><Link className="btn" to="/">See all products</Link></div>
  const s = sum(ok.map(l => ({ price: l.p.price, qty: l.qty })))

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>
    const phone = cleanPhone(f.phone)
    const errs: Record<string, string> = {}
    if (f.name.trim().length < 2) errs.name = 'Enter your name'
    if (!phone) errs.phone = 'Enter an 11-digit mobile number, like 01712 345678'
    if (f.district.trim().length < 2) errs.district = 'Enter your district'
    if (f.address.trim().length < 8) errs.address = 'Enter your full address: house, road and area'
    setErrors(errs); setFail('')
    const first = Object.keys(errs)[0]
    if (first) return (form.elements.namedItem(first) as HTMLElement).focus()
    const body = { name: f.name.trim(), phone: phone!, address: f.address.trim(), district: f.district.trim(), note: f.note.trim(), items: ok.map(l => ({ product_id: l.p.id, qty: l.qty })) }
    const key = JSON.stringify(body)
    if (request.current.body !== key) request.current = { id: crypto.randomUUID(), body: key }
    setBusy(true)
    try {
      const no = await api.placeOrder({ requestId: request.current.id, ...body })
      setDone({ no, phone: phone! }); clear(); window.scrollTo(0, 0)
    } catch (err) { setFail(errorText(err)) } finally { setBusy(false) }
  }
  const field = (name: string, label: string, props: object = {}, area = false) => {
    const a = { id: name, name, 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `${name}-e` : undefined, ...props }
    return <div className="field"><label htmlFor={name}>{label}</label>{area ? <textarea rows={3} {...a} /> : <input {...a} />}
      {errors[name] && <p className="err" id={`${name}-e`}>{errors[name]}</p>}</div>
  }
  return <div className="wrap checkout">
    <section>
      <h1>Your cart</h1>
      <ul className="lines">{lines.map(({ p, qty }) => <li key={p.id}>
        <img src={small(p.image)} alt="" width="88" height="88" />
        <div><Link to={`/p/${p.slug}`}>{p.name}</Link>{p.in_stock ? <Price p={p} /> : <span className="out">Out of stock, not included</span>}</div>
        <div className="lineend">{p.in_stock && <Qty value={qty} onChange={n => setQty(p.id, n)} label={p.name} min={1} />}
          <button className="text" onClick={() => setQty(p.id, 0)} aria-label={`Remove ${p.name}`}><Trash2 aria-hidden="true" />Remove</button></div>
      </li>)}</ul>
      <dl className="totals">
        <div><dt>Products</dt><dd>{s.none ? 'Confirmed by phone' : taka(s.total) + (s.pending ? ' + unpriced items' : '')}</dd></div>
        <div><dt>Delivery</dt><dd>Confirmed by phone</dd></div>
      </dl>
    </section>
    <form onSubmit={submit} noValidate>
      <h2>Delivery details</h2>
      {mode === 'preview' && <p className="notice">Preview: this order is saved only in this browser.</p>}
      {field('name', 'Full name', { autoComplete: 'name', maxLength: 100 })}
      {field('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel', maxLength: 25 })}
      {field('district', 'District', { autoComplete: 'address-level1', maxLength: 60 })}
      {field('address', 'Full address', { autoComplete: 'street-address', maxLength: 500 }, true)}
      {field('note', 'Bike model, colour choice or other note (optional)', { maxLength: 500 }, true)}
      <p className="hint pay"><Banknote aria-hidden="true" />Pay in cash on delivery. We call to confirm before shipping.</p>
      {fail && <p className="err" role="alert">{fail}</p>}
      <button className="btn wide" disabled={busy || !ok.length}>{busy ? 'Placing order…' : 'Place order'}</button>
    </form>
  </div>
}

export function NotFound() {
  useTitle('Page not found | Motovance')
  return <div className="wrap state"><h1>We couldn’t find that page</h1><p>The product may no longer be sold.</p><Link className="btn" to="/">See all products</Link></div>
}
