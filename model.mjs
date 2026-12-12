const nonempty = s => typeof s === 'string' && s.trim() !== ''
export function check(ok, message) {
  if (!ok) throw new Error(message)
}

export function validate(model) {
  const cited = new Set()
  const used = new Set()
  function checkSource(key, label) {
    cited.add(key)
    const source = model.sources?.[key]
    const error = 'Invalid source on ' + label
    check(nonempty(key) && nonempty(source?.title) && nonempty(source.url), error)
    let url
    try { url = new URL(source.url) } catch { throw new Error(error) }
    check(['https:', 'http:'].includes(url.protocol) && url.hostname && !url.username && !url.password, error)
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
      const design = group === 'designs'
      const edges = leaf ? [] : design ? spec.all : spec.any
      check(leaf || (Array.isArray(edges) && edges.length && !Object.hasOwn(spec, design ? 'any' : 'all')), 'Invalid requirements for ' + id)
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
      check(nonempty(edge?.id), 'Missing node on ' + id)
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
  // Only counted designs are roots. Follow every option, including unused spares.
  for (const [id, spec] of Object.entries(model.designs)) {
    if (!spec.part) visit(id)
  }
  const unreachable = [...nodes.keys()].filter(id => !seen.has(id))
  // Preserve specific errors for cycles and invalid edges in disconnected branches.
  for (const id of unreachable) visit(id)
  for (const id of Object.keys(model.technologies)) check(used.has(id), 'Unused technology ' + id)
  check(!unreachable.length, 'Unreachable from counted designs: ' + unreachable.join(', '))
  for (const key of Object.keys(model.sources)) check(cited.has(key), 'Unused source ' + key)
  for (const [id, node] of nodes) {
    if (node.group !== 'capabilities') check(nonempty(model.hints?.[id]), 'Missing hint for ' + id)
  }
  return { nodes: nodes.size, edges: count }
}
