import { useEffect, useState } from 'react'
import { LayoutDashboard, CalendarDays, AlertTriangle, History, Megaphone, RotateCcw, Copy, Check, Loader2 } from 'lucide-react'
import { BASE, SLOTS, time, changed, blocked, parse, solve, validate, type Lesson, type Block, type Plan } from './engine'

type Entry = { text: string; at: string; fixes: Plan['fixes'] }
type State = { table: Lesson[]; blocks: Block[]; history: Entry[] }
const fresh: State = { table: BASE, blocks: [], history: [] }
const KEY = 'classrescue-v1'
function load(): { state: State; error: string } {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { state: fresh, error: '' }
    const s = JSON.parse(raw) as State
    if (s.table?.length !== BASE.length || !Array.isArray(s.blocks) || !Array.isArray(s.history)) throw 0
    return { state: s, error: '' }
  } catch { return { state: fresh, error: 'Saved data could not be read, so the sample timetable is shown.' } }
}
const show = (l: Lesson) => `${time(l.slot)}, ${l.teacher}, ${l.room}`

function Grid({ table, blocks }: { table: Lesson[]; blocks: Block[] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[420px] border-separate border-spacing-1 text-sm">
    <thead><tr><th className="p-2 text-left">Time</th><th>SY-A</th><th>SY-B</th></tr></thead>
    <tbody>{SLOTS.map(s => <tr key={s}><th className="p-2 text-left whitespace-nowrap">{time(s)}</th>
      {['SY-A', 'SY-B'].map(sec => <td key={sec} className="h-20 w-[42%] align-top">
        {table.filter(l => l.slot === s && l.section === sec).map(l => {
          const bad = blocked(l, blocks).length > 0
          return <div key={l.id} className={`h-full rounded-lg border p-2 transition ${bad ? 'border-rose-400 bg-rose-950' : changed(l) ? 'border-amber-300 bg-violet-900' : 'border-indigo-800 bg-indigo-950'}`}>
            <b>{l.subject}</b><div>{l.teacher}, {l.room}</div>
            {(bad || changed(l)) && <small className={bad ? 'text-rose-300' : 'text-amber-200'}>{bad ? 'Unresolved' : 'Changed'}</small>}
          </div>
        })}</td>)}</tr>)}</tbody></table></div>
}

const NAV = [['Dashboard', LayoutDashboard], ['Timetable', CalendarDays], ['Disruptions', AlertTriangle], ['Rescue History', History], ['Notices', Megaphone]] as const

export default function App() {
  const [init] = useState(load)
  const [state, setState] = useState(init.state)
  const [error, setError] = useState(init.error)
  const [page, setPage] = useState<string>('Dashboard')
  const [text, setText] = useState('')
  const [ask, setAsk] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<(Plan & { block: Block; text: string }) | null>(null)
  const [copied, setCopied] = useState('')
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { setError('Changes could not be saved in this browser.') } }, [state])

  const analyse = () => {
    setAsk(''); setDone(''); setPending(null)
    const p = parse(text)
    if ('ask' in p) return setAsk(p.ask)
    setBusy(true)
    setTimeout(() => {
      try { setPending({ ...solve(state.table, [...state.blocks, p.block]), block: p.block, text }) }
      catch { setError('The timetable could not be checked. Reset the demo and try again.') }
      setBusy(false)
    }, 200)
  }
  const approve = () => {
    if (!pending) return
    const blocks = [...state.blocks, pending.block]
    const lost = pending.fixes.filter(f => !f.after).map(f => f.before.id)
    // Re-check the whole timetable before saving; classes still blocked (now or earlier) are not held
    const errors = validate(pending.next.filter(l => !lost.includes(l.id) && !blocked(l, blocks).length), blocks)
    if (errors.length) return setError(errors.join('. '))
    setState({ table: pending.next, blocks, history: [...state.history, { text: pending.text, at: new Date().toLocaleString(), fixes: pending.fixes }] })
    setDone('Saved. The whole timetable was re-checked.'); setPending(null); setText('')
  }
  const reset = () => { setState(fresh); setPending(null); setText(''); setAsk(''); setError(''); setDone('Demo reset.') }

  const unresolved = state.table.filter(l => blocked(l, state.blocks).length)
  const notices = state.history.flatMap((h, i) => h.fixes.filter(f => f.after).map(f => {
    const a = f.after!, b = f.before
    const latest = state.table.find(l => l.id === a.id)!
    const old = show(latest) !== show(a) || blocked(latest, state.blocks).length > 0
    return { key: `${i}-${a.id}`, old, body: `Notice for ${a.section}: ${a.subject}\nOriginal time: ${time(b.slot)} (${b.teacher}, ${b.room})\nUpdated: ${time(a.slot)} with ${a.teacher} in ${a.room}` }
  })).reverse()

  const form = <section className="card space-y-3">
    <h2 className="font-semibold">Report a disruption</h2>
    <div className="flex flex-wrap gap-2">
      <input aria-label="Disruption" className="min-w-0 flex-1 rounded-lg border border-indigo-700 bg-[#0b1030] p-2" placeholder="Patil sir is on leave after 11." value={text}
        onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !busy && analyse()} />
      <button className="btn" onClick={analyse} disabled={busy || !text.trim()}>{busy && <Loader2 size={16} className="animate-spin" />}{busy ? 'Checking' : 'Find replacements'}</button>
    </div>
    <div className="flex flex-wrap gap-2 text-xs">{['Patil sir is on leave after 11.', 'Lab 2 PCs are down today.'].map(x => <button key={x} className="btn ghost" onClick={() => setText(x)}>{x}</button>)}</div>
    <p className="text-xs text-indigo-300">Messages are read by built-in rules, not an AI model.</p>
    {ask && <p role="alert" className="text-amber-200">{ask}</p>}
    {done && <p className="text-emerald-300">{done}</p>}
    {pending && <div className="space-y-3 border-t border-indigo-800 pt-3">
      <p>{pending.block.name} unavailable from {pending.block.from > 12 ? 1 : pending.block.from} to {pending.block.to > 12 ? 1 : pending.block.to}. {pending.fixes.length} class(es) affected.</p>
      {pending.fixes.map(f => <div key={f.before.id} className={`rounded-lg border p-3 ${f.after ? 'border-emerald-500' : 'border-rose-500'}`}>
        <b>{f.before.section} {f.before.subject}</b>
        <div className="text-sm">Original: {show(f.before)}</div>
        <div className="text-sm">{f.after ? `Proposed: ${show(f.after)}` : 'No solution'}</div>
        <p className="text-sm text-indigo-200">{f.why}</p>
        {f.others.length > 0 && <p className="text-xs text-indigo-300">Also valid: {f.others.join('; ')}</p>}
      </div>)}
      <button className="btn mr-2" onClick={approve}>{pending.fixes.some(f => !f.after) ? 'Save and leave unresolved classes flagged' : pending.fixes.length ? 'Approve changes' : 'Record disruption'}</button>
      <button className="btn ghost" onClick={() => setPending(null)}>Discard</button>
    </div>}
  </section>

  const grid = (title: string, table: Lesson[], blocks: Block[]) => <section className="card min-w-0"><h2 className="mb-2 font-semibold">{title}</h2><Grid table={table} blocks={blocks} /></section>

  return <div className="min-h-screen md:flex">
    <aside className="bg-[#10153a] p-4 md:w-56">
      <div className="mb-4 text-xl font-bold">ClassRescue <span className="text-violet-400">AI</span></div>
      <nav className="flex flex-wrap gap-1 md:flex-col">{NAV.map(([n, Icon]) => <button key={n} onClick={() => setPage(n)} aria-current={page === n}
        className={`flex cursor-pointer items-center gap-2 rounded-lg p-2 text-sm ${page === n ? 'bg-violet-600' : 'hover:bg-indigo-900'}`}><Icon size={16} />{n}</button>)}</nav>
      <button className="btn ghost mt-4 text-sm" onClick={reset}><RotateCcw size={14} />Reset demo</button>
    </aside>
    <main className="min-w-0 flex-1 space-y-4 p-4 md:p-8">
      <h1 className="text-2xl font-bold">{page}</h1>
      {error && <p role="alert" className="card text-rose-300">{error}</p>}
      {unresolved.map(l => <p key={l.id} className="card text-rose-300">{l.section} {l.subject} at {time(l.slot)} has no valid arrangement.</p>)}
      {page === 'Dashboard' && <>
        <p>{state.table.length} classes, {state.table.filter(changed).length} changed, {unresolved.length} unresolved</p>
        {grid('Current timetable', state.table, state.blocks)}{form}</>}
      {page === 'Disruptions' && <>{form}<section className="card"><h2 className="font-semibold">Active disruptions</h2>
        {state.blocks.length ? state.blocks.map((b, i) => <p key={i}>{b.name}, {b.from}:00 to {b.to}:00 (24-hour)</p>) : <p>None reported.</p>}</section></>}
      {page === 'Timetable' && <div className="grid gap-4 xl:grid-cols-2">{grid('Original', BASE, [])}{grid('Updated', state.table, state.blocks)}</div>}
      {page === 'Rescue History' && (state.history.length ? [...state.history].reverse().map((h, i) => <div key={i} className="card">
        <b>“{h.text}”</b><div className="text-xs">{h.at}</div>
        {h.fixes.length ? h.fixes.map(f => <p key={f.before.id} className="text-sm">{f.before.section} {f.before.subject}: {show(f.before)} changed to {f.after ? show(f.after) : 'no solution'}</p>) : <p>No classes affected.</p>}
      </div>) : <p>Approve a change and it will appear here.</p>)}
      {page === 'Notices' && (notices.length ? notices.map(n => <div key={n.key} className="card">
        {n.old && <p className="text-amber-200">Superseded by a later disruption. Do not send.</p>}
        <pre className="mb-2 whitespace-pre-wrap font-sans">{n.body}</pre>
        <button className="btn" disabled={n.old} onClick={() => navigator.clipboard.writeText(n.body).then(() => setCopied(n.key), () => setError('Copy failed. Select the text and copy it manually.'))}>
          {copied === n.key ? <Check size={16} /> : <Copy size={16} />}{copied === n.key ? 'Copied' : 'Copy notice'}</button>
      </div>) : <p>Notices are created when you approve a change.</p>)}
    </main>
  </div>
}
