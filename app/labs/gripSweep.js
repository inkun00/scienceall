import { Vector3 } from 'three';

const still={x:0,y:0,z:0};

// Advance a hand-held tool through clear space immediately. Leave a small
// margin for the normal contact/friction solver. Cast every attached shape
// (e.g. the base and walls of a beaker), respecting sensor and group masks.
export function sweepGrip({world,floor},body,goal,passengers=[]){
  if(!body?.isDynamic() || !body.isEnabled() || !goal)return;
  const group=[body,...passengers];
  const handles=new Set(group.map(b=>b.handle));
  const start=body.translation();
  const delta=new Vector3().copy(goal).sub(start);
  if(!Number.isFinite(delta.lengthSq()) || delta.lengthSq()<.000016)return;
  function sweep(d){
    const length=d.length();
    if(length<.003)return;
    let fraction=1;
    world.propagateModifiedBodyPositionsToColliders();
    world.forEachCollider(other=>{
      if(!fraction || !other.isEnabled() || other.isSensor() || handles.has(other.parent()?.handle))return;
      if(other.handle===floor?.handle && d.y>=0)return;
      const groups=other.collisionGroups();
      for(const member of group)for(let i=0;i<member.numColliders();i++){
        const part=member.collider(i),mask=part.collisionGroups();
        if(part.isSensor() || !part.isEnabled() || !((mask>>>16)&groups) || !((groups>>>16)&mask))continue;
        const hit=part.castCollider(d,other,still,0,fraction,false);
        if(hit)fraction=Math.min(fraction,hit.time_of_impact);
      }
    });
    const travel=fraction-.002/length;
    if(travel>0)for(const member of group){
      member.setTranslation(new Vector3().copy(member.translation()).addScaledVector(d,travel),true);
      member.setLinvel(still,true);
    }
  }
  // First lift a tool out of a vessel, then move above the rim and lower.
  const rise=new Vector3(0,delta.y,0);
  if(delta.y>0)sweep(rise);
  delta.y=0;
  sweep(delta);
  if(rise.y<0)sweep(rise);
  world.propagateModifiedBodyPositionsToColliders();
}

export function rememberPose(body){
  const p=body.translation(),r=body.rotation();
  return ()=>{
    body.setTranslation(p,true);
    body.setRotation(r,true);
    body.setLinvel(still,true);
    body.setAngvel(still,true);
  };
}
