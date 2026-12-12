// The first available provider wins. Trace every branch, even unneeded spares.
export function evaluate(model, removed = []) {
  const off = new Set(removed)
  const nodes = new Map()
  for (const [id, name] of Object.entries(model.technologies)) {
    nodes.set(id, { id, name, kind: 'technology', state: off.has(id) ? 'removed' : 'working', steps: [] })
  }
  function visit(id) {
    if (nodes.has(id)) return nodes.get(id)
    const spec = model.capabilities[id] ?? model.designs[id]
    const steps = (spec.any ?? spec.all).map(edge => ({
      why: edge.why, thin: edge.thin === true,
      sources: edge.sources.map(key => model.sources[key]),
      node: visit(edge.id)
    }))
    let state = 'working'
    let provider
    if (spec.any) {
      const index = steps.findIndex(step => step.node.state === 'working' || step.node.state === 'saved')
      provider = steps[index]?.node.id
      if (index < 0) state = 'failed'
      else if (index > 0 || steps[index].node.state === 'saved') state = 'saved'
    } else if (steps.some(step => step.node.state === 'failed')) {
      state = 'failed'
    } else if (steps.some(step => step.node.state === 'saved')) {
      state = 'saved'
    }
    const limit = spec.incomplete && state === 'failed'
      ? { note: spec.incomplete.note, source: model.sources[spec.incomplete.source],
          additional: (spec.incomplete.additional ?? []).map(key => model.sources[key]) }
      : undefined
    const result = { id, name: spec.name, state, kind: spec.any ? 'capability' : 'design',
      part: spec.part === true, provider, steps, limit }
    nodes.set(id, result)
    return result
  }
  const designs = Object.keys(model.designs).map(visit)
  Object.keys(model.capabilities).forEach(visit)
  return { nodes, designs: designs.filter(d => !d.part), parts: designs.filter(d => d.part) }
}

// A first-choice provider may itself rely on a substitute deeper in the chain.
export function substitutions(node) {
  if (node.state !== 'saved') return []
  if (node.kind === 'design') return node.steps.flatMap(step => substitutions(step.node))
  const preferred = node.steps[0].node
  const selected = node.steps.find(step => step.node.id === node.provider).node
  const changes = substitutions(selected)
  if (selected.id !== preferred.id) changes.unshift({ preferred, selected })
  return changes
}
