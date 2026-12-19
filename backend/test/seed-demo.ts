import type { CreateResponse } from '../../shared/contracts'

export const base = 'http://127.0.0.1:'+Number(process.env.FEASTFLOW_TEST_PORT || 5173)
export const dinner = {title:'Lohri di Raat',venue:'Gulmohar Terrace',headcount:12,mealTime:'2027-01-13T19:00'}

export async function seedDemo() {
  const post = async (path:string, body:object, token?:string) => {
    const res = await fetch(base+'/events'+path,{method:'POST',body:JSON.stringify(body),
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}})
    if(!res.ok) throw Error('Seed failed: '+res.status)
    return res.json()
  }
  const host:CreateResponse=await post('',{name:'Ravi',settings:dinner})
  for(const [dishId,servings] of [['starter-gobhi-pakora',12],['main-pulao',4],['dessert-til-ladoo',12],['drink-masala-chai',12]]) {
    await post('/'+host.code+'/actions',{type:'claim',dishId,servings},host.token)
  }
  return {host,invite:base+'/?event='+host.code}
}
if(require.main===module) seedDemo().then(({invite})=>console.log('Join the local demo:',invite))
