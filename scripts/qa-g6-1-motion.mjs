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
  port:{type:'string',default:'3102'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const quests=['position-time','speed-gates','compare','braking'];
const unit='g6-1-motion';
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-motion-'));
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
  lastDrag.pickedItem=await read(()=>window.qaView.canvas.dataset.pickedItem);
  assert.equal(lastDrag.pickedItem,id,'Wrong pick at '+JSON.stringify(lastDrag.click));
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
async function move(id,x,z,settle=true) {
  // Project the picked surface at its destination height, including on the incline.
  let height=grip.origin[1];
  if(id.startsWith('Gate')) height=.23;
  if(id==='Cart' && await read(()=>location.hash.endsWith('/braking'))) {
    const h=z>-.2 ? .32 : .14;
    height=x<-.45 ? .15+h/2-(x+.85)*h/.8+.02*Math.hypot(1,h/.8)+.025 : .195;
  }
  const point=[x,height,z].map((v,i)=>v+grip.p[i]-grip.origin[i]);
  const end=await geometry(id,[0,0,0],point);
  lastDrag.move={goal:[x,z],gripHeight:point[1],screen:{x:end.x,y:end.y}};
  await moveTo(end);
  if(settle) {
    await frames(36);
    lastDrag.move.actual=(await geometry(id)).origin;
    assert.equal(await read(()=>window.qaView.canvas.dataset.pickedItem),id);
    close(lastDrag.move.actual[0],x,.045,id+' x');
    close(lastDrag.move.actual[2],z,.04,id+' z');
  }
}
async function release() {
  await mouse('mouseReleased',pointer);
  await frames(24);
}
async function place(id,x,z) {
  await grab(id);await move(id,x,z);await release();
}
async function liftBar(rise) {
  await grab('Barrier');
  const height=await read(()=>window.qaView.canvas.clientHeight);
  await moveTo({x:pointer.x,y:pointer.y-rise*height/2});
  await frames(30);
  lastDrag.move={rise,actual:(await geometry('Barrier')).origin};
  close(lastDrag.move.actual[1],grip.origin[1]+rise,.035,'Barrier lift');
}
function close(actual,expected,tolerance,label) {
  assert(Math.abs(actual-expected)<=tolerance,label+' expected '+expected+' ± '+tolerance+', got '+actual);
}
const parts={
  'position-time':['Cart'],
  'speed-gates':['Cart','Gate0','Gate1'],
  compare:['Cart','CartB','Barrier'],
  braking:['Cart','Line','Cone0','Cone1','Cone2'],
};
async function positions(q) {
  return Object.fromEntries(await Promise.all(parts[q].map(async id=>[id,(await geometry(id)).origin])));
}
const button=label=>click('.story-controls-row button',label);
const live=()=>read(()=>document.querySelector('.lab-3d-live-reading')?.textContent);

const logs=()=>read(()=>Object.fromEntries([...document.querySelectorAll('.air-scale-log > div')].map(r=>[r.firstElementChild.textContent,r.lastElementChild.textContent])));
const locked=()=>read(()=>document.querySelector('.response-card button[type=submit]').disabled);
async function observed(label) {await until(label,async()=>{const v=(await logs())[label];return v && v!=='관찰 전';});}
async function ready(q) {
  await until(q+' visible',()=>read(q=>!!window.qaView?.canvas.isConnected &&
    location.hash.endsWith('/'+q) && !document.querySelector('.air-scale-overlay') &&
    !!document.querySelector('.lab-3d-overlay-btns'),q),45000);
  await frames(25);
}
async function negative(q) {
  let collision;
  if(q==='position-time') {
    await place('Cart',-.72,-.2);
    await frames(50);
    close((await geometry('Cart')).origin[0],-.72,.05,'Parked cart');
  } else if(q==='speed-gates') {
    await place('Gate0',-.65,-.2);
    await button('수레 밀기');
    await until('cart passed first gate',async()=>(await geometry('Cart')).origin[0]>.72);
    assert((await geometry('Gate1')).origin[2]>.3,'Second gate must be off track');
  } else if(q==='compare') {
    await button('A +10 cm/s');
    await liftBar(.03);await frames(50);
    for(const id of ['Cart','CartB']) assert((await geometry(id)).origin[0]<-1.02,'Premature start');
    await release();
  } else {
    await place('Line',-.19,-.2);
    await button('높은 받침 32 cm');await button('차 놓기');
    await until('cone impact',async()=>(await live())?.includes('안전선 충돌'));
    await frames(60);
    const cones=await Promise.all(['Cone0','Cone1','Cone2'].map(async id=>{
      const base=(await geometry(id)).p,tip=(await geometry(id,[0,.13,0])).p;
      return tip[1]-base[1];
    }));
    assert(cones.some(height=>height<.10),'Cone stayed upright after collision');
    collision={reading:await live(),coneTipHeights:cones};
    assert.deepEqual(Object.values(await logs()),Array(3).fill('관찰 전'));
    assert(await locked(),'Impact unlocked submission');
    await button('마른 노면 (μ=0.25)');
    assert(await read(()=>!!document.querySelector('.story-controls-row button[aria-pressed=true]')));
  }
  assert.deepEqual(Object.values(await logs()),Array(3).fill('관찰 전'));
  assert(await locked(),'Counterexample unlocked submission');
  return {entries:await logs(),positions:await positions(q),submissionLocked:true,collision};
}
async function normal(q,retry=false) {
  if(q==='position-time') {
    await grab('Cart');
    await move('Cart',retry ? .64 : -.86,-.2);
    await move('Cart',retry ? .48 : -.70,-.2,false);
    await release();await observed('0.50초 위치와 평균 속력');
    const [start,quarter,last]=Object.values(await logs());
    const [end,average]=last.split(' · ').map(parseFloat);
    const sign=retry?-1:1;
    assert(sign*(parseFloat(quarter)-parseFloat(start))>0 && sign*(end-parseFloat(quarter))>0,'Push direction');
    close(average,Math.abs(end-parseFloat(start))/.5,.26,'Average speed (cm/s)');
  } else if(q==='speed-gates') {
    if(retry) await place('Cart',1.12,-.2);
    await place('Gate0',-.67,-.2);await place('Gate1',.55,-.2);
    const points=await positions(q);
    await button('수레 밀기');await observed('평균 속력');
    const [distance,time,speed]=Object.values(await logs()).map(parseFloat);
    close(distance,Math.abs(points.Gate1[0]-points.Gate0[0])*100/2.4,.22,'Gate spacing (cm)');
    assert(time>0 && speed>0);
    close(speed,distance/time,.18,'Gate speed (cm/s)');
  } else if(q==='compare') {
    if(retry) for(let i=0;i<3;i++) await button('A +10 cm/s');
    await liftBar(.40);await observed('판정');await release();
    const [distances,times,verdict]=Object.values(await logs());
    const pair=value=>value.match(/[\d.]+/g).map(Number);
    const [da,db]=pair(distances),[ta,tb]=pair(times);
    assert(da>0 && db>0 && ta>0 && tb>0);
    assert(retry?da>db && ta<tb:db>da && tb<ta,'Distance/time comparison');
    assert.equal(verdict,(retry?'A':'B')+'가 더 빠름');
  } else {
    await place('Line',1.28,-.2);
    let wetStop;
    if(retry) {
      await button('마른 노면 (μ=0.25)');await button('차 놓기');await observed('낮은 받침');
      wetStop=(await logs())['낮은 받침'].match(/[\d.]+/g).map(Number);
      await button('젖은 노면 (μ=0.12)');
      assert.deepEqual(Object.values(await logs()),Array(3).fill('관찰 전'));
      await button('낮은 받침 14 cm');
    }
    await button('차 놓기');await observed('낮은 받침');
    // Carry the cart to the other incline and release it with the pointer.
    await place('Cart',-1.25,-.04);await observed('안전선');
    const [low,high,margin]=Object.values(await logs());
    const trial=value=>value.match(/[\d.]+/g).map(Number);
    const a=trial(low),b=trial(high);
    assert(a.length===3 && b.length===3 && a.every((v,i)=>v>0 && b[i]>v),'Height, entry speed and stop');
    if(wetStop) {
      close(wetStop[1],a[1],.08,'Matched entry speeds');
      assert(wetStop[2]>a[2]+.15,'Wet surface did not increase stopping distance');
    }
    assert(parseFloat(margin.replace('안전선까지 ',''))>0,'Safety margin');
    if(wetStop) return {entries:await logs(),lowRamp:{wet:wetStop,dry:a}};
  }
  return {entries:await logs()};
}
async function reset(q,initial) {
  await click('button[aria-label="실험 초기화"]');
  await ready(q);
  const after=await positions(q);
  for(const [id,p] of Object.entries(initial))
    close(Math.hypot(...p.map((v,i)=>v-after[id][i])),0,.045,'Reset '+id);
  assert.deepEqual(Object.values(await logs()),Array(3).fill('관찰 전'));
  assert(await locked(),'Reset left submission enabled');
  if(q==='compare') assert.match(await live(),/A 30 cm\/s · B 50 cm\/s/);
  if(q==='braking') assert.equal(await read(()=>document.querySelector('.story-controls-row [aria-pressed]').getAttribute('aria-pressed')),'false');
  if(q==='braking') {
    for(const id of ['Cone0','Cone1','Cone2']) {
      const tip=(await geometry(id,[0,.13,0])).p;
      close(tip[1]-after[id][1],.13,.006,'Reset upright '+id);
    }
  }
  if(q==='position-time') assert.equal(await read(()=>window.qaView.scene.getObjectByName('Mark0').visible),false);
  return {positions:after,submissionLocked:true};
}
async function checkCameraReset() {
  const position=()=>read(()=>window.qaView.camera.position.toArray());
  const before=await position(),entries=await logs();
  await button('눈높이에서 보기');await frames(30);
  const eye=await position();
  assert(Math.hypot(...eye.map((v,i)=>v-before[i]))>.1,'Eye-level view did not move');
  await click('.lab-3d-overlay-btns button','시점 초기화');await frames(30);
  const restored=await position();
  close(Math.hypot(...before.map((v,i)=>v-restored[i])),0,.04,'Camera reset');
  assert.deepEqual(await logs(),entries,'Camera reset erased observations');
  return {entriesPreserved:true};
}
async function answer(q) {
  const note='운동 QA '+q;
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
      await checkSaved(note);
      report.observations.counterexample=await negative(q);
      await reset(q,initial);await checkSaved(note);
      report.observations.normal=await normal(q);
      assert(!await locked(),'Normal flow did not unlock submission');
      report.observations.camera=await checkCameraReset();
      report.observations.reset=await reset(q,initial);
      report.observations.preserved=await checkSaved(note);
      report.observations.notebook=await checkNotebook(note);
      await navigate('quest/'+unit+'/'+q);await ready(q);
      await checkSaved(note);
      assert(await locked(),'Retry started unlocked');
      report.observations.retry=await normal(q,true);
      assert(!await locked(),'Retry did not unlock submission');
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
