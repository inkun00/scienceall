import React,{useMemo} from 'react'
import {example,measure,phaseName} from '../physics/g5Heart.js'

const poor='#635ae0',rich='#db3349',ink='#12263e',gold='#ffe079'
const color=edge=>edge>=3&&edge<=6?rich:poor
const chapters=['오른심방 → 오른심실','오른심실 → 폐동맥','폐에서 산소를 받아요','폐정맥 → 왼심방',
  '왼심방 → 왼심실','왼심실 → 대동맥','온몸에 산소를 나눠 줘요','대정맥 → 오른심방']

// Successive segments share end points. The larger map unfolds the same
// loop so the return lane never crosses either ventricle or its outlet.
const inside=[
  ['M69 74V139',.28],
  ['M69 139V168 Q69 180 81 180 Q94 180 94 168 V123',.86],
  ['M94 123V34 Q94 20 108 20 H120',.44],
  ['M120 20H144 Q158 20 158 34 V74',.64],
  ['M158 74V139',.28],
  ['M158 139V194',.85],
  ['M158 194 Q158 211 141 211 H88',.51],
  ['M88 211H20 Q7 211 7 198 V52 Q7 40 19 40 H57 Q69 40 69 52 V74',.37,.61,.85]
]
const body=[
  ['M74 133V158',.52],
  ['M74 158 Q90 172 90 153 V130',.84],
  ['M90 130 V104 Q90 97 98 97',.45],
  ['M98 97 Q106 97 106 105 V133',.49],
  ['M106 133V158',.52],
  ['M106 158 L99 178 V226',.59],
  ['M99 226 Q99 242 118 252 L116 390 Q116 399 109 399',.40,.75],
  ['M109 399 Q102 399 102 390 L103 263 Q103 256 97 250 L81 232 V184 Q81 179 75 176 L55 166 V133 H74',.18,.39,.66,.89]
]
// Branches meet their own trunk. A dark under-stroke bridges crossings.
const branches=[
  [7,'M90 15 Q81 15 81 26 V78 H55 V133',.23,.84],
  [7,'M17 214 Q24 214 25 204 L44 89 Q45 78 55 78',.30,.71],
  [7,'M163 214 Q156 214 155 204 L136 89 Q135 78 125 78 H81',.24,.56],
  [7,'M71 399 Q64 399 64 390 L62 252 Q81 243 81 232',.25,.63],
  [7,'M62 213 Q62 222 81 222',.58],
  [6,'M106 158 H125 V66 H99 V26 Q99 15 90 15',.36,.84],
  [6,'M99 66 H49 Q34 66 31 84 L10 203 Q9 214 17 214',.53,.82],
  [6,'M125 66 H131 Q146 66 149 84 L170 203 Q171 214 163 214',.36,.75],
  [6,'M99 226 L83 249 Q77 256 77 263 L78 390 Q78 399 71 399',.41,.75],
  [6,'M99 204 H72 Q62 204 62 213',.65]
]

// Use the browser's own path metric for arrows and the tracked marker.
// Cache each static path outside the live DOM to avoid layout during playback.
function metric(d){
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',d)
  const length=path.getTotalLength()
  return t=>path.getPointAtLength(t*length)
}
function Vessels({routes,s,detail}){
  const tracks=useMemo(()=>{
    const all=routes.map(([d,...tips],edge)=>[edge,d,...tips]).concat(detail?[]:branches)
    return all.map(([edge,d,...tips],i)=>{
      const point=metric(d)
      const arrows=tips.map(t=>{
        const {x,y}=point(t),a=point(t-.003)
        return 'translate('+x+' '+y+') rotate('+Math.atan2(y-a.y,x-a.x)*180/Math.PI+')'
      })
      return {edge,d,point,arrows,i}
    })
  },[routes,detail])
  const {edge,u}=example(s),{x,y}=tracks[edge].point(u)
  const wide=detail?10:6.5
  return <>
    {[poor,rich].map(tint=>{
      const group=tracks.filter(v=>color(v.edge)===tint)
      return <g key={tint} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {group.map(({d,i})=><path key={i} d={d} stroke={ink} strokeWidth={wide+3}/>)}
        {group.map(({d,edge,i,arrows})=><g key={i}>
          <path data-vessel={i} d={d} stroke={tint} strokeWidth={wide}/>
          <path d={d} stroke="#fff" strokeWidth={detail?4:3} strokeDasharray=".15 46"
            strokeDashoffset={-s.forward[edge]*7}/>
          {arrows.map((transform,j)=><path key={j} transform={transform}
            d="M7 0 -6 -6 -4 0 -6 6Z" stroke={ink} strokeWidth="1.3" fill="white"/>)}
        </g>)}
      </g>
    })}
    {detail&&<Valves s={s}/>}
    <g data-marker={edge} transform={'translate('+x+' '+y+')'}>
      <circle r="9" fill={gold} stroke={ink} strokeWidth="2"/>
      <circle r="4" fill={color(u===1?(edge+1)%8:edge)}/>
    </g>
  </>
}

