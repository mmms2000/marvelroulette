import { makeTrack, MAPS, type Config, type Frame, type Track } from './core';
export class Renderer {
 private ctx:CanvasRenderingContext2D;private frame:Frame|null=null;private track:Track;private config:Config;private camera=0;private cameraX=720;private zoom=1;private raf=0;private resize:ResizeObserver;private tick=0;private labelIndices=new Set<number>();private width=1;private height=1;
 constructor(private canvas:HTMLCanvasElement,config:Config){this.ctx=canvas.getContext('2d')!;this.config=config;this.track=makeTrack(config.map,config.length);this.resize=new ResizeObserver(()=>this.fit());this.resize.observe(canvas);this.fit();this.draw=this.draw.bind(this);this.raf=requestAnimationFrame(this.draw);}
 setConfig(config:Config){this.config=config;this.track=makeTrack(config.map,config.length);this.camera=0;this.cameraX=720;this.zoom=1;}
 setFrame(frame:Frame){this.frame=frame;if(frame.labels.length>150){this.labelIndices=new Set(frame.labels.map((_,i)=>i).sort((a,b)=>frame.positions[b*2+1]-frame.positions[a*2+1]).slice(0,16));}}
 destroy(){cancelAnimationFrame(this.raf);this.resize.disconnect();}
 private fit(){const r=this.canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);this.width=r.width;this.height=r.height;this.canvas.width=r.width*d;this.canvas.height=r.height*d;this.ctx.setTransform(d,0,0,d,0,0);}
 private draw(){this.raf=requestAnimationFrame(this.draw);const c=this.ctx,w=this.width,h=this.height;if(!w||!h)return;this.tick++;
 c.fillStyle='#141b20';c.fillRect(0,0,w,h);const f=this.frame;const positions=f?.positions??[];
 const baseScale=Math.min(w/1540,h/800);
 const focused=f?.slowMotion&&f.focusIndex!==null&&f.focusIndex!==undefined;
 this.zoom+=((focused?3.4:1)-this.zoom)*0.045;
 const scale=baseScale*this.zoom,viewH=h/scale,viewW=w/scale;
 const lead=Math.max(150,...positions.filter((_,i)=>i%2===1));
 const focusX=focused?positions[f!.focusIndex!*2]:720;
 const focusY=focused?positions[f!.focusIndex!*2+1]:lead;
 const target=f?.status==='ready'||f?.status==='countdown'?0:Math.min(this.track.height-viewH+100,Math.max(0,focusY-viewH*(focused?0.48:0.62)));
 this.camera+=(target-this.camera)*0.09;
 this.cameraX+=(Math.max(viewW/2,Math.min(this.track.width-viewW/2,focusX))-this.cameraX)*0.09;
 if(viewW>this.track.width)this.cameraX=720;
 c.save();c.translate(w/2-this.cameraX*scale,-this.camera*scale+45);c.scale(scale,scale);
 const top=Math.max(0,this.camera-100),bottom=this.camera+viewH;
 c.strokeStyle='#ffffff07';c.lineWidth=1;
 for(let y=Math.floor(top/80)*80;y<bottom;y+=80){c.beginPath();c.moveTo(0,y);c.lineTo(1440,y);c.stroke();}for(let x=0;x<=1440;x+=80){c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();}
 const accent=MAPS.find(m=>m.id===this.config.map)!.color;
 c.fillStyle='#a8b9c6';c.font='500 20px monospace';c.textAlign='left';c.fillText('STARTING GRID  /  1,440 WIDE',65,50);c.fillStyle='#ffffff05';c.fillRect(35,65,1370,615);
 c.setLineDash([12,12]);c.strokeStyle='#ffffff25';c.beginPath();c.moveTo(35,700);c.lineTo(1405,700);c.stroke();c.setLineDash([]);
 for(const o of this.track.obstacles){const extent=o.radius??Math.hypot(o.w,o.h)/2;if(o.y+extent<top||o.y-extent>bottom)continue;c.save();c.translate(o.x,o.y);c.rotate(o.angle+(o.spin?o.spin*(f?.elapsed??0)*60:0));c.fillStyle=o.kind==='wall'?'#708590':o.kind==='bumper'?(this.config.map==='chaos'&&o.radius?'#172127':'#6fdfed'):o.kind==='pin'?'#7a719c':o.kind==='spinner'?(this.config.map==='chaos'?'#6fefef':accent):'#718d89';c.strokeStyle=o.kind==='wall'?'#60717d':'#ffffff32';c.lineWidth=2;c.beginPath();if(o.radius)c.arc(0,0,o.radius,0,Math.PI*2);else c.roundRect(-o.w/2,-o.h/2,o.w,o.h,Math.min(10,o.h/2));if(this.config.map==='chaos'&&o.kind==='bumper'&&o.radius){c.strokeStyle='#eaff58';c.lineWidth=3;}c.fill();c.stroke();if(o.kind==='bumper'){
  c.strokeStyle=this.config.map==='chaos'&&o.radius?'#eaff58':'#d5fcff';c.lineWidth=3;
  if(o.radius){c.beginPath();c.arc(0,0,o.radius*0.65,0,Math.PI*2);c.stroke();c.fillStyle='#214c58';c.beginPath();c.arc(0,0,o.radius*0.28,0,Math.PI*2);c.fill();}
  else if(o.w>=140){for(const x of [-o.w*.28,0,o.w*.28]){c.beginPath();c.moveTo(x-10,4);c.lineTo(x,-5);c.lineTo(x+10,4);c.stroke();}}
 }if(o.spin){c.fillStyle=this.config.map==='chaos'?'#6fefef':'#192326';c.beginPath();if(this.config.map==='chaos'){c.moveTo(0,-22);c.lineTo(22,0);c.lineTo(0,22);c.lineTo(-22,0);c.closePath();}else c.arc(0,0,9,0,Math.PI*2);c.fill();}c.restore();}
 // Finish is a real world-space line, not a preselected random winner.
 if(this.track.finish<bottom+100){
  const gate=this.track.gate,left=gate.x-gate.width/2;
  c.fillStyle=accent;c.fillRect(left,this.track.finish-2,gate.width,4);
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){c.fillStyle=(i+j)%2?'#eaf3e5':'#26312c';c.fillRect(left+i*gate.width/4,this.track.finish+3+j*6.5,gate.width/4,6.5);}
  c.font='bold 22px sans-serif';c.fillStyle=accent;c.textAlign='center';c.fillText('FINISH',gate.x,this.track.finish+55);
 }

 const n=f?.labels.length??0;for(let i=0;i<n;i++){const x=positions[i*2],y=positions[i*2+1];if(y<top-30||y>bottom+50)continue;const hue=(Number(f?.labels[i])||i*17)*137.508%360;if(focused&&i===f!.focusIndex){c.strokeStyle=accent;c.lineWidth=2/scale;c.beginPath();c.arc(x,y,15,0,Math.PI*2);c.stroke();}c.beginPath();c.arc(x,y,9,0,Math.PI*2);c.fillStyle=`hsl(${hue} 78% 68%)`;c.fill();c.strokeStyle='#ffffff85';c.lineWidth=1;c.stroke();if(this.config.showLabels&&(n<=150||this.labelIndices.has(i))){c.font='600 16px sans-serif';c.textAlign='center';c.fillStyle='#f4f7fa';c.fillText(f!.labels[i].length>8?f!.labels[i].slice(0,8)+'…':f!.labels[i],x,y-16);}}
 c.restore();
 if(focused&&f?.status!=='finished'){
  c.fillStyle='#141b20df';c.fillRect(w/2-110,55,220,30);c.fillStyle=accent;c.font='600 11px sans-serif';c.textAlign='center';c.fillText('FINAL MOMENT · SLOW MOTION',w/2,74);
 }
 // Whole-course progress strip.
 const px=w-20,py=65,ph=h-110;c.fillStyle='#ffffff12';c.fillRect(px,py,2,ph);c.fillStyle=accent;c.fillRect(px-1,py,4,Math.max(4,ph*(f?.progress??0)));c.beginPath();c.arc(px+1,py+ph*(f?.progress??0),4,0,Math.PI*2);c.fill();
 }
}
