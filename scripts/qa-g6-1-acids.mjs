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
  port:{type:'string',default:'3103'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const quests=['indicator','carbonate','mixing','daily-use','acidification'];
const unit='g6-1-acids';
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-acids-'));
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
  // The runtime intersects a fixed horizontal plane through the original pick.
  const point=[x+grip.p[0]-grip.origin[0],grip.p[1],z+grip.p[2]-grip.origin[2]];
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
function close(actual,expected,tolerance,label) {
  assert(Math.abs(actual-expected)<=tolerance,label+' expected '+expected+' ± '+tolerance+', got '+actual);
}
const parts={
  indicator:['Dropper'], carbonate:['Chalk0','Chalk1'], mixing:['Piston0','Piston1'],
  'daily-use':['Cleaner0','Cleaner1'], acidification:['Probe','Inlet'],
};
async function positions(q) {
  return Object.fromEntries(await Promise.all(parts[q].map(async id=>[id,(await geometry(id)).origin])));
}
const button=label=>click('.story-controls-row button',label);
const beakerColor=()=>read(()=>window.qaView.scene.getObjectByName('Liquid0').material.color.getHexString());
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
async function piston(i,ml) {
  const id='Piston'+i;
  await grab(id);
  const height=await read(()=>window.qaView.canvas.clientHeight);
  const y=.68-ml/100;
  await moveTo({x:pointer.x,y:pointer.y+(grip.origin[1]-y)*height/2});
  await frames(40);
  const position=(await geometry(id)).origin;
  close(position[1],y,.005,'Piston depth');
  close(position[0],grip.origin[0],.002,'Fixed syringe axis');
  await release();
}
const fields=q=>({indicator:3,carbonate:2,mixing:3,'daily-use':2,acidification:2})[q];
const blank=q=>Array(fields(q)).fill('관찰 전');
async function negative(q) {
  let reading,expected=blank(q);
  if(q==='indicator') {
    await grab('Dropper');await release();
    reading=await waitReading(/컵 밖/);
  } else if(q==='carbonate') {
    await place('Chalk0',-.68,-.2);await observed('식초');
    await place('Chalk0',.68,-.2);
    reading=await waitReading(/새 조각/);
    expected[0]=(await logs())['식초'];
    assert.match(expected[0],/CO₂ 발생/);
  } else if(q==='mixing') {
    await piston(0,25);await piston(1,25);
    reading=await waitReading(/넘쳤어요/);
    assert.equal(await beakerColor(),'92999e');
    expected[0]=(await logs())['노란색'];
    const dose=/^산성 25 mL · 염기성 (\d+) mL$/.exec(expected[0]);
    assert(dose && Number(dose[1])<=15,'Overflow recorded as a valid color');
    assert.deepEqual(Object.values(await logs()),expected);
    await button('비커 헹구기');await waitReading(/헹궜어요/);
    assert.equal(await read(()=>window.qaView.scene.getObjectByName('Liquid0').visible),false);
  } else if(q==='daily-use') {
    await grab('Cleaner1');await move('Cleaner1',-.68,-.2);
    reading=await waitReading(/번졌어요/);
    await move('Cleaner1',-.54,-.2);
    assert.equal(await read(()=>window.qaView.scene.getObjectByName('Stain0').scale.x),1);
    await release();
  } else {
    await place('Probe',-.68,-.2);await observed('비교 호수');
    expected[0]=(await logs())['비교 호수'];
    assert.match(expected[0],/pH 7\.00/);
    await grab('Probe');
    for(let i=0;i<5;i++) {
      await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyE',key:'e'});
      await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyE',key:'e'});
    }
    await waitReading(/탐침을 호수에 담가/);
    await move('Probe',.89,.5);await release();
    await place('Inlet',.06,.45);
    reading=await waitReading(/실험판에 흘렀어요/);
    await grab('Probe');await move('Probe',.68,-.2);
    assert((await geometry('Probe')).origin[1]>.3,'Probe should be above water');
    assert.doesNotMatch(await live(),/pH [\d.]+/);
    await move('Probe',.89,.5);await release();
  }
  assert.deepEqual(Object.values(await logs()),expected);
  assert(await locked(),'Counterexample unlocked submission');
  return {reading,entries:await logs(),submissionLocked:true};
}
async function normal(q,retry=false) {
  let recovered;
  if(q==='indicator') {
    if(retry) await button('지시약 · BTB');
    await grab('Dropper');
    for(const [i,name] of ['물','식초','베이킹소다 물'].entries()) {
      await move('Dropper',(i-1)*.9,-.2);
      await observed(name);
    }
    await release();
    assert.deepEqual(Object.values(await logs()),retry
      ? ['무색','무색','연분홍색'].map(color=>'페놀프탈레인 · '+color)
      : ['초록색','노란색','파란색']);
  } else if(q==='carbonate') {
    const acid=retry?'Chalk1':'Chalk0',water=retry?'Chalk0':'Chalk1';
    await place(water,.68,-.2);await observed('물');
    await button('풍선 덮개 씌우기');
    await place(acid,-.68,-.2);await observed('식초');
    const retained=await until('retained gas',async()=>{
      const match=/풍선에 모인 CO₂ ([\d.]+)/.exec(await live());
      return match && Number(match[1])>=.05 && Number(match[1]);
    });
    await button('풍선 덮개 열기');
    recovered=await waitReading(/빠져나간 CO₂/);
    assert(Number(recovered.match(/CO₂ ([\d.]+)/)[1])>=retained);
    const [sample,control]=Object.values(await logs());
    assert(parseFloat(sample)<2 && sample.includes('CO₂ 발생'));
    assert.equal(control,'2.0 g · 기포 없음');
  } else if(q==='mixing') {
    const dose=retry?15:10;
    await piston(0,dose);await observed('노란색');
    assert.equal(await beakerColor(),'f4ce35');
    await piston(0,3);
    assert.equal((await logs())['노란색'],'산성 '+dose+' mL · 염기성 0 mL');
    await piston(1,dose);await observed('초록색');
    assert.equal(await beakerColor(),'45ae6a');
    await piston(1,dose+3);await observed('파란색');
    assert.equal(await beakerColor(),'287cdb');
    const entries=Object.values(await logs());
    // The last valid yellow may be updated while the base piston travels.
    const yellow=/^산성 (\d+) mL · 염기성 (\d+) mL$/.exec(entries[0]);
    assert(yellow && Number(yellow[1])===dose && Number(yellow[2])<dose);
    assert.deepEqual(entries.slice(1),[dose,dose+3].map(b=>'산성 '+dose+' mL · 염기성 '+b+' mL'));
  } else if(q==='daily-use') {
    for(const i of (retry?[1,0]:[0,1])) {
      const x=i?.68:-.68,id='Cleaner'+i,label=i?'기름 얼룩':'물때';
      await grab(id);await move(id,x,-.2);await frames(30);
      for(let k=0;k<16 && (await logs())[label]==='관찰 전';k++)
        await move(id,x+(k%2?.16:-.16),-.2);
      assert.equal((await logs())[label],i?'주방 세제로 제거':'식초로 제거');
      assert.equal(await read(i=>window.qaView.scene.getObjectByName('Stain'+i).scale.x,i),0);
      await release();
    }
  } else {
    const x=retry?-.68:.68;
    await place('Probe',-x,-.2);await observed('비교 호수');
    await place('Inlet',x-.09,-.2);
    await place('Probe',x+.09,-.2);await observed('산성 유입 뒤 시험 호수');
    const [control,sample]=Object.values(await logs());
    assert.match(control,/pH 7\.00 · 모형 활력 100/);
    const match=/pH ([\d.]+) · 모형 활력 (\d+)/.exec(sample);
    assert(match && Number(match[1])<6.5 && Number(match[2])<100);
    await place('Inlet',0,.45);
    // Moving the inlet can displace the released probe outside the sampling radius.
    await place('Probe',x,-.2);
    const lakeSide=x>0?'오른쪽':'왼쪽';
    await waitReading(new RegExp(lakeSide+' · pH '));
    await button('석회석 완충제');
    recovered=await until('buffered probe',async()=>{
      const value=await live(),m=/pH ([\d.]+) · 모형 활력 (\d+)/.exec(value);
      return value?.includes(lakeSide+' · ') && m && Number(m[1])>6.95 && Number(m[2])>Number(match[2]) && value;
    },60000);
  }
  return {entries:await logs(),recovered};
}
async function reset(q,initial) {
  await read(()=>{window.qaBeforeReset=window.qaView.canvas;});
  await click('button[aria-label="실험 초기화"]');
  await until('new experiment canvas',()=>read(()=>!window.qaBeforeReset.isConnected));
  await ready(q);
  const after=await positions(q);
  for(const [id,p] of Object.entries(initial))
    close(Math.hypot(...p.map((v,i)=>v-after[id][i])),0,.045,'Reset '+id);
  assert.deepEqual(Object.values(await logs()),blank(q));
  assert(await locked(),'Reset left submission enabled');
  if(q==='indicator') assert(await read(()=>[...document.querySelectorAll('.story-controls-row button')].some(b=>b.textContent==='지시약 · BTB')));
  if(q==='carbonate') {
    assert.equal(await read(()=>document.querySelector('.story-controls-row [aria-pressed]').getAttribute('aria-pressed')),'false');
    for(const id of parts[q]) assert.equal(await read(id=>window.qaView.scene.getObjectByName(id).scale.x,id),1);
  }
  if(q==='mixing') assert.equal(await read(()=>window.qaView.scene.getObjectByName('Liquid0').visible),false);
  if(q==='daily-use') for(const id of ['Stain0','Stain1'])
    assert.equal(await read(id=>window.qaView.scene.getObjectByName(id).scale.x,id),1);
  if(q==='acidification') assert.match(await live(),/탐침을 호수에 담가/);
  return {positions:after,entries:await logs(),submissionLocked:true};
}
async function checkCameraReset(q) {
  const position=()=>read(()=>window.qaView.camera.position.toArray());
  const before=await position(),entries=await logs();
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
  return {entriesPreserved:true,restored};
}
async function answer(q) {
  const note='산과 염기 QA '+q;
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
      const note=await answer(q);
      await checkSaved(note);
      report.observations.counterexample=await negative(q);
      await reset(q,initial);await checkSaved(note);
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
      report.observations.retry=await normal(q,true);
      assert(!await locked(),'Retry did not unlock submission');
      await checkSaved(note);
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
if(reports.length!==quests.length || reports.some(r=>r.status!=='PASS')) process.exitCode=1;