function Valves({s}){
  const {flow}=measure(s)
  return [[69,108,0,'삼첨판'],[69,165,1,'폐동맥판'],[158,108,4,'승모판'],[158,165,5,'대동맥판']].map(([x,y,i,name])=>{
    const open=flow[i]>0
    return <g key={i} transform={'translate('+x+' '+y+')'} data-valve={i} data-open={open}>
      <title>{name} {open?'열림':'닫힘'}</title>
      <path d={open?'M-9 -4l2 11 M9 -4l-2 11':'M-9 -3L0 2L9 -3'}
        fill="none" stroke={gold} strokeWidth="4" strokeLinecap="round"/>
    </g>
  })
}

function Walls({s,detail=false}){
  const {atrial,ventricular}=measure(s)
  return [0,1,4,5].map(i=>{
    const lower=i%2,left=i>=4
    const x=detail?(left?136:47):(left?106:74)
    const y=detail?(lower?137:76):(lower?158:133)
    const scale=1-.19*(lower?ventricular:atrial)
    const w=detail?31:11,h=detail?28:11
    return <g key={i} transform={'translate('+x+' '+y+')'}>
      <rect data-wall={i} transform={'scale('+scale+')'} x={-w} width={w*2} y={-h} height={h*2}
        rx={detail?17:8} fill={left?'#962f46':'#413d9f'} stroke={left?'#ff9aab':'#aeaaff'} strokeWidth="3"/>
      {detail&&<text x="-6" y="-2">{left?'왼':'오른'}<tspan x="-6" dy="19">{lower?'심실':'심방'}</tspan></text>}
    </g>
  })
}

function Body({s}){
  return <svg className="journey-body" viewBox="0 0 180 422" role="img" aria-label="머리, 몸통, 양팔과 양다리로 나갔다가 심장으로 돌아오는 길">
    <defs>
      <linearGradient id="blood-skin"><stop stopColor="#466982"/><stop offset=".5" stopColor="#7198aa"/><stop offset="1" stopColor="#466982"/></linearGradient>
    </defs>
    {[false,true].map(flip=><g key={String(flip)} transform={flip?'translate(180) scale(-1 1)':undefined}>
      <path fill="url(#blood-skin)" stroke="#91b5c5" strokeWidth="1.6"
        d="M91 4 Q64 3 66 28 Q62 30 69 39 L77 50 L75 57 L43 59 Q27 60 24 84 L14 139 L5 195 Q0 219 12 225 Q21 230 29 215 L34 201 L32 194 L47 123 L52 177 L47 232 L54 310 L58 386 Q44 394 46 408 Q47 416 81 410 L85 316 L90 259 L91 259"/>
      <path fill="#f4b1b7" stroke="#ffd6d8" strokeWidth="2"
        d="M88 88 Q75 80 65 103 Q58 123 67 122 L84 116 Q89 113 88 88"/>
    </g>)}
    <Walls s={s}/>
    <Vessels routes={body} s={s}/>
    <text x="75" y="109" fill={ink}>폐</text>
  </svg>
}

export function JourneyControls({s,send,reset}){
  const {edge}=example(s)
  const running=!!s.play||s.returning
  return <>
    <div className="organ-chips journey-controls">
      <button type="button" onClick={()=>send('toggle')}>{running?'일시정지':'자동 재생'}</button>
      <button type="button" aria-disabled={s.play==='step'} onClick={()=>send('next')}>다음 단계</button>
      {reset}
    </div>
    <div className="journey-key">
      <b>● 산소 많음<br/>폐 → 왼심장 → 온몸</b>
      <b>● 산소 적음<br/>온몸 → 오른심장 → 폐</b>
    </div>
    <div className="journey-title" aria-live="polite" data-step={edge} data-running={running}>
      <strong>◯ {edge+1} / 8</strong> {chapters[edge]}
    </div>
  </>
}

export function Journey({s,children,expanded}){
  return <div className={'journey'+(expanded?' expanded':'')}>
    <div className="body-map"><b>온몸 순환</b><Body s={s}/></div>
    <div className="heart-map">
      <b>심장 안쪽 · 폐 순환</b>
      <svg viewBox="0 0 180 225" role="img" aria-label="오른심방, 오른심실, 폐, 왼심방, 왼심실, 온몸을 잇는 네 판막">
        <Walls s={s} detail/>
        <Vessels s={s} routes={inside} detail/>
        <text x="121" y="44">폐</text>
        <text x="88" y="200">온몸</text>
      </svg>
      <div className="gate-key">판막 <b>∥</b> 열림 <b>﹀</b> 닫힘</div>
    </div>
    <div className="heart-scan"><b>3D · {phaseName(s)}</b>{children}</div>
  </div>
}
