export type Lesson = { id: string; slot: number; section: string; subject: string; teacher: string; room: string }
export type Block = { kind: 'teacher' | 'room'; name: string; from: number; to: number }
export const SLOTS = [10, 11, 12]
export const time = (s: number) => `${s > 12 ? s - 12 : s}–${s + 1 > 12 ? s - 11 : s + 1}`
const L = (id: string, slot: number, section: string, subject: string, teacher: string, room: string): Lesson => ({ id, slot, section, subject, teacher, room })
export const BASE: Lesson[] = [
  L('a', 10, 'SY-A', 'DSA', 'Patil', '301'), L('b', 11, 'SY-A', 'DBMS Lab', 'Kulkarni', 'Lab 2'),
  L('c', 11, 'SY-B', 'DSA', 'Patil', '302'), L('d', 12, 'SY-B', 'Maths', 'Joshi', '302')]
// [from, to) periods in which a resource may be NEWLY assigned
export const TEACHERS: Record<string, [number, number]> = { Joshi: [10, 12], Deshmukh: [11, 13], Kulkarni: [12, 13] }
export const ROOMS: Record<string, [number, number]> = { '303': [10, 13], 'Lab 1': [12, 13] }
const within = (w: [number, number] | undefined, s: number) => !!w && s >= w[0] && s < w[1]
const isLab = (l: { subject: string }) => /\blab\b/i.test(l.subject)
export const blocked = (l: Lesson, blocks: Block[]) =>
  blocks.filter(b => l.slot >= b.from && l.slot < b.to && (b.kind === 'teacher' ? l.teacher : l.room) === b.name)
export const changed = (l: Lesson) => { const o = BASE.find(x => x.id === l.id)!; return o.slot !== l.slot || o.teacher !== l.teacher || o.room !== l.room }

/** Independent validator. An empty array means the timetable is valid. */
export function validate(t: Lesson[], blocks: Block[]): string[] {
  const out: string[] = []
  t.forEach((l, i) => {
    const tag = `${l.section} ${l.subject} at ${time(l.slot)}`
    if (!SLOTS.includes(l.slot)) out.push(`${tag}: outside college hours`)
    blocked(l, blocks).forEach(b => out.push(`${tag}: ${b.name} is unavailable`))
    if (isLab(l) !== l.room.startsWith('Lab')) out.push(`${tag}: ${isLab(l) ? 'a lab needs a lab room' : 'a lecture needs a classroom'}`)
    if (changed(l)) {
      if (!within(TEACHERS[l.teacher], l.slot)) out.push(`${tag}: ${l.teacher} has no listed availability`)
      if (!within(ROOMS[l.room], l.slot)) out.push(`${tag}: room ${l.room} has no listed availability`)
    }
    t.slice(i + 1).filter(m => m.slot === l.slot).forEach(m => {
      (['teacher', 'section', 'room'] as const).forEach(k => { if (l[k] === m[k]) out.push(`${tag}: ${k} ${l[k]} is double-booked`) })
    })
  })
  return out
}

export type Fix = { before: Lesson; after: Lesson | null; why: string; others: string[] }
export type Plan = { next: Lesson[]; fixes: Fix[] }

