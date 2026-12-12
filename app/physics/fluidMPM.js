// Local free-surface detail in a cylindrical reference volume. Quadratic
// B-spline MLS-MPM with an isotropic pressure term (unit grid spacing).
// The lesson, not this rescaled particle sample, owns transferred mass.
// https://yuanming.taichi.graphics/publication/2018-mlsmpm/
const shader=`
struct Particle {
  pos: vec3f, volume: f32,
  vel: vec3f, pad: f32,
  affine: mat3x3f
}
struct Cell { x:atomic<i32>,y:atomic<i32>,z:atomic<i32>,m:atomic<i32> }
struct Input { force:vec4f, hit:vec4f }
@group(0) @binding(0) var<storage,read_write> particles:array<Particle>;
@group(0) @binding(1) var<storage,read_write> grid:array<Cell>;
@group(0) @binding(2) var<storage,read_write> velocity:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> tops:array<atomic<u32>>;
@group(0) @binding(4) var<uniform> u:Input;
const dt=0.008333333;
fn weights(f:vec3f)->mat3x3f {
  return mat3x3f(.5*(1.5-f)*(1.5-f),.75-(f-1.)*(f-1.),.5*(f-.5)*(f-.5));
}
fn cell(v:vec3u)->u32 {return v.x+16u*(v.y+16u*v.z);}
@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id:vec3u) {
  if(id.x>=arrayLength(&particles)){return;}
  let p=particles[id.x];
  let base=vec3u(p.pos-.5);
  let f=p.pos-vec3f(base);
  let w=weights(f);
  let pressure=235.*(1.-p.volume);
  for(var j=0u;j<27u;j++){
    let o=vec3u(j%3u,(j/3u)%3u,j/9u);
    let d=vec3f(o)-f;
    let m=4096.*w[o.x].x*w[o.y].y*w[o.z].z;
    let v=vec3i(round(m*(p.vel+p.affine*d+4.*dt*pressure*d)));
    let k=cell(base+o);
    atomicAdd(&grid[k].x,v.x); atomicAdd(&grid[k].y,v.y);
    atomicAdd(&grid[k].z,v.z); atomicAdd(&grid[k].m,i32(round(m)));
  }
}
@compute @workgroup_size(64)
fn solve(@builtin(global_invocation_id) id:vec3u) {
  let k=id.x;
  let m=f32(atomicLoad(&grid[k].m));
  let xyz=vec3f(f32(k%16u),f32((k/16u)%16u),f32(k/256u));
  let radial=xyz.xz-7.5;
  var v=vec3f(0.);
  if(m>0.){
    v=vec3f(f32(atomicLoad(&grid[k].x)),f32(atomicLoad(&grid[k].y)),f32(atomicLoad(&grid[k].z)))/m;
    let d=radial-u.hit.xy;
    v+=dt*vec3f(u.force.x,-u.force.y-u.hit.z*exp(-dot(d,d)*.45),u.force.z);
    if(xyz.y<=2. && v.y<0.){v.y=0.;}
    if(xyz.y>=13. && v.y>0.){v.y=0.;}
    if(length(radial)>5.4){
      let n=normalize(vec3f(radial.x,0.,radial.y));
      v-=max(0.,dot(v,n))*n;
    }
  }
  velocity[k]=vec4f(clamp(v,vec3f(-18.),vec3f(18.))*.994,0.);
}
@compute @workgroup_size(64)
fn gather(@builtin(global_invocation_id) id:vec3u) {
  if(id.x>=arrayLength(&particles)){return;}
  var p=particles[id.x];
  let base=vec3u(p.pos-.5);
  let f=p.pos-vec3f(base);
  let w=weights(f);
  var c=mat3x3f();
  var v=vec3f(0.);
  for(var j=0u;j<27u;j++){
    let o=vec3u(j%3u,(j/3u)%3u,j/9u);
    let d=vec3f(o)-f;
    let dv=velocity[cell(base+o)].xyz*w[o.x].x*w[o.y].y*w[o.z].z;
    v+=dv;
    c+=mat3x3f(dv*d.x,dv*d.y,dv*d.z);
  }
  p.affine=c*3.74;
  p.volume=clamp(p.volume*(1.+dt*(p.affine[0].x+p.affine[1].y+p.affine[2].z)),.65,1.4);
  p.vel=v;
  p.pos=clamp(p.pos+v*dt,vec3f(1.5),vec3f(13.4));
  let r=p.pos.xz-7.5;
  if(length(r)>5.7){p.pos=vec3f(7.5,0.,7.5)+vec3f(normalize(r).x*5.7,p.pos.y,normalize(r).y*5.7);}
  particles[id.x]=p;
  atomicMax(&tops[u32(p.pos.x)+16u*u32(p.pos.z)],u32(1024.*p.pos.y));
}
`;

