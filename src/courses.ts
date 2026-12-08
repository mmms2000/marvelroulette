import type {MapId,Obstacle} from './core';
type Motif='zigzag'|'pegs'|'orbit'|'stairs'|'fork'|'split'|'bounce'|'teeth';
interface Profile {centers:number[];widths:number[];motifs:Motif[];spacing:number}
const profiles:Record<Exclude<MapId,'chaos'>,Profile>={
 switchback:{centers:[720,530,910,590,980,650,440],widths:[1050,850,800,950,760,980],motifs:['zigzag','fork','zigzag','teeth','split','stairs'],spacing:740},
 pinball:{centers:[720,780,600,850,680,720],widths:[1000,850,1050,900,1100],motifs:['pegs','bounce','teeth','pegs','fork','orbit'],spacing:700},
 orbit:{centers:[720,620,850,650,780],widths:[1000,880,1020,840],motifs:['orbit','split','orbit','teeth','fork','bounce'],spacing:760},
 cascade:{centers:[720,920,600,1000,520,800],widths:[1050,800,950,720,850],motifs:['stairs','bounce','split','stairs','fork','teeth'],spacing:780},
 zigzag:{centers:[720,430,1010,440,990,470,950],widths:[1000,560,560,620,580,660],motifs:['zigzag','teeth','zigzag','stairs','zigzag','fork'],spacing:800},
 labyrinth:{centers:[720,570,850,650,910,580],widths:[1080,900,1000,850,940],motifs:['fork','split','zigzag','fork','teeth','split'],spacing:860},
 rebound:{centers:[720,900,560,860,610,950],widths:[1050,820,940,850,980],motifs:['bounce','pegs','bounce','stairs','teeth','orbit'],spacing:740},
 twinfall:{centers:[720,650,790,620,830],widths:[1100,1000,1040,1000],motifs:['split','fork','split','orbit','split','bounce'],spacing:850},
 gauntlet:{centers:[720,980,450,850,570,980,520],widths:[1050,680,700,1000,760,640],motifs:['teeth','orbit','zigzag','fork','bounce','split','pegs','stairs'],spacing:760}
};
/** All sections use a sealed, piecewise-linear corridor. Obstacle positions
 * follow that corridor, so bends cannot leave open shortcuts outside it. */
