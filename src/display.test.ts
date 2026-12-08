import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseDisplay,displayKey,popupFeatures,displayRoute,settleDisplayDiscovery,controllerRoute,needsCompanion,type DisplayGeometry} from './display';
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

test('one screen enters fullscreen without opening a competing controller popup',()=>{assert.equal(needsCompanion(laptop,laptop,1),false);assert.equal(needsCompanion(laptop,null,1),false);});
test('controller companion opens only when game fullscreen targets a different monitor',()=>{assert.equal(needsCompanion(laptop,external,2),true);assert.equal(needsCompanion(laptop,laptop,2),false);});
test('companion controller route does not create another game engine',()=>{const url=new URL(controllerRoute('game-session'),'https://example.com');assert.equal(url.searchParams.get('controller'),'remote');assert.equal(url.searchParams.get('session'),'game-session');assert.ok(!popupFeatures(laptop,false).includes('fullscreen'));});
