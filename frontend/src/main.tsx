import React, { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { categories, dishes, gapMessage } from '../../backend/src/rules'
import type {
  ActionRequest, ActionResponse, ApiError, Board, BoardResponse, CreateRequest,
  CreateResponse, Session, Settings, SettingsInput
} from '../../shared/contracts'
import { origin } from './api.json'
import './style.css'

const code = new URLSearchParams(location.search).get('event') || ''
const path = '/events' + (code ? '/' + encodeURIComponent(code) : '')
const invite = (value:string) => location.origin + '/?event=' + encodeURIComponent(value)
const sessionKey = (value:string) => 'feast:' + value

function WinterTable() {
  return <svg className="table-art" viewBox="0 0 180 138" aria-hidden="true">
    <ellipse cx="96" cy="119" rx="73" ry="9" fill="#092e27"/>
    <g stroke="#fff3d3" strokeWidth="4" fill="none" strokeLinecap="round">
      <path d="M82 48c15-16-16-22 0-37M104 47c13-11-12-17 0-29M61 50c12-10-10-15 0-24"/>
    </g>
    <path fill="#ef8055" d="M22 71h135q-3 37-45 47H68Q29 109 22 71"/>
    <ellipse cx="89" cy="70" rx="68" ry="15" fill="#fff1c9"/>
    <ellipse cx="89" cy="71" rx="59" ry="10" fill="#f7b63e"/>
    <path d="M89 72q-15 0-18-10 13-1 18 10 4-14 19-13-6 13-19 13" fill="#196549"/>
    <path d="M40 92q50 19 99 0" fill="none" stroke="#ffe3ac" strokeWidth="4" strokeDasharray="4 6"/>
    <path d="m145 15 4 12 11 4-11 4-4 12-4-12-11-4 11-4zm-117 20 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffcb62"/>
  </svg>
}

function SettingsForm({initial, save}: {initial?:Settings; save:(settings:SettingsInput,name:string)=>void}) {
  const [size,setSize] = useState(String(initial?.headcount ?? 12))
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    save({title:String(f.get('title')), mealTime:String(f.get('time')), headcount:Number(size),
      targets:Object.fromEntries(categories.map(c=>[c,Number(f.get(c) || size)]))},
      String(f.get('name') || ''))
  }
  return <form onSubmit={submit} className="settings">
    <div className="pair">
      {!initial && <label>Host name<input name="name" placeholder="Your name" required maxLength={120}/></label>}
      <label>Gathering title<input name="title" placeholder="Lohri dinner" required maxLength={120} defaultValue={initial?.title}/></label>
    </div>
    <div className="pair">
      <label>Meal time<input name="time" type="datetime-local" required defaultValue={initial?.mealTime}/></label>
      <label>People (1–20)<input type="number" min="1" max="20" required value={size} onChange={e=>setSize(e.target.value)}/></label>
    </div>
    <h2>Serving targets</h2>
    <p>Leave blank for one serving per person. Use 0 to skip a course.</p>
    <div className="grid">{categories.map(c=><label key={c}>{c}
      <input type="number" name={c} min="0" placeholder={size} defaultValue={initial?.targets[c]}/>
    </label>)}</div>
    <button>{initial ? 'Save settings' : 'Create gathering'}</button>
  </form>
}

