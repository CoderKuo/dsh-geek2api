import assert from 'node:assert/strict'
import test from 'node:test'

import { GEEK2API_MODEL_IDS } from '../src/catalog.js'
import { PROVIDER } from '../src/constants.js'
import { createRouteAdapter } from '../src/route.js'

/**
 * DSH 0.3 resolves a route's key on every model listing and offers no models
 * while it is missing. A listing only asks the ring whether a key is stored:
 * the chooser's `active()` may wait seconds for a group reading, which would
 * stall the picker.
 */
function routeWith(activeKey) {
  const calls = { ring: 0, chooser: 0 }
  const adapter = createRouteAdapter({
    ring: { async activeKey() { calls.ring += 1; return activeKey } },
    keys: { async active() { calls.chooser += 1; throw new Error('a listing must not wait on the key chooser') } },
  })
  return { adapter, calls }
}

test('a stored key lists the catalog without consulting the key chooser', async () => {
  const { adapter, calls } = routeWith({ id: 'k1', key: 'sk-test-not-a-real-key' })
  assert.deepEqual((await adapter.listModels(PROVIDER)).map(model => model.id), [...GEEK2API_MODEL_IDS])
  assert.equal(calls.chooser, 0)
  assert.equal(calls.ring, 1)
})

test('without a stored key the picker offers nothing instead of failing', async () => {
  const { adapter, calls } = routeWith(undefined)
  assert.deepEqual(await adapter.listModels(PROVIDER), [])
  assert.equal(calls.chooser, 0)
})

test('a request still resolves its key through the chooser', async () => {
  const { adapter, calls } = routeWith({ id: 'k1', key: 'sk-test-not-a-real-key' })
  // The fake chooser throws, so the stream ends in an error either way; only who was asked matters.
  try { for await (const _ of adapter.stream({ provider: PROVIDER, model: 'deepseek-v4.1-flash', messages: [] })) { /* drain */ } } catch { /* expected */ }
  assert.equal(calls.chooser, 1)
})
