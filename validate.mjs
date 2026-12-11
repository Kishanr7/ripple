import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

import { check, validate } from './model.mjs'
export { validate }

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
