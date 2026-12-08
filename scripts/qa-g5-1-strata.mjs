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
  port:{type:'string',default:'3109'}, 'start-server':{type:'boolean'},
  'existing-server':{type:'boolean'}, chrome:{type:'string'}, only:{type:'string'},
}});
const port=Number(args.port);
assert(Number.isInteger(port) && port>0 && port<=65535,'Invalid port');
assert(!(args['start-server'] && args['existing-server']),'Choose one server mode');
const base='http://127.0.0.1:'+port;
const allQuests=['deposition','layers','grains','mold','clues'];
assert(args.only===undefined || allQuests.includes(args.only),'--only expects one of '+allQuests.join(', '));
const quests=args.only===undefined?allQuests:[args.only];
const unit='g5-1-strata';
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
    startProjectServer();
  } else if(!await serves()) {
    startProjectServer();
  }
  await until('HTTP server (current build required)',serves);
  profile=await mkdtemp(join(tmpdir(),'scienceall-strata-'));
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
  pointer=null;
  await frames(2);
}
function close(actual,expected,tolerance,label) {
  assert(Math.abs(actual-expected)<=tolerance,label+' expected '+expected+' ± '+tolerance+', got '+actual);
}
const parts={
  deposition:['Cup0','Cup1','Cup2','Hand','Mixer'],
  layers:['Ruler','FoldGrip','FaultGrip'],
  grains:['Rock0','Rock1','Rock2','Rock3','Lens','RubPad','Dropper','Tag0','Tag1','Tag2'],
  mold:['Shell','Cover','Cast'],clues:['Brush','Fossil0','Fossil1','Fossil2'],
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
  await frames(3);
}
async function aim(id,x,y,z) {
  const point=[x,y,z].map((coordinate,i)=>coordinate==null?grip.p[i]:coordinate+grip.p[i]-grip.origin[i]);
  lastDrag.target=point;
  await moveTo(await geometry(id,[0,0,0],point));
}
async function drop(id,x,y,z) {
  await grab(id);
  await aim(id,x,y,z);
  await release();
}
const rows=()=>read(()=>[...document.querySelectorAll('.strata-inventory tbody tr')].map(row=>
  [...row.querySelectorAll('td')].map(cell=>Number(cell.textContent))));
