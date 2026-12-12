import { waitForPaints } from './qa-paint.mjs';
// Node 22.12+. Build the current checkout before running the production server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { lessons } from '../app/physics/g5Term1BUnit3d.js';
import { units, questKey } from '../app/catalog.js';

const {values:args}=parseArgs({options:{
  port:{type:'string',default:'3106'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const quests=['dissolve','solute-type','temperature','concentration','compare'];
const unit='g5-1-solutions';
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
  profile=await mkdtemp(join(tmpdir(),'scienceall-solutions-'));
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
      window.qaView={scene,camera,canvas:renderer.domElement};
    };
  });
}
const frames=n=>waitForPaints(read,n);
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
  dissolve:['Sugar','Rod','Beaker0'], 'solute-type':['Salt','Sugar','Rod'],
  temperature:['Sugar','Beaker0','Heat'], concentration:['Salt','Bead','Piston'], compare:['Float'],
};
const button=label=>click('.story-controls-row button',label);
const logs=()=>read(()=>Object.fromEntries([...document.querySelectorAll('.air-scale-log > div')]
  .map(row=>[row.firstElementChild.textContent,row.lastElementChild.textContent])));
const locked=()=>read(()=>document.querySelector('.response-card button[type=submit]').disabled);
const live=()=>read(()=>document.querySelector('.lab-3d-live-reading')?.textContent);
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
  const expected=lessons[q][2].map((_,i)=>q==='dissolve' && !i?'물 100 g':'관찰 전');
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
async function lift(id) {
  await grab(id);
  await until(id+' lifted',async()=>(await geometry(id)).origin[1]>(id==='Beaker0'?.37:.92));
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
async function pour(id,x,grams=null) {
  await lift(id);
  const home=grip.origin;
  // Opt into manual tilt before crossing the rim. Keep the lip over the water
  // until the last packet lands, then return the cup to the tray.
  await tilt('Q',1);await tilt('E',1);
  await carry(id,x-.14,-.2);
  const turns=grams===null?10:6;
  await tilt('E',turns);
  await until(id+' dose',async()=>grams===null
    ? read(id=>!window.qaView.scene.getObjectByName(id+'Fill').visible,id)
    : Number((await live())?.match(/소금 ([\d.]+) g/)?.[1])>=grams,90000);
  await tilt('Q',turns);
  await frames(28);
  await carry(id,home[0],home[2]);await release();
}
async function stir(x) {
  await lift('Rod');
  const home=grip.origin;
  await carry('Rod',x,-.2);
  await until('rod immersed',async()=>(await geometry('Rod')).origin[1]<.65);
  for(let i=0;i<12;i++) await carry('Rod',x+(i%2?.105:-.105),-.2);
  // Lift vertically before moving the rod across the glass wall.
  pointer={x:pointer.x,y:pointer.y-120};
  await mouse('mouseMoved',pointer,1,1);await frames(24);
  await carry('Rod',home[0],home[2]);await release();
}
async function place(id,x,z) {
  await lift(id);await carry(id,x,z);await frames(24);await release();
}
async function heat() {
  await grab('Heat');
  const end=await geometry('HeatPanel',[.07,.067,0]);
  await moveTo(end);await release();
  assert.match((await logs())['현재 온도'],/설정 80\.0/);
}
async function inject() {
  await grab('Piston');await aim('Piston',.74,.27);
  await until('piston at stop',async()=>(await geometry('Piston')).origin[0]<=.7801);
  await release();
  assert.match((await logs())['급수 장치에 남은 물'],/주사기 0\.0 mL/);
}
const numbers=text=>text.match(/-?\d+(?:\.\d+)?/g)?.map(Number)??[];
async function negative(q) {
  const expected=await entries(q);
  if(q==='dissolve') {
    await place('Beaker0',-.83,-.20);
    assert.match(await live(),/^저울 0\.0 g/);
    await pour('Sugar',-.83);
    const reading=await live();
    assert.match(reading,/^저울 0\.0 g · 남은 설탕/);
    assert(numbers(reading)[1]>0,'No sugar landed in the off-scale beaker');
  } else if(q==='solute-type') {
    await pour('Salt',-.65);await pour('Sugar',-.65);
    assert.match((await logs())['비교 조건'],/한 비커에 두 재료/);
  } else if(q==='temperature') {
    await heat();
    await until('water warmed without sugar',async()=>numbers((await logs())['현재 온도'])[1]>40,60000);
  } else if(q==='concentration') {
    await inject();
    assert.match((await logs())['비교 조건'],/첫 기록 전에 물/);
  } else {
    await place('Float',-.65,-.2);expected[0]=await observed(q,0);
    await place('Float',-.65,-.2);
    close(parseFloat(expected[0]),35.6,.1,'Duplicate dilute sample');
  }
  assert.deepEqual(await entries(q),expected);
  assert(await locked(),'Counterexample unlocked submission');
  return {reading:await live(),log:await logs(),submissionLocked:true};
}
async function checkRefill(id) {
  const before=await logs();
  await button('다시 채우기');await frames(3);
  const fill=await read(id=>window.qaView.scene.getObjectByName(id+'Fill').scale.y,id);
  close(fill,.14,.001,'Refilled '+id);
  assert.deepEqual(await logs(),before,'Refill changed the sample or observations');
}
async function normal(q) {
  if(q==='dissolve') {
    await pour('Sugar',0);
    close(parseFloat(await observed(q,1)),124,.15,'Undissolved sugar and water');
    assert(await locked());
    await checkRefill('Sugar');
    await stir(0);
    close(parseFloat(await observed(q,2)),124,.15,'Dissolved sugar and water');
  } else if(q==='solute-type') {
    await pour('Salt',-.65);await pour('Sugar',.65);
    await checkRefill('Salt');
    await stir(-.65);assert(await locked());
    await stir(.65);
    close(numbers(await observed(q,0))[0],14,.15,'Salt residue');
    close(numbers(await observed(q,1))[0],0,.1,'Sugar residue');
  } else if(q==='temperature') {
    await pour('Sugar',0);
    const cold=numbers(await observed(q,0));assert(await locked());
    await checkRefill('Sugar');
    await heat();const warm=numbers(await observed(q,1));
    close(cold[0],20,.1,'Cool water');close(cold[1],27.2,.15,'Cold residue');
    close(warm[0],78.9,.1,'Warm water');close(warm[1],0,.1,'Warm residue');
  } else if(q==='concentration') {
    await pour('Salt',0,15);
    const before=numbers(await observed(q,0));
    const salt=numbers((await logs())['비커에 남은 양'])[1];
    const high=(await positions(q)).Bead[1];assert(await locked());
    await checkRefill('Salt');
    await inject();const after=numbers(await observed(q,1));
    close(before[1],100,.05,'Initial water');close(after[1],140,.05,'Diluted water');
    close(numbers((await logs())['비커에 남은 양'])[1],salt,.01,'Salt retained');
    close(before[0],100*salt/(100+salt),.06,'Initial percent');
    close(after[0],100*salt/(140+salt),.06,'Diluted percent');
    const low=(await positions(q)).Bead[1];
    assert(high>low+.05,'Density bead did not sink after dilution');
    return {log:await logs(),salt,high,low};
  } else {
    await place('Float',-.65,-.2);
    close(parseFloat(await observed(q,0)),35.6,.1,'2% immersion');assert(await locked());
    await place('Float',.65,-.2);
    close(parseFloat(await observed(q,1)),30.7,.1,'24% immersion');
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
  for(const id of parts[q].filter(id=>id==='Salt' || id==='Sugar')) {
    const fill=await read(id=>window.qaView.scene.getObjectByName(id+'Fill').scale.y,id);
    close(fill,.14,.001,'Reset cup '+id);
  }
  const reading=await live();
  if(q==='dissolve') assert.match(reading,/저울 100\.0 g · 남은 설탕 0\.0 g/);
  if(q==='temperature') assert.match(log['현재 온도'],/설정 20\.0 °C · 물 20\.0 °C/);
  if(q==='concentration') assert.match(log['급수 장치에 남은 물'],/160\.0 mL · 주사기 40\.0 mL/);
  if(q==='solute-type') for(const side of ['왼쪽','오른쪽'])
    assert.equal(log[side+' 비커에 들어간 양'],'소금 0.0 g · 설탕 0.0 g');
  return {reading,log,positions:after,submissionLocked:true};
}
async function checkCameraReset(q) {
  const position=()=>read(()=>window.qaView.camera.position.toArray());
  // A released stirring rod can still be toppling. Compare camera views
  // only after the actual rod settles, with the same displacement limit.
  if(parts[q].includes('Rod')){
    let last=(await geometry('Rod')).origin, consecutive=0;
    await until('rod settles before camera comparison',async()=>{
      await frames(6);
      const p=(await geometry('Rod')).origin;
      consecutive=Math.hypot(...p.map((v,i)=>v-last[i]))<.002 ? consecutive+1 : 0;
      last=p;
      return consecutive>=3;
    });
  }
  const before=await position(),apparatus=await positions(q),records=await entries(q);
  await button('눈높이에서 보기');await frames(30);
  const eye=await position();
  assert(Math.hypot(...eye.map((v,i)=>v-before[i]))>.1,'Eye-level view did not move');
  await click('.lab-3d-overlay-btns button','시점 초기화');await frames(30);
  const restored=await position();
  close(Math.hypot(...before.map((v,i)=>v-restored[i])),0,.04,'Camera reset');
  checkPositions(apparatus,await positions(q),.05);
  assert.deepEqual(await entries(q),records);assert(!await locked());
  return {restored,records};
}
async function answer(q) {
  const note='용해와 용액 QA '+q;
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
      const initial={positions:await positions(q),log:await initialReadings(q)};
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
