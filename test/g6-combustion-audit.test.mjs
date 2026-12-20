import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {combustionTrial,clearance} from '../app/physics/combustionBench.js';
import {specimens,bell,products,grid,assay,aperture,fullFuel,freshFire,burn,pads,bottles,
  candle,terminals,windWatts,solarWatts,coalGramPerWh,supply,dist,formula,probeDelay,
  loupe,separation,sampleAt,combustionRecord,wattLabel,percentLabel,oxygenLabel} from '../app/physics/combustionReadings.js';
import {record} from '../app/physics/g6Term2AUnit3d.js';

const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<=tol,x+' ≠ '+y);
function create(q,initialValue){
  let saved;
  const trial=combustionTrial(q,{initialValue,onChange:s=>{saved=s;}});
  return {
    trial,
    get data(){return JSON.parse(JSON.stringify(saved));},
    get state(){return trial.state;},
    get ready(){return record(q,saved).ready;},
    move(id,to,y,cancel=false){
      assert.equal(trial.begin(id),true);
      trial.move(to.x,to.z,y??trial.state.pos.y);
      trial.finish(cancel);
    },
    height(mm){trial.operate('y',mm);},
    change:trial.operate,step:trial.advance,
  };
}
function cover(lab,mm=0){
  lab.height(132);lab.move('Cover',candle);lab.height(mm);
}
function insert(lab,i){
  lab.height(137);lab.move('Probe',bottles[i]);lab.height(62);
}
test('같은 냉각판에서 두 시료 모두 물방울이 있거나 없어도 냉각 전 수증기 비율을 기록',()=>{
  for(const t of [0,35]){
    const a=create(products);
    a.change('temperature',t);
    for(const i of [0,1]){insert(a,i);a.step(2);}
    assert.equal(a.ready,true);
    assert.match(a.data.entries[0],/수증기 1%/);
    assert.match(a.data.entries[1],/수증기 4%/);
    assert.equal(a.data.notes[0].mg>0,a.data.notes[1].mg>0);
  }
});
function setupGrid(lab){
  lab.move('Wind',terminals[1]);
  lab.move('Fossil',terminals[0]);
}
function switchGrid(lab){
  lab.move('Fossil',{x:-.87,z:.623});lab.move('Solar',terminals[0]);
}
function compare(a){
  assert.equal(a.ready,false);
  a.change('compare',1);a.change('compare',1);a.change('compare',-1);
  assert.equal(a.ready,false);
  a.change('compare',0);
}
function completed(q){
  const a=create(q);
  if(q===specimens)for(const p of pads.slice().reverse())a.move('Lens',p);
  if(q===bell){cover(a,24);a.step(1.1);a.height(0);a.step(5.1);a.height(130);a.step(2);}
  if(q===products)for(const n of [1,0]){insert(a,n);a.step(probeDelay);}
  if(q===grid){setupGrid(a);switchGrid(a);}
  if(q===specimens||q===bell)compare(a);
  return a;
}