const logText=async()=>Object.values(await logs()).join(' ');
async function pour(i,x,z,spill=false) {
  const id='Cup'+i;
  const before=(await rows())[i];
  await grab(id);
  await aim(id,x,null,z);
  await until('two bundles left the cup',async()=>before[0]-(await rows())[i][0]>=2,45000);
  await release();
  await until('all grains settled',async()=>(await rows()).every(row=>row[1]===0),45000);
  const inventory=await rows();
  const column=spill?3:2;
  assert(inventory[i][column]-before[column]>=2,spill?'Soil spilled outside the tank':'Soil settled inside the tank');
  for(const row of inventory) assert.equal(row.reduce((sum,n)=>sum+n),60,'Sediment mass balance');
}
async function brush(x) {
  await grab('Brush');
  for(const dx of [-.28,.28,-.28,.28]) await aim('Brush',x+dx,null,-.13);
  await release();
}
async function initialReadings() {
  assert(await locked(),'Submission should be locked');
  return logs();
}
function checkPositions(before,after,tolerance=.025) {
  for(const [id,p] of Object.entries(before))
    close(Math.hypot(...p.map((v,i)=>v-after[id][i])),0,tolerance,id+' displacement');
}
async function reset(q,initial,local=false) {
  await read(()=>{window.qaBeforeReset=window.qaView.canvas;});
  if(local) {
    await click('.lab-3d-overlay-btns button','기구·기록 초기화');
    await frames(4);
    assert(await read(()=>window.qaBeforeReset===window.qaView.canvas));
  } else {
    await click('button[aria-label="실험 초기화"]');
    await until('new experiment canvas',()=>read(()=>!window.qaBeforeReset.isConnected));
    await ready(q);
  }
  const after=await positions(q);
  checkPositions(initial.positions,after);
  const log=await initialReadings();
  assert.deepEqual(log,initial.log,'Reset did not restore initial observations');
  const reading=await live();
  assert.equal(reading,initial.reading);
  return {reading,log,positions:after,submissionLocked:true};
}
async function checkCameraReset(q) {
  const records=await logs(),apparatus=await positions(q),reading=await live();
  const camera=()=>read(()=>window.qaView.camera.position.toArray());
  const original=await camera();
  await button('눈높이에서 보기');
  await until('eye level',async()=>Math.hypot(...(await camera()).map((v,i)=>v-original[i]))>.1);
  await click('.lab-3d-overlay-btns button','시점 초기화');
  await until('original camera',async()=>Math.hypot(...(await camera()).map((v,i)=>v-original[i]))<.035);
  assert.deepEqual(await logs(),records);
  checkPositions(apparatus,await positions(q));
  assert.equal(await live(),reading);
  assert(!await locked());
  return {positions:apparatus,reading,records,submissionEnabled:true};
}
async function tamp() {
  await grab('Hand');
  await until('soil compressed',async()=>/다지는 중/.test(await live()));
  await release();
}
async function mix() {
  await grab('Mixer');
  for(let i=0;i<4;i++) {
    await aim('Mixer',-.11,null,-.22);
    await aim('Mixer',.11,null,-.22);
  }
  await release();
  await until('suspended soil settled',async()=>(await rows()).every(row=>row[1]===0),45000);
}
async function negative(q) {
  const before=await logs();
  if(q==='deposition') {
    await pour(2,.80,-.22,true);
    const spilled=await rows();
    assert(spilled[2][3]>0 && spilled.every(row=>row[2]===0));
    for(const i of [2,1,0]) await pour(i,-.23,-.22);
    await mix();
    await tamp();
  } else if(q==='layers') {
    await drop('Ruler',null,.30,null);
    assert.deepEqual(await logs(),before,'Measured between boundaries');
  } else if(q==='grains') {
    await drop('Tag0',-1.02,null,.08);
    assert.deepEqual(await logs(),before,'Tagged without inspecting');
    await drop('Lens',-1.02,null,-.25);
    const inspected=await logs();
    await drop('Tag2',-1.02,null,.08);
    assert.deepEqual(await logs(),inspected,'Wrong tag accepted');
    const id='Rock3';
    const start=(await geometry(id)).origin;
    await grab(id);
    await aim(id,start[0]-.18,null,start[2]+.12);
    for(let j=0;j<3;j++) {
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'e',code:'KeyE',windowsVirtualKeyCode:69});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'e',code:'KeyE',windowsVirtualKeyCode:69});
    }
    await until('held rock moved and rose',async()=>{
      const p=(await geometry(id)).origin;
      return p[0]<start[0]-.11 && p[1]>start[1]+.08;
    });
    const raised=(await geometry(id)).origin;
    await release();
    await until('released sample fell back to table',async()=>(await geometry(id)).origin[1]<raised[1]-.06);
    assert(await locked(),'Moving a rock unlocked submission');
    return {raised,settled:(await geometry(id)).origin,entries:await logs(),submissionLocked:true};
  } else if(q==='mold') {
    await drop('Cover',0,null,-.12);
    await drop('Shell',.85,null,-.12);
    assert.deepEqual(await logs(),before,'Off-target shell or premature pour recorded');
  } else {
    await brush(-.89);
    const inspected=await logs();
    await drop('Fossil0',-.89,null,.46);
    assert.deepEqual(await logs(),inspected,'Incorrect evidence accepted');
  }
  assert(await locked(),'Counterexample unlocked submission');
  return {reading:await live(),entries:await logs(),submissionLocked:true};
}
async function normal(q) {
  const readings=[];
  if(q==='deposition') {
    for(const i of [0,1,2]) {
      await pour(i,-.23,-.22);
      readings.push({material:i,inventory:await rows()});
    }
    const order=await read(()=>[...document.querySelectorAll('.strata-inventory ol li')].map(li=>li.textContent));
    assert.match(order.join(' '),/자갈.*모래.*진흙/,'Earlier materials lie below later materials');
    await tamp();
    assert(await locked(),'Tamping unmixed sediment unlocked submission');
    await mix();
    await tamp();
    const comparison=await read(()=>document.querySelector('.strata-compare')?.textContent);
    assert.match(comparison,/다지기/);
    readings.push({order,comparison});
  } else if(q==='layers') {
    for(const y of [.57,.42,.20]) {
      await drop('Ruler',null,y,null);
      const depth=Number(((.76-y)*100).toFixed(1));
      const match=(await logText()).matchAll(/깊이\s+([\d.]+)\s*cm/g);
      assert([...match].some(m=>Math.abs(Number(m[1])-depth)<.5),'Boundary depth '+depth);
      readings.push(await live());
    }
    const fold=(await geometry('FoldGrip')).origin;
    await drop('FoldGrip',fold[0]+.28,null,fold[2]);
    readings.push(await live());
    const fault=(await geometry('FaultGrip')).origin;
    await drop('FaultGrip',null,fault[1]+.16,null);
    readings.push(await live());
    const records=await logText();
    assert.match(records,/양쪽의 높이 차 [\d.]+ cm/);
    assert.match(records,/가운데가 [\d.]+ cm 솟음/);
  } else if(q==='grains') {
    for(const [i,x] of [-1.02,-.34,.34,1.02].entries()) {
      await drop('Lens',x,null,-.25);
      if(i<3) {
        await grab('RubPad');
        for(const dx of [-.11,.11,-.11,.11]) await aim('RubPad',x+dx,null,-.25);
        await release();
        await drop('Tag'+i,x,null,.08);
        const record=Object.values(await logs())[i];
        assert(record.includes(['이암','사암','역암'][i]));
        const expected=[.012,.45,8][i];
        const measured=record.match(/· ([\d.]+) mm ·/);
        assert(measured,'Missing measured diameter for '+i);
        close(Number(measured[1]),expected,.03*expected,'Grain diameter (mm)');
        const rub=record.match(/문지른 거리 ([\d.]+) cm/);
        assert(rub && Number(rub[1])>=10,'Surface contact over at least 10 cm');
        assert.match(record,/최대 돌출 [\d.]+ mm/);
      } else {
        await drop('Dropper',x,null,-.25);
        await until('drop struck limestone',async()=>/이산화 탄소 약 60 µL/.test(await logText()));
      }
      readings.push(await live());
    }
  } else if(q==='mold') {
    await drop('Shell',0,null,-.12);
    await drop('Shell',null,.25,null);
    readings.push(await live());
    await drop('Shell',null,.50,null);
    readings.push(await live());
    await grab('Cover');
    await aim('Cover',0,null,-.12);
    await until('plaster reached mold capacity',async()=>/석고 경화|경화 완료/.test(await live()),30000);
    await release();
    await until('plaster cured',async()=>/경화 완료/.test(await live()),30000);
    readings.push(await live());
    await drop('Cast',null,.52,null);
    const result=await logText();
    for(const pattern of [/mm 압입/,/cm 들어 올림/,/\d+ mL/,/모형 시간 20분/,/cm 들어 올려 분리/]) assert.match(result,pattern);
  } else {
    for(const [i,x] of [-.89,0,.89].entries()) {
      await brush(x);
      await drop('Fossil'+i,[.89,-.89,0][i],null,.46);
      readings.push(await live());
    }
    assert.match(await logText(),/습지/);
    assert.match(await logText(),/쥐라기 후기/);
    assert.match(await logText(),/흔적 화석/);
  }
  await until('submission enabled',async()=>!await locked());
  return {readings,entries:await logs()};
}
async function answer(q) {
  const note='지층과 화석 QA '+q;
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
      report.lastPositions=await positions(q).catch(()=>null);
      if(pointer) await mouse('mouseReleased',pointer).catch(()=>{});
    } finally {
      report.errors=errors.slice(start);
      if(report.errors.length && report.status==='PASS') {
        report.lastPositions=await positions(q).catch(()=>null);
        report.lastDrag=lastDrag;
        report.status='FAIL';
        report.observations.lastReading=(await live().catch(()=>null))??lastReading;
      }
      if(report.status==='FAIL') report.lastReading=report.observations.lastReading;
      reports.push(report);
    }
  }
} catch(e) {
  for(const q of quests.slice(reports.length)) reports.push({activity:q,status:'FAIL',failure:e.message,lastReading:null,lastDrag:null,lastPositions:null,observations:{lastReading:null},errors:[...errors]});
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
