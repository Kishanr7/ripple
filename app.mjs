import { evaluate, substitutions } from './engine.mjs'
import { parseOff, shareBase, shareURL } from './off.mjs'
import { validate } from './model.mjs'
import { illustration, icon } from './art.mjs'

const $ = selector => document.querySelector(selector)
let model, ids, switches
const states = { working: 'Working', failed: 'Failed', saved: 'Saved', removed: 'Removed' }
let removed = new Set()
let results, shareText, shareTimer
const featured = 'coil'

// Retain a shared experiment if fetching or validating the model fails.
$('#loading a').href = location.href

// Use touch focus for hints without leaving a tooltip behind on a mouse click.
const root = document.documentElement
document.addEventListener('pointerdown', event => { root.dataset.input = event.pointerType })
document.addEventListener('keydown', event => {
  root.dataset.input = 'keyboard'
  if (event.key === 'Escape') hideHint()
})

let activeHint, hintTimer, hoverHint
function hideHint() {
  clearTimeout(hintTimer)
  hintTimer = null
  activeHint?.classList.remove('show-hint')
  activeHint = null
  hoverHint = null
}

function positionHint() {
  if (!activeHint) return
  const tip = activeHint.querySelector('.hint')
  const box = activeHint.getBoundingClientRect()
  const center = box.left + box.width / 2
  const edge = tip.offsetWidth / 2 + 12
  const x = Math.max(edge, Math.min(center, root.clientWidth - edge))
  tip.style.left = (x - box.left - activeHint.clientLeft) + 'px'
  tip.classList.toggle('below', box.top < tip.offsetHeight + 12 && innerHeight - box.bottom > box.top)
}
window.addEventListener('resize', positionHint)

function make(tag, className, text) {
  const el = document.createElement(tag)
  el.className = className
  if (text) el.textContent = text
  return el
}

function hint(button, id) {
  const tip = make('small', 'hint', model.hints[id])
  tip.id = 'hint-' + id
  tip.setAttribute('role', 'tooltip')
  button.setAttribute('aria-describedby', tip.id)
  button.append(tip)
  function show() {
    hideHint()
    activeHint = button
    button.classList.add('show-hint')
    positionHint()
  }
  button.addEventListener('focus', () => {
    if (root.dataset.input !== 'mouse') show()
  })
  button.addEventListener('blur', () => {
    if (activeHint === button) hideHint()
  })
  // A stationary pointer can enter another button when Escape removes a hint.
  // Require real pointer movement before opening a new hover hint.
  button.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || activeHint === button || hintTimer) return
    hintTimer = setTimeout(() => {
      show()
      hoverHint = button
    }, 300)
  })
  button.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return
    clearTimeout(hintTimer)
    hintTimer = null
    if (hoverHint === button) hideHint()
  })
  // Following or clicking the hint must never toggle the switch beneath it.
  tip.addEventListener('click', event => event.stopPropagation())
}
function createSwitch(id) {
  const button = make('button', 'switch')
  button.innerHTML = icon(id)
  const label = make('span', '', model.technologies[id])
  label.id = 'label-' + id
  button.setAttribute('aria-labelledby', label.id)
  button.append(label)
  hint(button, id)
  button.onclick = () => {
    button.focus({preventScroll:true})
    if (removed.has(id)) removed.delete(id)
    else removed.add(id)
    update(true)
    positionHint()
  }
  $('#controls').append(button)
  return button
}

function createLight(id, spec) {
  const button = make('button', 'light')
  button.id = 'light-' + id
  const scene = make('div', 'scene')
  scene.innerHTML = illustration(id)
  // Name the button from the visible label and live state, never the tooltip.
  const name = make('span', 'name', spec.name)
  const status = make('span', 'status')
  name.id = 'label-' + id
  status.id = 'status-' + id
  button.setAttribute('aria-labelledby', name.id + ' ' + status.id)
  button.append(scene, name, status)
  hint(button, id)
  button.onclick = () => inspect(results.nodes.get(id))
  $(spec.part ? '#parts' : '#lights').append(button)
}

function showLimit(element, limit) {
  element.hidden = !limit
  if (!limit) return
  element.replaceChildren(make('strong', '', 'The evidence ends here. '), limit.note)
  for (const source of [limit.source, ...limit.additional]) {
    const link = make('a', '', source.title + ' ↗')
    link.href = source.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    element.append(' ', link)
  }
}
function update(write) {
  const off = ids.filter(id => removed.has(id))
  if (write) {
    const url = new URL(location.href)
    if (off.length) url.searchParams.set('off', off.join(','))
    else url.searchParams.delete('off')
    history.pushState(null, '', url)
  }
  results = evaluate(model, off)
  switches.forEach((button, i) => {
    button.setAttribute('aria-pressed', removed.has(ids[i]))
  })
  let failed = 0, saved = 0
  for (const { id, state, part } of [...results.designs, ...results.parts]) {
    const light = $('#light-' + id)
    light.dataset.state = state
    light.querySelector('.status').textContent = part && state === 'working' ? 'Available' : states[state]
    if (part) continue
    if (state === 'failed') failed++
    if (state === 'saved') saved++
  }
  const count = results.designs.length
  const names = off.map(id => model.technologies[id].replace(/^[A-Z](?=[a-z])/, s => s.toLowerCase()))
  const list = new Intl.ListFormat('en').format(names)
  const subject = off.length > 2 ? off.length + ' technologies' : list
  const summary = !off.length ? 'All ' + count + ' designs are working.' : !failed ? 'No designs broke.' :
    'Removing ' + subject + ' broke ' + failed + ' of ' + count + ' designs in this model.'
  const limit = results.nodes.get('backlight').limit
  shareText = summary + (saved ? ' ' + saved + ' saved by a substitute.' : '')
  $('#summary').textContent = shareText
  showLimit($('#boundary'), limit)
  const showing = off.length === 1 && removed.has(featured)
  $('#try').textContent = showing ? 'See why →' : off.length ? 'Try alone →' : 'Try it →'
  $('#start').textContent = showing ? 'See why the tube fails →' : off.length ? 'Try tungsten wire alone →' : 'Start with tungsten wire →'
  $('#reset').disabled = !off.length
  $('#removed').textContent = off.length ? off.length + ' removed' : ''
  clearTimeout(shareTimer)
  $('#share span').textContent = 'Share'
  $('#manual').hidden = true
}

