// Node 22.12+. Build the current checkout before running the production server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { units, questKey } from '../app/catalog.js';

const {values:args}=parseArgs({options:{
  port:{type:'string',default:'3101'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const quests=['metal-sort','pole-inspection','compass-bench','magnetic-latch'];
const unit='g4-1-magnets';
const errors=[], children=[];
let socket,profile,seq=0;
const pending=new Map();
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-magnets-'));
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
  const requests=new Map();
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
      if(!renderer.domElement.matches('.air-scale-surface canvas')) return;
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
      // Aim inside a triangle, including on the wire of a hollow paper clip.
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
async function key(code) {
  for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,code,key:code.slice(-1).toLowerCase()});
}
let pointer,gripOffset,heldHeight,lastDrag;
async function grab(id,offset=[0,0,0]) {
  await read(()=>document.querySelector('.air-scale-surface canvas').scrollIntoView({block:'center',behavior:'instant'}));
  lastDrag={requestedItem:id,click:null,pickedItem:null};
  pointer=await geometry(id,offset,null,true);
  lastDrag.click={x:pointer.x,y:pointer.y};
  gripOffset=pointer.p.map((v,i)=>v-pointer.origin[i]);
  heldHeight=id==='Handle' ? pointer.origin[1] :
    await read(()=>Number(document.querySelector('input[aria-label="도구를 들 높이"]').value)/100);
  await mouse('mouseMoved',pointer);await mouse('mousePressed',pointer,1);
  lastDrag.pickedItem=await read(()=>window.qaView.canvas.dataset.pickedItem??null);
  assert.equal(lastDrag.pickedItem,id,'Wrong item at '+JSON.stringify(lastDrag.click));
  assert(await read(()=>!!document.querySelector('.lab-3d-badge.is-grab')),'Missed '+id);
}
async function move(id,x,z,wait=42) {
  const end=await geometry(id,[0,0,0],[x+gripOffset[0],heldHeight+gripOffset[1],z+gripOffset[2]]);
  const start=pointer;
  for(let i=1;i<=4;i++) {
    pointer={x:start.x+(end.x-start.x)*i/4,y:start.y+(end.y-start.y)*i/4};
    await mouse('mouseMoved',pointer,1);
  }
  await frames(wait);
  lastDrag.move={screen:pointer,goal:[x,heldHeight,z],position:(await geometry(id)).p};
  Object.assign(lastDrag.move,await read(()=>({pickedItem:window.qaView.canvas.dataset.pickedItem??null,
    target:window.qaView.scene.userData.dragTarget?.toArray()??null})));
  assert.equal(lastDrag.move.pickedItem,id,'Lost grip during drag');
}
async function lift(steps) {
  for(let i=0;i<Math.abs(steps);i++) await key(steps>0?'KeyQ':'KeyE');
  heldHeight=Math.max(.098,Math.min(.95,heldHeight+steps*.06));
  await frames(35);
}
async function release() {await mouse('mouseReleased',pointer);await frames(30);}
async function drag(id,x,z,{up=0,down=0,offset,wait=65}={}) {
  await grab(id,offset);if(up) await lift(up);
  await move(id,x,z,wait);if(down) await lift(-down);
  await release();
}
const logs=()=>read(()=>Object.fromEntries([...document.querySelectorAll('.air-scale-log > div')].map(r=>[r.firstElementChild.textContent,r.lastElementChild.textContent])));
const locked=()=>read(()=>document.querySelector('.response-card button[type=submit]').disabled);
async function observed(label) {await until(label,async()=>{const v=(await logs())[label];return v && v!=='관찰 전';});}
async function ready(q) {
  await until(q+' visible',()=>read(q=>!!window.qaView?.canvas.isConnected &&
    location.hash.endsWith('/'+q) && !document.querySelector('.air-scale-overlay') &&
    !!document.querySelector('.lab-3d-overlay-btns'),q),45000);
  await frames(25);
}
const labels={Clip:'철 클립 수집',Screw:'철 나사 수집',Can:'알루미늄 캔 시험',Button:'플라스틱 단추 시험',Wood:'나무 조각 시험'};
const mainParts={
  'metal-sort':['Magnet','Clip','Screw','Can','Button','Wood'],
  'pole-inspection':['Magnet','Mark0','Mark1',...Array.from({length:8},(_,i)=>'Clip'+i)],
  'compass-bench':['BarA','BarB','Compass','Needle'],
  'magnetic-latch':['Door','Handle','Magnet','Plate','Wood','Rubber'],
};
async function positions(q) {
  const points=await Promise.all(mainParts[q].map(async id=>[id,(await geometry(id)).p]));
  if(q==='compass-bench') {
    for(const id of ['BarA','BarB','Compass','Needle']) {
      const end=id.startsWith('Bar')?[.20,0,0]:[0,0,-.16];
      points.push([id+' direction',(await geometry(id,end)).p]);
    }
  }
  return Object.fromEntries(points);
}
async function negative(q) {
  if(q==='metal-sort') {
    await drag('Wood',1,.31,{up:7,down:7});
    assert.equal((await logs())[labels.Wood],'관찰 전');
    assert.equal((await logs())[labels.Clip],'관찰 전');
    assert(Object.values(await logs()).every(v=>v==='관찰 전'));
    const [x,y,z]=(await geometry('Wood')).p;
    assert(Math.abs(x-1)<.25 && Math.abs(z-.31)<.17 && y<.20,'Wood missed basket: '+[x,y,z]);
  } else if(q==='pole-inspection') {
    const {p}=await geometry('Magnet');
    await drag('Mark0',p[0],p[2],{up:4,down:4});
    const sticker=(await geometry('Mark0')).p,bar=(await geometry('Magnet')).p;
    assert(Math.hypot(sticker[0]-bar[0],sticker[2]-bar[2])<.12 &&
      sticker[1]>bar[1]+.025 && sticker[1]<bar[1]+.08,'Sticker missed middle: '+sticker+' vs '+bar);
    assert(Object.values(await logs()).every(v=>v==='관찰 전'));
  } else if(q==='compass-bench') {
    const housingAngle=async()=>{
      const c=(await geometry('Compass')).p,n=(await geometry('Compass',[0,0,-.17])).p;
      return Math.atan2(c[0]-n[0],c[2]-n[2]);
    };
    const before=await housingAngle();
    await grab('Compass',[.12,0,0]);
    pointer={x:pointer.x+55,y:pointer.y};
    await mouse('mouseMoved',pointer,1,8);
    await frames(65);await release();
    const after=await housingAngle();
    const angleChange=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
    assert(angleChange(after,before)>.21,'Shift-drag did not turn compass');
    await click('.story-controls-row button','선택한 자석 또는 나침반 돌리기');
    await frames(75);
    assert(angleChange(await housingAngle(),after)>.35,'Button did not turn selected compass');
    assert(Object.values(await logs()).every(v=>v==='관찰 전'));
  } else {
    await placeOnShelf('Wood');
    await click('.story-controls-row button','바람 시험');await frames(100);
    assert((await geometry('Handle')).p[2]>.02,'Door did not open under wind');
    assert(Object.values(await logs()).every(v=>v==='관찰 전'));
  }
  assert(await locked(),'Counterexample unlocked submission');
}
async function sort() {
  for(const id of ['Can','Button','Wood']) {
    await grab('Magnet');await lift(7);
    for(const steps of [4,3]) {
      const center=(await geometry('Magnet')).p,pole=(await geometry('Magnet',[.20,0,0])).p;
      const sample=(await geometry(id)).p;
      await move('Magnet',sample[0]+center[0]-pole[0],sample[2]+center[2]-pole[2],180);
      await lift(-steps);
    }
    await observed(labels[id]);
    const height=(await geometry(id)).p[1];
    await lift(7);
    assert((await geometry(id)).p[1]<height+.08,id+' rose with magnet');
    await move('Magnet',-.69,.46,180);await lift(-7);await release();
  }
  for(const id of ['Clip','Screw']) {
    // Lift the magnet across the paper, approach an iron sample, then carry it.
    const sample=(await geometry(id)).p;
    await grab('Magnet');await lift(7);
    const bar=(await geometry('Magnet')).p;
    const pole=(await geometry('Magnet',[.20,0,0])).p;
    await move('Magnet',sample[0]-(pole[0]-bar[0]),sample[2]-(pole[2]-bar[2]),200);
    await lift(-8);await frames(40);await lift(8);
    const carried=(await geometry(id)).p;
    assert(carried[1]>sample[1]+.16,'Magnet did not lift '+id);
    const center=(await geometry('Magnet')).p;
    await move('Magnet',1-(carried[0]-center[0]),.31-(carried[2]-center[2]),210);
    await lift(-8);
    // Draw the bar over the rim to leave the iron accessible for a hand drop.
    await move('Magnet',.42,.31,95);await release();
    // If the pole still carries the sample, peel it off and drop it on the floor.
    if((await logs())[labels[id]]==='관찰 전') {
      await drag(id,1,.31,{up:5,down:6});
    }
    await observed(labels[id]);
  }
}
async function poles() {
  for(const [i,sign] of [-1,1].entries()) {
    const clip='Clip'+(sign<0?0:3);
    let tip=(await geometry('Magnet',[sign*.27,0,0])).p;
    await drag(clip,tip[0],tip[2],{up:3});
    tip=(await geometry('Magnet',[sign*.17,0,0])).p;
    await drag('Mark'+i,tip[0],tip[2],{up:3,down:3});
    await observed(sign<0?'왼쪽 극 표시':'오른쪽 극 표시');
  }
}
async function compass() {
  const bearing=async()=>{
    const center=(await geometry('Needle')).p, north=(await geometry('Needle',[0,0,-.08])).p;
    return Math.atan2(north[0]-center[0],center[2]-north[2]);
  };
  const before=await bearing();
  await drag('BarA',-.52,-.25);
  await observed('자침의 방향 변화');
  const turn=(await bearing())-before;
  assert(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))>.12,'Drawn needle did not turn');
  // Test repulsion before attraction can draw the loose bars into contact.
  for(const [sign,label] of [[-1,'같은 극의 밀어냄'],[1,'다른 극의 끌어당김']]) {
    await drag('BarA',-.94,.40,{up:5});
    await click('.story-controls-row button','선택한 자석 또는 나침반 돌리기');
    await frames(100);
    await grab('BarA');await lift(5);
    const center=(await geometry('BarB')).p,north=(await geometry('BarB',[.20,0,0])).p;
    const axis=Math.atan2(center[2]-north[2],north[0]-center[0]);
    const desired=axis+(sign<0?Math.PI:0);
    const heading=async()=>{
      const p=(await geometry('BarA')).p,n=(await geometry('BarA',[.20,0,0])).p;
      return Math.atan2(p[2]-n[2],n[0]-p[0]);
    };
    const error=async()=>{const d=desired-await heading();return Math.atan2(Math.sin(d),Math.cos(d));};
    for(let i=0;i<3;i++) {
      const d=await error();
      if(Math.abs(d)<.10) break;
      pointer={x:pointer.x+d/.012,y:pointer.y};
      await mouse('mouseMoved',pointer,1,8);await frames(90);
    }
    assert(Math.abs(await error())<.20,'BarA did not face BarB for '+label);
    await lift(-5);
    const b=(await geometry('BarB')).p;
    // Choose the accessible side if the free bar slid against a rail.
    const sides=[-1,1].map(k=>[b[0]+k*.60*Math.cos(axis),b[2]-k*.60*Math.sin(axis)]);
    const goal=sides.find(([x,z])=>Math.abs(x)<1.25 && Math.abs(z)<.65);
    assert(goal,'No clear approach to BarB at '+b);
    await move('BarA',goal[0],goal[1],70);
    await observed(label);await release();
  }
}
async function placeOnShelf(id) {
  await grab(id);await lift(9);
  const shelf=(await geometry('Door',[.70,.455,.108])).p;
  await move(id,shelf[0],shelf[2],75);await lift(-2);await release();
  const material=(await geometry(id)).p,rest=(await geometry('Door',[.70,.495,.108])).p;
  assert(Math.hypot(material[0]-rest[0],material[2]-rest[2])<.08 &&
    Math.abs(material[1]-rest[1])<.025,id+' missed shelf: '+material+' vs '+rest);
}
async function latch() {
  await placeOnShelf('Magnet');
  await click('.story-controls-row button','바람 시험');await frames(90);
  await observed('바람에 닫힘');
  await grab('Handle');const {p}=await geometry('Handle');
  await move('Handle',p[0],p[2]+.56,70);
  assert((await geometry('Handle')).p[2]>p[2]+.12,'Handle did not swing open');
  await release();await observed('손으로 열림');
}
const normal={'metal-sort':sort,'pole-inspection':poles,'compass-bench':compass,'magnetic-latch':latch};
async function reset(q,initial) {
  await click('button[aria-label="실험 초기화"]');
  await ready(q);
  const after=await positions(q);
  let maxPositionError=0;
  for(const id of Object.keys(initial)) {
    const error=Math.hypot(...initial[id].map((v,i)=>v-after[id][i]));
    maxPositionError=Math.max(maxPositionError,error);
    assert(error<(id.startsWith('Clip') && q==='pole-inspection' ? .18 : .085),'Reset position '+id+' error '+error);
  }
  assert(Object.values(await logs()).every(v=>v==='관찰 전'),'Observation survived reset');
  assert(await locked(),'Reset left answer submission enabled');
  const height=await read(()=>Number(document.querySelector('input[aria-label="도구를 들 높이"]').value));
  assert.equal(height,q==='compass-bench'?12:18);
  return {points:Object.keys(after).length,maxPositionError:Number(maxPositionError.toFixed(4)),height,submissionLocked:true};
}
async function answer(q) {
  const note='자석 QA '+q;
  await click('.answer-options label:nth-child(2)');
  await click('.reason-field textarea');
  await send('Input.insertText',{text:note});
  await click('.tool-drawer summary');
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
      const initial=await positions(q);
      const note=await answer(q);
      // Change the slider itself as well as using Q/E during drags.
      await click('input[aria-label="도구를 들 높이"]');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36});
      assert.equal(await read(()=>document.querySelector('.story-controls-row input').value),'10');
      // Adverse placements below assume the lesson's normal grabbing height.
      await click('.lab-3d-overlay-btns button','처음 자리로');
      await frames(30);await checkSaved(note);
      assert.equal(await read(()=>Number(document.querySelector('.story-controls-row input').value)),q==='compass-bench'?12:18);
      await negative(q);
      report.observations.counterexample=await logs();
      await reset(q,initial);await checkSaved(note);
      await normal[q]();
      assert(!await locked(),'Normal flow did not unlock submission');
      report.observations.normal=await logs();
      report.observations.reset=await reset(q,initial);
      report.observations.preserved=await checkSaved(note);
      report.observations.notebook=await checkNotebook(note);
      await navigate('quest/'+unit+'/'+q);await ready(q);
      await checkSaved(note);await normal[q]();
      assert(!await locked(),'Retry did not unlock submission');
      report.observations.retry=await logs();
      report.status='PASS';
    } catch(e) {
      report.failure=e.message;
      report.lastDrag=lastDrag;
      report.observations.lastLog=await logs().catch(()=>null);
      report.observations.lastPositions=await positions(q).catch(()=>null);
      if(pointer) await mouse('mouseReleased',pointer).catch(()=>{});
    } finally {
      report.errors=errors.slice(start);
      if(report.errors.length) report.status='FAIL';
      reports.push(report);
    }
  }
} catch(e) {
  for(const q of quests.slice(reports.length)) reports.push({activity:q,status:'FAIL',failure:e.message,errors:[...errors]});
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
  console.log(report.activity+' '+report.status+' · '+(report.failure??('정상·반례·복구 검사, 오류 '+report.errors.length+'건')));
}
if(reports.length!==4 || reports.some(r=>r.status!=='PASS')) process.exitCode=1;
