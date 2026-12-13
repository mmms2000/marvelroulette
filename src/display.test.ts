import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseDisplay,displayKey,popupFeatures,displayRoute,settleDisplayDiscovery,openDetachedDisplay,openBroadcastDisplay,broadcastRoute,type DisplayGeometry} from './display';
const laptop:DisplayGeometry={left:0,top:0,width:1440,height:900,availLeft:0,availTop:25,availWidth:1440,availHeight:850,label:'Laptop',isPrimary:true,isInternal:true};
const external:DisplayGeometry={left:-2560,top:-200,width:2560,height:1440,availLeft:-2560,availTop:-175,availWidth:2560,availHeight:1390,label:'Projector',isInternal:false};
test('auto placement prefers the other external monitor',()=>assert.equal(chooseDisplay([laptop,external],laptop),external));
test('explicit display selection overrides automatic placement',()=>assert.equal(chooseDisplay([laptop,external],laptop,displayKey(laptop)),laptop));
test('removed monitor preference falls back to a connected display',()=>assert.equal(chooseDisplay([laptop],laptop,displayKey(external)),laptop));
test('single-screen and empty-screen inventories are handled',()=>{assert.equal(chooseDisplay([laptop],laptop),laptop);assert.equal(chooseDisplay([],laptop),null);});
test('controller on external monitor selects the remaining display',()=>assert.equal(chooseDisplay([laptop,external],external),laptop));
test('negative coordinates and available work area are preserved',()=>{const features=popupFeatures(external);assert.ok(features.includes('left=-2560'));assert.ok(features.includes('top=-175'));assert.ok(features.includes('width=2560'));assert.ok(features.includes('fullscreen=yes'));});
test('portrait monitor dimensions are not swapped',()=>{const f=popupFeatures({...external,availWidth:1080,availHeight:1890});assert.ok(f.includes('width=1080,height=1890'));});
test('display route retains session, target screen and fullscreen request',()=>{const route=new URL(displayRoute('session-한글 &',external),'https://example.com');assert.equal(route.pathname,'/display');assert.equal(route.searchParams.get('session'),'session-한글 &');assert.equal(route.searchParams.get('screen'),displayKey(external));assert.equal(route.searchParams.get('fullscreen'),'1');});

test('pending screen permission cannot leave a game popup blank forever',async()=>{assert.equal(await settleDisplayDiscovery(new Promise<never>(()=>{}),10),null);});
test('granted and denied screen requests settle without an unhandled rejection',async()=>{assert.equal(await settleDisplayDiscovery(Promise.resolve('granted'),100),'granted');assert.equal(await settleDisplayDiscovery(Promise.reject(new Error('denied')),100),null);});

test('launch opens only a game-only window and keeps the original controller out of fullscreen',()=>{
 const calls:string[]=[];const game={closed:false,focus:()=>calls.push('game-focus')} as unknown as Window;
 const result=openDetachedDisplay('session',external,null,{
  open:(url,name,features)=>{assert.ok(url.startsWith('/display?'));assert.ok(!url.includes('controller='));assert.equal(name,'marble-display-session');assert.ok(features.includes('left=-2560'));calls.push('open-game');return game;},
  place:(window,target)=>{assert.equal(window,game);assert.equal(target,external);calls.push('place-game');},
  requestFullscreen:(window,target,session)=>{assert.equal(window,game);assert.equal(target,external);assert.equal(session,'session');calls.push('fullscreen-game');}
 });
 assert.equal(result,game);assert.deepEqual(calls,['open-game','place-game','game-focus','fullscreen-game']);
});
test('an existing game window is reused and moved when target monitor changes',()=>{
 const game={closed:false,focus:()=>{}} as unknown as Window;let opens=0,moved:DisplayGeometry|null=null,full:Window|null=null;
 const result=openDetachedDisplay('session',laptop,game,{open:()=>{opens++;return null;},place:(_,target)=>{moved=target;},requestFullscreen:window=>{full=window;}});
 assert.equal(result,game);assert.equal(opens,0);assert.equal(moved,laptop);assert.equal(full,game);
});
test('single-monitor launch still creates a separate game window',()=>{
 let opened=false;const game={closed:false,focus:()=>{}} as unknown as Window;
 assert.equal(openDetachedDisplay('session',laptop,null,{open:()=>{opened=true;return game;},place:()=>{},requestFullscreen:()=>{}}),game);assert.ok(opened);
});
test('a closed game window is replaced; blocked popup never requests controller fullscreen',()=>{
 const closed={closed:true} as Window;let requests=0;
 assert.equal(openDetachedDisplay('session',external,closed,{open:()=>null,place:()=>{throw Error('must not place a blocked window');},requestFullscreen:()=>{requests++;}}),null);assert.equal(requests,0);
});

test('broadcast capture shares the controller session without automatic fullscreen or screen placement',()=>{
 const url=new URL(broadcastRoute('한글 & session'),'https://example.com');
 assert.equal(url.pathname,'/display');assert.equal(url.searchParams.get('session'),'한글 & session');
 assert.equal(url.searchParams.get('output'),'broadcast');assert.equal(url.searchParams.get('fullscreen'),null);
 let focused=0;const game={closed:false,focus:()=>focused++} as unknown as Window;
 const result=openBroadcastDisplay('session',null,(route,name,features)=>{
  assert.equal(route,broadcastRoute('session'));assert.equal(name,'marble-broadcast-session');assert.ok(!features.includes('fullscreen'));return game;
 });
 assert.equal(result,game);assert.equal(focused,1);
 assert.equal(openBroadcastDisplay('session',game,()=>{throw Error('must reuse capture window');}),game);
 assert.equal(focused,2);
});
test('blocked or closed broadcast windows can be safely retried',()=>{
 assert.equal(openBroadcastDisplay('session',{closed:true} as Window,()=>null),null);
});
