import { useEffect, useState } from 'react'
import { api, type SaleRow } from './api'
import { errorText, periodStart, summarize, taka, type Period } from './util'

const PERIODS: [Period, string][] = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['month', 'This month'], ['all', 'All time']]
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const when = (key: string, long = false) => new Date(`${key.length === 7 ? `${key}-01` : key}T12:00:00Z`).toLocaleDateString('en-GB', key.length === 7 ? { month: long ? 'long' : 'short', year: 'numeric' } : { day: 'numeric', month: long ? 'long' : 'short' })

export default function Sales({ version }: { version: string }) {
  const [period, setPeriod] = useState<Period>('30')
  const [data, setData] = useState<{ period: Period; rows: SaleRow[] } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    api.sales(periodStart(period)).then(rows => { if (live) { setData({ period, rows }); setError('') } }, e => { if (live) setError(errorText(e)) })
    return () => { live = false }
  }, [period, version])
  const s = data && summarize(data.rows, data.period)
  return <section className="sales" aria-busy={data?.period !== period}>
    <div className="bar"><h2>Sales</h2>
      <div className="cats" role="group" aria-label="Period">{PERIODS.map(([p, label]) => <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>{label}</button>)}</div></div>
    {error && <p className="err" role="alert">{error}</p>}
    {!s ? !error && <p className="state">Loading sales…</p> : <>
      <dl className="stats">
        <div className="main"><dt>Delivered sales</dt><dd>{taka(s.delivered.value)}</dd><p>{count(s.delivered.count, 'order')} delivered</p></div>
        <div><dt>Still to deliver</dt><dd>{taka(s.open.value)}</dd><p>{count(s.open.count, 'open order')}</p></div>
        <div><dt>Orders</dt><dd>{s.orders}</dd><p>{s.cancelled ? `${s.cancelled} more cancelled` : 'None cancelled'}</p></div>
        <div><dt>Average order</dt><dd>{s.average === null ? 'No prices yet' : taka(s.average)}</dd><p>Fully priced orders only</p></div>
      </dl>
      {s.unpriced > 0 && <p className="notice">{count(s.unpriced, 'order')} still {s.unpriced === 1 ? 'needs' : 'need'} prices, so these totals are incomplete. Add prices in Orders.</p>}
      {s.orders > 0 && <div className="charts">
        {data.period !== 'today' && <Chart buckets={s.buckets} />}
        <div className="panel"><h3>Most ordered products</h3>
          <ol className="top5">{s.top.map(t => <li key={t.name}><span>{t.name}</span><b>{t.qty} ordered</b>
            <i style={{ width: `${t.qty / s.top[0].qty * 100}%` }} /><small>{t.value ? taka(t.value) : 'No price yet'}</small></li>)}</ol></div>
      </div>}
      {s.orders === 0 && <p className="state">No orders in this period.</p>}
      <p className="hint">Counted by the day the order was placed, Bangladesh time. Delivery charges and cancelled orders are not included in sales.</p>
    </>}
  </section>
}

function Chart({ buckets }: { buckets: { key: string; value: number; orders: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  const money = buckets.some(b => b.value > 0)
  const of = (b: { value: number; orders: number }) => money ? b.value : b.orders
  const high = Math.max(...buckets.map(of)), pow = 10 ** Math.floor(Math.log10(high))
  const max = [1, 2, 4, 5, 10].map(m => m * pow).find(m => m >= high)!
  const ticks = max >= 2 ? [max, max / 2, 0] : [max, 0]
  const monthly = buckets[0].key.length === 7, unit = monthly ? 'month' : 'day'
  const step = Math.ceil(buckets.length / 6), b = at === null ? null : buckets[at]
  return <div className="panel"><h3>{money ? 'Order value' : 'Orders'} by {unit}</h3>
    <div className="plot" onPointerLeave={() => setAt(null)}>
      <div className="axis" aria-hidden="true">{ticks.map(t => <span key={t} style={{ bottom: `${t / max * 100}%` }}>{money ? taka(t) : t}</span>)}</div>
      <div className="cols" role="img" aria-label={`${money ? 'Order value' : 'Orders'} by ${unit}. The numbers are in the table below.`}>
        {ticks.map(t => <hr key={t} style={{ bottom: `${t / max * 100}%` }} />)}
        {buckets.map((x, i) => <div key={x.key} className={i === at ? 'on' : ''} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
          {of(x) > 0 && <i style={{ height: `${of(x) / max * 100}%` }} />}{i % step === 0 && <span className={i / step % 2 ? 'alt' : ''}>{when(x.key)}</span>}</div>)}
        {b && <p className="tip" style={{ left: `clamp(70px, ${(at! + 0.5) / buckets.length * 100}%, calc(100% - 70px))` }}><strong>{taka(b.value)}</strong>{when(b.key, true)}, {count(b.orders, 'order')}</p>}
      </div>
    </div>
    <details><summary>Show as table</summary><table><thead><tr><th>{monthly ? 'Month' : 'Day'}</th><th>Orders</th><th>Value</th></tr></thead>
      <tbody>{buckets.filter(x => x.orders).map(x => <tr key={x.key}><td>{when(x.key, true)}</td><td>{x.orders}</td><td>{taka(x.value)}</td></tr>)}</tbody></table></details>
  </div>
}
