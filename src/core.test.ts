import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import {Simulation,makeObstacleBody} from './simulation';
import { FINISH_ROTOR_OFFSET,activeLabels,defaults,initialPositions,makeTrack,MAPS,parseLabels,rangeLabels,shuffled } from './core';
test('1–999 range validates boundaries and includes every number',()=>{const labels=rangeLabels(1,999);assert.equal(labels.length,999);assert.equal(labels[998],'999');for(const bounds of [[0,100],[1,1000],[9,1],[1.5,4]])assert.throws(()=>rangeLabels(...bounds as [number,number]));});
test('custom entrants reject duplicates and invalid batches',()=>{assert.deepEqual(parseLabels('1, 2\n홍길동'),['1','2','홍길동']);assert.throws(()=>parseLabels('7,7'));assert.throws(()=>parseLabels(''));assert.throws(()=>parseLabels(Array.from({length:1000},(_,i)=>i).join(',')));});
test('winner exclusion leaves 998 unique entrants and supports exhaustion',()=>{const c={...defaults,labels:rangeLabels(1,999),excluded:['17']};assert.equal(activeLabels(c).length,998);assert.ok(!activeLabels(c).includes('17'));assert.equal(activeLabels({...c,excluded:c.labels}).length,0);});
test('999 marbles start inside wide track with no overlap',()=>{const p=initialPositions(rangeLabels(1,999));for(let i=0;i<p.length;i+=2){assert.ok(p[i]>28&&p[i]<1412);assert.ok(p[i+1]<700);for(let j=i+2;j<p.length;j+=2)assert.ok(Math.hypot(p[i]-p[j],p[i+1]-p[j+1])>=18);}});
test('shuffle preserves entrants',()=>{const a=rangeLabels(1,999);assert.deepEqual(shuffled(a).sort(),[...a].sort());assert.equal(a[0],'1');});
test('countdown, pause and resume preserve simulation state',()=>{
 const sim=new Simulation({...defaults,labels:['1']});sim.start();sim.tick();sim.pause();const paused=sim.snapshot();for(let i=0;i<60;i++)sim.tick();assert.deepEqual(sim.snapshot(),paused);sim.resume();for(let i=0;i<180;i++)sim.tick();assert.equal(sim.snapshot().status,'running');sim.pause();const runningPause=sim.snapshot();sim.tick();assert.deepEqual(sim.snapshot(),runningPause);sim.destroy();
});
test('all-excluded batch cannot start',()=>{const sim=new Simulation({...defaults,labels:['1'],excluded:['1']});sim.start();assert.equal(sim.snapshot().status,'ready');assert.equal(sim.snapshot().labels.length,0);sim.destroy();});
for(const map of MAPS)test(`${map.id}: authoritative simulation finishes a 999-marble long race`,()=>{
 const sim=new Simulation({...defaults,map:map.id,length:7200,labels:rangeLabels(1,999)});sim.start();let frame=sim.snapshot();let sawSlowMotion=false;
 for(let tick=0;tick<60*240;tick++){sim.tick();if(tick%30===0){frame=sim.snapshot();if(frame.slowMotion&&frame.status==='running')sawSlowMotion=true;if(frame.status==='finished')break;}}
 assert.equal(frame.status,'finished',`${map.id} should finish within 240 seconds`);assert.ok(frame.winner&&frame.labels.includes(frame.winner));assert.equal(frame.progress,1,'finisher must complete the course');assert.equal(frame.positions.length,1998);assert.ok(sawSlowMotion,'approach enters slow motion before finishing');assert.ok(frame.focusIndex!==null);assert.ok(Math.abs(frame.positions[frame.focusIndex!*2]-720)<6,'winner must pass through the single-file gate');const finished=sim.snapshot();sim.tick();assert.deepEqual(sim.snapshot(),finished);sim.destroy();
});

test('ten courses have distinct layouts and sealed changing corridors',()=>{
 assert.equal(MAPS.length,10);const layouts=new Set<string>();
 for(const map of MAPS){const t=makeTrack(map.id,7200);layouts.add(JSON.stringify(t.obstacles));assert.ok(t.obstacles.some(o=>o.kind==='spinner'));assert.ok(t.obstacles.filter(o=>o.kind==='wall').length>=10);assert.ok(t.obstacles.every(o=>Number.isFinite(o.x)&&Number.isFinite(o.y)&&o.w>0&&o.h>0));}
 assert.equal(layouts.size,10);
 const zig=makeTrack('zigzag',7200);assert.ok(zig.obstacles.filter(o=>o.kind==='wall'&&Math.abs(o.angle)>.25&&Math.abs(o.angle)<1.4).length>=6,'zigzag route must bend sideways repeatedly');
});