export function buildCourse(id:Exclude<MapId,'chaos'>,finish:number,out:Obstacle[]){
 const profile=profiles[id],start=940,end=finish-1120;
 const count=Math.max(3,Math.round((end-start)/profile.spacing));
 const weights=Array.from({length:count},(_,i)=>[1,.86,1.19,.95,1.12,.91][(i+id.length)%6]);
 const total=weights.reduce((a,b)=>a+b,0);
 const nodes:{y:number;c:number;w:number}[]=[{y:start,c:720,w:profile.widths[0]}];
 let y=start;
 for(let i=0;i<count;i++){
  y+=(end-start)*weights[i]/total;
  const c=profile.centers[(i+1)%profile.centers.length];
  const w=Math.min(profile.widths[(i+1)%profile.widths.length],2*Math.min(c-80,1360-c));
  nodes.push({y:i===count-1?end:y,c,w});
 }
 const at=(y:number)=>{
  const i=Math.max(0,nodes.findIndex((p,j)=>j<nodes.length-1&&y<=nodes[j+1].y));
  const a=nodes[i],b=nodes[Math.min(i+1,nodes.length-1)],t=Math.max(0,Math.min(1,(y-a.y)/(b.y-a.y||1)));
  return {c:a.c+(b.c-a.c)*t,w:a.w+(b.w-a.w)*t};
 };
 const x=(u:number,y:number)=>{const a=at(y);return a.c+u*a.w/2;};
 const rect=(cx:number,cy:number,w:number,h:number,angle=0,kind:Obstacle['kind']='bumper',spin?:number)=>out.push({x:cx,y:cy,w,h,angle,kind,spin});
 const round=(cx:number,cy:number,r:number,kind:Obstacle['kind']='bumper')=>out.push({x:cx,y:cy,w:r*2,h:r*2,angle:0,radius:r,kind});
 const line=(x1:number,y1:number,x2:number,y2:number,kind:Obstacle['kind']='wall',h=24)=>rect((x1+x2)/2,(y1+y2)/2,Math.hypot(x2-x1,y2-y1),h,Math.atan2(y2-y1,x2-x1),kind);
 const rail=(x1:number,y1:number,x2:number,y2:number)=>{line(x1,y1,x2,y2);round(x2,y2,12,'wall');};
 rail(14,700,x(-1,start),start);rail(1426,700,x(1,start),start);
 for(let i=0;i<nodes.length-1;i++){
  const a=nodes[i],b=nodes[i+1];
  rail(a.c-a.w/2,a.y,b.c-b.w/2,b.y);rail(a.c+a.w/2,a.y,b.c+b.w/2,b.y);
 }
 rail(x(-1,end),end,14,finish-900);rail(x(1,end),end,1426,finish-900);
 const cross=(u:number,y:number,size:number,spin:number)=>{
  rect(x(u,y),y,size,18,0,'spinner',spin);rect(x(u,y),y,size,18,Math.PI/2,'spinner',spin);
 };
 const gate=(y:number,u:number,gap:number)=>{
  const middle=x(u,y);
  line(x(-1,y-65)-14,y-65,middle-gap/2,y,'ramp',22);
  line(middle+gap/2,y,x(1,y-65)+14,y-65,'ramp',22);
 };
 const slalom=(y:number,left:boolean,drop:number)=>{
  const a=left?-1:1,b=left?.33:-.33;
  line(x(a*1.04,y),y,x(b,y+drop),y+drop,'ramp',24);
 };
 for(let i=0;i<count;i++){
  const top=nodes[i].y,h=nodes[i+1].y-top;
  const yy=(f:number)=>top+h*f;
  const motif=profile.motifs[i%profile.motifs.length],sign=i%2?1:-1;
  // Irregular contour spacing, mirrored motifs and varied radii avoid a
  // repeated ladder even when the same type of obstacle reappears later.
  if(motif==='zigzag'){
   for(let j=0;j<3;j++){
    const y=yy(.08+j*.3),left=(i+j)%2===0;
    slalom(y,left,h*.13);
    round(x(left?.73:-.73,y+h*.2),y+h*.2,25+(i+j)%3*6);
   }
   cross(sign*.62,yy(.38),100,sign*.027);
  }
  if(motif==='pegs'){
   for(let row=0;row<3;row++)for(let col=0;col<5;col++){
    const y=yy(.15+row*.235)+(col%2)*18;
    round(x(-.75+col*.375,y),y,24+(i+row+col)%3*6);
   }
   for(let col=0;col<5;col++)rect(x(-.72+col*.36,yy(.79)),yy(.79),36,11,col%2?.7:-.7);
   gate(yy(.94),sign*.25,110);
  }
  if(motif==='orbit'){
   cross(-.55,yy(.2),145,.029);cross(.55,yy(.35),145,-.032);
   cross(0,yy(.62),180,sign*.026);
   round(x(-.55,yy(.7)),yy(.7),36);round(x(.55,yy(.77)),yy(.77),30);
   gate(yy(.94),sign*.35,130);
  }
  if(motif==='stairs'){
   for(let j=0;j<4;j++){
    const y=yy(.1+j*.2),left=(i+j)%2===0;
    line(x(left?-1.04:1.04,y),y,x(left?-.05:.05,y+h*.09),y+h*.09,'bumper',24);
    round(x(left?.65:-.65,y+h*.12),y+h*.12,28+(j%2)*12);
   }
   cross(0,yy(.89),110,-sign*.029);
  }
  if(motif==='fork'){
   const y=yy(.4),w=Math.min(145,at(y).w*.16);
   rect(x(sign*.12,y),y,w,h*.3,Math.PI/4,'wall');
   cross(-.6,yy(.17),110,.025);cross(.6,yy(.18),110,-.025);
   round(x(-.6,yy(.65)),yy(.65),38);round(x(.6,yy(.68)),yy(.68),42);
   gate(yy(.94),-sign*.32,120);
  }
  if(motif==='split'){
   const y1=yy(.08),y2=yy(.57);
   line(x(0,y1),y1,x(0,y2),y2,'wall',24);
   for(const u of [-.5,.5]){
    round(x(u,yy(.22)),yy(.22),34);cross(u,yy(.47),110,u>0?-.03:.03);
   }
   slalom(yy(.69),i%2===0,h*.12);
   round(x(sign*.62,yy(.9)),yy(.9),34);
  }
  if(motif==='bounce'){
   for(let j=0;j<3;j++){
    const y=yy(.16+j*.25),side=(i+j)%2?1:-1;
    rect(x(side*.48,y),y,Math.min(220,at(y).w*.33),24,side*-.32);
    round(x(-side*.4,y+h*.12),y+h*.12,42+(j%2)*12);
   }
   gate(yy(.94),sign*.25,140);
  }
  if(motif==='teeth'){
   for(let row=0;row<3;row++)for(let col=0;col<6;col++){
    const y=yy(.15+row*.22),u=-.78+col*.312;
    rect(x(u,y),y,48,13,(row+col+i)%2?.8:-.8);
   }
   round(x(sign*.5,yy(.78)),yy(.78),42);
   cross(0,yy(.84),130,sign*.033);gate(yy(.98),-sign*.2,95);
  }
 }
}
