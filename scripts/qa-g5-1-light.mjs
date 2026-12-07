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
  port:{type:'string',default:'3105'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const quests=['visibility','straight','reflection','refraction','lens'];
const unit='g5-1-light';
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-light-'));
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
async function place(id,x,z) {
  await grab(id);
  const target=[x+grip.p[0]-grip.origin[0],grip.p[1],z+grip.p[2]-grip.origin[2]];
  await moveTo(await geometry(id,[0,0,0],target));
  await release();
  const actual=(await geometry(id)).origin;
  close(actual[0],x,.025,id+' x');
  close(actual[2],z,.025,id+' z');
}
function close(actual,expected,tolerance,label) {
  assert(Math.abs(actual-expected)<=tolerance,label+' expected '+expected+' ± '+tolerance+', got '+actual);
}
const parts={
  visibility:['Lamp','Block'], straight:['Lamp','Gate0','Gate1','Gate2','Screen'],
  reflection:['Laser','Mirror','Target'], refraction:['Laser'], lens:['Emitter','Screen'],
};
async function positions(q) {
  return read(ids=>Object.fromEntries(ids.map(id=>{
    const mesh=window.qaView.scene.getObjectByName(id);
    return [id,mesh.position.toArray()];
  })),parts[q]);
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
async function waitReading(pattern) {
  return until(String(pattern),async()=>{
    const value=await live();
    return pattern.test(value) && value;
  },30000);
}
const blank=q=>Array(q==='visibility' || q==='refraction'?2:1).fill('관찰 전');
async function gesture(id,dx,dy) {
  await grab(id);
  await moveTo({x:pointer.x+dx,y:pointer.y+dy});
  await release();
}
async function incidence(degrees) {
  const {origin,p}=await geometry('Laser',[1,0,0]);
  const yaw=Math.atan2(origin[2]-p[2],p[0]-origin[0])*180/Math.PI;
  await gesture('Laser',4*(yaw-90+degrees),0);
}
async function negative(q) {
  let reading;
  if(q==='visibility') {
    await place('Block',-.10,.38);
    reading=await waitReading(/판을 치우고 눈 쪽 표본 면에/);
  } else if(q==='straight') {
    await button('기울기');
    await gesture('Lamp',0,-30);
    reading=await waitReading(/구멍판에서 멈췄어요/);
    const {p,origin}=await geometry('Lamp',[1,0,0]);
    assert(p[1]>origin[1],'Lamp did not pitch upwards');
  } else if(q==='reflection') {
    await button('평면 거울 (정반사)');await button('돌리기');
    await gesture('Mirror',-44,0);
    reading=await waitReading(/난반사 · 빛이 여러 방향/);
  } else if(q==='refraction') {
    await button('돌리기');await incidence(35);
    reading=await waitReading(/공기 → 물 · 입사각/);
    close(Number(reading.match(/입사각 ([\d.]+)/)[1]),35,1,'Between mission ranges');
  } else {
    await button('볼록 렌즈 (f=+84 cm)');
    await place('Screen',.861,0);
    reading=await waitReading(/오목 · 판 밖까지 퍼짐/);
  }
  assert.deepEqual(Object.values(await logs()),blank(q));
  assert(await locked(),'Counterexample unlocked submission');
  return {reading,entries:await logs(),submissionLocked:true};
}
async function normal(q) {
  const readings=[];
  if(q==='visibility') {
    await place('Lamp',-1,.01);
    readings.push(await waitReading(/표본에서 반사된 빛이 눈에 닿아/));
    await observed('눈까지 빛이 닿을 때');
    await place('Block',-.12,0);
    readings.push(await waitReading(/가림판이 표본으로 가는 빛을 막아요/));
    await observed('불투명판으로 빛길을 막을 때');
    await button('불투명 가림판');
    readings.push(await waitReading(/반투명판을 거쳐 눈에 빛이 약하게/));
  } else if(q==='straight') {
    await button('높이');
    const height=(await geometry('Lamp')).origin[1];
    for(let i=0;i<3;i++) {
      readings.push(await waitReading(new RegExp((i+1)+'번 구멍판에서 멈췄어요')));
      const id='Gate'+i;
      const before=(await geometry(id)).origin;
      await gesture(id,0,(before[1]-height)/.003);
      const after=(await geometry(id)).origin;
      close(after[1],height,.018,id+' height');close(after[2],before[2],.01,id+' depth');
    }
    readings.push(await waitReading(/세 구멍을 지나 스크린에 닿았어요/));
    await observed('스크린');
  } else if(q==='reflection') {
    await button('돌리기');await gesture('Mirror',-44,0);
    const reading=await waitReading(/입사각 .* = 반사각 .*빛받이에 닿음/);
    const [a,b]=reading.match(/[\d.]+(?=°)/g).map(Number);
    close(a,b,.1,'Reflection angles');assert(a>0);
    readings.push(reading);await observed('거울에서 반사된 빛');
  } else if(q==='refraction') {
    await button('돌리기');
    for(const [target,label] of [[25,'작은 입사각 (10~30°)'],[45,'큰 입사각 (40~65°)']]) {
      await incidence(target);await observed(label);
      const reading=(await logs())[label];
      const [a,b]=reading.match(/[\d.]+(?=°)/g).map(Number);
      close(a,target,1,'Incidence');
      close(b,Math.asin(Math.sin(a*Math.PI/180)/1.33)*180/Math.PI,.15,'Snell');
      readings.push(reading);
    }
  } else {
    await place('Emitter',-.90,0);
    await place('Screen',1.14,0);
    readings.push(await waitReading(/볼록 · 다시 퍼짐/));
    assert(await locked(),'Passing through focus during drag recorded a trial');
    await place('Screen',.861,0);
    const reading=await waitReading(/볼록 · 초점 부근/);
    const [distance,radius]=reading.match(/[\d.]+(?= cm)/g).map(Number);
    close(distance,84,1,'Focal plane (cm)');assert(radius<=.6);
    readings.push(reading);await observed('초점');
  }
  return {readings,entries:await logs()};
}
async function reset(q,initial,local=false) {
  await read(()=>{window.qaBeforeReset=window.qaView.canvas;});
  if(local) {
    await click('.lab-3d-overlay-btns button','기구·기록 초기화');
    await frames(40);
    assert(await read(()=>window.qaBeforeReset===window.qaView.canvas));
  } else {
    await click('button[aria-label="실험 초기화"]');
    await until('new experiment canvas',()=>read(()=>!window.qaBeforeReset.isConnected));
    await ready(q);
  }
  const after=await positions(q);
  for(const [id,p] of Object.entries(initial))
    close(Math.hypot(...p.map((v,i)=>v-after[id][i])),0,.045,'Reset '+id);
  assert.deepEqual(Object.values(await logs()),blank(q));
  assert(await locked(),'Reset left submission enabled');
  const modes=await read(()=>[...document.querySelectorAll('.air-scale-lab .story-controls-row button[aria-pressed]')]
    .filter(el=>el.getAttribute('aria-pressed')==='true').map(el=>el.textContent.trim()));
  assert.deepEqual(modes,q==='lens'?[]:['옮기기'],'Apparatus modes after reset');
  const reading=await waitReading({
    visibility:/빛이 빗나감/, straight:/1번 구멍판/, reflection:/빛받이 빗나감/,
    refraction:/공기 → 물 · 입사각/, lens:/볼록 · 모임/,
  }[q]);
  return {positions:after,reading,modes,entries:await logs(),submissionLocked:true};
}
async function checkCameraReset(q) {
  const position=()=>read(()=>window.qaView.camera.position.toArray());
  const before=await position(),entries=await logs(),reading=await live();
  const apparatus=await positions(q);
  await button('눈높이에서 보기');await frames(30);
  const eye=await position();
  assert(Math.hypot(...eye.map((v,i)=>v-before[i]))>.1,'Eye-level view did not move');
  await click('.lab-3d-overlay-btns button','시점 초기화');await frames(30);
  const restored=await position();
  close(Math.hypot(...before.map((v,i)=>v-restored[i])),0,.04,'Camera reset');
  assert.deepEqual(await logs(),entries,'Camera reset erased observations');
  const after=await positions(q);
  for(const [id,p] of Object.entries(apparatus))
    close(Math.hypot(...p.map((v,i)=>v-after[id][i])),0,.05,'Camera reset moved '+id);
  assert.equal(await live(),reading,'Camera reset changed the optical reading');
  assert(!await locked(),'Camera reset locked submission');
  return {entriesPreserved:true,restored};
}
async function answer(q) {
  const note='빛의 성질 QA '+q;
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
      const initial=await positions(q);
      assert.deepEqual(Object.values(await logs()),blank(q));
      const note=await answer(q);
      await checkSaved(note);
      report.observations.counterexample=await negative(q);
      report.observations.apparatusReset=await reset(q,initial,true);await checkSaved(note);
      report.observations.normal=await normal(q);
      assert(!await locked(),'Normal flow did not unlock submission');
      await checkSaved(note);
      report.observations.camera=await checkCameraReset(q);
      report.observations.reset=await reset(q,initial);
      report.observations.preserved=await checkSaved(note);
      report.observations.notebook=await checkNotebook(note);
      await navigate('quest/'+unit+'/'+q);await ready(q);
      await checkSaved(note);
      assert(await locked(),'Retry started unlocked');
      report.observations.retry=await normal(q);
      assert(!await locked(),'Retry did not unlock submission');
      await checkSaved(note);
      report.observations.retryNotebook=await checkNotebook(note);
      await until('activity requests finished',()=>requests.size===0);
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
  console.log(report.activity+' '+report.status+' · '+(report.failure??(report.errors[0] || '정상·반례·복구 검사, 오류 0건')));
}
const passed=reports.filter(r=>r.status==='PASS').length;
console.log(unit+' · '+passed+'/'+quests.length+' PASS · 콘솔/네트워크 오류 '+errors.length+'건');
if(passed!==quests.length || errors.length) process.exitCode=1;
