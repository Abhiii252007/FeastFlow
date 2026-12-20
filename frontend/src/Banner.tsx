const lights = ['#ffbf36','#ff508f','#ff813e','#fff0bd']
const garland = Array.from({length: 37}, (_,i) => [i*34, 3+27*Math.sin(Math.PI*(i%9)/9)])

function Lohri() {
  return <svg className="lohri" viewBox="0 0 450 164" aria-hidden="true">
    <defs>
      <radialGradient id="glow"><stop stopColor="#ff6c21" stopOpacity=".55"/><stop offset="1" stopColor="#f64073" stopOpacity="0"/></radialGradient>
      <linearGradient id="flame" x2="0" y2="1"><stop stopColor="#ffb629"/><stop offset=".65" stopColor="#ff5623"/><stop offset="1" stopColor="#f42a66"/></linearGradient>
      <g id="star"><path d="M0-9 Q1-1 7 0 Q1 1 0 9 Q-1 1-7 0 Q-1-1 0-9" fill="currentColor"/></g>
      <g id="til">
        <circle r="14" fill="#dc6321"/><circle r="12" cy="-2" fill="#ffab32"/>
        {Array.from({length:18},(_,i)=><ellipse key={i} transform={'rotate('+i*137+')'} cx={Math.sqrt(i)*2.65} rx="1.6" ry=".9" fill={i%4?'#fff0a8':'#b44714'}/>)}
      </g>
      <g id="gajak"><path d="M0 0h43v10H0z" fill="#af4925"/><rect width="43" height="7" rx="2" fill="#ffcb78"/>
        {[3,11,18,24,32,38].map(x=><path key={x} d={'M'+x+' 2l2 3'} stroke="#be5a25" strokeWidth="2"/>)}</g>
      <g id="corn"><path fill="#ffe9b3" d="M-6 4Q-11-4-4-4Q-3-11 3-6Q10-6 7 0Q10 7 2 6Q-2 10-6 4"/><circle r="2.5" fill="#fda843"/></g>
      <g id="nut"><path fill="#f9a34e" stroke="#a54a29" d="M-12 0q1-7 12-5q12-3 13 5q-1 7-13 5q-12 3-12-5"/><path d="M-7-4l4 8m-6-1l5-6M4-4l3 8m-4-1l5-6" stroke="#bb5625" fill="none"/></g>
    </defs>
    <ellipse cx="233" cy="98" rx="210" ry="130" fill="url(#glow)"/>
    <ellipse cx="232" cy="148" rx="204" ry="12" fill="#120e35" opacity=".7"/>
    {[ [54,75],[138,43],[170,80],[282,39],[308,71],[395,52],[416,98],[91,51] ].map(([x,y],i)=>
      <use href="#star" key={x} transform={'translate('+x+' '+y+') scale('+(i%2?.78:1)+')'} color={lights[i%4]}/>)}
    <path d="M229 142C173 141 168 101 188 75q0 19 14 20c-16-33 34-46 25-80 34 22 11 50 33 60q9-9 6-20c32 41 19 85-37 87" fill="url(#flame)"/>
    <path d="M230 135q-38 0-31-37l11 10c-3-24 27-39 21-59 24 15 10 43 26 45l9-11q8 46-36 52" fill="#ffbd27"/>
    <path d="M230 137q-21-7-9-25l12-29q-2 15 11 27 10 18-14 27" fill="#fff1a6"/>
    <path d="M215 40l-10 14 3-13zm37-8 5-10 2 13zm-56 33-11-9 4 12zm80 7 13-14-3 11z" fill="#ff9e32"/>
    {[-13,13].map(a=><g key={a} transform={'rotate('+a+' 231 135)'}>
      <rect x="171" y="127" width="120" height="16" rx="8" fill="#983633" stroke="#3c1934" strokeWidth="2"/>
      <path d="M188 132h55m6 5h27m-69 1h22" stroke="#fb763b" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="179" cy="135" r="7" fill="#ffb64e"/><circle cx="179" cy="135" r="3" fill="#a84027"/></g>)}
    <use href="#til" x="78" y="117"/><use href="#til" x="106" y="117"/><use href="#til" x="92" y="94"/>
    <path d="M43 122h99l-15 18H61z" fill="#d82c6e"/><path d="M42 122h101m-82 11h65" stroke="#ffce55" strokeWidth="4"/>
    <g transform="translate(122 117)"><use href="#gajak"/><use href="#gajak" x="-6" y="10"/><use href="#gajak" y="20"/></g>
    {[ [315,96],[328,100],[341,91],[352,101],[324,86],[339,78],[360,90],[373,98],[368,82],[351,88],[360,74],[327,75],[379,86],[337,104],[362,104],[395,134] ].map(([x,y])=><use key={x+"-"+y} href="#corn" x={x} y={y}/>)}
    <path d="M304 103h84q-6 39-42 39t-42-39" fill="#f54885"/>
    <path d="M315 116l9 9 11-9 11 9 11-9 11 9 10-9M302 105h88" fill="none" stroke="#ffda75" strokeWidth="4"/>
    <use href="#nut" transform="translate(294 137) rotate(-24)"/><use href="#nut" transform="translate(318 147) rotate(12)"/>
    {[74,90,108,126].map((x,i)=><ellipse key={x} cx={x} cy={145+i%2*4} rx="8" ry="4" fill="#ffe6a5" stroke="#e79d55" strokeDasharray="3 2" strokeWidth="2"/>)}
  </svg>
}

export function Banner({title,subtitle}:{title:string;subtitle:string}) {
  return <div className="hero">
    <svg className="lights" viewBox="0 0 1224 48" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={garland.map(p=>p.join(',')).join(' ')} fill="none" stroke="#ac789e" strokeWidth="1.5"/>
      {garland.map(([x,y],i)=><g key={x} transform={'translate('+x+' '+y+')'}>
        <path stroke="#ba9ac4" strokeWidth="2" d="M0 0v6"/>
        <ellipse className="led" style={{animationDelay:-i*.71+'s',color:lights[i%4]}} fill="currentColor" cy="9" rx="3.5" ry="5"/>
      </g>)}
    </svg>
    <div><h1>{title}</h1><p>{subtitle}</p></div><Lohri/>
  </div>
}
