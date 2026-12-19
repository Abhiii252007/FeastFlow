import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyAction, deriveBoard, gapMessage, settings, dishes, type State } from '../src/rules'

const state: State = {
  code:'winter', version:1,
  settings: settings({ title:'Lohri', venue:'Rose Terrace', mealTime:'2026-12-20T17:30', headcount:12,
    targets:{Starters:0,Mains:12,Desserts:0,Drinks:0} }),
  members:['host','asha','noor','ravi'].map(id=>({id,name:id,tokenHash:'hidden',role:id==='host'?'host':'guest'})),
  claims:[],backups:[]
}
const rice = 'main-veg-biryani'
const claim = (s:State,memberId:string,dishId:string,servings:number) =>
  applyAction(s,{type:'claim',memberId,dishId,servings})
const offer = (s:State,memberId:string,capacity:number) =>
  applyAction(s,{type:'offerBackup',memberId,capacity,category:'Mains'})
const accept = (s:State,servings:number,dishId='main-dal-makhani') =>
  applyAction(s,{type:'acceptBackup',memberId:'noor',dishId,servings})
const mains = (s:State) => deriveBoard(s).courses[1]
const first = claim(state,'asha',rice,8)
const full = claim(first,'ravi','main-pulao',4)
const left = applyAction(offer(full,'asha',8),{type:'leave',memberId:'asha'})
const ready = offer(left,'noor',8)

test('one winner on revalidation, unrelated claims survive',()=>{
  assert.throws(()=>claim(first,'ravi',rice,1),/taken/)
  assert.equal(state.claims.length,0)
  assert.equal(first.claims.length,1)
  assert.equal(full.claims.length,2)
  assert.ok(deriveBoard(full).covered)
})
test('departure clears every dish and offer, including on a complete board',()=>{
  assert.equal(mains(left).total,4)
  assert.equal(mains(left).shortage,8)
  assert.equal(left.backups.length,0)
  assert.ok(!left.members.some(m=>m.id==='asha'))
  assert.equal(claim(left,'host',rice,8).claims.length,2)
  const withDessert = claim(offer(full,'asha',8),'asha','dessert-kheer',2)
  const after = applyAction(withDessert,{type:'leave',memberId:'asha'})
  assert.deepEqual(after.claims,left.claims)
  assert.deepEqual(mains(after).suggestions,[])
  assert.equal(deriveBoard(after).covered,false)
})
test('explicit acceptance, partial recovery, increasing own dish and closing capacity',()=>{
  assert.equal(mains(ready).total,4)
  const partial = accept(ready,5)
  assert.equal(mains(partial).total,9)
  assert.equal(mains(partial).shortage,3)
  assert.equal(partial.backups[0].remaining,3)
  const done = accept(partial,3)
  assert.equal(done.backups.length,0)
  assert.equal(done.claims.length,2)
  assert.ok(deriveBoard(done).covered)
})
test('suggestions prefer full coverage then largest partial, ordinary claims never use capacity',()=>{
  const s = offer(offer(ready,'host',2),'ravi',5)
  assert.deepEqual(mains(s).suggestions.map(b=>b.remaining),[8,5,2])
  assert.equal(claim(s,'noor',rice,1).backups[0].remaining,8)
  assert.equal(applyAction(ready,{type:'revokeBackup',memberId:'noor'}).backups.length,0)
})
test('recovery suggestions track category, current gap and remaining capacity',()=>{
  const other = applyAction(ready,{type:'offerBackup',memberId:'ravi',category:'Drinks',capacity:10})
  const s = offer(other,'host',4)
  assert.deepEqual(mains(accept(s,5)).suggestions.map(b=>b.remaining),[4,3])
  const covered = claim(s,'host',rice,8)
  assert.deepEqual(mains(covered).suggestions,[])
  assert.throws(()=>accept(covered,2),/already covered/)
  assert.deepEqual(covered.backups,s.backups)
  assert.equal(mains(covered).total,12)
})
test('settings default omitted targets to headcount, preserve zero and reject invalid targets',()=>{
  const input = {...state.settings, venue:'Rose Terrace', targets:{Drinks:0}}
  const updated = applyAction(state,{type:'updateSettings',memberId:'host',settings:input})
  assert.deepEqual(updated.settings.targets,{Starters:12,Mains:12,Desserts:12,Drinks:0})
  for (const targets of [null,[],{Mains:null},{Mains:-1},{Mains:0.5},{Sides:1}])
    assert.throws(()=>settings({...input,targets} as unknown as Parameters<typeof settings>[0]))
  assert.throws(()=>applyAction(state,{type:'release',memberId:'host',dishId:'unknown'}),/Unknown dish/)
})
test('no volunteers and extra desserts leave a visible gap',()=>{
  const s=claim(left,'ravi','dessert-kheer',21)
  assert.equal(deriveBoard(s).courses[2].surplus,21)
  assert.equal(mains(s).shortage,8)
  assert.deepEqual(mains(s).suggestions,[])
  assert.ok(!deriveBoard(s).covered)
})
test('ownership, host and category restrictions',()=>{
  assert.throws(()=>applyAction(first,{type:'release',memberId:'ravi',dishId:rice}),/owner/)
  assert.equal(first.claims[0].memberId,'asha')
  assert.throws(()=>applyAction(state,{type:'leave',memberId:'host'}),/cannot leave/)
  assert.throws(()=>applyAction(state,{type:'updateSettings',settings:{...state.settings,venue:'Rose Terrace'},memberId:'ravi'}),/host/)
  assert.throws(()=>accept(ready,1,'dessert-kheer'),/offer/)
  assert.throws(()=>accept(ready,9),/offer/)
  assert.equal(ready.backups[0].remaining,8)
})
test('fixed menu, group cap, valid quantities and release',()=>{
  assert.equal(new Set(dishes.map(d=>d.id)).size,18)
  for(const n of [0,-2,0.5]) assert.throws(()=>claim(state,'host',rice,n))
  assert.throws(()=>claim(state,'host','mystery',2))
  assert.equal(applyAction(first,{type:'release',memberId:'asha',dishId:rice}).claims.length,0)
  let s=state
  for(let i=4;i<20;i++) s=applyAction(s,{type:'join',memberId:String(i),name:'Alex',tokenHash:String(i)})
  assert.throws(()=>applyAction(s,{type:'join',memberId:'21',name:'Alex',tokenHash:'21'}))
})
test('public board omits secrets and copy message includes exact shortage and invite',()=>{
  assert.doesNotMatch(JSON.stringify(deriveBoard(ready)),/hidden|token/i)
  assert.equal(gapMessage(mains(ready),'https://example.org/?event=winter'),
    'Mains are 8 servings short (4 of 12). Can anyone cover? https://example.org/?event=winter')
})