export function referenceVolume(){
  const data=[];
  // Storage layout: two vec4s and three padded columns per particle.
  for(let z=-5.25;z<=5.25;z+=.5)for(let x=-5.25;x<=5.25;x+=.5){
    if(x*x+z*z>5.45**2)continue;
    for(let y=2.25;y<8;y+=.5)data.push(7.5+x,y,7.5+z,1,...Array(16).fill(0));
  }
  return new Float32Array(data);
}

// A device belongs to one mounted experiment. No render waits for a GPU
// fence. At most one readback per cup is in flight, even after a long stall.
export async function openFluidDevice(){
  const adapter=await globalThis.navigator?.gpu?.requestAdapter();
  if(!adapter || adapter.info?.isFallbackAdapter)return null;
  const device=await adapter.requestDevice();
  try{
    const module=device.createShaderModule({code:shader});
    const U=GPUBufferUsage;
    const layout=device.createBindGroupLayout({entries:Array.from({length:5},(_,binding)=>({
      binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:binding===4?'uniform':'storage'}
    }))});
    const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
    const pipelines=await Promise.all(['scatter','solve','gather'].map(entryPoint=>
      device.createComputePipelineAsync({layout:pipelineLayout,compute:{module,entryPoint}})));
    const seed=referenceVolume(), groups=Math.ceil(seed.length/20/64);
    let lost=false;
    device.lost.then(()=>{lost=true;});
    device.onuncapturederror=()=>{lost=true;};
    function vessel(){
      const buffer=(size,usage)=>device.createBuffer({size,usage});
      const B=U.STORAGE|U.COPY_DST;
      const buffers=[buffer(seed.byteLength,B),buffer(4096*16,B),buffer(4096*16,B),
        buffer(1024,B|U.COPY_SRC),buffer(32,U.UNIFORM|U.COPY_DST)];
      const read=buffer(1024,U.MAP_READ|U.COPY_DST);
      const bindings=device.createBindGroup({layout,entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
      const height=new Float32Array(256);
      let pending=false, generation=0, frames=0;
      function reset(){
        generation++; frames=0; height.fill(0);
        if(!lost)device.queue.writeBuffer(buffers[0],0,seed);
      }
      reset();
      async function update(force,steps){
        if(lost || pending || !steps)return;
        const current=generation;
        pending=true;
        try{
          device.queue.writeBuffer(buffers[4],0,force);
          const cmd=device.createCommandEncoder();
          for(let s=0;s<steps;s++){
            cmd.clearBuffer(buffers[1]);cmd.clearBuffer(buffers[3]);
            const pass=cmd.beginComputePass();
            pass.setBindGroup(0,bindings);
            pipelines.forEach((pipeline,i)=>{
              pass.setPipeline(pipeline);
              pass.dispatchWorkgroups(i===1?64:groups);
            });
            pass.end();
          }
          cmd.copyBufferToBuffer(buffers[3],0,read,0,1024);
          device.queue.submit([cmd.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          if(!lost && current===generation){
            const raw=new Uint32Array(read.getMappedRange());
            let mean=0,count=0;
            for(const y of raw)if(y){mean+=y;count++;}
            mean/=count||1;
            for(let i=0;i<256;i++){
              const y=raw[i]?(raw[i]-mean)/1024:0;
              height[i]+=.22*(Math.max(-2,Math.min(2,y))-height[i]);
            }
            frames++;
          }
          read.unmap();
        }catch{lost=true;}
        finally{pending=false;}
      }
      return {height,reset,update,get frames(){return frames;},get lost(){return lost;}};
    }
    return {vessel,dispose(){lost=true;device.destroy();}};
  }catch(error){device.destroy();throw error;}
}
