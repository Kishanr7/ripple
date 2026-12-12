import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate, checkLinks } from './validate.mjs'
import { parseOff, shareBase, shareURL } from './off.mjs'
import { evaluate, substitutions } from './engine.mjs'

const data = JSON.parse(readFileSync(new URL('./lighting.json', import.meta.url)))
const run = (...removed) => evaluate(data, removed).nodes

test('all designs work at baseline and every edge validates', () => {
  validate(data)
  assert.ok([...run().values()].every(node => node.state === 'working'))
})

test('featured find: without tungsten, carbon saves the bulb and only the tube fails', () => {
  const nodes = run('coil')
  assert.equal(nodes.get('bulb').state, 'saved')
  assert.equal(nodes.get('filament').provider, 'carbon')
  assert.equal(nodes.get('cathode').state, 'failed')
  const { designs } = evaluate(data, ['coil'])
  assert.deepEqual(designs.filter(n => n.state === 'failed').map(n => n.id), ['tube'])
  assert.deepEqual(designs.filter(n => n.state === 'saved').map(n => n.id), ['bulb'])
})

test('vacuum takes over from bulb gas fill', () => {
  const nodes = run('gas')
  assert.equal(nodes.get('bulb').state, 'saved')
  assert.equal(nodes.get('protect').provider, 'vacuum')
  assert.equal(run('vacuum').get('bulb').state, 'working')
})

test('UV LEDs save the LCD after losing both blue LEDs and mercury discharge', () => {
  assert.equal(run('blue').get('backlight').provider, 'strip')
  assert.equal(run('blue').get('lcd').state, 'saved')
  assert.equal(run('mercury').get('lcd').state, 'working')
  const both = run('blue', 'mercury')
  assert.equal(both.get('lcd').state, 'saved')
  assert.equal(both.get('backlight').provider, 'uv-white')
  assert.equal(run('blue', 'mercury', 'uv-led').get('lcd').state, 'failed')
  assert.deepEqual(run('mercury', 'blue', 'blue'), run('blue', 'mercury'))
})

test('losing tungsten wire takes down the fluorescent tube via its hot cathode', () => {
  const nodes = run('coil')
  let current = nodes.get('tube')
  for (const id of ['hot', 'cathode', 'heat', 'coil']) {
    assert.equal(current.state, 'failed')
    const step = current.steps.find(s => s.node.id === id)
    assert.ok(step.why && step.sources[0].url)
    current = step.node
  }
  assert.equal(current.state, 'removed')
  assert.equal(nodes.get('strip').state, 'working')
})

test('plastic saves the cell and LCD when glass loss breaks the bulb and both tubes', () => {
  const nodes = run('glass')
  for (const id of ['crystals','lcd']) assert.equal(nodes.get(id).state, 'saved')
  for (const id of ['bulb','tube','strip']) assert.equal(nodes.get(id).state, 'failed')
  assert.equal(nodes.get('sandwich').provider, 'plastic')
  assert.equal(run('glass','plastic').get('lcd').state, 'failed')
  for (const id of ['white','rgb','backlight']) assert.equal(nodes.get(id).state, 'working')
})

test('LCD explanations follow the actual substitutions in both branches', () => {
  const changes = (...removed) => substitutions(run(...removed).get('lcd'))
    .map(({ preferred, selected }) => [preferred.id, selected.id])
  assert.deepEqual(changes('glass'), [['glass', 'plastic']])
  assert.deepEqual(changes('glass', 'phosphors'), [['white', 'rgb'], ['glass', 'plastic']])
  assert.deepEqual(changes('glass', 'blue', 'mercury'), [['white', 'uv-white'], ['glass', 'plastic']])
  assert.deepEqual(changes('glass', 'plastic'), [])
})

test('carbon replaces tungsten only in the bulb', () => {
  const nodes = run('coil')
  assert.equal(nodes.get('filament').provider, 'carbon')
  assert.equal(nodes.get('bulb').state, 'saved')
  assert.equal(nodes.get('heat').state, 'failed')
  assert.equal(run('coil','carbon').get('bulb').state, 'failed')
})

test('experimental platinum lamps are a sourced gap, not a substitute', () => {
  assert.equal(run('coil').get('filament').limit, undefined)
  const { limit } = run('coil', 'carbon').get('filament')
  assert.match(limit.note, /platinum/)
  assert.match(limit.source.title, /Schroeder/)
  assert.ok(!('platinum' in data.technologies))
})

test('backlight exhaustion carries a sourced limitation', () => {
  assert.equal(run('blue').get('backlight').limit, undefined)
  assert.equal(run('mercury', 'blue').get('backlight').limit, undefined)
  const { limit } = run('phosphors', 'blue').get('backlight')
  assert.match(limit.note, /xenon/)
  assert.ok(limit.source.url)
})

