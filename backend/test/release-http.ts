import assert from 'node:assert/strict'
import { once } from 'node:events'
import { apiServer } from '../dev-server'
import { handle } from '../src/handler'
import { gapMessage } from '../src/rules'
import type { ActionRequest, Board, State } from '../../shared/contracts'

import { base } from './seed-demo'
async function flow() {
  let url = base+'/events'
  async function call(payload?:object, token?:string, status=200) {
    const response = await fetch(url + (payload && 'type' in payload ? '/actions' : ''), {
      method: payload ? 'POST' : 'GET',
      headers:{'Content-Type':'application/json',...(token ? {Authorization:'Bearer '+token} : {})},
      body:JSON.stringify(payload), signal:AbortSignal.timeout(10000)
    })
    assert.equal(response.status,status)
    const data = await response.json()
    if(data.board) assert.doesNotMatch(JSON.stringify(data.board), /tokenHash|"token"|credential/i)
    return data
  }
  for(const venue of [undefined,'  ','a'.repeat(81)])
    await call({name:'Ravi',settings:{title:'Lohri',headcount:12,mealTime:'2027-01-13T19:00',venue}},undefined,400)
  const host = await call({name:'Ravi',settings:{title:'Christmas',venue:'Rose Terrace', mealTime:'2026-12-25T19:00',
    headcount:12,targets:{Starters:0,Drinks:0,Desserts:0}}})
  url += '/'+host.code
  const guest = await call({type:'join',name:'Asha'})
  const volunteer = await call({type:'join',name:'Noor'})
  const act = async (token:string, action:ActionRequest, status=200):Promise<Board> =>
    (await call(action,token,status)).board
  const read = async ():Promise<Board> => (await call()).board
  const mains = (b:Board)=>b.courses.find(c=>c.category==='Mains')!
  await call({type:'leave'},undefined,401)
  await act(host.token,{type:'leave'},403)
  const rice = 'main-veg-biryani'
  await act(host.token,{type:'claim',dishId:'main-pulao',servings:4})
  await act(guest.token,{type:'claim',dishId:rice,servings:8})
  await act(guest.token,{type:'offerBackup',category:'Mains',capacity:3})
  await act(volunteer.token,{type:'release',dishId:rice},403)
  assert.ok((await read()).covered)
  await act(guest.token,{type:'leave'})
  await act(guest.token,{type:'leave'},401)
  const gap = mains(await read())
  assert.deepEqual([gap.total,gap.shortage,gap.suggestions.length],[4,8,0])
  const invite = base+'/?event='+host.code
  assert.equal(gapMessage(gap,invite),'Mains are 8 servings short (4 of 12). Can anyone cover? '+invite)
  const extra = await act(host.token,{type:'claim',dishId:'dessert-kheer',servings:20})
  assert.ok(!extra.covered)
  assert.equal(mains(extra).shortage,8)
  const offer = await act(volunteer.token,{type:'offerBackup',category:'Mains',capacity:8})
  assert.equal(mains(offer).total,4)
  assert.equal(mains(offer).suggestions[0].remaining,8)
  await act(volunteer.token,{type:'acceptBackup',dishId:'drink-kahwa',servings:5},400)
  assert.equal((await read()).backups[0].remaining,8)
  const dishId='main-dal-makhani'
  const partial = await act(volunteer.token,{type:'acceptBackup',dishId,servings:5})
  assert.deepEqual([mains(partial).total,mains(partial).shortage,partial.backups[0].remaining],[9,3,3])
  const done = await act(volunteer.token,{type:'acceptBackup',dishId,servings:3})
  assert.ok(done.covered)
  assert.equal(done.backups.length,0)
  await act(volunteer.token,{type:'release',dishId})
  assert.equal(mains(await read()).shortage,8)
  console.log('PASS session checks, withdrawal, copy text, coverage and backup recovery via Vite')
}

// Deterministically force all three saves to conflict on a separate loopback listener.
async function busy() {
  let state:State|undefined
  let attempts=0
  const server = apiServer(event=>handle(event,{
    async load(){ return state },
    async save(next){
      if(!state){state=next;return true}
      attempts++
      return false
    }
  }))
  server.listen(0,'127.0.0.1')
  try {
    await once(server,'listening')
    const addr=server.address()
    assert.ok(addr && typeof addr!=='string')
    const events='http://127.0.0.1:'+addr.port+'/events'
    const host=await (await fetch(events,{method:'POST',body:JSON.stringify({
      name:'Ravi',settings:{title:'Lohri',headcount:12,venue:'Rose Terrace', mealTime:'2026-12-25T19:00'}
    })})).json()
    const url=events+'/'+host.code
    const response=await fetch(url+'/actions',{method:'POST',headers:{Authorization:'Bearer '+host.token},
      body:JSON.stringify({type:'claim',dishId:'main-pulao',servings:4})})
    assert.equal(response.status,503)
    assert.equal(attempts,3)
    assert.deepEqual((await (await fetch(url)).json()).board,host.board)
    console.log('PASS HTTP 503 after three injected conflicts and unchanged refresh')
  } finally { server.close() }
}
flow().then(busy).catch(e=>{console.error(e);process.exitCode=1})
