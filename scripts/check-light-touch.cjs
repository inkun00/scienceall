// node scripts/check-light-touch.cjs [quest ...]. Vite probes are read-only.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

function probe() {
  const project = point => {
    const r=canvas.getBoundingClientRect(), p=point.clone().project(bench.camera);
    return {x:r.left+(1+p.x)*r.width/2,y:r.top+(1-p.y)*r.height/2};
  };
  window.light = {
    state:()=>lab.state,
    busy:()=>lab.busy(),
    zoom:()=>bench.camera.projectionMatrix.elements[0],
    center:id=>project(meshes[id].position),
    aim:p=>project(Object.assign(drag.target.clone(),p).sub(drag.offset)),
    pick(id) {
      const p=project(meshes[id].position),r=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();
      for (const d of [0,3,6,10,16,24,32,40]) for(const [dx,dy] of [[0,d],[0,-d],[d,0],[-d,0]]) {
        const x=Math.round(p.x+dx),y=Math.round(p.y+dy);
        if (document.elementFromPoint(x,y)!==canvas) continue;
        ray.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},bench.camera);
        if (ray.intersectObjects(targets,false)[0]?.object.userData.part===id) return {x,y};
      }
      throw Error('No visible grip for '+id);
    },
  };
}

const quests=['visibility','straight','reflection','refraction','lens'];
async function check(context,origin,q,mobile) {
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const canvas=page.locator('.air-scale-surface canvas');
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const press=name=>mobile?button(name).tap():button(name).click();
  const reset='기구·기록 초기화';
  const state=()=>page.evaluate(()=>light.state());
  const saved=async()=>(await state()).saved;
  const cdp=await context.newCDPSession(page);
  const frame=()=>page.evaluate(()=>new Promise(requestAnimationFrame));
  const wait=()=>page.waitForFunction(()=>!light.busy());
  const touch=async(type,...touchPoints)=>{
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await frame();
  };
  let grip;
  async function grab(id) {
    await canvas.evaluate(c=>c.scrollIntoView({block:'center',behavior:'instant'}));
    await frame();
    grip=await page.evaluate(id=>light.pick(id),id);
    if(mobile) await touch('touchStart',grip);
    else {await page.mouse.move(grip.x,grip.y);await page.mouse.down();}
    assert.equal((await state()).held,id);
  }
  async function move(p) {
    const point=Array.isArray(p)?{x:grip.x+p[0],y:grip.y+p[1]}:await page.evaluate(p=>light.aim(p),p);
    if(mobile) await touch('touchMove',point);
    else await page.mouse.move(point.x,point.y);
  }
  async function end(cancel=false) {
    if(mobile) await touch(cancel?'touchCancel':'touchEnd');
    else {
      if(cancel) await canvas.evaluate(c=>c.releasePointerCapture(1));
      await page.mouse.up();
    }
    await wait();
    assert.equal((await state()).held,null);
  }
  async function drag(id,p,cancel=false) {
    const before=await saved();
    await grab(id);
    await move(p);
    if(cancel) {
      await page.waitForFunction(()=>light.state().optics.observation);
      assert.deepEqual(await saved(),before,'Preview cannot score');
    }
    await end(cancel);
    if(cancel) assert.deepEqual(await saved(),before,'Cancel restores previous pose and trials');
  }
  const angle=async(degrees,cancel=false)=>{
    const yaw=(await saved()).poses.Laser.yaw*180/Math.PI;
    await drag('Laser',[(yaw-90+degrees)*4,0],cancel);
  };
  const gate=page.getByText('위 관찰대를 끝낸 뒤 답을 보낼 수 있어요.');
  const incomplete=async()=>{
    assert.equal((await saved()).ready,false);
    await gate.waitFor();
  };
  async function reload() {
    const before=await saved();
    await page.reload();
    await button(reset).waitFor();
    assert.deepEqual(await saved(),before,'Restored after reload');
  }
  try {
    await page.goto(origin+'/#quest/g5-1-light/'+q);
    await button(reset).waitFor();
    const initial=await saved();
    await incomplete();
    await press('눈높이에서 보기');
    await press('위에서 보기');
    if(q==='visibility') {
      await drag('Block',{z:.38});
      assert.deepEqual((await saved()).entries,['','']);
      await drag('Lamp',{z:0});
      assert.ok((await state()).optics.eyeIntensity>0);
      await drag('Block',{z:0},true);
      await press('불투명 가림판');
      await drag('Block',{z:0});
      await incomplete();
      await press('반투명 가림판');
    } else if(q==='straight') {
      if(mobile) {
        await canvas.evaluate(c=>c.scrollIntoView({block:'center',behavior:'instant'}));
        const center=await page.evaluate(()=>light.center('Gate1'));
        await touch('touchStart',{x:center.x+12,y:center.y});
        assert.equal((await state()).held,'Gate1');
        await end(true);
      }
      await drag('Gate1',{z:.18});
      assert.ok(Math.abs((await saved()).poses.Gate1.z-.18)<.02);
      assert.ok(Math.abs((await saved()).poses.Gate1.y-.59)<.01);
      await press(reset);
      await press('시점 초기화');
      await press('기울기');
      await drag('Lamp',[0,-30]);
      assert.ok((await saved()).poses.Lamp.pitch>.045);
      await press('높이');
      await drag('Lamp',[0,25]);
      assert.ok((await saved()).poses.Lamp.y<.43);
      await incomplete();
      await press(reset);
      await press('높이');
      for(const [i,dy] of [-44,36,-31].entries()) {
        assert.equal((await state()).optics.spots[0].id,'Gate'+i);
        if(i===2) await drag('Gate2',[0,dy],true);
        await drag('Gate'+i,[0,dy]);
      }
    } else if(q==='reflection') {
      await press('돌리기');
      await press(/평면 거울/);
      await drag('Mirror',[-44,0]);
      await incomplete();
      await press(reset);
      await press('돌리기');
      await drag('Mirror',[-44,0],true);
      if(mobile) await drag('Mirror',[-44,0]);
      else {
        await grab('Mirror');
        await page.keyboard.down('Shift');
        await page.mouse.wheel(0,90);
        await frame();
        await page.keyboard.up('Shift');
        await page.keyboard.press('e');
        await move([-12,0]);
        await end();
      }
      assert.equal((await state()).optics.spots[0].id,'Target');
    } else if(q==='refraction') {
      await press('돌리기');
      await angle(35);
      assert.deepEqual((await saved()).entries,['','']);
      await angle(25);
      assert.match((await saved()).entries[0],/물/);
      assert.ok(Math.abs((await state()).optics.refraction-18.53)<.25);
      await angle(45,true);
      await press(/물 n=/);
      await angle(45);
      assert.match(await page.locator('.lab-3d-live-reading').innerText(),/아크릴/);
      await incomplete();
      await reload();
      await press(/방향 바꾸기/);
      await wait();
      assert.equal((await state()).optics.tir,true);
      await press(/방향 바꾸기/);
      await wait();
      await press(/아크릴 n=/);
      await press(/공기 n=/);
      await incomplete();
      await press('위에서 보기');
      await press('돌리기');
      await angle(45);
      assert.ok(Math.abs((await state()).optics.refraction-32.12)<.25);
    } else {
      await drag('Screen',{x:1.14});
      await incomplete();
      await drag('Screen',{x:.861},true);
      await press(/볼록 렌즈/);
      await drag('Screen',{x:.861});
      await incomplete();
      await press(/오목 렌즈/);
    }
    assert.equal((await saved()).ready,true);
    await gate.waitFor({state:'hidden'});
    assert.deepEqual(await page.locator('.air-scale-log dd').allTextContents(),(await saved()).entries);
    if(process.env.LIGHT_SCREENSHOTS) await canvas.locator('..').screenshot({path:process.env.LIGHT_SCREENSHOTS+'/'+q+'-'+mobile+'.png'});
    if(mobile && q==='refraction') {
      const before=await saved();
      await grab('Laser');
      const z=await page.evaluate(()=>light.zoom());
      await touch('touchStart',grip,{x:grip.x+40,y:grip.y});
      await touch('touchMove',grip,{x:grip.x+100,y:grip.y});
      await touch('touchEnd');
      assert.equal((await state()).held,null);
      assert.deepEqual(await saved(),before);
      assert.ok(await page.evaluate(()=>light.zoom())>z);
    }
    await reload();
    await press(reset);
    assert.deepEqual(await saved(),initial);
    await incomplete();
    if(q!=='lens') assert.equal(await button('옮기기').getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    console.log('PASS',mobile?'touch':'mouse',q);
  } catch(e) {
    console.error(q,errors,await state().then(s=>[s.message,s.saved]).catch(()=>null));
    throw e;
  } finally {await page.close();}
}

async function main() {
  const requested=process.argv.length>2?process.argv.slice(2):quests;
  for(const q of requested) assert.ok(quests.includes(q));
  const {createServer}=await import('vite');
  const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},
    plugins:[{name:'light-test',enforce:'pre',transform(src,id){
      if(!id.endsWith('/g5Light3dRuntime.js')) return;
      assert.ok(src.includes('function animate(now)') && src.includes('return {physics,items,'));
      return src.replace('function animate(now)','('+probe.toString()+')(); function animate(now)')
        .replace('return {physics,items,','return {physics,items,busy:()=>Boolean(pending||transfer.length),');
    }}]});
  let browser;
  try {
    await server.listen();
    const origin='http://127.0.0.1:'+server.httpServer.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,
      args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    console.log('Chrome',browser.version());
    for(const mobile of [true,false]) {
      const context=await browser.newContext({serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,
        viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
      await context.route('**/*',r=>{
        const u=new URL(r.request().url());
        if(u.origin!==origin) return r.abort();
        if(u.pathname.startsWith('/api/')) return r.fulfill({json:{configured:false}});
        return r.continue();
      });
      for(const q of requested) {
        try {await check(context,origin,q,mobile);}
        catch(e){console.error('FAIL',mobile?'touch':'mouse',q,e);process.exitCode=1;}
      }
      await context.close();
    }
  } finally {await browser?.close();await server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
