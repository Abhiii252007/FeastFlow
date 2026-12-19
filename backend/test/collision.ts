import assert from 'node:assert/strict'
import type { ActionRequest, BoardResponse, CreateRequest, CreateResponse, JoinResponse } from '../../shared/contracts'

// Opt-in HTTP check. Creates one isolated gathering on the supplied API.
async function run(base: string) {
  assert.ok(base, 'Pass the API base URL as the first argument.')
  const events = base.replace(/\/+$/, '') + '/events'
  async function request<T>(url: string, body?: CreateRequest | ActionRequest, token?: string) {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token })
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000)
    })
    return { status: res.status, data: await res.json() as T }
  }
  const created = await request<CreateResponse>(events, {
    name: 'Asha', settings: { title: 'Winter collision check', headcount: 12, venue:'Rose Terrace', mealTime: '2026-12-20T18:00' }
  })
  assert.equal(created.status, 200)
  const url = events + '/' + created.data.code
  const actions = url + '/actions'
  const guest = await request<JoinResponse>(actions, { type: 'join', name: 'Dev' })
  assert.equal(guest.status, 200)
  const members = [created.data, guest.data]
  const version = guest.data.board.version
  const race = (ids: string[], expectedVersion: number) => Promise.all(members.map((m,i) =>
    request<BoardResponse>(actions, {
      type: 'claim', dishId: ids[i], servings: 8, expectedVersion
    }, m.token)))

  const dishId = 'main-veg-biryani'
  const same = await race([dishId, dishId], version)
  assert.deepEqual(same.map(r => r.status).sort(), [200, 409])
  const winner = members[same.findIndex(r => r.status === 200)]
  const reloads = await Promise.all(members.map(m => request<BoardResponse>(url, undefined, m.token)))
  for (const { status, data } of reloads) {
    assert.equal(status, 200)
    assert.ok(!/token|credential/i.test(JSON.stringify(data)))
    assert.equal(data.board.version, version + 1)
    assert.deepEqual(data.board.claims, [{ dishId, servings: 8, memberId: winner.memberId }])
    assert.deepEqual(same.find(r => r.status === 409)?.data.board, data.board)
  }
  console.log('PASS same dish: 200 and 409, one owner after both reloads.')

  const otherIds = ['main-pulao', 'main-dal-makhani']
  const different = await race(otherIds, version + 1)
  assert.deepEqual(different.map(r => r.status), [200, 200])
  const result = await request<BoardResponse>(url)
  assert.equal(result.status, 200)
  assert.equal(result.data.board.version, version + 3)
  assert.deepEqual(result.data.board.claims.map(c => c.dishId).sort(), [dishId, ...otherIds].sort())
  console.log('PASS different dishes: both writes persisted.')
}

run(process.argv[2]).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
