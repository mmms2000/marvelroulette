export interface DisplayGeometry {
 left:number;top:number;width:number;height:number;availLeft:number;availTop:number;availWidth:number;availHeight:number;
 label?:string;isPrimary?:boolean;isInternal?:boolean;
}
export type DetailedDisplay=Screen&DisplayGeometry;
interface ScreenDetails extends EventTarget {screens:DetailedDisplay[];currentScreen:DetailedDisplay}
type PlacementWindow=Window&{getScreenDetails?:()=>Promise<ScreenDetails>};
export function displayKey(s:DisplayGeometry){return [s.left,s.top,s.width,s.height,s.label??''].join('|');}
export function chooseDisplay(screens:DisplayGeometry[],current:DisplayGeometry,preferred='auto'):DisplayGeometry|null{
 if(!screens.length)return null;
 const saved=screens.find(s=>displayKey(s)===preferred);if(saved)return saved;
 const others=screens.filter(s=>s.left!==current.left||s.top!==current.top);
 return others.find(s=>s.isInternal===false)??others[0]??screens.find(s=>s.left===current.left&&s.top===current.top)??screens[0];
}
export function popupFeatures(screen:DisplayGeometry,fullscreen=true){
 return `popup=yes,${fullscreen?'fullscreen=yes,':''}left=${Math.round(screen.availLeft)},top=${Math.round(screen.availTop)},width=${Math.max(320,Math.round(screen.availWidth))},height=${Math.max(240,Math.round(screen.availHeight))}`;
}
export function displayRoute(session:string,screen:DisplayGeometry|null){
 const q=new URLSearchParams({session,fullscreen:'1'});if(screen)q.set('screen',displayKey(screen));return `/display?${q}`;
}
export class DisplayManager {
 details:ScreenDetails|null=null;
 preferred='auto';
 onChange:()=>void=()=>{};
 private pending:Promise<ScreenDetails|null>|null=null;
 get supported(){return typeof (window as PlacementWindow).getScreenDetails==='function';}
 get screens(){return this.details?.screens??[];}
 get target():DetailedDisplay|null {
  if(!this.details)return null;
  return chooseDisplay(this.details.screens,this.details.currentScreen,this.preferred) as DetailedDisplay|null;
 }
 constructor(){try{this.preferred=localStorage.getItem('marble-display-target')||'auto';}catch{/* Optional preference. */}}
 setPreferred(value:string){this.preferred=value;try{localStorage.setItem('marble-display-target',value);}catch{/* Optional preference. */}this.onChange();}
 async detect():Promise<ScreenDetails|null>{
  if(this.details)return Promise.resolve(this.details);
  if(this.pending)return this.pending;
  if(!this.supported)return Promise.resolve(null);
  // Invoke while the button's user activation is still available.
  this.pending=(window as PlacementWindow).getScreenDetails!().then(details=>{
   this.details=details;details.addEventListener('screenschange',()=>this.onChange());details.addEventListener('currentscreenchange',()=>this.onChange());this.onChange();return details;
  }).finally(()=>{this.pending=null;});return this.pending;
 }
 async restoreGranted(){
  if(!this.supported)return;
  try{const p=await navigator.permissions.query({name:'window-management' as PermissionName});if(p.state==='granted')await this.detect();}catch{/* Unsupported Permissions API or denied: wait for an explicit click. */}
 }
}
export function currentDisplay():DisplayGeometry {
 const s=window.screen as Screen&{availLeft?:number;availTop?:number;left?:number;top?:number};
 return {left:s.left??s.availLeft??0,top:s.top??s.availTop??0,width:s.width,height:s.height,availLeft:s.availLeft??0,availTop:s.availTop??0,availWidth:s.availWidth,availHeight:s.availHeight};
}
export function placePopup(popup:Window,target:DisplayGeometry){
 try{popup.moveTo(target.availLeft,target.availTop);popup.resizeTo(target.availWidth,target.availHeight);}catch{/* Some browsers only permit manual placement. */}
}
export function askPopupFullscreen(popup:Window,screen:DisplayGeometry|null,session:string){
 const message={type:'marble-fullscreen',session,screen:screen?displayKey(screen):'auto'};
 try{popup.postMessage(message,{targetOrigin:location.origin,delegate:'fullscreen'} as WindowPostMessageOptions&{delegate:string});}
 catch{try{popup.postMessage(message,location.origin);}catch{/* A window may close while the message is being sent. */}}
}
export function enterDisplayFullscreen(screen:DetailedDisplay|null){return enterGameFullscreen(document.documentElement,screen);}
export function enterGameFullscreen(element:Element,screen:DetailedDisplay|null){
 if(typeof element.requestFullscreen!=='function')return Promise.reject(new Error('Fullscreen API unavailable'));
 const options:FullscreenOptions&{screen?:DetailedDisplay}={navigationUI:'hide'};if(screen)options.screen=screen;
 return element.requestFullscreen(options);
}

/** A permission prompt can remain pending indefinitely. Never let that keep a
 * reserved game window blank; a late grant still updates DisplayManager. */
export function settleDisplayDiscovery<T>(request:Promise<T>,timeoutMs=2000):Promise<T|null>{
 return new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(null),timeoutMs);
  request.then(value=>{clearTimeout(timer);resolve(value);},()=>{clearTimeout(timer);resolve(null);});
 });
}

export interface DetachedDisplayHost {
 open:(url:string,name:string,features:string)=>Window|null;
 place:(popup:Window,target:DisplayGeometry)=>void;
 requestFullscreen:(popup:Window,target:DisplayGeometry,session:string)=>void;
}
/** Only the dedicated /display window is opened, placed and asked to go
 * fullscreen. The original controller document is never fullscreened. */
export function openDetachedDisplay(session:string,target:DisplayGeometry,previous:Window|null,host:DetachedDisplayHost):Window|null{
 const popup=previous&&!previous.closed?previous:host.open(displayRoute(session,target),'marble-display-'+session,popupFeatures(target));
 if(!popup)return null;
 host.place(popup,target);popup.focus();host.requestFullscreen(popup,target,session);return popup;
}

/** Keep capture in the controller browser, rather than an isolated OBS profile. */
export function broadcastRoute(session:string){
 return `/display?${new URLSearchParams({session,output:'broadcast'})}`;
}
export function openBroadcastDisplay(session:string,previous:Window|null,open:DetachedDisplayHost['open']):Window|null{
 const popup=previous&&!previous.closed?previous:open(broadcastRoute(session),'marble-broadcast-'+session,'popup=yes,width=1280,height=720');
 popup?.focus();return popup;
}
