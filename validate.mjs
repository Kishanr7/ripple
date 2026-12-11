import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

const nonempty = s => typeof s === 'string' && s.trim() !== ''
function check(ok, message) {
  if (!ok) throw new Error(message)
}

export function validate(model) {
  const cited = new Set()
  const used = new Set()
  function checkSource(key, label) {
    cited.add(key)
    const source = model.sources?.[key]
    check(nonempty(source?.title) && /^https?:\/\//.test(source.url) && new URL(source.url).hostname, 'Invalid source on ' + label)
  }
  const nodes = new Map()
  for (const group of ['technologies', 'capabilities', 'designs']) {
    const entries = Object.entries(model[group] ?? {})
    check(entries.length, 'Missing ' + group)
    for (const [id, spec] of entries) {
      check(/^[a-z][a-z0-9-]*$/.test(id) && !(id in Object.prototype) && !nodes.has(id), 'Invalid or duplicate id ' + id)
      const leaf = group === 'technologies'
      check(nonempty(leaf ? spec : spec?.name), 'Missing name for ' + id)
      check(spec.part === undefined || (group === 'designs' && typeof spec.part === 'boolean'), 'Invalid part flag on ' + id)
      const edges = leaf ? [] : group === 'designs' ? spec.all : spec.any
      check(leaf || (Array.isArray(edges) && edges.length && !(spec.all && spec.any)), 'Invalid requirements for ' + id)
      if (spec.incomplete !== undefined) {
        check(group === 'capabilities' && nonempty(spec.incomplete?.note), 'Invalid limitation on ' + id)
        checkSource(spec.incomplete.source, id)
        const extra = spec.incomplete.additional ?? []
        check(Array.isArray(extra), 'Invalid additional sources on ' + id)
        for (const key of extra) checkSource(key, id)
      }
      nodes.set(id, { group, edges })
    }
  }
  const seen = new Set()
  const visiting = new Set()
  let count = 0
  function visit(id) {
    check(!visiting.has(id), 'Cycle through ' + [...visiting, id].join(' → '))
    if (seen.has(id)) return
    visiting.add(id)
    const { group, edges } = nodes.get(id)
    const targets = new Set()
    for (const edge of edges) {
      const target = nodes.get(edge.id)
      const label = id + ' → ' + edge.id
      check(target, 'Missing node on ' + label)
      check(!targets.has(edge.id), 'Duplicate edge ' + label)
      targets.add(edge.id)
      used.add(edge.id)
      check((group === 'designs') === (target.group === 'capabilities'), 'Wrong node type on ' + label)
      check(nonempty(edge.why), 'Missing reason on ' + label)
      check(edge.thin === undefined || typeof edge.thin === 'boolean', 'Invalid evidence flag on ' + label)
      check(Array.isArray(edge.sources) && edge.sources.length, 'Missing sources on ' + label)
      for (const key of edge.sources) checkSource(key, label)
      count++
      visit(edge.id)
    }
    visiting.delete(id)
    seen.add(id)
  }
  nodes.forEach((_, id) => visit(id))
  for (const id of Object.keys(model.technologies)) check(used.has(id), 'Unused technology ' + id)
  for (const key of Object.keys(model.sources)) check(cited.has(key), 'Unused source ' + key)
  return { nodes: nodes.size, edges: count }
}

async function inspectDocument(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  check(response.ok, 'HTTP ' + response.status)
  if (!/\.pdf$/i.test(url.pathname) && !response.headers.get('content-type')?.includes('application/pdf')) {
    await response.body?.cancel()
    return null
  }
  const info = spawnSync('pdfinfo', ['-'], {
    input: Buffer.from(await response.arrayBuffer()), encoding: 'utf8', windowsHide: true
  })
  if (info.error) throw info.error
  const pages = Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1])
  check(info.status === 0 && pages > 0, 'Cannot read PDF page count')
  return pages
}

export async function checkLinks(sources, inspect = inspectDocument) {
  const documents = new Map()
  const results = await Promise.allSettled(Object.values(sources).map(async source => {
    const url = new URL(source.url)
    const page = new URLSearchParams(url.hash.slice(1)).get('page')
    url.hash = ''
    if (!documents.has(url.href)) documents.set(url.href, inspect(url))
    const pages = await documents.get(url.href)
    if (pages !== null) {
      check(/^[1-9]\d*$/.test(page) && Number(page) <= pages, 'Page ' + page + ' outside PDF of ' + pages + ' pages')
    }
  }))
  const errors = []
  const keys = Object.keys(sources)
  results.forEach((result, i) => {
    if (result.status === 'rejected') errors.push(keys[i] + ': ' + result.reason.message)
  })
  check(!errors.length, errors.join('\n'))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = JSON.parse(readFileSync(new URL('./lighting.json', import.meta.url)))
  console.log(validate(model))
  if (process.argv.includes('--links')) {
    try {
      await checkLinks(model.sources)
      console.log('Checked ' + Object.keys(model.sources).length + ' sources')
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
