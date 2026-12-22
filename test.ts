import assert from 'node:assert/strict'
import { BASE, parse, solve, validate, type Block } from './src/engine'
const blocks: Block[] = []; let table = BASE
const run = (t: string) => { const p = parse(t); assert('block' in p, t); blocks.push(p.block); const r = solve(table, blocks); table = r.next; return r.fixes }
const one = run('Patil sir is on leave after 11.')
assert.deepEqual(one.map(f => [f.before.id, f.after?.slot, f.after?.teacher, f.after?.room]), [['c', 11, 'Joshi', '303']])
const two = run('Lab 2 PCs are down today.')
assert.deepEqual(two.map(f => [f.before.id, f.after?.slot, f.after?.teacher, f.after?.room]), [['b', 12, 'Kulkarni', 'Lab 1']])
assert.equal(table.find(l => l.id === 'c')!.room, '303')
assert.deepEqual(validate(table, blocks), [])
assert.equal(run('Lab 1 is down')[0].after, null)
assert('block' in parse("Patil won't be available post 11."))
assert('ask' in parse('Someone is on leave'))
assert('ask' in parse('Patil is on leave tomorrow'))
console.log('All scenario tests passed')
