import React, { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { categories, dishes, gapMessage } from '../../backend/src/rules'
import type {
  ActionRequest, ActionResponse, ApiError, Board, BoardResponse, CreateRequest,
  CreateResponse, Session, Settings, SettingsInput
} from '../../shared/contracts'
import { origin } from './api.json'
import {Banner} from './Banner'
import {EventDetails, Stepper, useConfirmation, coveredMessage, type Ask} from './Gathering'
import '@fontsource/yatra-one/latin-400.css'
import '@fontsource/mukta/latin-400.css'
import '@fontsource/mukta/latin-600.css'
import '@fontsource/mukta/latin-700.css'
import './style.css'

const code = new URLSearchParams(location.search).get('event') || ''
const path = '/events' + (code ? '/' + encodeURIComponent(code) : '')
const invite = (value:string) => location.origin + '/?event=' + encodeURIComponent(value)
const sessionKey = (value:string) => 'feast:' + value

function SettingsForm({initial, save, ask}: {ask:Ask;initial?:Settings; save:(settings:SettingsInput,name:string)=>void}) {
  const [size,setSize] = useState(String(initial?.headcount ?? 12))
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const targets=Object.fromEntries(categories.map(c=>[c,Number(f.get(c) || size)]))
    const commit=()=>save({title:String(f.get('title')),venue:String(f.get('venue')),
      mealTime:String(f.get('time')),headcount:Number(size),targets}, String(f.get('name') || ''))
    const above=categories.filter(c=>targets[c]>Number(size))
    if(above.length) ask(above.join(', ')+' above the headcount of '+size+'. Set extra servings?',commit)
    else commit()
  }
  return <form onSubmit={submit} className="settings">
    <div className="pair">
      {!initial && <label>Host name<input name="name" placeholder="Your name" required maxLength={120}/></label>}
      <label>Gathering title<input name="title" placeholder="Lohri dinner" required maxLength={120} defaultValue={initial?.title}/></label>
    </div>
    <label>Venue<input name="venue" required pattern=".*\S.*" maxLength={80} placeholder="Terrace, Block A" defaultValue={initial?.venue}/></label>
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
  const {ask,dialog}=useConfirmation()
  const [editing,setEditing]=useState('')
  const [tool,setTool]=useState<'Backup'|'Offers'|'Settings'|null|undefined>()
  const [wide,setWide]=useState(()=>matchMedia('(min-width:900px)').matches)
  const activeTool=tool===undefined ? (wide?'Backup':null) : tool
  useEffect(()=>{
    const desktop=matchMedia('(min-width:900px)')
    const resize=()=>setWide(desktop.matches)
    desktop.addEventListener('change',resize)
    return ()=>desktop.removeEventListener('change',resize)
  },[])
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
        if('board' in data) {
          update(data.board)
          if(change && 'dishId' in action && action.type!=='release') {
            const taken=data.board.claims.find(c=>c.dishId===action.dishId)
            const owner=data.board.members.find(m=>m.id===taken?.memberId)
            if(owner && owner.id!==session?.memberId) {
              setEditing('')
              setNotice(dishes.find(d=>d.id===action.dishId)?.name+' was just taken by '+owner.name)
              return
            }
          }
        }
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
        setEditing('')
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
    {dialog}
    <header><b><span aria-hidden="true">✦</span> FeastFlow</b>
      {board && <small>Version {board.version}{me && ' · '+me.name+' · '+me.role}</small>}
    </header>
    <div role="status">{notice || (pending?'Saving…':code && !board && !stale?'Opening gathering…':'')}</div>
    {stale && <p>Board unconfirmed. <button disabled={pending} onClick={refresh}>Refresh</button></p>}
    <fieldset disabled={pending||stale}>
    {!code && <section className="create">
      <Banner title="Dinner by the fire" subtitle="Plan a family gathering, one dish at a time."/>
      <SettingsForm ask={ask} save={(settings,name)=>send({settings,name})}/>
    </section>}
    {board && <>
      <Banner title={board.settings.title} subtitle={board.covered ? 'All targets covered' :
        board.courses.filter(c=>c.shortage>0).map(c=>c.category+' '+c.shortage+' short').join(' · ')}/>
      <div className="layout">
      <div className="side">
      <EventDetails settings={board.settings} url={invite(code)} copy={host?copy:undefined}/>
      {!me ? <section><form onSubmit={e=>{
        e.preventDefault()
        void send({type:'join',name:String(new FormData(e.currentTarget).get('name'))})
      }}><label>Your name<input required name="name" maxLength={120}/></label><button>Join gathering</button></form></section> :
      <>
        <div className="tools">
          <div className="tabs">
            {(['Backup','Offers','Settings'] as const).map(t=>(host || t==='Backup') &&
              <button key={t} aria-expanded={activeTool===t} onClick={()=>setTool(activeTool===t?null:t)}>{t}</button>)}
          </div>
          {host && activeTool==='Offers' && <section><h2>Volunteer offers</h2>
            {!board.backups.length && <p>No offers yet.</p>}
            {board.backups.map(b=><p className="offer-row" key={b.memberId}><strong>{name(b.memberId)}</strong> · {b.category} · {b.remaining} available</p>)}
          </section>}
          {host && activeTool==='Settings' && <SettingsForm ask={ask} initial={board.settings} save={settings=>send({type:'updateSettings',settings})}/>}
          {activeTool==='Backup' && <section>
          <h2>{offer?'Your backup offer':'Offer backup'}</h2>
          <p>{offer ? offer.category+' · '+offer.remaining+' servings left' : 'Offer extra servings in case someone cancels.'}</p>
          <form key={offer?.category} onSubmit={e=>{
            e.preventDefault()
            const f=new FormData(e.currentTarget)
            const category = categories.find(c=>c===f.get('category'))
            const course=board.courses.find(c=>c.category===category)
            if(!category || !course) return
            const commit=()=>send({type:'offerBackup',category,capacity:Number(f.get('capacity'))})
            if(!course.shortage) ask(coveredMessage(course),commit)
            else void commit()
          }}>
            <label>Course<select name="category" defaultValue={offer?.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
            <label>Extra servings<input type="number" required min="1" name="capacity"/></label>
            <button>{offer?'Replace offer':'Volunteer'}</button>
          </form>
          {offer && <button className="quiet" onClick={()=>send({type:'revokeBackup'})}>Revoke offer</button>}
          </section>}
        </div>
        {!host && <button className="quiet leave" onClick={()=>ask('Leave this gathering and release all your dishes?',()=>send({type:'leave'}),'Leave')}>Leave gathering</button>}
      </>}
      </div>
      <div className="board">
      <div className="board-title"><h2>Dinner menu</h2></div>
      {board.courses.map(c=>{
        const options = dishes.filter(d=>d.category===c.category)
        const owner = (id:string)=>board.claims.find(x=>x.dishId===id)
        const backup = offer?.category===c.category && c.shortage>0 ? offer : undefined
        function row(d:typeof dishes[number], recovery=false) {
          const claim=owner(d.id)
          const mine=me && claim?.memberId===me.id
          if(recovery && claim && !mine) return null
          const id=(recovery?'backup-':'claim-')+d.id
          const expanded=editing===id && (recovery || !claim)
          return <div className="dish" data-dish={id} key={id}>
            <div className="claim">
              <span><strong>{d.name}</strong>
                {claim && <small>{name(claim.memberId)} · {claim.servings} {claim.servings===1?'serving':'servings'}</small>}
              </span>
              {me && (recovery || !claim) && <button className="outline" aria-expanded={expanded}
                onClick={()=>setEditing(expanded?'':id)}>{expanded?'Cancel':recovery?'Cover':'Claim'}</button>}
              {!recovery && mine && <button className="quiet" onClick={()=>ask('Release '+d.name+'?',
                ()=>send({type:'release',dishId:d.id}),'Release')}>Release</button>}
            </div>
            {expanded && <Stepper dish={d.name} course={c} ask={ask} limit={recovery?backup?.remaining:undefined}
              submit={servings=>send({type:recovery?'acceptBackup':'claim',dishId:d.id,servings})}/>}
          </div>
        }
        return <section key={c.category} className={c.shortage ? 'short' : ''}>
          <h2 className="course">{c.category} {c.total} of {c.target} <span>{c.shortage?c.shortage+' short':c.surplus?c.surplus+' extra':'Covered'}</span></h2>
          <div className="meter" aria-hidden="true"><div style={{width:(c.target ? Math.min(c.total/c.target,1)*100 : 100)+'%'}}/></div>
          {options.map(d=>row(d))}
          {me && c.shortage>0 && <aside>
            <strong>Cover the gap</strong>
            {!c.suggestions.length && <p>No volunteers. Consider buying {c.shortage} servings.</p>}
            {c.suggestions.map(b=><p key={b.memberId}>{name(b.memberId)} can cover up to {b.remaining}</p>)}
            {host && <button onClick={()=>copy(gapMessage(c,invite(code)))}>Copy gap message</button>}
            {backup && <details>
              <summary>Accept a replacement · up to {backup.remaining}</summary>
              {options.map(d=>row(d,true))}
            </details>}
          </aside>}
        </section>
      })}
      </div>
      </div>
    </>}
    </fieldset>
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
