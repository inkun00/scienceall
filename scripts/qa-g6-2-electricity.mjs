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
  port:{type:'string',default:'3104'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const quests=['closed-loop','conductor','series','electromagnet','efficient'];
const unit='g6-2-electricity';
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-electricity-'));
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
  // Aim at the actual top of a rendered terminal if there is one under the grip.
  const point=[x+grip.p[0]-grip.origin[0],grip.p[1],z+grip.p[2]-grip.origin[2]];
  point[1]=await read(([x,y,z])=>{
    const {scene,camera}=window.qaView;
    const origin=camera.position.clone().set(x,4,z),direction=origin.clone().set(0,-1,0);
    const hits=[];
    const slot=['series','conductor'].some(q=>location.hash.endsWith('/'+q));
    for(const name of ['Station0','Station1','Station2',...(slot?['Detail24','Detail25']:[])]) {
      scene.getObjectByName(name)?.traverse(mesh=>{
        if(mesh.isMesh) mesh.raycast({ray:{origin,direction},near:0,far:Infinity},hits);
      });
    }
    return hits.sort((a,b)=>a.distance-b.distance)[0]?.point.y??y;
  },point);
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
  'closed-loop':['Red','Black'], conductor:['Copper','Graphite','Plastic'],
  series:['Bridge','Cell'], electromagnet:['Iron0','Iron1','Iron2'], efficient:['Meter','Plug'],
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
async function waitReading(pattern) {
  return until(String(pattern),async()=>{
    const value=await live();
    return pattern.test(value) && value;
  },30000);
}
const brightness=()=>read(()=>window.qaView.scene.getObjectByName('Bulb').material.emissiveIntensity);
const compass=()=>read(()=>window.qaView.scene.getObjectByName('CompassNeedle').rotation.y);
const blank=q=>Array({'closed-loop':2,conductor:3,series:2,electromagnet:3,efficient:4}[q]).fill('관찰 전');
async function switchOnBench(id) {
  await grab(id);
  await release();
}
async function negative(q) {
  const expected=blank(q);
  let reading;
  if(q==='closed-loop') {
    await place('Red',.2427,-.09163);
    await observed('한 끝만 연결');
    expected[0]='한 끝만 연결 · 전구 꺼짐';
    await place('Black',.40,-.15);
    reading=await waitReading(/단락\(합선\) 경고/);
    assert.equal(await brightness(),0);
  } else if(q==='conductor') {
    await grab('Copper');await move('Copper',0,0);
    const beforeLift=(await geometry('Copper')).origin[1];
    for(let i=0;i<3;i++) {
      await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyQ',key:'q'});
      await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyQ',key:'q'});
    }
    await frames(35);
    assert((await geometry('Copper')).origin[1]>beforeLift+.1,'Height control did not lift copper');
    assert.equal(await brightness(),0);
    await move('Copper',-.31,0);await release();
    reading=await waitReading(/한쪽 접점/);
    assert.equal(await brightness(),0);
  } else if(q==='series') {
    await grab('Cell');
    await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyE',key:'e'});
    await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyE',key:'e'});
    await move('Cell',0,0);await release();
    reading=await waitReading(/극이 반대로 연결됨 \(0.0 V\)/);
    assert.equal(await brightness(),0);
  } else if(q==='electromagnet') {
    await place('Iron2',.78,.5);
    await grab('Power');
    await moveTo({x:pointer.x-50,y:pointer.y});
    await release();
    await switchOnBench('Power');
    reading=await waitReading(/전원 켜짐 · 30회 · 전류 설정 50%.*자유 관찰/);
    await frames(150);
  } else {
    await place('Meter',-.86,-.14);
    reading=await waitReading(/탐침 접촉 없음 · 누적 0.000 Wh/);
  }
  assert.deepEqual(Object.values(await logs()),expected);
  assert(await locked(),'Counterexample unlocked submission');
  return {reading,entries:await logs(),submissionLocked:true};
}

async function normal(q) {
  const readings=[];
  if(q==='closed-loop') {
    await place('Red',.2427,-.09163);await observed('한 끝만 연결');
    await place('Black',.98,-.15);await observed('서로 다른 단자');
    assert.deepEqual(Object.values(await logs()),['한 끝만 연결 · 전구 꺼짐','서로 다른 단자 · 83.3 mA · 전구 켜짐']);
    close(await brightness(),1,.001,'Closed lamp');
    await place('Black',.55,.8);
    readings.push(await waitReading(/한 끝만 연결/));
    assert.equal(await brightness(),0);
  } else if(q==='conductor') {
    for(const [i,[id,label,ma]] of [['Copper','구리',78.9],['Graphite','흑연',42.9],['Plastic','플라스틱',0]].entries()) {
      await place(id,0,0);await observed(label);
      const reading=(await logs())[label];
      assert.equal(reading,label+' · '+ma.toFixed(1)+' mA · 전구 '+(ma?'켜짐':'꺼짐'));
      close(await brightness(),8*18*(ma/1000)**2,.002,'Sample lamp');
      readings.push(reading);
      await place(id,(i-1)*.8,.84);
    }
    await place('Copper',-.23,0);await place('Graphite',.23,0);
    readings.push(await waitReading(/41.7 mA/));
    await place('Graphite',0,.84);
    readings.push(await waitReading(/한쪽 접점/));
    await place('Copper',0,-.09);await place('Graphite',0,.09);
    readings.push(await waitReading(/79.2 mA/));
  } else if(q==='series') {
    await place('Bridge',0,0);await observed('연결 도선');
    readings.push(await waitReading(/1.5 V · 83.3 mA · 0.125 W/));
    close(await brightness(),1,.001,'Single cell');
    await place('Cell',-.85,.32);
    readings.push(await waitReading(/병렬 연결 · 1.5 V · 전구 83.3 mA · 0.125 W · 전지당 41.7 mA/));
    close(await brightness(),1,.001,'Parallel cells');
    await place('Bridge',.85,.78);
    readings.push(await waitReading(/병렬 연결 · 열린 회로/));
    await place('Cell',0,0);await observed('두 번째 전지');
    readings.push(await waitReading(/3.0 V · 166.7 mA · 0.500 W/));
    close(await brightness(),4,.001,'Series cells');
  } else if(q==='electromagnet') {
    const counts=[];
    for(const turns of [30,60]) {
      if(turns===60) {
        await button('철 다시 놓기 · 전원 끄기');
        await switchOnBench('Turns');
        await frames(40);
      }
      await switchOnBench('Power');
      const label=turns+'회 감았을 때';
      await observed(label);
      const match=/^처음 위치 · 2초 동안 최대 (\d+)개 붙음$/.exec((await logs())[label]);
      assert(match);
      counts.push(Number(match[1]));
    }
    assert(counts[0]>0 && counts[1]>counts[0] && counts[1]<=3,'Pickup counts '+counts);
    const angle=await compass();
    await grab('Turns');await moveTo({x:pointer.x+30,y:pointer.y});await release();await frames(90);
    const reverse=await compass();
    assert(Math.cos(reverse-angle)<-.95,'Compass polarity');
    await switchOnBench('Power');await observed('전원을 끈 뒤');
    readings.push({counts,angle,reverse},await waitReading(/전원 꺼짐.*붙은 철 0개/));
    await frames(60);
  } else {
    for(const [i,[label,w]] of [['LED',9],['백열전구',60],['TV 대기',4]].entries()) {
      await place('Meter',[-.86,0,.86][i],.07);await observed(label);
      assert((await logs())[label].startsWith(w+' W · '));
    }
    await place('Plug',1.37,-.32);await observed('TV 플러그 뽑힘');
    assert.equal((await logs())['TV 플러그 뽑힘'],'0 W · 플러그 뽑힘');
    const off=await waitReading(/^0 W · 플러그 뽑힘 · 누적 [\d.]+ Wh$/);
    assert(Number(off.match(/누적 ([\d.]+)/)[1])>0);
    await frames(30);assert.equal(await live(),off);
    await place('Plug',1.21,-.32);
    readings.push(off,await waitReading(/^4 W · TV 대기 중/));
  }
  return {entries:await logs(),readings};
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
  if(q==='electromagnet') await waitReading(/전원 꺼짐 · 30회 · 전류 설정 100% · 붙은 철 0개/);
  if(q==='efficient') await waitReading(/탐침 접촉 없음 · 누적 0.000 Wh/);
  if(q==='series' || q==='closed-loop' || q==='conductor') assert.equal(await brightness(),0);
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
  const note='전기의 이용 QA '+q;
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
  console.log(report.activity+' '+report.status+' · '+(report.failure??('정상·반례·복구 검사, 오류 '+report.errors.length+'건')));
}
const passed=reports.filter(r=>r.status==='PASS').length;
console.log(unit+' · '+passed+'/'+quests.length+' PASS · 콘솔/네트워크 오류 '+errors.length+'건');
if(passed!==quests.length || errors.length) process.exitCode=1;
