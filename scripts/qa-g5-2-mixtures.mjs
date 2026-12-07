// Node 22.12+. Build the current checkout before running the production server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { lessons } from '../app/physics/g5Term2AUnit3d.js';
import { units, questKey } from '../app/catalog.js';

const {values:args}=parseArgs({options:{
  port:{type:'string',default:'3107'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'}, only:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const allQuests=['sieve','magnet-sort','layers','salt-sand','clean-water'];
assert(args.only===undefined || allQuests.includes(args.only),'--only expects one of '+allQuests.join(', '));
const quests=args.only===undefined?allQuests:[args.only];
const unit='g5-2-mixtures';
const errors=[], children=[];
let socket,profile,seq=0;
const pending=new Map();
const requests=new Map();
function launch(file,argv,options={}) {
  const child=spawn(file,argv,{stdio:'ignore',windowsHide:true,...options});
  child.on('error',e=>{child.failure=e;});
  children.push(child);
  return child;
}
async function until(label,fn,timeout=15000) {
  const end=Date.now()+timeout;
  while(Date.now()<end) {
    for(const child of children) {
      if(child.failure) throw child.failure;
      if(child.exitCode!==null || child.signalCode) throw Error('Process exited: '+child.spawnfile);
    }
    const value=await fn();
    if(value) return value;
    await delay(80);
  }
  throw Error('Timeout: '+label);
}
async function serves() {
  try{return (await fetch(base,{signal:AbortSignal.timeout(900)})).ok;}catch{return false;}
}
function startProjectServer() {
  launch(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1'}});
}
async function connect() {
  if(args['existing-server']) assert(await serves(),'Existing server unavailable');
  else if(args['start-server']) {
    assert(!await serves(),'Use --existing-server on an occupied port');
    // Resolve the installed CLI directly so that terminating it leaves no npx wrapper.
    const {createRequire}=await import('node:module');
    const require=createRequire(import.meta.url);
    let next;
    try {next=require.resolve('next/dist/bin/next');}
    catch(e) {if(e.code!=='MODULE_NOT_FOUND') throw e;}
    if(next) launch(process.execPath,[next,'start','-p',String(port)]);
    else startProjectServer();
  } else if(!await serves()) {
    startProjectServer();
  }
  await until('HTTP server (current build required)',serves);
  profile=await mkdtemp(join(tmpdir(),'scienceall-mixtures-'));
  const chrome=args.chrome || process.env.CHROME_PATH || (process.platform==='win32'
    ? join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe')
    : process.platform==='darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  launch(chrome,['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,
    '--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','about:blank']);
  const debug=await until('Chrome debugger',async()=>{
    try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{return false;}
  });
  const targets=await (await fetch('http://127.0.0.1:'+debug+'/json/list')).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await once(socket,'open',{signal:AbortSignal.timeout(8000)});
  socket.onmessage=({data})=>{
    const {method,params,id,result,error}=JSON.parse(data);
    if(method==='Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
    if(method==='Runtime.consoleAPICalled' && params.type==='error') errors.push(params.args.map(a=>a.value??a.description).join(' '));
    if(method==='Log.entryAdded' && params.entry.level==='error') errors.push([params.entry.text,params.entry.url].filter(Boolean).join(' '));
    if(method==='Network.responseReceived' && params.response.status>=400)
      errors.push('HTTP '+params.response.status+' '+params.response.url);
    if(method==='Network.requestWillBeSent') requests.set(params.requestId,params.request.url);
    if(method==='Network.loadingFailed' && !params.canceled)
      errors.push(params.errorText+' '+requests.get(params.requestId));
    if(method==='Network.loadingFinished' || method==='Network.loadingFailed') requests.delete(params.requestId);
    if(id) pending.get(id)?.(result,error);
  };
  for(const method of ['Page.enable','Runtime.enable','Log.enable','Network.enable']) await send(method);
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+observeScene.toString()+')()'});
}
function send(method,params={}) {
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);
    pending.set(id,(result,error)=>{
      clearTimeout(timer);pending.delete(id);
      if(error) reject(Error(error.message));else resolve(result);
    });
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function read(fn,...args) {
  const expression='('+fn.toString()+')(...'+JSON.stringify(args)+')';
  const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
// Observe the renderer through Three's devtools event. Only inspect the mesh and
// camera of the visible canvas. All apparatus mutations must go through UI input.
function observeScene() {
  window.__THREE_DEVTOOLS__=new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe',({detail:scene})=>{
    if(!scene.isScene) return;
    const original=scene.onAfterRender;
    scene.onAfterRender=function(renderer,world,camera,...rest) {
      original.call(this,renderer,world,camera,...rest);
      if(!renderer.domElement.matches('.air-scale-surface canvas') || !renderer.domElement.getBoundingClientRect().width) return;
      window.qaFrame=(window.qaFrame||0)+1;
      window.qaView={scene,camera,canvas:renderer.domElement};
    };
  });
}
async function frames(n) {
  const start=await read(()=>window.qaFrame);
  await until('render '+n+' frames',()=>read(end=>window.qaFrame>=end,start+n),Math.max(18000,n*550));
}
async function geometry(id,local=[0,0,0],worldPoint=null,pick=false) {
  return read((id,local,worldPoint,pick)=>{
    const {scene,camera,canvas}=window.qaView;
    const obj=scene.getObjectByName(id);
    if(!obj) throw Error('Missing rendered part '+id);
    const pos=obj.localToWorld(obj.position.clone().fromArray(local));
    const rect=canvas.getBoundingClientRect();
    const viewport=point=>{
      const screen=point.clone().project(camera);
      return {x:rect.left+(screen.x+1)*rect.width/2,y:rect.top+(1-screen.y)*rect.height/2};
    };
    let clickPoint;
    if(pick) {
      // Aim inside a triangle, including on a narrow gatepost.
      const candidates=[],targets=[];
      scene.traverse(mesh=>{if(mesh.isMesh && mesh.userData.part) targets.push(mesh);});
      obj.traverse(mesh=>{
        if(!mesh.isMesh || mesh.userData.part!==id) return;
        const g=mesh.geometry, vertices=g.attributes.position;
        const count=g.index?.count??vertices.count;
        for(let i=0;i<count;i+=3) {
          const center=pos.clone().set(0,0,0);
          for(let j=i;j<i+3;j++) center.add(pos.clone().fromBufferAttribute(vertices,g.index?g.index.getX(j):j));
          mesh.localToWorld(center.multiplyScalar(1/3));
          const score=center.distanceToSquared(pos);
          candidates.push({center,score});
        }
      });
      // Use the first hittable surface, just as the canvas picker does.
      candidates.sort((a,b)=>a.score-b.score);
      let hit;
      for(const {center} of candidates) {
        const projected=viewport(center);
        const x=Math.round(projected.x),y=Math.round(projected.y);
        if(document.elementFromPoint(x,y)!==canvas) continue;
        const direction=center.clone().set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height,.5)
          .unproject(camera).sub(camera.position).normalize();
        const ray={origin:camera.position,direction};
        const hits=[];
        for(const mesh of targets) mesh.raycast({ray,near:0,far:Infinity},hits);
        const first=hits.sort((a,b)=>a.distance-b.distance)[0];
        if(first?.object.userData.part===id) {hit=first.point;clickPoint={x,y};break;}
      }
      if(!hit) throw Error('No exposed pick surface for '+id);
      pos.copy(hit);
    }
    return {p:pos.toArray(),origin:obj.getWorldPosition(pos.clone()).toArray(),
      ...(clickPoint??viewport(worldPoint?pos.clone().fromArray(worldPoint):pos))};
  },id,local,worldPoint,pick);
}
async function mouse(type,{x,y},buttons=0,modifiers=0) {
  await send('Input.dispatchMouseEvent',{type,x,y,buttons,modifiers,
    button:type==='mouseMoved' && !buttons?'none':'left',clickCount:type==='mouseMoved'?0:1});
}
async function click(selector,label) {
  const pt=await read((selector,label)=>{
    const el=[...document.querySelectorAll(selector)].find(e=>!label || e.textContent.trim()===label);
    if(!el || el.disabled) throw Error('Missing control '+(label||selector));
    el.scrollIntoView({block:'center',behavior:'instant'});
    const r=el.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  },selector,label);
  await mouse('mousePressed',pt,1);await mouse('mouseReleased',pt);
}
let pointer,grip,lastDrag;
async function grab(id) {
  await read(()=>window.qaView.canvas.scrollIntoView({block:'center',behavior:'instant'}));
  lastDrag={requestedItem:id};
  pointer=await geometry(id,[0,.1,0],null,true);
  grip=pointer;
  lastDrag.click={x:pointer.x,y:pointer.y};
  await mouse('mouseMoved',pointer);
  await mouse('mousePressed',pointer,1);
  assert(await read(()=>!!document.querySelector('.lab-3d-badge.is-grab')));
}
async function moveTo(end) {
  const start=pointer;
  for(let step=1;step<=4;step++) {
    const fraction=step/4;
    pointer={x:start.x+(end.x-start.x)*fraction,y:start.y+(end.y-start.y)*fraction};
    await mouse('mouseMoved',pointer,1);
  }
}
async function release() {
  await mouse('mouseReleased',pointer);
  await frames(50);
}
function close(actual,expected,tolerance,label) {
  assert(Math.abs(actual-expected)<=tolerance,label+' expected '+expected+' ± '+tolerance+', got '+actual);
}
const parts={
  sieve:['Coarse','Fine','Sample'],
  'magnet-sort':['Magnet',...Array.from({length:4},(_,i)=>'Iron'+i),...Array.from({length:4},(_,i)=>'Plastic'+i)],
  layers:['Valve','Cup0','Cup1'],
  'salt-sand':['Bottle','Sample','Paper','Dish'],
  'clean-water':['Gravel','Sand','Cloth','Mud','Beaker'],
};
const button=label=>click('.story-controls-row button',label);
const logs=()=>read(()=>Object.fromEntries([...document.querySelectorAll('.air-scale-log > div')]
  .map(row=>[row.firstElementChild.textContent,row.lastElementChild.textContent])));
const locked=()=>read(()=>document.querySelector('.response-card button[type=submit]').disabled);
const live=()=>read(()=>document.querySelector('.lab-3d-live-reading')?.textContent??null);
async function positions(q) {
  return read(ids=>Object.fromEntries(ids.map(id=>[id,window.qaView.scene.getObjectByName(id).position.toArray()])),parts[q]);
}
async function ready(q) {
  await until(q+' visible',()=>read(q=>location.hash.endsWith('/'+q) && window.qaView?.canvas.isConnected &&
    !document.querySelector('.air-scale-overlay') && !!document.querySelector('.lab-3d-overlay-btns'),q),45000);
  await frames(60);
}
async function entries(q) {
  const rows=await logs();
  return lessons[q][2].map(label=>rows[['sieve','clean-water'].includes(q)?label+' · 비교 기록':label]);
}
async function initialReadings(q) {
  const expected=lessons[q][2].map(()=>'관찰 전');
  await until(q+' baseline',async()=>(await entries(q)).every((v,i)=>v===expected[i]));
  assert(await locked(),'Fresh experiment unlocked');
  return await logs();
}
async function observed(q,i) {
  return until(lessons[q][2][i],async()=>{
    const value=(await entries(q))[i];
    return value && value!=='관찰 전' && value;
  },120000);
}
// Each pointer gesture uses the horizontal plane through its original pick.
async function aim(id,x,z) {
  const point=[x+grip.p[0]-grip.origin[0],grip.p[1],z+grip.p[2]-grip.origin[2]];
  await moveTo(await geometry(id,[0,0,0],point));
}
async function carry(id,x,z) {
  await aim(id,x,z);
  await until(id+' at destination',async()=>{
    const p=(await geometry(id)).origin;
    return Math.hypot(p[0]-x,p[2]-z)<.025;
  });
}
async function tilt(key,n) {
  for(let i=0;i<n;i++) {
    const code='Key'+key;
    await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});
  }
}
const homes={Coarse:[.94,-.2],Fine:[-.94,-.2],Gravel:[-1.05,.45],Sand:[-.45,.45],Cloth:[.15,.45]};
const refillLabels={sieve:'시료 다시 담기','magnet-sort':'조각 다시 담기',layers:'분별 깔때기 다시 채우기',
  'salt-sand':'처음 혼합물로 다시 채우기','clean-water':'흙탕물 다시 채우기'};
