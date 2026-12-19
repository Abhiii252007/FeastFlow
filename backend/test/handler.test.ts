import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle } from '../src/handler'
import type { State } from '../src/rules'

async function fixture() {
  let item: State | undefined
  let writes=0
  let busy=false
  const store={
    async load(){ return structuredClone(item) },
    async save(next:State,expected?:number){
      writes++
      if(busy || expected!==item?.version) return false
      item=next
      return true
    }
  }
  async function request(body?:object,token?:string) {
    const event = {
      body:JSON.stringify(body), pathParameters:{code:item?.code},
      requestContext:{http:{method:body?'POST':'GET'}},
      headers:{authorization:token && 'Bearer '+token}
    }
    const response=await handle(event,store)
    return {status:response.statusCode,...JSON.parse(response.body)}
  }
  const host=await request({name:'Alex',settings:{title:'Lohri',headcount:12,venue:'Rose Terrace', mealTime:'2026-12-20T12:00'}})
  const guest=await request({type:'join',name:'Alex'})
  assert.equal(guest.board.courses[0].target,12)
  return {request,host,guest,block(){busy=true;writes=0},writes:()=>writes,record:()=>item!}
}
const claim={type:'claim',dishId:'main-veg-biryani',servings:8,expectedVersion:2}
test('venue is required and editable only by the host, at most 80 characters',async()=>{
  const {host,guest,request}=await fixture()
  assert.equal(host.board.settings.venue,'Rose Terrace')
  const edit=(venue:unknown)=>({type:'updateSettings',settings:{...host.board.settings,venue}})
  for(const bad of [undefined,123,' ','a'.repeat(81)])
    assert.equal((await request(edit(bad),host.token)).status,400)
  assert.equal((await request(edit('Courtyard'),guest.token)).status,403)
  assert.equal((await request(edit('a'.repeat(80)),host.token)).status,200)
  assert.equal((await request()).board.settings.venue,'a'.repeat(80))
})
test('simultaneous identical claims give 200 and 409 with refreshed board',async()=>{
  const {request,host,guest,writes}=await fixture()
  const results=await Promise.all([request(claim,host.token),request(claim,guest.token)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const loser = results.find(r=>r.status===409)
  assert.match(loser.message,/taken/)
  assert.equal(writes(),4)
  const {board} = await request()
  assert.deepEqual(loser.board,board)
  assert.equal(board.version,3)
  assert.equal(board.claims.length,1)
  assert.equal(board.courses[1].total,8)
})
test('concurrent unrelated changes both persist after retry',async()=>{
  const {request,host,guest,writes}=await fixture()
  const results=await Promise.all([request(claim,host.token),request({...claim,dishId:'main-pulao'},guest.token)])
  assert.deepEqual(results.map(r=>r.status),[200,200])
  assert.equal(writes(),5)
  assert.equal((await request()).board.claims.length,2)
})
test('three failed saves yield 503, refresh reads unchanged state',async()=>{
  const {request,host,block,writes}=await fixture()
  const before=await request()
  block()
  assert.equal((await request(claim,host.token)).status,503)
  assert.equal(writes(),3)
  assert.deepEqual(await request(),before)
})
test('credentials stay private, names and forged IDs do not grant ownership',async()=>{
  const {request,host,guest,record}=await fixture()
  assert.ok(!JSON.stringify(record()).includes(host.token))
  assert.match(record().members[0].tokenHash,/^[a-f0-9]{64}$/)
  assert.doesNotMatch(JSON.stringify(await request()),/token|credential/i)
  assert.equal((await request(claim)).status,401)
  assert.equal((await request(claim,'bad')).status,401)
  assert.equal((await request({...claim,servings:0},host.token)).status,400)
  await request(claim,host.token)
  assert.equal((await request({type:'release',dishId:claim.dishId,memberId:host.memberId},guest.token)).status,403)
  assert.equal((await request()).board.claims.length,1)
})
test('cancellation releases the dish and offer, invalidates the session and allows a new owner',async()=>{
  const {request,host,guest}=await fixture()
  assert.equal((await request({type:'leave'},host.token)).status,403)
  await request(claim,guest.token)
  await request({type:'offerBackup',category:'Mains',capacity:8},guest.token)
  const left=await request({type:'leave'},guest.token)
  assert.equal(left.status,200)
  assert.deepEqual(left.board.backups,[])
  assert.deepEqual(left.board.claims,[])
  assert.equal((await request(claim,guest.token)).status,401)
  const replacement=await request({...claim,expectedVersion:left.board.version},host.token)
  assert.equal(replacement.status,200)
  assert.equal(replacement.board.claims[0].memberId,host.memberId)
})