function App() {
  const [session,setSession] = useState<Session|null>(()=>JSON.parse(localStorage.getItem(sessionKey(code)) || 'null'))
  const [board,setBoard] = useState<Board>()
  const [notice,setNotice] = useState('')
  const [pending,setPending] = useState(false)
  const [stale,setStale] = useState(false)
  const saving = useRef(false)
  const refreshing = useRef(false)
  const seq = useRef(0)
  function update(next:Board) {
    setBoard(old=>old && old.version > next.version ? old : next)
    setStale(false)
  }
  async function refresh() {
    refreshing.current = true
    const request = ++seq.current
    try {
      const res = await fetch(origin+path)
      const data: BoardResponse | ApiError['body'] = await res.json()
      if(request !== seq.current) return
      if('message' in data) throw Error(data.message)
      if(!res.ok) throw Error('Could not refresh.')
      update(data.board)
    } catch {
      if(request === seq.current) setStale(true)
    } finally {
      if(request === seq.current) refreshing.current = false
    }
  }
  useEffect(()=>{
    if(!code) return
    void refresh()
    const timer = setInterval(()=>{
      if(!saving.current && !refreshing.current && !document.hidden) void refresh()
    },5000)
    return ()=>clearInterval(timer)
  },[])
  async function send(action:CreateRequest|ActionRequest) {
    if(saving.current || stale) return
    saving.current = true
    seq.current++
    refreshing.current = false
    setPending(true)
    setNotice('')
    try {
      const change = 'type' in action
      const res = await fetch(origin+path+(change?'/actions':''),{
        method:'POST',
        headers:{'Content-Type':'application/json',...(change && action.type!=='join' && session?{Authorization:'Bearer '+session.token}:{})},
        body:JSON.stringify(change ? {...action,expectedVersion:board?.version} : action)
      })
      const data: CreateResponse | ActionResponse | ApiError['body'] = await res.json()
      if('message' in data) {
        if('board' in data) update(data.board)
        if(res.status===401) {
          localStorage.removeItem(sessionKey(code))
          setSession(null)
        }
        throw Error(data.message)
      }
      if(!res.ok) throw Error('Check the board.')
      if('token' in data) {
        localStorage.setItem(sessionKey(data.board.code),JSON.stringify({token:data.token,memberId:data.memberId}))
        location.assign(invite(data.board.code))
      } else if(change && action.type==='leave') {
        localStorage.removeItem(sessionKey(code))
        location.assign('/')
      } else {
        update(data.board)
        setNotice('Saved')
      }
    } catch(error) {
      setNotice('Save unconfirmed. '+(error instanceof Error ? error.message : 'Check the board.'))
      if(code) {setStale(true); await refresh()}
    } finally {
      saving.current=false
      setPending(false)
    }
  }
  async function copy(text:string) {
    try { await navigator.clipboard.writeText(text); setNotice('Copied to clipboard') }
    catch { setNotice('Copy manually: '+text) }
  }
  const me = board?.members.find(m=>m.id===session?.memberId)
  const host = me?.role==='host'
  const name = (id:string)=>board?.members.find(m=>m.id===id)?.name
  const offer = board?.backups.find(b=>b.memberId===me?.id)
  return <main>
    <header><b>FeastFlow</b><span>Winter potluck</span></header>
    <div role="status">{notice || (pending?'Saving…':code && !board && !stale?'Opening gathering…':'')}</div>
    {stale && <p>Board unconfirmed. <button disabled={pending} onClick={refresh}>Refresh</button></p>}
    <fieldset disabled={pending||stale}>
    {!code && <section className="create">
      <div className="hero"><div><h1>Gather around<br/>the table</h1>
        <p>Plan the menu together, one dish at a time.</p></div><WinterTable/></div>
      <SettingsForm save={(settings,name)=>send({settings,name})}/></section>}
    {board && <>
      <div className="hero"><div><h1>{board.settings.title}</h1>
        <p>{new Date(board.settings.mealTime).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})} · {board.settings.headcount} people</p>
      </div><WinterTable/></div>
      {!me ? <section><form onSubmit={e=>{
        e.preventDefault()
        void send({type:'join',name:String(new FormData(e.currentTarget).get('name'))})
      }}><label>Your name<input required name="name" maxLength={120}/></label><button>Join gathering</button></form></section> :
      <>
        <div className="joined"><span>Joined as {me.name} · {me.role}</span>
          {host && <button onClick={()=>copy(invite(code))}>Copy invitation</button>}
        </div>
        {host && <>
          {board.backups.length > 0 && <details><summary>Volunteer offers</summary>
            {board.backups.map(b=><p key={b.memberId}>{name(b.memberId)} · {b.category} · {b.remaining} available</p>)}
          </details>}
          <details><summary>Gathering settings</summary>
            <SettingsForm initial={board.settings} save={settings=>send({type:'updateSettings',settings})}/>
          </details></>}
        <details><summary>{offer ? 'Your backup offer · '+offer.category+' · '+offer.remaining+' left' : 'Offer backup'}</summary>
          <p>An offer only counts toward the menu when you accept a replacement below.</p>
          <form key={offer?.category} onSubmit={e=>{
            e.preventDefault()
            const f=new FormData(e.currentTarget)
            const category = categories.find(c=>c===f.get('category'))
            if(category) void send({type:'offerBackup',category,capacity:Number(f.get('capacity'))})
          }}>
            <label>Course<select name="category" defaultValue={offer?.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
            <label>Extra servings<input type="number" required min="1" name="capacity"/></label>
            <button>{offer?'Replace offer':'Volunteer'}</button>
          </form>
          {offer && <button className="quiet" onClick={()=>send({type:'revokeBackup'})}>Revoke offer</button>}
        </details>
      </>}
      {board.covered && <h2 className="covered">All targets covered</h2>}
      {board.courses.map(c=>{
        const options = dishes.filter(d=>d.category===c.category)
        const owner = (id:string)=>board.claims.find(x=>x.dishId===id)
        const open = options.filter(d=>!owner(d.id))
        const eligible = options.filter(d=>!owner(d.id)||owner(d.id)?.memberId===me?.id)
        function choose(backup:boolean) {
          const choices = backup ? eligible : open
          if(!choices.length) return <p>No open dishes.</p>
          return <form key={choices.map(d=>d.id).join(',')} className="row" onSubmit={e=>{
            e.preventDefault()
            const f=new FormData(e.currentTarget)
            void send({type:backup?'acceptBackup':'claim',dishId:String(f.get('dishId')),servings:Number(f.get('servings'))})
          }}>
            <label>Dish<select required name="dishId" defaultValue=""><option value="" disabled>Choose dish</option>{choices.map(d=>
              <option key={d.id} value={d.id}>{d.name}{owner(d.id)?' (add more)':''}</option>)}</select></label>
            <label>{backup?'Extra':'Servings'}<input type="number" name="servings" min="1" max={backup?offer?.remaining:undefined} required/></label>
            <button>{backup?'Accept backup':'Claim dish'}</button>
          </form>
        }
        return <section key={c.category} className={c.shortage ? 'short' : ''}>
          <h2 className="course">{c.category} {c.total} of {c.target} <span>{c.shortage?c.shortage+' short':c.surplus?c.surplus+' extra':'Covered'}</span></h2>
          <div className="meter" aria-hidden="true"><div style={{width:(c.target ? Math.min(c.total/c.target,1)*100 : 100)+'%'}}/></div>
          {options.map(d=>{
            const claim=owner(d.id)
            return claim && <div className="claim" key={d.id}><span><strong>{d.name}</strong><br/>{name(claim.memberId)} · {claim.servings} {claim.servings===1?'serving':'servings'}</span>
              {me?.id===claim.memberId && <button className="quiet" onClick={()=>send({type:'release',dishId:d.id})}>Release</button>}</div>
          })}
          {me && choose(false)}
          {me && c.shortage>0 && <aside>
            <strong>Cover the gap</strong>
            {!c.suggestions.length && <p>No volunteers. Consider buying {c.shortage} servings.</p>}
            {c.suggestions.map(b=><p key={b.memberId}>{name(b.memberId)} can cover up to {b.remaining}</p>)}
            {host && <button onClick={()=>copy(gapMessage(c,invite(code)))}>Copy gap message</button>}
            {offer?.category===c.category && choose(true)}
          </aside>}
        </section>
      })}
      {me && !host && <button className="quiet" onClick={()=>send({type:'leave'})}>Leave and release all dishes</button>}
    </>}
    </fieldset>
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