test('phosphor loss disables three backlight options, leaving only RGB', () => {
  const nodes = run('phosphors')
  assert.deepEqual(Object.keys(data.designs).filter(id => nodes.get(id).state === 'failed'), ['tube','strip','white','uv-white'])
  assert.equal(nodes.get('backlight').provider, 'rgb')
  assert.equal(nodes.get('lcd').state, 'saved')
})

test('each electrode technology is needed only on its own branch', () => {
  const hot = run('oxide'), cold = run('hollow')
  for (const id of ['emit','cathode','tube']) {
    assert.equal(hot.get(id).state, 'failed')
    assert.equal(cold.get(id).state, 'working')
  }
  for (const id of ['cold','strip']) {
    assert.equal(cold.get(id).state, 'failed')
    assert.equal(hot.get(id).state, 'working')
  }
})

test('losing red and green alone affects only RGB, and parts are counted separately', () => {
  const { designs, parts } = evaluate(data, ['colors'])
  assert.equal(designs.length, 7)
  assert.deepEqual(parts.map(p => p.id), ['cathode','crystals'])
  assert.deepEqual(designs.filter(n => n.state !== 'working').map(n => n.id), ['rgb'])
})

test('off ignores empty, unknown, and repeated IDs', () => {
  const ids = Object.keys(data.technologies)
  assert.deepEqual([...parseOff('?off=,bad,blue%2Cblue,,&off=coil,blue&x=oxide', ids)], ['blue','coil'])
  for (const query of ['', '?off=', '?off=constructor,unknown']) assert.equal(parseOff(query, ids).size, 0)
})

test('shares contain only known removals in file order, without other URL data', () => {
  const ids = Object.keys(data.technologies)
  const base = 'https://example.org/demo/?off=unknown&other=private#note'
  const chosen = new Set(['blue','bad','glass'])
  const link = shareURL(base, ids, chosen)
  assert.equal(link, 'https://example.org/demo/?off=glass%2Cblue')
  assert.deepEqual([...parseOff(new URL(link).search, ids)], ['glass','blue'])
  assert.equal(shareURL(base, ids, new Set()), 'https://example.org/demo/')
})

test('shares from a local server use the public address', () => {
  const site = 'https://kishanr7.github.io/ripple/'
  for (const local of ['http://127.0.0.1:4831/?off=coil', 'http://localhost:8000/', 'http://ripple.localhost/', 'http://[::1]:4831/'])
    assert.equal(shareBase(local, site), site)
  assert.equal(shareBase('https://kishanr7.github.io/ripple/?off=coil', site), 'https://kishanr7.github.io/ripple/?off=coil')
  assert.equal(shareBase('https://example.org/fork/', site), 'https://example.org/fork/')
  assert.equal(shareBase('http://127.0.0.1:4831/', undefined), 'http://127.0.0.1:4831/')
})

test('validator rejects missing hints and non-web evidence links', () => {
  const copy = structuredClone(data)
  delete copy.hints.lcd
  assert.throws(() => validate(copy), /Missing hint for lcd/)
  copy.hints.lcd = data.hints.lcd
  copy.sources.fill.url = 'file:///test.pdf'
  assert.throws(() => validate(copy), /Invalid source/)
})

// Bottom-up reachability, once with all options and once with only first choices.
function reachable(removed, primaryOnly) {
  const live = new Set(Object.keys(data.technologies).filter(id => !removed.includes(id)))
  const available = edge => live.has(edge.id)
  let size
  do {
    size = live.size
    for (const [id, { any }] of Object.entries(data.capabilities)) {
      if (primaryOnly ? available(any[0]) : any.some(available)) live.add(id)
    }
    for (const [id, { all }] of Object.entries(data.designs)) {
      if (all.every(available)) live.add(id)
    }
  } while (size !== live.size)
  return live
}

