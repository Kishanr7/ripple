export function parseOff(search, knownIds) {
  const valid = new Set(knownIds)
  const values = new URLSearchParams(search).getAll('off').flatMap(value => value.split(','))
  return new Set(values.filter(id => id && valid.has(id)))
}

// Links copied from a copy served on this computer point to the public site instead.
export function shareBase(href, canonical) {
  const { hostname } = new URL(href)
  const local = hostname === 'localhost' || hostname.endsWith('.localhost') ||
    hostname === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(hostname)
  return local && canonical ? canonical : href
}

export function shareURL(base, knownIds, removed) {
  const url = new URL(base)
  url.search = ''
  url.hash = ''
  url.username = url.password = ''
  const off = knownIds.filter(id => removed.has(id))
  if (off.length) url.searchParams.set('off', off.join(','))
  return url.href
}
