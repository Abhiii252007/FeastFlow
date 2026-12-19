import assert from 'node:assert/strict'
import { chromium, type Page } from 'playwright'
import { base, dinner, seedDemo } from './seed-demo'

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const row=(p:Page,id:string)=>p.locator('[data-dish="claim-'+id+'"]')
const mains=(p:Page)=>p.locator('.board section').filter({has:p.locator('.course',{hasText:'Mains'})})
const checkText=(p:Page,text:string)=>p.getByText(text,{exact:false}).first().waitFor()
async function saved(p:Page,name:string) {
  const response=p.waitForResponse(r=>r.url().endsWith('/actions') && r.request().method()==='POST')
  await button(p,name).click()
  assert.equal((await response).status(),200,name)
  await p.locator('fieldset:enabled').waitFor()
}
async function prep(p:Page,id:string,n:number) {
  const dish=row(p,id)
  await dish.getByText('Claim',{exact:true}).click()
  await dish.locator('input').fill(String(n))
}
async function race(a:Page,b:Page,confirm='Confirm claim') {
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  let count=0
  return Promise.all([a,b].map(async p=>{
    await p.route('**/actions',async r=>{
      if(++count===2)release()
      await gate
      await r.continue()
    },{times:1})
    const response=p.waitForResponse(r=>r.url().endsWith('/actions'))
    await button(p,confirm).click()
    return (await response).status()
  }))
}

