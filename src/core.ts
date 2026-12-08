export type MapId = 'switchback' | 'pinball' | 'orbit' | 'cascade' | 'chaos';
export interface Config { map: MapId; length: number; speed: number; labels: string[]; excluded: string[]; autoExclude: boolean; showLabels: boolean }
export interface Obstacle { x:number; y:number; w:number; h:number; angle:number; radius?:number; spin?:number; kind:'wall'|'ramp'|'pin'|'spinner'|'bumper' }
export const MARBLE_RADIUS=9;
export const FINISH_GATE_WIDTH=26;
export const FINALE_DISTANCE=420;
export const SLOW_MOTION_FACTOR=0.125;
export const FINISH_ROTOR_OFFSET=230;
export const FINISH_THROAT_OFFSET=130;
export interface Track { width:number; height:number; finish:number; gate:{x:number;width:number;approachY:number;throatY:number}; obstacles:Obstacle[] }
export type Status = 'ready'|'countdown'|'running'|'paused'|'finished';
export interface Result { label:string; round:number; elapsed:number; map:MapId; at:string }
export interface Frame { positions: number[]; labels: string[]; status:Status; elapsed:number; countdown:number; winner:string|null; progress:number; round:number; slowMotion:boolean; focusIndex:number|null }
export const MAPS = [
 {id:'switchback',name:'스위치백',en:'SWITCHBACK',desc:'엇갈린 경사로, 마지막까지 뒤집히는 순위',color:'#c9fa75'},
 {id:'pinball',name:'핀볼 가든',en:'PINBALL GARDEN',desc:'수많은 범퍼 사이를 튕기는 예측 불가 레이스',color:'#b5a0ff'},
 {id:'orbit',name:'오비트',en:'ORBIT',desc:'회전하는 풍차를 통과하는 아슬아슬한 순간',color:'#ffbb7b'},
 {id:'cascade',name:'캐스케이드',en:'CASCADE',desc:'계단처럼 흐르는 긴 폭포 코스',color:'#79d9ed'},
 {id:'chaos',name:'카오스 믹스',en:'CHAOS MIX',desc:'사선 핀·원형 범퍼·십자 회전 게이트가 이어지는 롱 핀볼',color:'#fa96b7'}
] as const;
export const defaults:Config = {map:'switchback',length:7200,speed:2,labels:Array.from({length:100},(_,i)=>String(i+1)),excluded:[],autoExclude:true,showLabels:true};
export function rangeLabels(start:number,end:number):string[]{
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end>999||end<start) throw new Error('번호는 1~999 사이에서 시작 번호 ≤ 끝 번호로 입력해 주세요.');
 return Array.from({length:end-start+1},(_,i)=>String(start+i));
}
export function parseLabels(input:string):string[]{
 const labels=input.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);
 if(!labels.length) throw new Error('참가 번호 또는 이름을 입력해 주세요.');
 if(labels.length>999) throw new Error('한 번에 최대 999명까지 참가할 수 있어요.');
 if(new Set(labels).size!==labels.length) throw new Error('중복된 번호 또는 이름이 있어요. 고유하게 입력해 주세요.');
 if(labels.some(s=>s.length>24)) throw new Error('이름은 24자 이내로 입력해 주세요.');
 return labels;
}
export function activeLabels(c:Config){return c.labels.filter(s=>!c.excluded.includes(s));}
export function shuffled<T>(items:T[]):T[]{
 const a=[...items]; const values=new Uint32Array(Math.max(1,a.length)); crypto.getRandomValues(values);
 for(let i=a.length-1;i>0;i--){const j=values[i]%(i+1); [a[i],a[j]]=[a[j],a[i]];} return a;
}
export function makeTrack(id:MapId,height:number):Track{
 const width=1440,finish=height-180; const obstacles:Obstacle[]=[];
 const rect=(x:number,y:number,w:number,h:number,angle=0,kind:Obstacle['kind']='ramp',spin?:number)=>obstacles.push({x,y,w,h,angle,kind,spin});
 const pin=(x:number,y:number,radius:number)=>obstacles.push({x,y,w:radius*2,h:radius*2,angle:0,radius,kind:'pin'});
 rect(14,height/2,28,height,0,'wall');rect(width-14,height/2,28,height,0,'wall');rect(width/2,-20,width,30,0,'wall');
 if(id==='chaos'){
  // Reference-inspired narrow pinball tower: layered gates, pegs and crosses.
  const left=300,right=1140,boardStart=980,boardEnd=finish-900;
  const rail=(x1:number,y1:number,x2:number,y2:number)=>{
   rect((x1+x2)/2,(y1+y2)/2,Math.hypot(x2-x1,y2-y1),24,Math.atan2(y2-y1,x2-x1),'wall');
   obstacles.push({x:x2,y:y2,w:24,h:24,angle:0,radius:12,kind:'wall'});
  };
  rail(14,700,left,boardStart);rail(width-14,700,right,boardStart);
  rail(left,boardStart,left,boardEnd);rail(right,boardStart,right,boardEnd);
  rail(left,boardEnd,14,boardEnd+1);rail(right,boardEnd,width-14,boardEnd+1);
  const round=(x:number,y:number,radius:number)=>obstacles.push({x,y,w:radius*2,h:radius*2,angle:0,radius,kind:'bumper'});
  const cross=(x:number,y:number,size:number,spin:number)=>{
   rect(x,y,size,18,0,'spinner',spin);rect(x,y,size,18,Math.PI/2,'spinner',spin);
  };
  const pins=(y:number,reverse:boolean)=>{
   for(let col=0;col<7;col++)rect(left+80+col*113,y,38,11,(col%2===0)!==reverse?.72:-.72,'bumper');
  };
  for(let level=0,y=boardStart+180;y<boardEnd-180;level++,y+=1180){
   const fits=(offset:number)=>y+offset<boardEnd-90;
   if(level%2===0){
    for(const x of [490,720,950])round(x,y,40);
    if(fits(180)){
     rect(470,y+180,300,22,.06,'bumper');rect(970,y+180,300,22,-.06,'bumper');round(720,y+180,38);
    }
    if(fits(360))pins(y+360,false);
    if(fits(560)){
     rect(470,y+560,300,22,.05,'bumper');rect(970,y+560,300,22,-.05,'bumper');cross(720,y+560,210,level%4===0?.025:-.025);
    }
    if(fits(780))pins(y+780,true);
    if(fits(1000)){
     rect(490,y+1000,350,26,.08,'bumper');rect(950,y+1000,350,26,-.08,'bumper');
     rect(720,y+1000,42,42,Math.PI/4,'bumper');
    }
   }else{
    for(let col=0;col<5;col++)round(left+90+col*165,y,37);
    if(fits(210)){
     cross(left+30,y+210,190,.025);cross(right-30,y+210,190,-.025);
     rect(720,y+210,280,22,0,'bumper');round(480,y+210,36);round(960,y+210,36);
    }
    if(fits(420)){
     rect(470,y+420,300,22,.06,'bumper');rect(970,y+420,300,22,-.06,'bumper');cross(720,y+420,220,-.027);
    }
    if(fits(630))pins(y+630,level%4===1);
    if(fits(850)){
     cross(460,y+850,190,.024);cross(980,y+850,190,-.024);rect(720,y+850,260,22,0,'bumper');
    }
    if(fits(1050))pins(y+1050,false);
   }
  }
  // Three rotating crosses feed the final single-file rotating gate.
  cross(560,finish-650,175,-.026);cross(880,finish-650,175,.026);
  cross(720,finish-440,180,-.029);
 }else for(let row=0,y=880;y<finish-1250;y+=360,row++){
  const type=id;
  const left=row%2===0;
  // These baffles extend through the boundary walls: no marble-sized edge gaps.
  // Every course alternates the open lane, so the outside edge is never a shortcut.
  rect(left?390:1050,y+100,960,24,left?0.32:-0.32);
  // Wall-anchored spring pads interrupt the outside falling lane. Round
  // bumpers split the remaining opening and rebound marbles back into play.
  rect(left?1290:150,y+285,360,24,left?-0.35:0.35,'bumper');
  obstacles.push({x:left?1000:440,y:y+290,w:72,h:72,angle:0,radius:36,kind:'bumper'});
  if(type==='switchback'){
   rect(left?1120:320,y+120,330,23,0.4,'spinner',left?0.012:-0.012);
   pin(left?1020:420,y-70,38);
  }
  if(type==='pinball'){
   for(let col=0;col<7;col++)pin(160+col*178+(row%2?40:0),y-95,24+(col%3)*5);
   rect(left?1120:320,y+130,270,24,0.5,'spinner',left?-0.015:0.015);
  }
  if(type==='orbit'){
   rect(left?1110:330,y+95,390,26,0.3,'spinner',left?0.019:-0.019);
   rect(720,y-100,280,22,0.8,'spinner',left?-0.013:0.013);
  }
  if(type==='cascade'){
   rect(left?1080:360,y-70,240,22,left?-0.3:0.3);
   rect(left?1150:290,y+155,260,24,0.2,'spinner',left?0.011:-0.011);
   pin(720,y-100,32);
  }
 }

 // A sealed funnel feeds a single-file throat. Its 26px width admits one
 // 18px marble, but is narrower than two diameters (36px).
 const throatY=finish-FINISH_THROAT_OFFSET,approachY=finish-900;
 const half=FINISH_GATE_WIDTH/2,wall=28;
 const leftX=width/2-half-wall/2,rightX=width/2+half+wall/2;
 const segment=(x1:number,y1:number,x2:number,y2:number)=>rect((x1+x2)/2,(y1+y2)/2,Math.hypot(x2-x1,y2-y1),wall,Math.atan2(y2-y1,x2-x1),'wall');
 segment(14,approachY,leftX,throatY);segment(width-14,approachY,rightX,throatY);
 rect(leftX,(throatY+height+100)/2,wall,height+100-throatY,0,'wall');
 rect(rightX,(throatY+height+100)/2,wall,height+100-throatY,0,'wall');
 // A rotating gate intermittently closes the funnel mouth before the throat.
 rect(width/2,finish-FINISH_ROTOR_OFFSET,210,20,0,'spinner',-0.035);
 const sideWidth=width/2-half;
 rect(sideWidth/2,finish+12,sideWidth,24,0,'wall');
 rect(width-sideWidth/2,finish+12,sideWidth,24,0,'wall');
 return {width,height,finish,gate:{x:width/2,width:FINISH_GATE_WIDTH,approachY,throatY},obstacles};
}
export function initialPositions(labels:string[]):number[]{
 const cols=Math.min(44,Math.max(1,labels.length)),spacing=30;const out:number[]=[];
 labels.forEach((_,i)=>out.push(720-(cols-1)*spacing/2+(i%cols)*spacing,100+Math.floor(i/cols)*23));return out;
}
