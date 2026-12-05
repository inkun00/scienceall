// Run against local Vite on port 54319 with an existing Playwright on NODE_PATH.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base='http://127.0.0.1:'+(process.env.BODY_PORT||54319)+'/'
async function check(browser,touch){
  const viewport=touch?{width:390,height:844}:{width:1000,height:930}
  const userAgent=touch?`Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Mobile Safari/537.36`:undefined
  const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,userAgent})
  const client=await page.context().newCDPSession(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(base)&&!r.request().url().includes('/api/')?r.continue():r.abort())
  const loc=s=>page.locator(s),canvas=loc('canvas[data-load=ready]'),live=loc('.body-live')
  const click=async name=>{
    const button=page.getByRole('button',{name,exact:true})
    if(touch)await center(button)
    await button[touch?'tap':'click']()
  }
  const wait=n=>page.waitForTimeout(n)
  const shot=async name=>{if(touch&&process.env.BODY_DIR)await page.screenshot({path:require("path").join(process.env.BODY_DIR,name+".png")})}
  const read=()=>live.innerText()
  const see=async regex=>{
    await live.filter({hasText:regex}).waitFor({timeout:90000})
    console.log((await read()).replaceAll('\n',' | '))
  }
  async function center(el){
    await el.evaluate(e=>e.scrollIntoView({block:'center'}))
    await wait(150)
    return el.boundingBox()
  }
  const finger=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints})
  async function drag(x,y,dx,dy,held,cancel){
    if(touch)await finger('touchStart',[{x,y}])
    else{await page.mouse.move(x,y);await page.mouse.down()}
    for(let i=1;i<=5;i++){
      const a=x+dx*i/5,b=y+dy*i/5
      if(touch)await finger('touchMove',[{x:a,y:b}])
      else await page.mouse.move(a,b)
    }
    await wait(60)
    if(held)await held()
    if(touch){
      if(cancel==='pinch')await finger('touchStart',[{x:x+dx,y:y+dy},{x:x+45,y}])
      await finger(cancel==='cancel'?'touchCancel':'touchEnd',[])
    }else await page.mouse.up()
    await wait(80)
  }
  async function organ(x,y,dy,held,cancel,dx=0){
    const r=await center(canvas),s=Math.min(r.width,r.height)/466
    await drag(r.x+r.width/2+(x-314)*s,r.y+r.height/2+(y-233)*s,dx*s,dy*s,held,cancel)
  }
  const tools={breathing:['membrane',48],circulation:['pump',42],muscles:['굽힘',-65],excretion:['tap',74],digestion:['pestle',55]}
  for(const q of process.argv.slice(2).length?process.argv.slice(2):Object.keys(tools)){
    console.log(viewport.width,q)
    await page.goto(base+'?q='+q+'#quest/g5-1-human-body/'+q)
    const [part,dy]=tools[q],target=loc('[data-part="'+part+'"]')
    await target.waitFor()
    const bench=await read(),svg=await center(loc('.body-scene svg')),r=await target.boundingBox()
    await drag(r.x+r.width/2,r.y+r.height/2,0,dy*svg.width/480,async()=>{
      assert.notEqual(await read(),bench)
    })
    await click('이번 관찰 다시')
    assert.equal(await read(),bench)
    if(q==='circulation'){
      const svg=await center(loc('.body-scene svg')),r=await target.boundingBox()
      await drag(r.x+r.width/2,r.y+r.height/2,0,dy*svg.width/480)
      await click('결과 기록')
      assert.match(await loc('.air-scale-log').innerText(),/역류/)
    }
    async function tool(id,dx,dy){
      const svg=await center(loc('.body-scene svg')),r=await loc('[data-part="'+id+'"]').boundingBox()
      await drag(r.x+r.width/2,r.y+r.height/2,dx*svg.width/480,dy*svg.width/480)
    }
    if(q==='muscles'){
      await tool('폄',0,-65)
      await see(/180.0°/)
      await shot('bench-arm')
      await click('이번 관찰 다시')
    }
    if(q==='excretion'){
      await tool('tap',0,74)
      await see(/통과 12개/)
      for(const [id,d] of [['포도당 2',-1],['물 5',-1],['물 2',1],['물 1',1],['노폐물 2',1]])await tool(id,150*d,0)
      await see(/혈액 컵 ← 물 5 · 포도당 2 · 노폐물 0.*오줌 컵 → 물 3/s)
      await shot('cups')
      await click('결과 기록')
      await tool('tap',0,74)
      await see(/통과 12개/)
      for(const [id,d] of [['포도당 2',-1],['물 5',-1],['물 2',-1],['물 1',1],['노폐물 2',1]]){
        if(touch)await tool(id,150*d,0)
        else await page.getByRole('slider',{name:id+' 위치',exact:true}).press(d<0?'Home':'End')
      }
      await see(/혈액 컵 ← 물 7 · 포도당 2 · 노폐물 0.*오줌 컵 → 물 1/s)
      await click('결과 기록')
      await loc('.air-scale-log').filter({hasText:/오줌 컵 → 물 1/}).waitFor()
      assert.match(await loc('.air-scale-log').innerText(),/오줌 컵 → 물 3.*오줌 컵 → 물 1/s)
      await click('이번 관찰 다시')
    }
    await click('인체 모형')
    await canvas.waitFor()
    const start=await read()
    const reset=async()=>{
      await click('모형 다시')
      await page.waitForFunction(text=>document.querySelector('.body-live').innerText===text,start,{timeout:3000})
      await wait(160)
      assert.equal(await read(),start)
    }
    if(q==='breathing'){
      if(touch)for(const c of ['cancel','pinch']){
        await organ(267,311,90,()=>see(/들숨/),c)
        assert.equal(await read(),start)
      }
      await organ(267,311,90,async()=>{await see(/들숨/);await shot('in');await see(/폐 크기 1.25.*흐름 크기 0.000/s)})
      await see(/날숨/)
      await shot('out')
    }
    if(q==='circulation'){
      const title=loc('.journey-title')
      const capture=async name=>{
        if(!process.env.BODY_DIR)return
        if(name!=='ready')await loc('.journey-controls').evaluate(e=>e.scrollIntoView({block:'start'}))
        await wait(120)
        await page.screenshot({path:require('path').join(process.env.BODY_DIR,viewport.width+'-'+name+'.png')})
      }
      const marker=()=>loc('.body-map [data-marker]').getAttribute('transform')
      const first=await marker()
      // The ring and arrows share actual path metrics in both projections.
      assert(await page.evaluate(()=>[...document.querySelectorAll('.journey svg')].every(svg=>{
        const route=i=>svg.querySelector('[data-vessel="'+i+'"]')
        for(let i=0;i<8;i++){
          const p=route(i),a=p.getPointAtLength(p.getTotalLength()),b=route((i+1)%8).getPointAtLength(0)
          if(Math.hypot(a.x-b.x,a.y-b.y)>.01)return false
          if(p.getAttribute('stroke')!==(i>=3&&i<=6?'#db3349':'#635ae0'))return false
        }
        if(svg.matches('.journey-body'))for(let i=8;i<13;i++){
          const a=route(i).getPointAtLength(0),p=route(i+5),b=p.getPointAtLength(p.getTotalLength())
          if(Math.hypot(a.x-b.x,a.y-b.y)>.01)return false
        }
        return svg.getBoundingClientRect().right<=innerWidth
      })))
      await capture('ready')
      const bounds=await loc('.journey').boundingBox()
      assert(bounds.y>=0&&bounds.y+bounds.height<viewport.height-(touch?60:0))
      const close=await canvas.boundingBox()
      await drag(close.x+close.width*.54,close.y+close.height*.5,0,72,()=>see(/심실 수축/))
      await reset()
      await click('다음 단계')
      await loc('.journey-title[data-running=true]').waitFor()
      await click('일시정지')
      const interrupted=await marker()
      await wait(200)
      assert.equal(await marker(),interrupted)
      await reset()
      await click('자동 재생')
      await loc('.journey-title[data-step="1"]').waitFor()
      await click('일시정지')
      const paused=await read(),point=await marker()
      await wait(400)
      assert.equal(await read(),paused)
      assert.equal(await marker(),point)
      await click('자동 재생')
      for(const i of [2,3,4,5,6,7,0])await loc('.journey-title[data-step="'+i+'"]').waitFor()
      await reset()
      for(let i=0;i<9;i++){
        const from=await marker()
        if(!touch&&i<2){
          const next=page.getByRole('button',{name:'다음 단계',exact:true})
          if(i===0)await next.focus()
          assert(await next.evaluate(e=>e===document.activeElement))
          await page.keyboard.press(i?'Space':'Enter')
        }else await click('다음 단계')
        await loc('.journey-title[data-running=true]').waitFor()
        await page.waitForFunction(start=>document.querySelector('.body-map [data-marker]').getAttribute('transform')!==start,from)
        const middle=await marker()
        await loc('.journey-title[data-running=false]').waitFor()
        assert.notEqual(await marker(),middle)
        assert.equal(+await title.getAttribute('data-step'),i%8)
        if(i===7)assert.equal(await marker(),first)
        if(i%4<2){
          const valves=await loc('[data-valve]').evaluateAll(nodes=>nodes.map(n=>n.dataset.open==='true'))
          assert.deepEqual(valves,i%4?[false,true,false,true]:[true,false,true,false])
        }
        if([0,1,3,6,7].includes(i))await capture('step-'+(i+1))
      }
      console.log('automatic wrap, pause/resume, eight animated stops and manual wrap OK')
      await reset()
      await click('심장 크게')
      await click('전신')
      await capture('network')
      await click('돌려 보기')
      await organ(314,233,30,null,null,45)
      await click('직접 움직이기')
      await click('가슴')
      if(touch)for(const cancel of ['cancel','pinch']){
        await organ(343,229,80,()=>see(/심실 수축/),cancel)
        assert.equal(await read(),start)
      }
      await organ(343,229,14,()=>see(/심방 수축.*삼첨판 열림.*폐동맥판 닫힘/s))
      await reset()
      await click('심장 크게')
      await organ(343,229,100,async()=>{
        await see(/삼첨판 닫힘.*폐동맥판 열림.*승모판 닫힘.*대동맥판 열림/s)
        assert.equal(await loc('[data-valve][data-open=true]').count(),2)
        await shot('heart')
        if(touch&&process.env.BODY_SHOT)await loc('.body-anatomy').screenshot({path:process.env.BODY_SHOT})
      })
      await see(/박동 준비.*폐로 [1-9]/s)
    }
    if(q==='muscles'){
      if(touch){
        for(let i=0;i<10;i++){
          await organ(249,305,-25,null,null,85)
          assert.notEqual(await read(),start)
          await page.getByRole('button',{name:'모형 다시',exact:true}).tap()
          await wait(250)
          assert.equal(await read(),start)
        }
        console.log('10 immediate touch resets OK')
      }
      await organ(249,305,-25,null,null,85)
      assert.notEqual(await read(),start)
      await see(/힘을 뺀 팔/)
      await organ(334,280,60,null,null,-110)
      assert.match(await read(),/180.0° · 힘을 뺀 팔/)
      await reset()
      if(!touch){
        const angle=page.getByRole('slider',{name:'팔 굽히기'})
        await angle.press('End')
        await see(/55.1°/)
        await angle.press('Home')
        await see(/180.0°/)
        await reset()
      }
      await organ(269,154,-160)
      await see(/굽히는 힘/)
      await wait(1600)
      await organ(233,155,-160)
      await see(/두 근육 함께/)
      await click('두 갈래근 힘 빼기')
      await see(/펴는 힘/)
      await see(/180.0° · 펴는 힘/)
      await center(canvas);await shot("arm")
    }
    if(q==='excretion'){
      await organ(311,365,50,()=>see(/몸 밖 0.00.*출구 이완/s))
      await organ(243,118,110,()=>see(/여과 →/))
      await see(/재흡수 →/)
      await shot("inlet")
      await see(/방광 2.00/)
      await click('물 10칸 중 9칸 재흡수')
      await organ(384,116,110)
      await see(/방광 3.00/)
      await click('다음 여과')
      await organ(243,118,110)
      await see(/2회째 · 방광 4.00/)
      await organ(311,365,50,async()=>{await shot('void');await see(/몸 밖 4.00/)})
    }
    if(q==='digestion'){
      if(touch){
        await organ(310,221,104,null,'pinch')
        assert.equal(await read(),start)
      }
      await center(canvas);await shot("mouth")
      await organ(284,296,-110)
      await see(/부순 비율 [1-9]/)
      await organ(252,209,110)
      assert.match(await read(),/턱 벌림 100%.*입 · 혀 위/s)
      await organ(310,221,104)
      await see(/식도/)
      await click('밀기 끄기')
      await wait(350)
      await see(/식도 · 밀기 꺼짐/)
      await click('밀기')
      await see(/위액과 섞기/)
      await click('잠깐 멈춤')
      const paused=await read()
      await wait(450)
      assert.equal(await read(),paused)
      await click('계속 보기')
      await wait(2100);await center(canvas);await shot("stomach")
      await see(/위 출구/)
      await see(/십이지장 · 연동운동/)
      await see(/공장 · 포도당/)
      await center(canvas);await shot("uptake")
      await see(/회장 · 포도당/)
      await see(/관찰 끝.*혈액으로 [1-9]/)
      const end=await read()
      assert(end.includes('음식 1.20 + 위액 0.60 = 1.80 mL')&&end.includes('회장 끝'))
      for(const segment of ['십이지장','공장','회장'])
        assert(Number(end.match(new RegExp(segment+' ([0-9.]+)'))?.[1])>0,segment)
    }
    assert(await live.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=innerWidth))
    await reset()
    await click('실험 도구')
    assert.equal(await read(),bench)
    if(q==='circulation')assert.match(await loc('.air-scale-log').innerText(),/역류/)
    console.log('bench and anatomy reset OK')
  }
  assert.deepEqual(errors,[])
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  console.log(browser.version())
  try{for(const touch of [false,true])await check(browser,touch)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
