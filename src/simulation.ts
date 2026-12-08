import Matter from 'matter-js';
import {SLOW_MOTION_FACTOR,FINALE_DISTANCE,FINISH_GATE_WIDTH,MARBLE_RADIUS,activeLabels,initialPositions,makeTrack,shuffled,type Config,type Frame,type Status,type Obstacle} from './core';
const {Engine,Bodies,Body,Composite}=Matter;
export function makeObstacleBody(o:Obstacle):Matter.Body {
 const options={isStatic:true,angle:o.angle,restitution:o.kind==='bumper'?1.35:0.65,friction:o.kind==='bumper'?0:0.025};
 const body=o.radius?Bodies.circle(o.x,o.y,o.radius,options):Bodies.rectangle(o.x,o.y,o.w,o.h,options);
 // Matter.setStatic resets material properties; restore the collision material
 // after construction so spring surfaces retain their intended restitution.
 body.restitution=options.restitution;body.friction=options.friction;
 return body;
}
/** Single authoritative fixed-step simulation, shared by the worker and integration tests. */
export class Simulation {
 private engine=Engine.create({enableSleeping:true});
 private config:Config;
 private balls:Matter.Body[]=[];
 private rotors:{body:Matter.Body;speed:number}[]=[];
 private labels:string[]=[];
 private stuck:number[]=[];
 private status:Status='ready';
 private previous:Status='running';
 private elapsed=0;
 private countdown=3;
 private winner:string|null=null;
 private stepBudget=0;
 private finale=false;
 private focusIndex:number|null=null;
 constructor(config:Config,private round=1){
  this.config=structuredClone(config);this.engine.gravity.y=0.8;this.engine.positionIterations=3;this.engine.velocityIterations=3;
  this.labels=shuffled(activeLabels(config));const track=makeTrack(config.map,config.length);
  for(const o of track.obstacles){const b=makeObstacleBody(o);Composite.add(this.engine.world,b);if(o.spin)this.rotors.push({body:b,speed:o.spin});}
  const p=initialPositions(this.labels);this.balls=this.labels.map((label,i)=>Bodies.circle(p[i*2],p[i*2+1],9,{label,restitution:0.48,friction:0.015,frictionAir:0.002,sleepThreshold:90}));Composite.add(this.engine.world,this.balls);this.stuck=this.labels.map(()=>0);
 }
 get state(){return this.status;}
 start(){if(this.status==='ready'&&this.balls.length)this.status='countdown';}
 pause(){if(this.status==='running'||this.status==='countdown'){this.previous=this.status;this.status='paused';}}
 resume(){if(this.status==='paused')this.status=this.previous;}
 setSpeed(speed:number){if([0.5,1,2,3].includes(speed))this.config.speed=speed;}
 tick(){
  if(this.status==='countdown'){this.countdown-=1/60;if(this.countdown<=0){this.countdown=0;this.status='running';}return;}
  if(this.status!=='running')return;
  // Advance every display tick during the finale. Small physics time steps
  // slow real motion smoothly instead of freezing marbles between updates.
  if(this.finale){this.step(this.config.speed*SLOW_MOTION_FACTOR);return;}
  this.stepBudget+=this.config.speed;
  while(this.stepBudget>=1&&this.status==='running'){
   this.stepBudget--;const wasFinale=this.finale;this.step();
   if(!wasFinale&&this.finale){this.stepBudget=0;break;}
  }
 }
 private step(timeScale=1){
  const before=this.balls.map(b=>b.position.y);
  for(const b of this.balls){const vx=Math.max(-14,Math.min(14,b.velocity.x)),vy=Math.max(-9,Math.min(8.5,b.velocity.y));if(vx!==b.velocity.x||vy!==b.velocity.y)Body.setVelocity(b,{x:vx,y:vy});}
  for(const r of this.rotors){Body.setAngle(r.body,r.body.angle+r.speed*timeScale);Body.setAngularVelocity(r.body,r.speed*timeScale);}
  Engine.update(this.engine,1000/60*timeScale);this.elapsed+=timeScale/60;
  const finish=this.config.length-180;let leadY=-Infinity,leadIndex:number|null=null;const crossed:{index:number;fraction:number}[]=[];
  this.balls.forEach((b,i)=>{
   // Release a marble that rests on the exact apex of a bumper.
   if(Math.hypot(b.velocity.x,b.velocity.y)<0.35)this.stuck[i]+=timeScale;else this.stuck[i]=0;
   if(this.stuck[i]>120){Body.applyForce(b,b.position,{x:(i%2?1:-1)*0.0025,y:-0.0005});this.stuck[i]=0;}
   if(b.position.x<35||b.position.x>1405){Body.setPosition(b,{x:Math.max(38,Math.min(1402,b.position.x)),y:b.position.y});Body.setVelocity(b,{x:0,y:Math.max(1,b.velocity.y)});}
   if(b.position.y>leadY){leadY=b.position.y;leadIndex=i;}
   if(before[i]<finish&&b.position.y>=finish&&Math.abs(b.position.x-720)<=FINISH_GATE_WIDTH/2-MARBLE_RADIUS+1.5)crossed.push({index:i,fraction:(finish-before[i])/(b.position.y-before[i])});
  });
  this.focusIndex=leadIndex;if(leadY>=finish-FINALE_DISTANCE)this.finale=true;
  if(crossed.length){crossed.sort((a,b)=>a.fraction-b.fraction);this.focusIndex=crossed[0].index;this.winner=this.labels[this.focusIndex];this.status='finished';}
 }
 snapshot():Frame{return {positions:this.balls.flatMap(b=>[b.position.x,b.position.y]),labels:this.labels,status:this.status,elapsed:this.elapsed,countdown:Math.ceil(this.countdown),winner:this.winner,round:this.round,slowMotion:this.finale,focusIndex:this.focusIndex,progress:Math.max(0,Math.min(1,(Math.max(100,...this.balls.map(b=>b.position.y))-100)/(this.config.length-280))) };}
 destroy(){Composite.clear(this.engine.world,false);Engine.clear(this.engine);}
}