test('finish throat admits one marble and blocks two abreast',()=>{
 for(const map of MAPS){const track=makeTrack(map.id,4800);assert.ok(track.gate.width>18&&track.gate.width<36);const neckWalls=track.obstacles.filter(o=>o.kind==='wall'&&o.w===28&&o.h<1000);assert.equal(neckWalls.length,2);const [left,right]=neckWalls.sort((a,b)=>a.x-b.x);assert.equal(right.x-right.w/2-(left.x+left.w/2),track.gate.width);assert.ok(left.y-left.h/2<=track.gate.throatY);assert.ok(left.y+left.h/2>track.finish);}
});
test('slow motion advances every tick at one eighth of selected speed',()=>{
 const sim=new Simulation({...defaults,labels:['1'],length:3200});sim.start();for(let t=0;t<60000&&!sim.snapshot().slowMotion;t++)sim.tick();const before=sim.snapshot();assert.ok(before.slowMotion);assert.equal(before.status,'running');for(let i=0;i<12;i++){const previous=sim.snapshot().elapsed;sim.tick();assert.ok(sim.snapshot().elapsed>previous,'physics must advance on every slow-motion tick');}const after=sim.snapshot();assert.ok(Math.abs(after.elapsed-before.elapsed-0.05)<1e-6);sim.destroy();
});

test('every finish has a rotating gate immediately above the single-file entrance',()=>{
 for(const map of MAPS){const track=makeTrack(map.id,4800);const gate=track.obstacles.find(o=>o.kind==='spinner'&&o.x===track.gate.x&&o.y===track.finish-FINISH_ROTOR_OFFSET);assert.ok(gate?.spin&&gate.spin<0,'finish rotor turns in reverse');assert.ok(gate.y<track.gate.throatY);assert.ok(gate.w>track.gate.width);assert.ok(gate.y+gate.w/2>track.gate.throatY);}
});

test('every course interrupts falling lanes with spring pads and round bumpers',()=>{
 for(const map of MAPS){const track=makeTrack(map.id,7200);const springs=track.obstacles.filter(o=>o.kind==='bumper');assert.ok(springs.length>=10);assert.ok(springs.some(o=>o.radius));assert.ok(springs.some(o=>!o.radius));for(const o of springs)assert.ok(o.y<track.gate.approachY);}
});
test('spring bumper physically reverses a falling marble upward',()=>{
 const track=makeTrack('switchback',7200),shape=track.obstacles.find(o=>o.kind==='bumper'&&o.radius)!;
 const engine=Matter.Engine.create();engine.gravity.y=0;
 const bumper=makeObstacleBody(shape),ball=Matter.Bodies.circle(shape.x,shape.y-shape.radius!-60,9,{restitution:0.48,frictionAir:0});
 Matter.Body.setVelocity(ball,{x:0,y:6});Matter.Composite.add(engine.world,[bumper,ball]);let rebound=0;
 for(let i=0;i<30;i++){Matter.Engine.update(engine,1000/60);rebound=Math.min(rebound,ball.velocity.y);}
 assert.ok(rebound< -6,'spring impact must bounce upward faster than the incoming speed');Matter.Composite.clear(engine.world,false);Matter.Engine.clear(engine);
});

test('10,800 ultra-long course finishes with 999 entrants and preserves the finale',()=>{
 const sim=new Simulation({...defaults,map:'chaos',length:10800,labels:rangeLabels(1,999)});sim.start();let frame=sim.snapshot();
 for(let tick=0;tick<60*300;tick++){sim.tick();if(tick%30===0){frame=sim.snapshot();if(frame.status==='finished')break;}}
 assert.equal(frame.status,'finished');assert.ok(frame.slowMotion);assert.equal(frame.progress,1);assert.ok(frame.focusIndex!==null);assert.ok(Math.abs(frame.positions[frame.focusIndex!*2]-720)<6);sim.destroy();
});

test('chaos follows a narrow tower of slanted pegs, circles, gates and rotating crosses',()=>{
 const track=makeTrack('chaos',7200);
 assert.equal(track.obstacles.filter(o=>o.kind==='ramp'&&o.w===960).length,0);
 assert.ok(track.obstacles.filter(o=>o.kind==='bumper'&&o.radius).length>=15);
 assert.ok(track.obstacles.filter(o=>o.kind==='bumper'&&o.w===38&&o.h===11).length>=25);
 assert.ok(track.obstacles.some(o=>o.kind==='wall'&&o.x===300&&o.angle===Math.PI/2));
 const crosses=track.obstacles.filter(o=>o.kind==='spinner'&&o.y<track.finish-FINISH_ROTOR_OFFSET);
 assert.ok(crosses.length>=12);
 assert.ok(crosses.every(a=>crosses.some(b=>a!==b&&a.x===b.x&&a.y===b.y&&Math.abs(a.angle-b.angle)>1)));
 const finalRotor=track.obstacles.find(o=>o.kind==='spinner'&&o.y===track.finish-FINISH_ROTOR_OFFSET);
 assert.ok(finalRotor?.spin&&finalRotor.spin<0);
});
