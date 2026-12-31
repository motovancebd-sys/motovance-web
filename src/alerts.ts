import { useCallback, useEffect, useRef, useState } from 'react'
import { api, mode, type Order } from './api'
import { errorText } from './util'

const LAST = 'mv-last-order', ON = 'mv-alerts'
const EVERY = mode === 'preview' ? 3000 : 20000
let audio: AudioContext | null = null

function chime() {
  if (!audio || audio.state !== 'running') return
  for (const [i, hz] of [880, 1175, 1568].entries()) {
    const t = audio.currentTime + i * 0.16, o = audio.createOscillator(), g = audio.createGain()
    o.frequency.value = hz
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
    o.connect(g).connect(audio.destination)
    o.start(t)
    o.stop(t + 0.42)
  }
}
/** Browsers only allow sound after a click or key press on the page. */
async function unlock() { audio ??= new AudioContext(); if (audio.state !== 'running') await audio.resume() }

/** Orders, plus alerts for ones that arrived since the panel was last open. */
export function useOrders() {
  const [list, setList] = useState<Order[] | null>(null)
  const [fresh, setFresh] = useState<Order[]>([])
  const [error, setError] = useState('')
  const [lost, setLost] = useState(false)
  const [on, setOn] = useState(() => localStorage.getItem(ON) === 'on')
  const known = useRef<Set<string> | null>(null), seq = useRef(0), alerting = useRef(on)
  alerting.current = on

  const reload = useCallback(async () => {
    const n = ++seq.current
    try {
      const l = await api.orders()
      if (n !== seq.current) return // a newer request is on its way
      const last = localStorage.getItem(LAST)
      const added = l.filter(o => o.status === 'new' && (known.current ? !known.current.has(o.id) : last !== null && o.order_no > Number(last)))
      known.current = new Set([...(known.current ?? []), ...l.map(o => o.id)])
      localStorage.setItem(LAST, String(Math.max(0, ...l.map(o => o.order_no))))
      setList(l); setError(''); setLost(false)
      // An alert goes away once its order has been handled.
      setFresh(f => [...added, ...f.filter(x => l.some(o => o.id === x.id && o.status === 'new'))])
      if (!added.length) return
      if (!alerting.current) return
      chime()
      if ('Notification' in window && Notification.permission === 'granted') try {
        const note = new Notification(added.length === 1 ? `New order #${added[0].order_no}` : `${added.length} new orders`, { body: 'Open the admin panel to confirm it.', icon: '/favicon.svg', tag: `order-${added[0].order_no}` })
        note.onclick = () => { window.focus(); note.close() }
      } catch { /* phones without page notifications still get the sound and banner */ }
    } catch (e) { if (n === seq.current) setError(errorText(e)) }
  }, [])

  useEffect(() => {
    reload()
    const check = async () => {
      try {
        const ids = await api.recentOrderIds()
        setLost(false)
        if (!known.current || ids.some(id => !known.current!.has(id))) await reload()
      } catch { setLost(true) }
    }
    const timer = setInterval(check, EVERY)
    const seen = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', seen)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', seen) }
  }, [reload])

  useEffect(() => {
    if (!on) return
    const wake = () => { unlock().catch(() => {}) }
    addEventListener('pointerdown', wake); addEventListener('keydown', wake)
    return () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake) }
  }, [on])

  useEffect(() => { document.title = `${fresh.length ? `(${fresh.length}) ` : ''}Admin | Motovance`; return () => { document.title = 'Admin | Motovance' } }, [fresh.length])

  /** Returns a note for the person when the browser will not allow everything. */
  async function toggle(): Promise<string> {
    if (on) { setOn(false); localStorage.removeItem(ON); return 'Sound and pop-ups are off. New orders still show here.' }
    setOn(true); localStorage.setItem(ON, 'on')
    try { await unlock(); chime() } catch { return 'This browser blocked the sound.' }
    if (!('Notification' in window)) return 'Sound is on. This browser has no pop-up notifications.'
    const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
    return p === 'granted' ? 'Alerts are on. Keep this page open in a tab.' : 'Sound is on. Pop-ups are blocked in your browser settings.'
  }
  return { list, error, setError, lost, reload, fresh, clear: () => setFresh([]), on, toggle }
}