test('thin magnifier shows a virtual upright image and six independent specimen normals',()=>{
  const a=create(specimens);
  for(const [i,p] of pads.entries()){
    const pos={...p,y:p.top+40/120};
    near(loupe(pos).zoom,2);a.move('Lens',pos,pos.y);
    assert.equal(a.data.notes.filter(Boolean).length,i+1);
    assert.equal(a.data.notes[i].i,i);
  }
  compare(a);
  assert.equal(a.ready,true);
  assert.equal(loupe({...pads[1],y:.82}).zoom,0);
});
test('focus, alignment, releasing and cancellation are all independent',()=>{
  const a=create(specimens),t=pads[0];
  a.move('Lens',t,.285);a.move('Lens',{x:t.x+.17,z:t.z},.54);
  a.move('Lens',t,.55,true);assert.ok(!a.data.notes[0]);
  a.move('Lens',t,.55);assert.ok(a.data.notes[0]);
  a.trial.reposition();assert.ok(a.data.notes[0]);near(a.state.pos.x,0);
});
test('every finite ventilation rate follows the analytical depletion curve, including a near-critical leak',()=>{
  const full=freshFire();
  for(const [gap,crossing,four] of [[0,5,16.2],[.1,6.931471805599452,17.04384055242767],
    [.19,15.7670119661,17.63789322322048],[.199,26.6247103847,17.69023042856106],
    [.2,null,17.69597378470333],[1,null,19.821978766666483]]){
    near(burn(full,gap,4).oxygen,four);
    if(crossing){
      const extinguished=burn(full,gap,crossing);
      assert.equal(extinguished.lit,false);near(extinguished.oxygen,15);
      near(extinguished.fuel,fullFuel-crossing);
      assert.equal(burn(full,gap,crossing-.0001).lit,true);
    }else assert.equal(burn(full,gap,90).lit,true);
    const coarse=burn(full,gap,55);
    let fine=full;for(let i=0;i<5500;i++)fine=burn(fine,gap,.01);
    near(fine.oxygen,coarse.oxygen);near(fine.fuel,coarse.fuel);
  }
  near(aperture({...candle,y:.036}),.2,0);
  assert.ok(burn(full,aperture({...candle,y:.036}),179).lit);
  assert.equal(burn(full,'open',181).reason,'fuel');
  assert.equal(burn(burn(full,0,5),'open',100).lit,false);
});
test('a jar cannot teleport across the candle at table height, including in one frame',()=>{
  const a=create(bell);
  a.move('Cover',{x:1.02,z:-.12});
  assert.ok(a.state.pos.x<0);assert.ok(dist(a.state.pos,candle)>=.55);
  cover(a,0);a.move('Cover',{x:-.92,z:0});
  assert.ok(dist(a.state.pos,candle)<=.155);
  a.height(124);a.move('Cover',{x:-.92,z:0});near(a.state.pos.x,-.92);
  a.move('Cover',{x:.65,z:-.12});a.height(0);near(a.state.pos.y,.62);
});
test('time keeps flowing while held and cancellation recomputes the unperturbed chemistry',()=>{
  const a=create(bell);
  a.trial.begin('Cover');a.trial.move(-.69,.18,.733);
  a.trial.move(candle.x,candle.z,.733);a.trial.move(candle.x,candle.z,0);
  a.step(5.1);assert.equal(a.state.p.fire.lit,false);
  assert.equal(a.data.notes[1],null);
  a.trial.finish(true);
  assert.equal(a.state.p.fire.lit,true);near(a.state.p.fire.fuel,174.9);
  near(a.state.p.fire.oxygen,21);assert.equal(a.data.notes[1],null);
  cover(a,0);a.step(2.4);a.trial.begin('Lift');a.trial.preview('y',138);
  a.step(1.6);a.trial.finish(true);near(a.state.p.fire.oxygen,16.2);
  a.step(1.1);assert.equal(a.state.p.fire.lit,false);assert.ok(a.data.notes[1]);
});
test('a sealed trial can precede an open one and a fresh flame preserves the first evidence',()=>{
  const a=create(bell);
  a.change('speed',0);cover(a);a.step(43);near(a.state.reading.oxygen,21);
  a.change('speed',2);a.step(2.5);assert.ok(a.data.notes[1]);
  a.height(150);a.step(.6);assert.ok(a.data.notes[2]);assert.ok(!a.ready);
  a.change('fresh');a.height(18);a.step(.501);compare(a);assert.ok(a.ready);
});
test('already extinguished candles cannot produce a sealed observation merely by covering them',()=>{
  const a=create(bell);cover(a,3.6);a.step(10);assert.ok(!a.state.reading.lit);
  a.height(0);a.step(10);assert.equal(a.data.notes[1],null);
  const b=create(bell);b.step(220);cover(b);b.step(5);b.height(150);b.step(2);
  assert.equal(b.state.reading.reason,'fuel');assert.ok(!b.data.notes.some(Boolean));
});
test('sensor requires insertion through the neck, stable depth and a separate timed reading',()=>{
  const a=create(products);
  a.move('Probe',bottles[0]);assert.equal(sampleAt(a.state.pos),-1);
  a.height(132);a.move('Probe',{x:-.87,z:-.135});a.height(0);
  near(a.state.pos.y,.625);near(clearance(products,a.state.pos),.625);
  a.move('Probe',bottles[0]);a.height(80);a.step(20);assert.ok(!a.data.notes[0]);
  a.height(58);a.move('Probe',bottles[1]);assert.equal(sampleAt(a.state.pos),0);
  a.step(.95);assert.ok(!a.data.notes[0]);a.step(.25);assert.ok(a.data.notes[0]);
  a.height(130);a.move('Probe',bottles[1]);a.height(60);a.step(1.21);assert.ok(a.ready);
});
test('dew points and isobaric 250 mL condensate agree with independent dry mole balance',()=>{
  near(assay(0,20).point,7.180792025334854);near(assay(1,20).point,29.242459629103866);
  near(assay(0,5).mg,.2509088372927516);near(assay(0,10).mg,0);
  near(assay(1,20).mg,3.095493151415183);near(assay(1,29).mg,.1032183916240007);
  near(assay(1,30).mg,0);near(assay(1,0).mg,6.08692468542363);
  for(const i of [0,1])for(let t=1;t<=35;t++)assert.ok(assay(i,t).mg<=assay(i,t-1).mg);
});
test('a pair needs matching cold plate temperatures in either order',()=>{
  const a=create(products);
  insert(a,1);a.step(2);a.change('temperature',4);
  a.height(140);insert(a,0);a.step(2);
  assert.equal(a.data.mixed,true);assert.equal(a.ready,false);
  a.change('temperature',20);a.step(2);assert.ok(a.ready);
  a.change('temperature',10);a.step(2);assert.ok(a.ready);
  a.change('observe');assert.equal(a.ready,false);
});
test('wind threshold, high winds, irradiance, panel incidence, curtailment and dispatch',()=>{
  for(const [v,w] of [[0,0],[3,0],[4,.13051146384479717],[10,3.4320987654320985],
    [12,6],[24.9,6],[25,0],[30,0]])near(windWatts(v),w);
  near(solarWatts(500,0),3);near(solarWatts(1000,60),3);near(solarWatts(650,90),0);
  near(coalGramPerWh,1.0477983747);
  const weather={wind:12,light:1000,tilt:0},mix=supply(['Fossil','Wind'],weather);
  near(mix.watts,10);near(mix.coal,4);near(mix.emissions,4.1911934988);
  const clean=supply(['Solar','Wind'],weather);
  near(clean.turbine+clean.photovoltaic,12);near(clean.watts,10);near(clean.emissions,0);
  assert.equal(supply(['Fossil','Solar'],{...weather,tilt:60}).target,false);
});
test('a second module cannot displace the first one or plug in before it settles',()=>{
  const a=create(grid);setupGrid(a);
  const previous=a.state.p.items.Fossil;
  a.move('Solar',terminals[0]);
  assert.deepEqual(previous,a.state.p.items.Fossil);
  assert.ok(dist(a.state.p.items.Solar,previous)>=separation);
  assert.deepEqual(a.state.reading.slots,['Fossil','Wind']);
  a.trial.reposition();a.move('Wind',terminals[1]);
  a.move('Solar',terminals[0],.71);
  assert.equal(a.state.falling,true);assert.equal(a.data.notes[1],null);
  a.step(.04);near(a.state.pos.y,.71-.5*9.80665*.04**2/.2);
  a.step(.44);assert.ok(a.data.notes[1]);
});
test('weather, rather than the order of assembly, determines whether the power comparison is valid',()=>{
  const a=create(grid);
  a.move('Wind',terminals[1]);a.move('Solar',terminals[0]);
  a.change('wind',13);a.move('Solar',{x:0,z:.623});a.change('wind',12);
  a.move('Fossil',terminals[0]);assert.ok(!a.ready&&a.data.mixed);
  a.change('wind',13);assert.ok(a.ready);
  const b=create(grid);setupGrid(b);b.change('wind',25);switchGrid(b);
  assert.ok(!b.ready&&b.state.reading.turbine===0);b.change('wind',12);assert.ok(b.ready);
});
for(const q of [specimens,bell,products,grid]){
  test(q+' restores validated numerical data only and separates clear, reposition and reset',()=>{
    const lab=completed(q),saved=lab.data;
    assert.equal(lab.ready,true);
    assert.equal(saved.formula,formula);
    const legacy={ready:true,entries:saved.entries};
    const old=combustionRecord(q,legacy);assert.equal(old.ready,false);
    assert.deepEqual(old.previous,legacy.entries);
    const forged=lab.data;
    forged.notes[0][{[specimens]:'zoom',[bell]:'oxygen',[products]:'ppm',[grid]:'emissions'}[q]]=51;
    assert.equal(record(q,forged).ready,false);
    assert.ok(!record(q,{...saved,notes:saved.notes.slice().reverse()}).ready);
    const back=create(q,saved);assert.equal(back.ready,true);
    assert.deepEqual(back.state.p.items,saved.apparatus.items);
    back.trial.reposition();assert.ok(back.ready);
    back.change('clear');assert.ok(!back.ready);assert.ok(!back.data.notes.some(Boolean));
    lab.trial.reset();assert.ok(!lab.ready);assert.ok(!lab.data.notes.some(Boolean));
  });
  test(q+' ignores non-finite input and rejects invalid positions without discarding validated notes',()=>{
    const data=completed(q).data;
    data.apparatus.items[data.apparatus.selected].x=1e6;
    const a=create(q,data),pos={...a.state.pos};
    assert.equal(a.ready,true);assert.ok(Math.abs(a.state.pos.x)<2);
    a.trial.begin('y');a.trial.move(0,NaN,1);a.trial.preview('y',Infinity);a.trial.finish();
    assert.deepEqual(a.state.pos,pos);
  });
}
test('pausing, leaving and returning do not replace the first oxygen observation with the live reading',()=>{
  const a=create(bell);cover(a,24);a.step(1.01);
  const note=a.data.entries[0];a.step(6);a.change('speed',0);
  const back=create(bell,a.data);back.step(6);
  assert.equal(back.data.entries[0],note);
  back.change('speed',1);back.step(2);
  assert.equal(back.data.entries[0],note);
  back.change('observe');
  assert.notEqual(back.data.entries[0],note);
  const again=create(bell,back.data);again.step(4);
  assert.equal(again.data.entries[0],back.data.entries[0]);
});
test('clearing a populated or paused bench survives reopening until remeasurement',()=>{
  for(const q of [bell,products]){
    const a=create(q),i=q===bell?1:0;
    if(q===bell){cover(a,0);a.step(6);a.change('speed',0);}
    else{insert(a,0);a.step(2);}
    assert.ok(a.data.notes[i]);
    a.change('clear');a.step(2);assert.ok(!a.data.notes.some(Boolean));
    const back=create(q,a.data);back.step(3);assert.ok(!back.data.notes.some(Boolean));
    back.change('speed',2);back.step(.33);
    assert.ok(!back.data.notes.some(Boolean));
    back.change('observe');assert.ok(back.data.notes[i]);
    back.change('clear');back.height(130);back.step(2);
    if(q===bell)assert.ok(back.data.notes[2]);
    else{back.height(62);back.step(1.3);assert.ok(back.data.notes[0]);}
  }
});
test('near-optimal generation is never advertised as reaching the target before it does',()=>{
  const pair=['Wind','Solar'];
  const short=supply(pair,{wind:11,light:900,tilt:0});
  near(short.watts,9.999647266313934);
  assert.equal(short.target,false);
  assert.equal(wattLabel(short),'<10');
  assert.equal(wattLabel(short,1),'<10');
  assert.equal(percentLabel(short),'<100');
  const enough=supply(pair,{wind:11,light:910,tilt:0});
  assert.equal(wattLabel(enough),'10.00');assert.equal(percentLabel(enough),'100.0');
  let borderline=0;
  for(let wind=0;wind<=30;wind++)for(let light=0;light<=1000;light+=10)for(let tilt=0;tilt<=90;tilt++){
    const m=supply(pair,{wind,light,tilt});
    if(!m.target&&m.watts.toFixed(2)==='10.00')borderline++;
    if(m.watts>=9.949&&(!m.target&&(Number(wattLabel(m))>=10||Number(wattLabel(m,1))>=10||Number(percentLabel(m))>=100)))
      assert.fail('Rounded into a passing value at '+[wind,light,tilt].join(','));
  }
  assert.equal(borderline,44);
  assert.equal(oxygenLabel(burn(freshFire(),.2,90)),'>15.00');
  assert.equal(oxygenLabel(burn(freshFire(),0,5)),'15.00');
});
test('the instant that changes a reading may occur after restoring an unfinished trial',()=>{
  const first=create(bell);cover(first);first.step(2);first.change('speed',0);
  const back=create(bell,first.data);back.step(22);assert.ok(!back.data.notes[1]);
  back.change('speed',1);back.step(3.1);assert.ok(back.data.notes[1]);
  const lab=create(products);insert(lab,0);lab.step(.77);lab.change('speed',0);
  const second=create(products,lab.data);second.step(12);near(second.state.p.seconds,.77);
  second.change('speed',1);second.step(.48);assert.ok(second.data.notes[0]);
});
test('rust diffuse photograph matches the credited CC0 image',()=>{
  const file=readFileSync(new URL('../public/art/specimens/rust-coarse-01.jpg',import.meta.url));
  assert.equal(createHash('sha256').update(file).digest('hex'),'369f69eb86a7dcc4e5b6e30b1f3a4da5ce6ba50cf417de937efb4f09101f88d4');
});
