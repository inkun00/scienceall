import * as m from '../physics/g5BodyExcretion.js'
import {along,ink,rim,pale,water,red,rose,gold,mint} from './g5BodyScene.js'

export function draw({oval,box,pipe,label,hit},s) {
  // A movable shutter exposes the blue return window in the inset.
  const edge=180+120*m.aperture(s.gate)
  label(240,16,'세뇨관 → 혈액 물길',17)
  box(240,48,126,36,ink,1)
  box(240,48,120,30,water,2)
  box((300+edge)/2,48,300-edge,30,gold,3)
  box(edge,48,17,40,gold,4)
  label(edge,48,'↔',17)
  label(240,87,Math.round(100*m.aperture(s.gate))+'% 열림',17)
  if(s.time===null) hit('shutter',255,49,124,69,'물길 덮개 밀기',
    (p,dx)=>m.drag(p,dx*m.travel/30),m.release)
  const ready=s.time===m.duration&&s.drain==null
  pipe([[240,229],[240,298]],13,rim)
  box(240,311,145,48,pale,1)
  oval(240,221,150,72,ready?gold:rim,2)
  oval(240,221,137,62,'#fce2bc',3)
  if(ready) hit('bladder',240,217,150,80,'방광 비우기',null,m.empty)
  label(240,175,ready?'방광 누르기':'방광')
  label(281,270,'요도',16)
  label(116,311,'몸 밖')
  for(const side of [-1,1]) {
    const x=n=>240+side*n
    const filter=[x(133),91], fork=[x(108),137], blood=[x(187),220]
    const ret=[fork,[x(158),157],blood]
    const ureter=[fork,[x(101),181],[x(71),214]]
    oval(x(128),114,85,103,rose)
    box(x(153),32,123,52,pale,1)
    pipe([[x(152),48],filter,[x(171),115],blood],15,'#ac405c',1)
    pipe([filter,fork],13,'#ffe0ae',1)
    pipe(ret,5+11*m.aperture(s.gate),mint,1)
    pipe(ureter,13,'#d39351',1)
    box(x(187),235,87,65,'#ffccd1',2)
    label(x(196),81,'콩팥',16)
    label(x(187),284,'혈액',17)
    label(x(61),154,'오줌관',15)
    for(const particle of m.particles.filter(p=>p.side===side)){
      const {kind,slot}=particle
      const {place}=m.route(s.gate,particle)
      const {stage,fraction}=m.locate(s,particle)
      const source=[x(118+23*(slot%4)),20+23*Math.floor(slot/4)]
      const vessel=[x(165+21*(place%3)),221+24*Math.floor(place/3)]
      const stored=[x(11+19*(place%3)),212+19*Math.floor(place/3)]
      const out=[stored[0],stored[1]+90]
      const paths={
        inlet:[source,[x(152),48],filter],filter:[filter,fork],
        vessel:[filter,[x(171),115],blood,vessel],return:[...ret,vessel],
        ureter:[...ureter,stored],urethra:[stored,[240,249],[240,295],out],
      }
      const pos=paths[stage]?along(paths[stage],fraction)
        :({source,blood:vessel,bladder:stored,outside:out})[stage]
      if(kind==='cell') oval(...pos,19,14,red,6)
      else if(kind==='water') oval(...pos,14,14,water,6)
      else box(...pos,12,12,gold,6,.78)
    }
  }
  label(240,117,'거르기',16)
}