function checkAllNodes(removed) {
  const live = reachable(removed, false), primary = reachable(removed, true)
  const { nodes, designs, parts } = evaluate(data, removed)
  const expected = [...Object.keys(data.technologies), ...Object.keys(data.capabilities), ...Object.keys(data.designs)]
  assert.equal(nodes.size, expected.length)
  for (const id of expected) {
    const state = removed.includes(id) ? 'removed' : primary.has(id) ? 'working' : live.has(id) ? 'saved' : 'failed'
    const result = nodes.get(id)
    assert.equal(result.state, state, id + ' with ' + removed)
    const changes = substitutions(result)
    assert.equal(changes.length > 0, state === 'saved')
    for (const { preferred, selected } of changes) {
      assert.ok(!live.has(preferred.id) && live.has(selected.id))
    }
    const spec = data.capabilities[id] ?? data.designs[id]
    if (!spec) continue
    if (spec.any) assert.equal(result.provider, spec.any.find(edge => live.has(edge.id))?.id)
    if (spec.incomplete) assert.equal(Boolean(result.limit), !live.has(id))
    assert.equal(result.steps.length, (spec.any ?? spec.all).length)
    for (const step of result.steps) assert.equal(step.node, nodes.get(step.node.id))
  }
  assert.ok(designs.every(n => !n.part) && parts.every(n => n.part))
  return live
}

test('least fixed point agrees for every node at baseline, every single and every pair', () => {
  const ids = Object.keys(data.technologies)
  const cases = [[], ...ids.map(id => [id]), ...ids.flatMap((id,i) => ids.slice(i+1).map(other => [id,other]))]
  const outages = []
  for (const removed of cases) {
    const live = checkAllNodes(removed)
    if (!live.has('lcd')) outages.push(removed)
  }
  assert.deepEqual(outages, [['glass','plastic'], ['phosphors','blue'], ['phosphors','colors']])
})

test('all larger removal sets agree on outcomes, selected providers, trace and evidence limits', () => {
  const ids = Object.keys(data.technologies)
  function combinations(start, removed) {
    if (removed.length > 2) checkAllNodes(removed)
    for (let i = start; i < ids.length; i++) combinations(i + 1, [...removed, ids[i]])
  }
  combinations(0, [])
})

test('validator rejects the wrong requirement field even when it is falsy', () => {
  for (const value of [false, 0, '', null, [], undefined]) {
    const copy = structuredClone(data)
    copy.designs.bulb.any = value
    assert.throws(() => validate(copy), /Invalid requirements for bulb/)
    delete copy.designs.bulb.any
    copy.capabilities.heat.all = value
    assert.throws(() => validate(copy), /Invalid requirements for heat/)
  }
})

test('disconnected parts and their dependencies cannot validate each other', () => {
  const copy = structuredClone(data)
  copy.designs.tube.all = copy.designs.tube.all.filter(edge => edge.id !== 'hot')
  assert.throws(() => validate(copy), error => {
    assert.match(error.message, /Unreachable/)
    for (const id of ['hot','cathode','heat','emit','oxide']) assert.match(error.message, new RegExp('\\b' + id + '\\b'))
    assert.doesNotMatch(error.message, /\bcoil\b/) // The bulb still uses tungsten.
    return true
  })
})

test('validator rejects a disconnected capability even if its provider is used elsewhere', () => {
  const copy = structuredClone(data)
  copy.capabilities.orphan = structuredClone(copy.capabilities.heat)
  assert.throws(() => validate(copy), /Unreachable.*orphan/)
})

test('validator rejects unused technologies, unused references and invalid part flags', () => {
  const copy = structuredClone(data)
  copy.technologies.orphan = 'Orphan'
  assert.throws(() => validate(copy), /Unused technology/)
  delete copy.technologies.orphan
  copy.sources.orphan = copy.sources.lee
  assert.throws(() => validate(copy), /Unused source/)
  delete copy.sources.orphan
  copy.designs.tube.part = 'yes'
  assert.throws(() => validate(copy), /Invalid part/)
})

test('link check enforces PDF bounds for all citations sharing a document', async () => {
  const refs = { first: data.sources.lee, second: data.sources.rgb }
  let requests = 0
  await checkLinks(refs, async () => { requests++; return 13 })
  assert.equal(requests, 1)
  await assert.rejects(checkLinks(refs, async () => 12), /second: Page 13/)
  for (const page of ['0','-1','1.5','invalid','']) {
    const invalid = { url: 'https://example.org/lighting.pdf#page=' + page }
    await assert.rejects(checkLinks({invalid}, async () => 20), /outside PDF/)
  }
})

test('link check reports non-success HTTP status without reaching the network', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  await assert.rejects(checkLinks({ cell: data.sources.cell }), /cell: HTTP 404/)
})

test('reject missing nodes, sources, reasons and cycles', () => {
  for (const [change, pattern] of [
    [{ id: 'missing' }, /Missing node/], [{ sources: [] }, /Missing sources/],
    [{ sources: ['unknown'] }, /Invalid source/], [{ why: '' }, /Missing reason/],
    [{ id: 'cathode' }, /Cycle/]
  ]) {
    const copy = structuredClone(data)
    Object.assign(copy.capabilities.heat.any[0], change)
    assert.throws(() => validate(copy), pattern)
  }
})
