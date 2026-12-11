export function parseOff(search, knownIds) {
  const valid = new Set(knownIds)
  const values = new URLSearchParams(search).getAll('off').flatMap(value => value.split(','))
  return new Set(values.filter(id => id && valid.has(id)))
}
