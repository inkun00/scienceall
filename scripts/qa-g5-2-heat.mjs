// Node 22.12+. Build the current checkout before running the production server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { lessons } from '../app/physics/g5Term2BUnit3d.js';
import { units, questKey } from '../app/catalog.js';

const {values:args}=parseArgs({options:{
  port:{type:'string',default:'3108'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'}, only:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const allQuests=['thermometer','contact','conduction','heat-paths','insulation'];
assert(args.only===undefined || allQuests.includes(args.only),'--only expects one of '+allQuests.join(', '));
const quests=args.only===undefined?allQuests:[args.only];
const unit='g5-2-heat';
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-heat-'));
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
  thermometer:['Thermo'],contact:['Other','Hot','Spacer'],conduction:['Probe','Clamp'],
  'heat-paths':['Heater','Shield'],insulation:['Lid','Wrap'],
};
const button=label=>click('.story-controls-row button',label);
const logs=()=>read(()=>Object.fromEntries([...document.querySelectorAll('.air-scale-log > div')]
  .map(row=>[row.firstElementChild.textContent,row.lastElementChild.textContent])));
const locked=()=>read(()=>document.querySelector('.response-card button[type=submit]').disabled);
let lastReading=null;
async function live() {
  const text=await read(()=>document.querySelector('.lab-3d-live-reading')?.textContent??null);
  if(text) lastReading=text;
  return text;
}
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
  return lessons[q][2].map(label=>rows[label]);
}
async function initialReadings(q) {
  const expected=lessons[q][2].map((_,i)=>q==='contact' && i===0?'60.0 °C / 15.0 °C':'관찰 전');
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
async function waitReading(pattern) {
  return until(String(pattern),async()=>{
    const reading=await live();
    return pattern.test(reading) && reading;
  },120000);
}
// Each new grip starts at the slider's default 0.58 m. Q/E changes its
// target by 0.04 m. Move horizontally only after the tool clears the rim.
async function holdAt(id,x,z,steps=0) {
  await grab(id);
  await tilt('E',7);
  await until(id+' clears rim',async()=>(await geometry(id)).origin[1]>.80);
  await carry(id,x,z);
  await tilt('Q',7-steps);
  await frames(24);
}
async function place(id,x,z,steps=0) {
  await holdAt(id,x,z,steps);await release();
}
async function pushHot(blocked) {
  await place('Other',1.21,.15,-12);
  if(blocked) await place('Spacer',.84,.15,-7);
  await holdAt('Hot',.36,.15,-13);
  await until('hot tank on tray',async()=>(await geometry('Hot')).origin[1]<.09);
  // The right tray wall keeps the cold tank in place as the hot tank presses.
  await aim('Hot',.82,.15);
  if(blocked) {
    await until('hot tank pressed against spacer',async()=>{
      const {Hot,Spacer,Other}=await positions('contact');
      return Hot[1]<.09 && Math.abs(Spacer[0]-Hot[0]-.269)<.009 && Math.abs(Other[0]-Spacer[0]-.269)<.009;
    });
    await waitReading(/분리 · 총 접촉 0.00초/);
  } else await observed('contact',2);
  await release();
}
async function rodTrial(row,sourceX,probeX) {
  const z=row?.07:-.42;
  await place('Probe',probeX,z+.12,-4);
  await place('Clamp',sourceX,z,-4);
}
const refill=()=>button('70 °C 뜨거운 물 새로 채우기');
async function fitWrap() {
  const x=.65,z=-.24;
  await grab('Wrap');
  await tilt('E',7);
  await until('wrap above rim',async()=>(await geometry('Wrap')).origin[1]>.80);
  await carry('Wrap',x,z);
  // Correct screen-pixel rounding while the band is still clear of the cup.
  let targetX=x,targetZ=z;
  await until('wrap centered above cup',async()=>{
    await frames(12);
    const {origin:p}=await geometry('Wrap');
    if(Math.hypot(p[0]-x,p[2]-z)<.004) return true;
    targetX+=x-p[0];targetZ+=z-p[2];
    await aim('Wrap',targetX,targetZ);
  });
  await tilt('Q',20);
  await until('wrap lowered around cup',async()=>(await geometry('Wrap')).origin[1]<.14);
  await release();
  const {origin:p}=await geometry('Wrap');
  assert(Math.hypot(p[0]-x,p[2]-z)<.028 && p[1]<.14,'Wrap must rest around the cup before refill');
}
async function negative(q) {
  if(q==='thermometer') {
    await place('Thermo',-.94,-.24,-9);
    await waitReading(/바닥에 닿음/);
  } else if(q==='contact') {
    await pushHot(true);
  } else if(q==='conduction') {
    await button('지금 온도 기록');
    await rodTrial(0,-.98,0);
    await observed(q,0);
    await button('기록을 두고 막대 식히기');
    await rodTrial(1,.98,0);
    await observed(q,1);
    assert.match((await logs())['비교 보류'],/칸을 각각 맞춰/);
  } else if(q==='heat-paths') {
    await place('Shield',.65,-.24);
    await button('가림판 · 불투명 / 유리');
    await button('열등 전원');
    // Glass passes 80% of incident power. Even a sustained exposure cannot
    // count as the opaque comparison.
    await waitReading(/검은 판 (?:4[89]|5[0-2])\.\d °C · 차단 20%.*열등 켜짐/);
  } else {
    await place('Lid',-.65,-.24);
    await refill();
    const reading=await waitReading(/모형 (?:[5-9]|\d{2,})\.\d분/);
    const pair=reading.match(/기준 ([\d.]+) °C \/ 실험 ([\d.]+) °C/);
    assert(pair && +pair[1]>+pair[2]+1,reading);
  }
  if(q!=='conduction') {
    const records=await entries(q);
    assert(records.slice(q==='contact'?1:0).every(v=>v==='관찰 전'),records.join(', '));
  }
  assert(await locked(),'Counterexample unlocked submission');
  return {reading:await live(),log:await logs(),submissionLocked:true};
}
async function normal(q) {
  if(q==='thermometer') {
    for(const [i,t] of [10,25,55].entries()) {
      await holdAt('Thermo',(i-1)*.94,-.24,-9);
      assert.equal(await observed(q,i),t.toFixed(1)+' °C');
      await release();
      if(i<2) assert(await locked());
    }
  } else if(q==='contact') {
    await pushHot(false);
    const pair=text=>[...text.matchAll(/([\d.]+) °C/g)].map(m=>+m[1]);
    const mid=pair(await observed(q,1)),end=pair(await observed(q,2));
    assert(mid[0]<60 && mid[1]>=20 && mid[0]>mid[1]);
    close(end[0],37.5,1.5,'equilibrium');close(end[1],37.5,1.5,'equilibrium');
    assert(Math.abs(end[0]-end[1])<=1.5);
  } else if(q==='conduction') {
    for(const [i,t] of [61.3,22].entries()) {
      if(i) await button('기록을 두고 막대 식히기');
      await rodTrial(i,-.98,0);
      const result=await observed(q,i);
      const match=result.match(/집게 1번 · 연속 5\.00초 · 탐침 8번 · ([\d.]+)\s*°C/);
      assert(match,result);close(+match[1],t,.15,'probe temperature');
      if(!i) assert(await locked());
    }
  } else if(q==='heat-paths') {
    // The heater slides under the tank at tray height.
    await grab('Heater');await tilt('Q',13);await frames(24);
    await carry('Heater',-.65,.47);await carry('Heater',-.65,-.24);await release();
    assert.match(await observed(q,0),/중심에서 상승 · 벽을 따라 하강/);
    const water=()=>read(()=>Array.from({length:24},(_,i)=>
      window.qaView.scene.getObjectByName('WaterTracer'+i).position.toArray()));
    const before=await water();
    await frames(3);
    const after=await water();
    const flow=before.map(([x,y,z],i)=>({radius:Math.hypot(x+.65,z+.24),dy:after[i][1]-y}));
    assert(flow.some(p=>p.radius<.13 && p.dy>.0001),'No rising central water tracer');
    assert(flow.some(p=>p.radius>.17 && p.dy<-.0001),'No sinking outer water tracer');
    await button('열등 전원');
    const open=await observed(q,1);
    assert.match(open,/모형 4초/);assert(await locked());
    await button('열등 전원');await place('Shield',.65,-.24);
    await waitReading(/검은 판 22\.0 °C · 차단 92%.*열등 꺼짐/);
    await button('열등 전원');
    const covered=await observed(q,2);
    assert.match(covered,/모형 4초/);
    close(parseFloat(open),55.8,.15,'open path');
    close(parseFloat(covered),24.7,.15,'opaque screen');
  } else {
    const samples=[];
    for(let mode=0;mode<4;mode++) {
      if(mode===1 || mode===3) await fitWrap();
      if(mode===2) {
        await place('Wrap',-.58,.49,-10);
        await place('Lid',.65,-.24);
      }
      await refill();
      const row=await observed(q,mode);
      const match=row.match(/5\.0분 · 기준 ([\d.]+) °C \/ 실험 ([\d.]+) °C/);
      assert(match,row);close(+match[1],51.1,.1,'reference');samples.push(+match[2]);
      if(mode<3) assert(await locked());
    }
    close(samples[0],51.1,.1,'bare cup');
    for(const alone of samples.slice(1,3)) assert(samples[0]<alone && alone<samples[3]);
  }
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
  if(q==='contact') {
    const pair=reading.match(/([\d.]+) °C \/ ([\d.]+) °C · 분리 · 총 접촉 0.00초/);
    assert(pair,reading);
    close(+pair[1],60,.4,'hot tank');close(+pair[2],15,.15,'cold tank');
  } else assert.equal(reading,initial.reading,'Initial sample not restored');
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
  // Temperatures continue to evolve while the camera moves.
  return {restored,records,reading};
}
async function answer(q) {
  const note='온도와 열 QA '+q;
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
    pointer=lastDrag=lastReading=null;
    const start=reports.length?errors.length:0;
    try {
      await navigate('quest/'+unit+'/'+q);await ready(q);
      const initial={positions:await positions(q),log:await initialReadings(q),reading:await live()};
      const note=await answer(q);
      await checkSaved(note);
      report.observations.counterexample=await negative(q);
      await checkSaved(note);
      await reset(q,initial,true);await checkSaved(note);
      report.observations.normal=await normal(q);
      assert(!await locked(),'Normal flow did not unlock submission');
      await checkSaved(note);
      report.observations.camera=await checkCameraReset(q);await checkSaved(note);
      report.observations.apparatusReset=await reset(q,initial,true);await checkSaved(note);
      await normal(q);assert(!await locked());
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
      report.observations.lastReading=(await live().catch(()=>null))??lastReading;
      report.observations.lastLog=await logs().catch(()=>null);
      report.observations.lastPositions=await positions(q).catch(()=>null);
      if(pointer) await mouse('mouseReleased',pointer).catch(()=>{});
    } finally {
      report.errors=errors.slice(start);
      if(report.errors.length && report.status==='PASS') {
        report.status='FAIL';
        report.observations.lastReading=(await live().catch(()=>null))??lastReading;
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