function readLink() {
  $('#evidence').close()
  removed = parseOff(location.search, ids)
  update(false)
}
window.addEventListener('popstate', readLink)
$('#reset').onclick = () => { removed.clear(); update(true) }
$('#try').onclick = $('#start').onclick = () => {
  if (removed.size === 1 && removed.has(featured)) return inspect(results.nodes.get('tube'))
  removed.clear()
  removed.add(featured)
  update(true)
  const smooth = root.dataset.input !== 'keyboard' && matchMedia('(prefers-reduced-motion: no-preference)').matches
  $('#lights').scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'instant' })
}
$('#share').onclick = async () => {
  const current = results
  const base = shareBase(location.href, document.querySelector('link[rel=canonical]')?.href)
  const message = shareText + ' ' + shareURL(base, ids, removed)
  try {
    await navigator.clipboard.writeText(message)
    if (results !== current) return
    $('#share span').textContent = 'Copied!'
    clearTimeout(shareTimer)
    shareTimer = setTimeout(() => { $('#share span').textContent = 'Share' }, 2200)
  } catch {
    if (results !== current) return
    $('#manual').hidden = false
    $('#manual input').value = message
    $('#manual input').select()
  }
}

// Keep each source next to the specific dependency it supports.
function branch(step, parent, spare) {
  const { node, why, sources, thin } = step
  const item = make('li', 'branch')
  const head = make('div', 'branch-head')
  const label = parent.provider === node.id ? 'In use' : spare && node.state === 'working' ? 'Alternative' : states[node.state]
  const badge = make('span', 'status', label)
  badge.dataset.state = node.state
  head.append(make('strong', '', node.name), badge)
  const links = make('div', 'sources')
  if (thin) links.append(make('span', 'thin', 'Limited evidence'))
  for (const source of sources) {
    const link = make('a', '', source.title + ' ↗')
    link.href = source.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    links.append(link)
  }
  item.append(head, make('p', '', why), links)
  if (node.steps.length) {
    if (spare) {
      const details = make('details', '')
      details.append(make('summary', '', 'See requirements'), tree(node))
      item.append(details)
    } else item.append(tree(node))
  }
  return item
}
function tree(node) {
  const list = make('ul', 'tree')
  const selected = node.steps.findIndex(s => s.node.id === node.provider)
  const steps = node.steps.map((step, i) => ({ step, spare: selected >= 0 && i > selected }))
  if (node.kind === 'design') {
    const rank = { failed: 0, saved: 1, working: 2 }
    steps.sort((a,b) => rank[a.step.node.state] - rank[b.step.node.state])
  }
  for (const { step, spare } of steps) list.append(branch(step, node, spare))
  return list
}
function explain(node) {
  if (node.state === 'working') return node.part ? 'This part is available even if another requirement stops the design that uses it.' : 'Every requirement is met. Follow each step to its source.'
  if (node.state === 'saved') {
    return substitutions(node).map(({ preferred, selected }) =>
      'Using ' + selected.name + ' instead of ' + preferred.name + '.'
    ).join('\n')
  }
  const paths = []
  function trace(n, names) {
    if (n.state === 'removed') paths.push([n.name, ...names].join(' → '))
    for (const { node: child } of n.steps) {
      if (['removed','failed'].includes(child.state)) trace(child, n.kind === 'design' ? [n.name, ...names] : names)
    }
  }
  trace(node, [])
  return paths.join('\n')
}
function inspect(node) {
  const panel = $('#evidence')
  panel.dataset.state = node.state
  $('#verdict').textContent = node.part ? 'Part · ' + (node.state === 'working' ? 'Available' : states[node.state]) : states[node.state]
  $('#result-title').textContent = node.name
  $('#result-hint').textContent = model.hints[node.id]
  $('#reason').textContent = explain(node)
  showLimit($('#detail-limit'), node.steps.find(s => s.node.limit)?.node.limit)
  $('#chain').replaceChildren(tree(node))
  panel.showModal()
  panel.scrollTop = 0
}
$('#help').onclick = () => $('#guide').showModal()
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const {left, right, top, bottom} = dialog.getBoundingClientRect()
    if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) dialog.close()
  })
}
try {
  const response = await fetch('./lighting.json')
  if (!response.ok) throw new Error('HTTP ' + response.status)
  model = await response.json()
  validate(model)
  ids = Object.keys(model.technologies)
  switches = ids.map(createSwitch)
  for (const [id, spec] of Object.entries(model.designs)) createLight(id, spec)
  readLink()
  $('#loading').hidden = true
  $('main').hidden = false
  $('nav').hidden = false
  // Start optional motion only once the model has made the interface visible.
  root.classList.add('m-enter')
  setTimeout(() => root.classList.add('m-enter-done'), 700)
  import('./assets/motion/motion.js').catch(() => root.classList.add('m-enter-done'))
  import('./assets/moments/moments.js').catch(() => root.classList.add('mo-safe'))
} catch (error) {
  $('#loading p').textContent = 'Ripple couldn’t load the lighting model. Reload the page or check lighting.json with the validator.'
  console.error('Ripple startup failed', error.message)
}