/** Deterministic search: fewest unresolved classes, then keep time, teacher and order of the lists. */
export function solve(current: Lesson[], blocks: Block[]): Plan {
  const hit = current.filter(l => blocked(l, blocks).length)
  const safe = current.filter(l => !hit.includes(l))
  const options = (l: Lesson, placed: Lesson[]) => SLOTS.filter(s => s >= l.slot).flatMap(slot => {
    const teachers = [...new Set([l.teacher, ...Object.keys(TEACHERS)])]
    const rooms = [...new Set([l.room, ...Object.keys(ROOMS)])]
    return teachers.flatMap(teacher => rooms.map(room => ({ ...l, slot, teacher, room })))
  }).filter(c => validate([...placed, c], blocks).length === validate(placed, blocks).length)
  let best: (Lesson | null)[] = [], bestMiss = Infinity
  const search = (i: number, placed: Lesson[], picks: (Lesson | null)[], miss: number) => {
    if (miss >= bestMiss) return
    if (i === hit.length) { best = picks; bestMiss = miss; return }
    for (const c of options(hit[i], placed)) search(i + 1, [...placed, c], [...picks, c], miss)
    search(i + 1, placed, [...picks, null], miss + 1)
  }
  search(0, safe, [], 0)
  const fixes = hit.map((before, i): Fix => {
    const after = best[i]
    if (!after) return { before, after, others: [], why: `No listed teacher, room and period can legally host ${before.section} ${before.subject}.` }
    const rest = [...safe, ...best.filter((x, j): x is Lesson => !!x && j !== i)]
    const why = `${after.teacher} and ${isLab(after) ? '' : 'Room '}${after.room} are listed available at ${time(after.slot)}, neither is double-booked, and ${after.section} is free.`
      + (isLab(after) ? ' The lab stays in a lab.' : '') + (after.slot !== before.slot ? ` No valid option exists at ${time(before.slot)}, so the session moves.` : '')
    const others = options(before, rest).filter(o => JSON.stringify(o) !== JSON.stringify(after)).map(o => `${time(o.slot)}, ${o.teacher}, ${o.room}`)
    return { before, after, why, others }
  })
  return { fixes, next: current.map(l => fixes.find(f => f.before.id === l.id)?.after ?? l) }
}

export type Parsed = { block: Block } | { ask: string }
/** Rule-based reader (not an AI model). Asks whenever it is unsure. */
export function parse(input: string): Parsed {
  let s = input.toLowerCase()
  if (/tomorrow|yesterday|next |monday|tuesday|wednesday|thursday|friday|saturday|later|morning|afternoon|half day/.test(s))
    return { ask: 'This timetable covers one day, 10–1. Which hours today are affected, e.g. “after 11”?' }
  if (!/leave|unavailable|not available|won['’]?t|can['’]?t|\bdown\b|closed|absent|sick|broken|out of/.test(s))
    return { ask: 'What is unavailable? Say, for example, “Patil is on leave after 11”.' }
  const found: { kind: Block['kind']; name: string }[] = []
  for (const name of ['Patil', 'Kulkarni', 'Joshi', 'Deshmukh']) if (s.includes(name.toLowerCase())) found.push({ kind: 'teacher', name })
  for (const [re, name] of [[/\blab\s*1\b/, 'Lab 1'], [/\blab\s*2\b/, 'Lab 2'], [/\b301\b/, '301'], [/\b302\b/, '302'], [/\b303\b/, '303']] as const)
    if (re.test(s)) { found.push({ kind: 'room', name }); s = s.replace(re, ' ') }
  if (found.length !== 1) return { ask: found.length ? 'Please report one teacher or room at a time.' : 'Which teacher or room? Teachers: Patil, Kulkarni, Joshi, Deshmukh. Rooms: 301, 302, 303, Lab 1, Lab 2.' }
  const h = (x: string) => (+x < 8 ? +x + 12 : +x)
  let from = 10, to = 13, m: RegExpMatchArray | null
  const n = '(\\d{1,2})(?::00)?\\s*(?:am|pm)?'
  if ((m = s.match(new RegExp(`${n}\\s*(?:-|–|to)\\s*${n}`)))) { from = h(m[1]); to = h(m[2]) }
  else if ((m = s.match(new RegExp(`(?:after|post|from|since)\\s*${n}`)))) from = h(m[1])
  else if ((m = s.match(new RegExp(`(?:before|till|until)\\s*${n}`)))) to = h(m[1])
  else if ((m = s.match(new RegExp(`\\bat\\s*${n}`)))) { from = h(m[1]); to = from + 1 }
  if (/\d/.test(m ? s.replace(m[0], '') : s) || from >= to || from >= 13 || to <= 10) return { ask: 'I could not read the time. Use “after 11”, “11 to 12” or “at 11”.' }
  return { block: { ...found[0], from, to } }
}
