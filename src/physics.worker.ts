import {Simulation} from './simulation';
let simulation:Simulation|null=null;
function send(){if(simulation)postMessage({type:'frame',frame:simulation.snapshot()});}
onmessage=e=>{
 const m=e.data;
 if(m.type==='init'){simulation?.destroy();simulation=new Simulation(m.config,m.round);}
 if(m.type==='start')simulation?.start();
 if(m.type==='pause')simulation?.pause();
 if(m.type==='resume')simulation?.resume();
 if(m.type==='speed')simulation?.setSpeed(m.speed);
 send();
};
setInterval(()=>{if(!simulation||!['running','countdown'].includes(simulation.state))return;simulation.tick();const frame=simulation.snapshot();if(frame.status==='running'||frame.status==='countdown'||frame.status==='finished')postMessage({type:'frame',frame});},1000/60);