async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  let stage='create and venue'
  try {
    async function open(){
      const p=await browser.newPage({viewport:{width:1440,height:980},locale:'en-IN'})
      p.setDefaultTimeout(11000)
      p.on('pageerror',e=>console.error(e.message))
      await p.addInitScript(`Object.defineProperty(navigator,'clipboard',{value:{
        writeText:async text=>sessionStorage.setItem('copied',text)
      }})`)
      return p
    }
    const h=await open()
    await h.goto(base)
    await h.locator('[name=name]').fill('Ravi')
    await h.locator('[name=title]').fill('Family dinner')
    await h.locator('[name=venue]').fill('Courtyard')
    await h.locator('[name=time]').fill(dinner.mealTime)
    await h.locator('[name=Mains]').fill('15')
    await button(h,'Create gathering').click()
    await h.locator('dialog button',{hasText:'Cancel'}).click()
    assert.equal(new URL(h.url()).search,'')
    await button(h,'Create gathering').click()
    await button(h,'Add anyway').click()
    await checkText(h,'Mains 0 of 15')
    await button(h,'Settings').click()
    await h.locator('[name=venue]').fill('Courtyard B')
    await button(h,'Save settings').click()
    await button(h,'Add anyway').click()
    await checkText(h,'Courtyard B')

    const {host,invite}=await seedDemo()
    const url=base+'/events/'+host.code
    const board=async()=> (await (await fetch(url)).json()).board
    await h.evaluate(({code,memberId,token})=>localStorage.setItem('feast:'+code,JSON.stringify({memberId,token})),host)
    await h.goto(invite)
    await checkText(h,'Mains 4 of 12')
    stage='clipboard'
    const copied=()=>h.evaluate(()=>sessionStorage.getItem('copied') || '')
    await button(h,'Copy invitation').click()
    await checkText(h,'Copied to clipboard')
    const message=await copied()
    for(const part of [dinner.title,dinner.venue,'Wednesday','13 January 2027','7:00',invite]) assert.ok(message.includes(part),part)
    await button(h,'Copy gap message').click()
    await h.waitForFunction(()=>sessionStorage.getItem('copied')?.includes('8 servings short'))
    assert.equal(await copied(),'Mains are 8 servings short (4 of 12). Can anyone cover? '+invite)
    console.log('PASS clipboard')
    async function join(name:string) {
      const p=await open()
      await p.goto(invite)
      await p.locator('input[name=name]').fill(name)
      await button(p,'Join gathering').click()
      await button(p,'Leave gathering').waitFor()
      return p
    }
    stage='collision'
    const a=await join('Asha'), b=await join('Dev')
    const rice='main-veg-biryani'
    await Promise.all([a,b].map(p=>prep(p,rice,8)))
    const results=await race(a,b)
    assert.deepEqual([...results].sort(),[200,409])
    const [winner,loser,name]=results[0]===200?[a,b,'Asha'] as const:[b,a,'Dev'] as const
    await checkText(loser,'Veg biryani was just taken by '+name)
    assert.equal(await row(loser,rice).getByText('Claim',{exact:true}).count(),0)
    for(const p of [a,b]){
      await p.reload()
      await checkText(p,'All targets covered')
      assert.ok((await row(p,rice).innerText()).includes(name))
      assert.equal(await row(p,rice).count(),1)
    }
    await Promise.all([prep(winner,'starter-palak-pakora',1),prep(loser,'drink-kahwa',1)])
    await Promise.all([a,b].map(p=>button(p,'Confirm claim').click()))
    assert.deepEqual(await race(a,b,'Add anyway'),[200,200])
    const ids=(await board()).claims.map((c:{dishId:string})=>c.dishId)
    assert.ok(ids.includes('starter-palak-pakora') && ids.includes('drink-kahwa'))
    console.log('PASS collisions')
    stage='permissions'
    assert.equal(await button(h,'Leave gathering').count(),0)
    const guest=await loser.evaluate(code=>JSON.parse(localStorage.getItem('feast:'+code)!),host.code)
    async function forbidden(token:string,action:object,status=403){
      const r=await fetch(url+'/actions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(action)})
      assert.equal(r.status,status)
    }
    await forbidden(guest.token,{type:'release',dishId:rice})
    await forbidden(guest.token,{type:'updateSettings',settings:{...dinner,title:'Oops'}})
    await forbidden(host.token,{type:'leave'})
    const publicBoard=await board()
    assert.equal(publicBoard.settings.title,dinner.title)
    assert.ok(publicBoard.claims.some((c:{dishId:string})=>c.dishId===rice))
    assert.doesNotMatch(JSON.stringify(publicBoard),/token|credential/i)
    console.log('PASS permissions')
    stage='dialogs'
    async function offer(p:Page) {
      await p.locator('select[name=category]').selectOption('Mains')
      await p.locator('input[name=capacity]').fill('8')
    }
    await offer(winner)
    const before=(await board()).version
    await button(winner,'Volunteer').click()
    await winner.locator('dialog button',{hasText:'Cancel'}).click()
    assert.equal((await board()).version,before)
    await button(winner,'Volunteer').click()
    await saved(winner,'Add anyway')
    await prep(loser,'main-undhiyu',1)
    await button(loser,'Confirm claim').click()
    await checkText(loser,'This course is already covered (12 of 12). Still want to add more?')
    await loser.locator('dialog button',{hasText:'Cancel'}).click()
    assert.equal((await board()).courses[1].total,12)
    await button(loser,'Confirm claim').click()
    await saved(loser,'Add anyway')
    await checkText(loser,'Mains 13 of 12')
    await row(loser,'main-undhiyu').getByText('Release').click()
    await loser.locator('dialog button',{hasText:'Release'}).click()
    await checkText(loser,'Mains 12 of 12')
    console.log('PASS dialogs')
    stage='withdrawal'
    await checkText(h,'All targets covered')
    await button(winner,'Leave gathering').click()
    await winner.locator('dialog button',{hasText:'Leave'}).click()
    await checkText(winner,'Create gathering')
    await checkText(h,'Mains 4 of 12')
    await checkText(h,'8 short')
    assert.equal(await h.locator('.covered').count(),0)
    assert.equal((await board()).backups.length,0)
    await mains(h).getByText(/Consider buying/).waitFor()
    console.log('PASS withdrawal')
    stage='backup'
    await checkText(loser,'Mains 4 of 12')
    await offer(loser)
    await saved(loser,'Volunteer')
    await forbidden(guest.token,{type:'acceptBackup',dishId:'drink-kahwa',servings:1},400)
    assert.equal((await board()).courses[1].total,4)
    await mains(loser).locator('summary').click()
    const dal=loser.locator('[data-dish="backup-main-dal-makhani"]')
    await dal.getByText('Cover',{exact:true}).click()
    await dal.locator('input').fill('5')
    await saved(loser,'Accept backup')
    await checkText(loser,'Mains 9 of 12')
    await checkText(loser,'3 short')
    assert.equal((await board()).backups[0].remaining,3)
    await saved(loser,'Revoke offer')
    await mains(loser).getByText(/Consider buying 3/).waitFor()
    assert.equal(await loser.locator('.covered').count(),0)
    console.log('PASS backups')
    stage='layout'
    await h.reload()
    await checkText(h,'Mains 9 of 12')
    await h.evaluate(()=>document.fonts.ready.then(()=>window.scrollTo(0,0)))
    for(const width of [390,1440]){
      await h.setViewportSize({width,height:width===390?844:990})
      if(width===390) await h.locator('.tabs button[aria-expanded="false"]',{hasText:'Backup'}).waitFor()
      if(width===1440) {
        await button(h,'Backup').click()
        await h.locator('input[name=capacity]').waitFor()
        await h.evaluate(()=>window.scrollTo(0,0))
      }
      const metrics=await h.evaluate(()=>({
        width:document.documentElement.scrollWidth, layout:document.querySelector('main')!.offsetWidth,
        cols:getComputedStyle(document.querySelector('.layout')!).gridTemplateColumns,
        forbidden:/potluck/i.test(document.body.innerText+document.title),
        font:document.fonts.check('24px "Yatra One"') && document.fonts.check('17px "Mukta"'),
        menuTop:document.querySelector('.board')!.getBoundingClientRect().top
      }))
      console.log(metrics)
      assert.equal(metrics.width,width)
      assert.equal(metrics.cols.split(' ').length,width===390?1:2)
      assert.ok(metrics.layout>=(width===390?350:1190) && !metrics.forbidden && metrics.font)
      assert.ok(metrics.menuTop<700)
      if(width===390) {
        await button(h,'Backup').click()
        await h.locator('input[name=capacity]').waitFor()
        await button(h,'Backup').click()
        await button(h,'Settings').click()
        await h.locator('input[name=venue]').waitFor()
        assert.equal(await h.evaluate(()=>document.documentElement.scrollWidth),390)
        await button(h,'Settings').click()
        await h.evaluate(()=>window.scrollTo(0,0))
      }
      if(process.argv.includes('--capture')) await h.screenshot({path:'test-results/feastflow-'+width+'.png',animations:'disabled'})
    }
    console.log('PASS layout')
  } catch(error){console.error('FAIL '+stage,error);process.exitCode=1}
  finally {await browser.close()}
}
run()