async function waitReading(pattern) {
  return until(String(pattern),async()=>{
    const reading=await live();
    return pattern.test(reading) && reading;
  },90000);
}
async function place(id,x,z) {
  await grab(id);await frames(28);await carry(id,x,z);
  if((id==='Coarse' || id==='Fine') && x===0) await raiseBy(-.18);
  await frames(20);await release();
}
async function raiseBy(dy) {
  pointer={x:pointer.x,y:pointer.y-dy/.006};
  await mouse('mouseMoved',pointer,1,1);await frames(28);
}
async function pour(id,x,z) {
  await grab(id);
  // Manual tilt keeps the sample upright while crossing adjacent receivers.
  await tilt('Q',1);await tilt('E',1);
  const home=grip.origin;
  await raiseBy(.08);await carry(id,x,z);await frames(20);
  await tilt('E',6);
  const empty=id==='Bottle'?/병 0 \/ 0 \/ 0 \/ 0/:id==='Mud'?/^통 0 ·/:
    await read(()=>location.hash.endsWith('/sieve'))?/통  0 \/ 0 \/ 0/:/컵 0 \/ 0 \/ 0 \/ 0/;
  await waitReading(empty);await frames(25);
  await tilt('Q',6);await frames(40);
  await carry(id,home[0],home[2]);await raiseBy(-.84);await release();
}
async function valve(opening,untilReading) {
  await grab('Valve');await tilt('E',opening);
  await waitReading(untilReading);
  await tilt('Q',opening);await release();
  await waitReading(/^꼭지 0%/);
}
async function negative(q) {
  if(q==='sieve') {
    await pour('Sample',-.29,-.2);
    await waitReading(/받침  \d+ \/ \d+ \/ [1-4]/);
  } else if(q==='magnet-sort') {
    await place('Magnet',.48,.38);
    await place('Iron0',.99,-.2);
    await waitReading(/수거함 철 1개.*현재 인정 0\/4/);
  } else if(q==='layers') {
    await place('Cup0',-.60,.30);
    await valve(3,/쟁반  물 [1-9]\d*(?:\.\d+)? · 기름 0 mL/);
  } else if(q==='salt-sand') {
    await place('Paper',.50,.20);await pour('Sample',.23,.20);
    await waitReading(/종이 0 \/ 0 \/ 8 \/ 12/);
  } else {
    await place('Beaker',-.78,.10);await place('Cloth',0,-.2);
    await pour('Mud',-.28,-.2);
    await waitReading(/쟁반 100 · 받은 물 0 mL/);
  }
  assert((await entries(q)).every(v=>v==='관찰 전'));
  assert(await locked(),'Counterexample unlocked submission');
  return {reading:await live(),log:await logs(),submissionLocked:true};
}
async function refill(q,initial) {
  const comparison=q==='clean-water' || q==='sieve';
  const before=await positions(q),records=await entries(q);
  await button(refillLabels[q]);await frames(40);
  const after=await positions(q);
  if(q==='magnet-sort') {
    // Removing the pieces beneath a resting magnet can lower it to the bin floor.
    close(Math.hypot(after.Magnet[0]-before.Magnet[0],after.Magnet[2]-before.Magnet[2]),0,.05,'Magnet horizontal position');
    checkPositions(Object.fromEntries(Object.entries(initial.positions).filter(([id])=>id!=='Magnet')),after,.05);
  } else checkPositions(before,after,.05);
  const reading=await live();
  if(q==='clean-water') assert.match(reading,/통 100 · 여과 중 0 · 쟁반 0 · 받은 물 0 mL\n끼운 층 1개/);
  else if(q==='salt-sand' && records.every(v=>v!=='관찰 전')) {
    // The empty dish remains on the hot plate and immediately warms again.
    assert.equal(reading.split(' · ').shift(),initial.reading.split(' · ').shift());
  } else assert.equal(reading,initial.reading,'Fresh sample');
  const expected=comparison?records:records.map(()=>'관찰 전');
  assert.deepEqual(await entries(q),expected);
  assert.equal(await locked(),expected.includes('관찰 전'));
  return {reading,records:expected};
}
async function compareRefill(q) {
  const before=await positions(q),records=await entries(q);
  assert(records.some(v=>v!=='관찰 전'));
  await button(refillLabels[q]);await frames(30);
  assert.deepEqual(await entries(q),records);
  checkPositions(before,await positions(q),.05);
  await waitReading(q==='sieve'?/통  4 \/ 4 \/ 4/:/통 100 · 여과 중 0 · 쟁반 0 · 받은 물 0 mL/);
}
async function sieveRun() {
  for(const [i,id] of ['Coarse','Fine'].entries()) {
    await place(id,0,-.2);
    // Match the release height (1.12) and off-centre stream of the physics trials.
    await pour('Sample',i?-.24:-.23,-.18);
    const gridLabel=i?'고운 체':'굵은 체';
    for(let attempt=0;attempt<3;attempt++) {
      const row=(await live()).split('\n').find(line=>line.startsWith(gridLabel+'  '));
      assert(row,'Missing sieve inventory: '+gridLabel);
      const [small,large]=row.slice(gridLabel.length).trim().split(' / ').map(Number);
      if(small===0 && (i===1 || large===0)) break;
      await grab(id);await frames(20);
      for(let j=0;j<6;j++) {
        await aim(id,.028*Math.cos(j),-.2+.035*Math.sin(j));await frames(15);
      }
      await aim(id,0,-.2);await release();
    }
    const expected=i?'받침 모래 4/8 · 체에 남은 모래 4개, 자갈 4/4':'받침 모래 8/8 · 체에 남은 모래 0개, 자갈 4/4';
    assert.equal(await observed('sieve',i),expected);
    if(!i) {
      assert(await locked());
      await compareRefill('sieve');await place(id,...homes[id]);
    }
  }
}
async function magnetRun() {
  for(let i=0;i<4;i++) {
    if((await entries('magnet-sort'))[i]!=='관찰 전') continue;
    const id='Iron'+i;
    const [x,,z]=(await geometry(id)).origin;
    await grab('Magnet');await frames(24);
    // Lift before leaving the bin to clear the rim and previously sorted pieces.
    await raiseBy(.24);
    await carry('Magnet',x+.11,z);
    const height=(await geometry('Magnet')).origin[1];
    await raiseBy(.235-height);await frames(45);
    assert((await geometry(id)).origin[1]>.145,'Iron did not lift at pole');
    await raiseBy(.26);
    for(let j=1;j<=8;j++) {
      await carry('Magnet',x+.11+(1.06-x-.11)*j/8,z+(-.2-z)*j/8);
      await frames(12);
    }
    await release();
    await observed('magnet-sort',i);
  }
  await waitReading(/철 4개 · 플라스틱 0개.*현재 인정 4\/4/);
}
async function filterRun() {
  const times=[];
  for(const [i,id] of ['Gravel','Sand','Cloth'].entries()) {
    await place(id,0,-.2);await pour('Mud',-.28,-.2);
    const record=await observed('clean-water',i);
    const match=record.match(/^100 mL · ([\d.]+)초 · 원수 100 → 상대 탁도 (\d+) · 녹은 물질 2 g$/);
    assert(match,record);assert.equal(Number(match[2]),[65,33,12][i]);times.push(Number(match[1]));
    if(i<2) {
      assert(await locked());await compareRefill('clean-water');await place(id,...homes[id]);
    }
  }
  assert(times[0]<times[1] && times[1]<times[2],'Increasing bed resistance');
  await compareRefill('clean-water');
  await place('Sand',0,-.2);await place('Gravel',0,-.2);
  await pour('Mud',-.28,-.2);
  await waitReading(/자갈 → 모래 → 천 100 mL[^]*상대 탁도 6 · 녹은 물질 2 g/);
}
async function normal(q) {
  if(q==='sieve') await sieveRun();
  else if(q==='magnet-sort') await magnetRun();
  else if(q==='layers') {
    await place('Cup0',0,-.2);
    await valve(3,/파랑  물 5\d(?:\.[\d]+)? · 기름 0 mL/);
    await observed(q,0);assert(await locked());
    await place('Cup0',-.75,.23);
    await valve(3,/깔때기  물 0 · 기름/);
    await place('Cup1',0,-.2);
    await valve(7,/깔때기  물 0 · 기름 0 mL/);
    assert.match(await observed(q,1),/^물 0 · 기름/);
  } else if(q==='salt-sand') {
    await pour('Bottle',-1.10,-.2);await observed(q,0);
    await pour('Sample',-.27,-.2);
    assert.equal(await observed(q,1),'남은 모래 12 g · 통과한 소금 8 g');
    assert(await locked());
    await place('Dish',.95,-.2);
    assert.equal(await observed(q,2),'증발한 물 50 g · 소금 결정 8 g');
  } else await filterRun();
  return {reading:await live(),log:await logs()};
}
function checkPositions(before,after,tolerance) {
  for(const [id,p] of Object.entries(before))
    close(Math.hypot(...p.map((v,i)=>v-after[id][i])),0,tolerance,id+' displacement');
}
async function reset(q,initial,local=false) {
  await read(()=>{window.qaBeforeReset=window.qaView.canvas;});
  if(local) {
    await click('.lab-3d-overlay-btns button','처음 자리로');await frames(60);
    assert(await read(()=>window.qaBeforeReset===window.qaView.canvas));
  } else {
    await click('button[aria-label="실험 초기화"]');
    await until('new experiment canvas',()=>read(()=>!window.qaBeforeReset.isConnected));
    await ready(q);
  }
  const log=await initialReadings(q),after=await positions(q);
  checkPositions(initial.positions,after,.05);
  assert.deepEqual(log,initial.log,'Reset did not restore initial sample and records');
  const reading=await live();
  assert.equal(reading,initial.reading,'Initial sample not restored');
  return {reading,log,positions:after,submissionLocked:true};
}
async function checkCameraReset(q) {
  const position=()=>read(()=>window.qaView.camera.position.toArray());
  const before=await position(),apparatus=await positions(q),records=await entries(q),reading=await live();
  await button('눈높이에서 보기');await frames(30);
  const eye=await position();
  assert(Math.hypot(...eye.map((v,i)=>v-before[i]))>.1,'Eye-level view did not move');
  await click('.lab-3d-overlay-btns button','시점 초기화');await frames(30);
  const restored=await position();
  close(Math.hypot(...before.map((v,i)=>v-restored[i])),0,.04,'Camera reset');
  checkPositions(apparatus,await positions(q),.05);
  assert.deepEqual(await entries(q),records);assert(!await locked());
  assert.equal(await live(),reading,'Camera reset changed the sample');
  return {restored,records,reading};
}
async function answer(q) {
  const note='혼합물 분리 QA '+q;
  await click('.answer-options label:nth-child(2)');
  await click('.reason-field textarea');
  await send('Input.insertText',{text:note});
  if (!await read(()=>document.querySelector('.tool-drawer').open)) await click('.tool-drawer summary');
  await click('.tool-picker button','관찰 수첩');
  await click('.tool-drawer button','이 관찰 수첩에 담기');
  return note;
}
async function checkSaved(note) {
  const actual=await read(()=>({
    choice:[...document.querySelectorAll('[name=quiz-choice]')].findIndex(el=>el.checked),
    reason:document.querySelector('.reason-field textarea').value,
    tool:[...document.querySelectorAll('.tool-picker button')].find(b=>b.textContent.trim()==='관찰 수첩')?.getAttribute('aria-pressed'),
  }));
  assert.deepEqual(actual,{choice:1,reason:note,tool:'true'});
  return actual;
}
async function navigate(hash) {
  await send('Page.navigate',{url:base+'/#'+hash});
}
async function checkNotebook(note) {
  await click('a[href="#collection"]');
  return until('notebook entry '+note,()=>read(note=>[...document.querySelectorAll('.notebook-list li span')].map(e=>e.textContent).find(t=>t.endsWith(' · '+note)),note));
}
async function setupNotebook() {
  // A fresh browser has no earned tools. Seed only an unrelated, completed
  // prerequisite in the disposable profile. The learner creates the note via UI.
  const owner=units.find(u=>u.id!==unit && u.quests.some(q=>q.reward==='notebook'));
  const key=questKey(owner,owner.quests.find(q=>q.reward==='notebook'));
  await navigate('home');
  await until('student profile',()=>read(()=>!!document.querySelector('#main-content h1')));
  await read(key=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('scienceall',1);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('progress','readwrite'),store=tx.objectStore('progress'),get=store.get('student');
      get.onsuccess=()=>{
        const profile=get.result??{};
        store.put({...profile,records:{...profile.records,[key]:{stage:'confirmed'}}},'student');
      };
      tx.oncomplete=()=>{db.close();resolve(true);};tx.onabort=()=>reject(tx.error);
    };
  }),key);
  await send('Page.reload',{ignoreCache:true});
  await until('loaded profile',()=>read(()=>document.readyState==='complete' && !!document.querySelector('#main-content h1')));
}
const reports=[];
try {
  await connect();await setupNotebook();
  for(const q of quests) {
    const report={activity:q,status:'FAIL',observations:{}};
    pointer=lastDrag=null;
    const start=reports.length?errors.length:0;
    try {
      await navigate('quest/'+unit+'/'+q);await ready(q);
      const initial={positions:await positions(q),log:await initialReadings(q),reading:await live()};
      const note=await answer(q);
      await checkSaved(note);
      report.observations.counterexample=await negative(q);
      report.observations.refill=await refill(q,initial);await checkSaved(note);
      report.observations.apparatusReset=await reset(q,initial,true);await checkSaved(note);
      report.observations.normal=await normal(q);
      assert(!await locked(),'Normal flow did not unlock submission');
      await checkSaved(note);
      report.observations.camera=await checkCameraReset(q);await checkSaved(note);
      report.observations.reset=await reset(q,initial);
      report.observations.preserved=await checkSaved(note);
      report.observations.notebook=await checkNotebook(note);
      await navigate('quest/'+unit+'/'+q);await ready(q);
      await checkSaved(note);
      assert(await locked(),'Retry started unlocked');
      report.observations.retry=await normal(q);
      assert(!await locked(),'Retry did not unlock submission');
      await checkSaved(note);
      if(q!=='sieve' && q!=='clean-water') {
        report.observations.completedSampleRefill=await refill(q,initial);
        await checkSaved(note);
      }
      report.observations.retryNotebook=await checkNotebook(note);
      await until('activity requests finished',()=>requests.size===0);
      report.status='PASS';
    } catch(e) {
      report.failure=e.message;
      report.lastDrag=lastDrag;
      report.observations.lastReading=await live().catch(()=>null);
      report.observations.lastLog=await logs().catch(()=>null);
      report.observations.lastPositions=await positions(q).catch(()=>null);
      if(pointer) await mouse('mouseReleased',pointer).catch(()=>{});
    } finally {
      report.errors=errors.slice(start);
      if(report.errors.length && report.status==='PASS') {
        report.status='FAIL';
        report.observations.lastReading=await live().catch(()=>null);
      }
      reports.push(report);
    }
  }
} catch(e) {
  for(const q of quests.slice(reports.length)) reports.push({activity:q,status:'FAIL',failure:e.message,observations:{lastReading:null},errors:[...errors]});
} finally {
  if(socket?.readyState===1) await send('Browser.close').catch(()=>{});
  socket?.close();
  for(const child of children.reverse()) {
    if(child.exitCode===null && !child.signalCode && child.pid) {
      const exited=once(child,'exit',{signal:AbortSignal.timeout(4000)}).catch(()=>{});
      child.kill();await exited;
    }
  }
  if(profile) await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(e=>{
    process.exitCode=1;console.error(e.message);
  });
}
for(const report of reports) {
  console.log(JSON.stringify(report));
  console.log(report.activity+' '+report.status+' · '+(report.failure??(report.errors[0] || '정상·반례·복구 검사, 오류 0건')));
}
const passed=reports.filter(r=>r.status==='PASS').length;
console.log(unit+' · '+passed+'/'+quests.length+' PASS · 콘솔/네트워크 오류 '+errors.length+'건');
if(passed!==quests.length || errors.length) process.exitCode=1;
