// Positive wheel deltas move down a page. World +Y points up.
// A notch commands one stroke, not one instantaneous position change.
export function wheelStroke(event) {
  if (!event || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null;
  const unit = [1, 16, 120][event.deltaMode ?? 0];
  const pixels = event.deltaY * unit;
  if (!Number.isFinite(pixels) || !pixels || Math.abs(event.deltaX || 0) > Math.abs(event.deltaY)) return null;
  const direction = -Math.sign(pixels);
  const effort = Math.min(1, Math.abs(pixels) / 100);
  return {direction, speed: 1.35 + 2.45 * effort, effort};
}

// A held implement is driven by the hand. Gravity, contact impulses and
// damping are applied by Rapier during the one existing world step.
export function driveStroke(body, stroke, dt, low, high) {
  const y = body.translation().y;
  const distance = stroke.direction > 0 ? high - y : y - low;
  const speed = Math.min(Math.max(0, distance) / dt, stroke.speed);
  stroke.incoming = speed;
  stroke.before = y;
  const v = body.linvel();
  body.setLinvel({x:v.x, y:stroke.direction * speed, z:v.z}, true);
}

export function strokeBlocked(stroke, y, dt) {
  return stroke.incoming < .05 || (y - stroke.before) * stroke.direction < stroke.incoming * dt * .15;
}

// Only the leading face of the head counts, never a handle, side swipe,
// withdrawal or a support already touching at the start of an upward stroke.
export function strokeContact(direction, speed, hit) {
  return speed >= .18 && hit != null && hit.normal1.y * direction > .45;
}

// Cast the solid striking head along a kinematic drag too, not just during
// the dynamic stroke. Let an already touching head withdraw from a surface.
const stationary={x:0,y:0,z:0};
export function unobstructedFraction(head, travel, obstacles) {
  const length=travel.length();
  if(length<=.00001)return 1;
  let t=1;
  for(const obstacle of obstacles){
    const hit=head.castCollider(travel,obstacle,stationary,0,t,false);
    if(hit && travel.dot(hit.normal1)>1e-6)t=Math.min(t,hit.time_of_impact);
  }
  return t<1 ? Math.max(0,t-.001/length) : 1;
}

// At high speed the bodies can separate again within one step. Read the
// solved contact of this specific pair, with the normal pointing from head
// to target even when the physics engine reordered the two colliders.
export function impactPoint(world, head, target, direction, speed) {
  if(speed<.18)return null;
  let point=null;
  world.contactPair(head,target,(m,flipped)=>{
    if(point || m.normal().y*(flipped?-1:1)*direction<=.45)return;
    for(let i=0;i<m.numContacts();i++){
      if(m.contactImpulse(i)>0){
        point=(m.numSolverContacts() && m.solverContactPoint(0)) || head.translation();
        break;
      }
    }
  });
  if(point)return point;
  const contact=head.contactCollider(target,.0018);
  return strokeContact(direction,speed,contact)?contact.point2:null;
}

// Require room for a new stroke in the requested direction. Contact may
// have a small positive separation at the end of the solver's rebound.
export function startsInContact(head, targets, direction) {
  return targets.some(target=>{
    const hit=head.contactCollider(target,.005);
    return hit!=null && hit.normal1.y*direction>.45;
  });
}

// Unilateral tabletop constraint for the thin strips. The projected
// half-height is the support distance of a rotated cuboid along world Y.
export function stripHalfHeight({x,y,z,w}) {
  return .17*Math.abs(2*(x*y+z*w)) + .018*Math.abs(1-2*(x*x+z*z))
    + .05*Math.abs(2*(y*z-x*w));
}

export function supportStrip(body) {
  const p=body.translation();
  if(p.y>.18)return;
  const height=stripHalfHeight(body.rotation());
  if(p.y>=height-.00025)return;
  body.setTranslation({x:p.x,y:height,z:p.z},true);
  const v=body.linvel();
  if(v.y<0)body.setLinvel({x:v.x,y:0,z:v.z},true);
}
