import { useRef, useState } from 'react'
import type { Course, Settings } from '../../shared/contracts'

export type Ask = (message:string, accept:()=>void, button?:string)=>void

export function useConfirmation() {
  const ref = useRef<HTMLDialogElement>(null)
  const [prompt, setPrompt] = useState<{message:string; accept:()=>void; button:string}>()
  const ask:Ask = (message,accept,button='Add anyway')=>{
    setPrompt({message,accept,button})
    ref.current?.showModal()
  }
  const dialog = <dialog ref={ref} aria-labelledby="question">
    <p id="question">{prompt?.message}</p>
    <div className="actions">
      <button className="quiet" onClick={()=>ref.current?.close()}>Cancel</button>
      <button onClick={()=>{ref.current?.close();prompt?.accept()}}>{prompt?.button}</button>
    </div>
  </dialog>
  return {ask, dialog}
}

export const coveredMessage = (c:Course) =>
  'This course is already covered ('+c.total+' of '+c.target+'). Still want to add more?'

export function Stepper({dish,course,ask,limit,submit}:{
  dish:string; course:Course; ask:Ask; limit?:number; submit:(servings:number)=>void
}) {
  const [amount,setAmount] = useState('1')
  const n = Number(amount)
  return <form className="stepper" onSubmit={e=>{
    e.preventDefault()
    const save=()=>submit(n)
    if (course.total+n>course.target) {
      ask(course.shortage ? 'Only '+course.shortage+' servings needed. Add '+n+' anyway?' : coveredMessage(course),save)
    } else save()
  }}>
    <div className="counter">
      <button type="button" aria-label="Fewer servings" disabled={n<=1} onClick={()=>setAmount(String(n-1))}>−</button>
      <input aria-label={'Servings for '+dish} type="number" inputMode="numeric" required min={1} max={limit}
        value={amount} onChange={e=>setAmount(e.target.value)}/>
      <button type="button" aria-label="More servings" disabled={limit!==undefined && n>=limit} onClick={()=>setAmount(String(n+1))}>+</button>
    </div>
    <button>{limit?'Accept backup':'Confirm claim'}</button>
  </form>
}

function eventText(settings:Settings) {
  const when=new Date(settings.mealTime)
  return {
    day:when.toLocaleDateString('en-IN',{weekday:'long'}),
    date:when.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'}),
    time:when.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',hour12:true}),
    venue:settings.venue || 'Venue to be confirmed'
  }
}

export function EventDetails({settings,url,copy}:{settings:Settings;url:string;copy?:(text:string)=>void}) {
  const {day,date,time,venue}=eventText(settings)
  const message=settings.title+' · '+day+', '+date+', '+time+' · '+venue+
    '. Sab aa gaye, bas aap baaki ho! Khana thanda ho raha hai aur ice cream pighal rahi hai. Jaldi aao aur apna dish choose karo: '+url
  return <section className="event">
    <h2>Gathering details</h2>
    <div className="date">{day}, <br/>{date}</div>
    <div className="detail"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>{time} · {settings.headcount} people</div>
    <div className="detail"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12Z"/><circle cx="12" cy="10" r="3"/></svg>{venue}</div>
    {copy && <button onClick={()=>copy(message)}>Copy invitation</button>}
  </section>
}
