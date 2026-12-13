import { createIcons, Orbit, ExternalLink, Route, Check, Users, Plus, Shuffle, Play, RotateCcw, Monitor, MoveUpRight, Flag, Download, Trophy, CircleMinus, Maximize, Pause } from 'lucide';
const icons={Orbit,ExternalLink,Route,Check,Users,Plus,Shuffle,Play,RotateCcw,Monitor,MoveUpRight,Flag,Download,Trophy,CircleMinus,Maximize,Pause};
import { activeLabels, defaults, MAPS, parseLabels, rangeLabels, type Config, type Frame, type MapId, type Result } from './core';
import { Renderer } from './render';
import {DisplayManager,currentDisplay,displayKey,popupFeatures,placePopup,askPopupFullscreen,enterDisplayFullscreen,enterGameFullscreen,openDetachedDisplay,openBroadcastDisplay,settleDisplayDiscovery} from './display';
import './style.css';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const icon=(name:string)=>`<i data-lucide="${name}"></i>`;
function refreshIcons(){createIcons({icons,attrs:{'stroke-width':1.7}});}
const isDisplay=location.pathname==='/display';
const params=new URLSearchParams(location.search);const session=params.get('session')||crypto.randomUUID();
const isBroadcast=isDisplay&&params.get('output')==='broadcast';
const isRemote=!isDisplay&&params.get('controller')==='remote';
if(!isDisplay){params.set('session',session);history.replaceState(null,'',`${location.pathname}?${params}`);}
const channel=new BroadcastChannel(`marble-studio-${session}`);
const displays=new DisplayManager();
let config:Config=structuredClone(defaults),results:Result[]=[];
try{const v=JSON.parse(localStorage.getItem('marble-config')||'null');if(v&&MAPS.some(m=>m.id===v.map)&&[3200,4800,7200,10800].includes(v.length)&&[0.5,1,2,3].includes(v.speed)&&Array.isArray(v.labels)&&v.labels.every((s:unknown)=>typeof s==='string')&&Array.isArray(v.excluded)&&v.excluded.every((s:unknown)=>typeof s==='string')){parseLabels(v.labels.join('\n'));config={...defaults,...v};if(!v.version)config.speed=2;if((v.version??0)<3)config.length=({3200:4800,4800:7200,7200:10800} as Record<number,number>)[config.length]??config.length;}const h=JSON.parse(localStorage.getItem('marble-history')||'[]');if(Array.isArray(h))results=h.filter(r=>r&&typeof r.label==='string'&&typeof r.round==='number'&&typeof r.elapsed==='number'&&MAPS.some(m=>m.id===r.map)).slice(0,1000);}catch{/* A malformed saved preference falls back to the default. */}
let frame:Frame|null=null;let renderer:Renderer;let round=(results[0]?.round??0)+1;let worker:{postMessage:(message:unknown)=>void};let popup:Window|null=null;let lastPopup=0,lastController=0,recordedRound=-1,gameWindowFullscreen=false;let broadcastPopup:Window|null=null,lastBroadcast=0;let toastTimer:ReturnType<typeof setTimeout>;
function persist(){try{localStorage.setItem('marble-config',JSON.stringify({...config,version:3}));localStorage.setItem('marble-history',JSON.stringify(results));}catch{toast('브라우저 저장 공간이 부족해 설정을 저장하지 못했어요.');}if(isRemote)channel.postMessage({type:'control',command:{type:'settings',config}});}
function toast(message:string){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4000);}
function time(t:number){return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;}
const stage=()=>`<div class="stage-head"><div><span class="live-dot"></span><span id="stageStatus">READY TO ROLL</span></div><div class="stage-actions"><span id="stageRound">ROUND ${String(round).padStart(2,'0')}</span><button class="icon-button" id="fullscreen" aria-label="게임 화면 전체 화면">${icon('maximize')}</button></div></div><canvas id="game" aria-label="구슬 레이스 게임 화면"></canvas><div class="stage-caption"><span id="trackTitle">SWITCHBACK</span><span id="trackMeta">LONG COURSE · 4,800 M</span></div><div class="countdown" id="countdown" hidden></div><div id="winnerOverlay" class="winner-overlay" hidden><div class="winner-card"><span class="eyebrow">THE WINNER IS</span><div class="winner-medal">${icon('trophy')}</div><strong id="winnerLabel"></strong><p id="winnerDescription"></p>${!isDisplay?`<button id="nextRound" class="button primary">${icon('circle-minus')} 우승 번호 제외하고 다음 경기</button>`:'<p class="display-hint">다음 경기를 기다리고 있어요</p>'}</div></div><div class="stage-bottom"><span id="stageParticipants">100 MARBLES</span><div class="stage-progress"><i id="progressBar"></i></div><span id="elapsed">00:00</span></div>`;
if(isDisplay){
 document.title=isBroadcast?'MARBLE STUDIO — ProPresenter 송출':'MARBLE STUDIO — 게임 화면';if(isBroadcast)document.body.classList.add('broadcast-mode');document.body.classList.add('display-mode');$('app').innerHTML=`<header class="display-header"><a class="brand" aria-label="Marble Studio">${icon('orbit')} MARBLE<span>STUDIO</span></a><span id="connection">컨트롤러 연결 중</span></header><main class="display-stage">${stage()}</main><div id="toast" role="status"></div>`;
 if(isBroadcast)$('app').insertAdjacentHTML('beforeend','<div id="signalLost" class="signal-lost" role="status">컨트롤러 연결 대기</div>');
 renderer=new Renderer($('game'),config);refreshIcons();$('fullscreen').onclick=()=>fullscreen();
 displays.preferred=params.get('screen')||'auto';
 let controllerWindow:Window|null=window.opener;
 const notifyDisplayMode=()=>{if(controllerWindow&&!controllerWindow.closed)controllerWindow.postMessage({type:'marble-display-mode',fullscreen:!!document.fullscreenElement},location.origin);};
 const enter=()=>{void enterDisplayFullscreen(displays.target).then(notifyDisplayMode).catch(notifyDisplayMode);};
 document.addEventListener('fullscreenchange',notifyDisplayMode);
 window.addEventListener('message',e=>{if(e.origin!==location.origin||!e.source||e.data?.session!==session||e.data?.type!=='marble-fullscreen')return;controllerWindow=e.source as Window;displays.preferred=e.data.screen;enter();});
 void displays.restoreGranted().then(()=>{
  if(controllerWindow&&!controllerWindow.closed)controllerWindow.postMessage({type:'marble-display-ready'},location.origin);
  if(!isBroadcast&&params.get('fullscreen')==='1')enter();
 });
 channel.onmessage=e=>{const m=e.data;if(m.type==='state'){lastController=Date.now();if(isBroadcast)$('signalLost').hidden=true;if(m.config){config=m.config;renderer.setConfig(config);updateTrackText();}if(m.frame)receiveFrame(m.frame);$('connection').textContent='컨트롤러 연결됨';}};
 channel.postMessage({type:'hello',output:isBroadcast?'broadcast':'display'});setInterval(()=>{channel.postMessage({type:'heartbeat',output:isBroadcast?'broadcast':'display'});if(Date.now()-lastController>4000){$('connection').textContent='컨트롤러 연결 대기 · 메인 화면을 열어 주세요';if(isBroadcast)$('signalLost').hidden=false;}},1000);
 document.addEventListener('keydown',e=>{if(e.code==='KeyF')fullscreen();});
}else{
 $('app').innerHTML=`<header class="topbar"><a class="brand" href="/">${icon('orbit')} MARBLE<span>STUDIO</span><small>마블 룰렛</small></a><div class="top-right"><span class="connection"><i id="connectionDot"></i><span id="connection">게임 화면 미연결</span></span><button class="button secondary detect-button" id="detectDisplays" title="연결된 모니터 감지">${icon('monitor')} 화면 감지</button><select id="displayTarget" aria-label="게임용 디스플레이"><option value="auto">다른 모니터 자동 선택</option></select><button class="button secondary" id="openDisplay">${icon('external-link')} 게임 화면 띄우기</button></div></header>
 <main class="workspace"><aside class="controls"><div class="control-scroll"><div class="panel-heading"><div><span class="eyebrow">CONTROL ROOM</span><h1>오늘의 행운은<br/>누구에게?</h1></div><span class="orbit-decoration">◉</span></div>
 <section class="control-section"><div class="section-title"><h2>${icon('route')} 트랙 선택</h2><span>${String(MAPS.length).padStart(2,'0')} COURSES</span></div><div class="map-list">${MAPS.map((m,i)=>`<button class="map-card ${config.map===m.id?'selected':''}" data-map="${m.id}" title="${m.desc}"><span class="map-art art-${i}" style="--map-color:${m.color}"><svg viewBox="0 0 60 50" aria-hidden="true">${i===1?'<circle cx="15" cy="14" r="4"/><circle cx="40" cy="14" r="4"/><circle cx="27" cy="32" r="4"/><circle cx="50" cy="32" r="4"/>':i===2?'<path d="M10 13h25M22 1v25M34 37h25M46 25v25"/>':i===3?'<path d="M3 8h21v10h16v12h17M3 30h18v12h18"/>':i===4?'<path d="M4 5l28 12M24 33l30 12"/><circle cx="44" cy="12" r="5"/><circle cx="13" cy="37" r="5"/>':i===5?'<path d="M8 2h20L9 20h40L30 40h22"/>':i===6?'<path d="M6 3v38h17M54 3v38H37M30 8l12 14-12 14-12-14Z"/>':i===7?'<circle cx="17" cy="12" r="6"/><circle cx="43" cy="37" r="7"/><path d="m32 4 20 8M4 34l22 8"/>':i===8?'<path d="M8 3v35l22 9 22-9V3M30 3v25M20 12h20M20 30h20"/>':i===9?'<path d="M6 4l20 12L8 33M40 3v22M30 13h20M29 40h25"/><circle cx="40" cy="35" r="5"/>':'<path d="M2 7l45 11M57 26L12 38M3 43l32 8"/>'}</svg></span><span class="map-copy"><strong>${m.name}</strong><small>${m.en}</small></span><span class="map-check">${icon('check')}</span></button>`).join('')}</div>
 <div class="field-line"><label for="length">트랙 길이</label><select id="length"><option value="4800">롱 · 4,800</option><option value="7200">더 롱 · 7,200</option><option value="10800">울트라 롱 · 10,800</option></select></div></section>
 <section class="control-section participants-section"><div class="section-title"><h2>${icon('users')} 참가자 설정</h2><span class="count-badge" id="activeCount"></span></div><div class="tabs" role="tablist" aria-label="참가자 입력 방식"><button id="numberTab" class="active" role="tab" aria-selected="true">번호로 입력</button><button id="nameTab" role="tab" aria-selected="false">직접 입력</button></div><div id="numberFields"><div class="range-fields"><label>시작 번호<input id="startNumber" type="number" min="1" max="999" value="1"/></label><span>—</span><label>끝 번호<input id="endNumber" type="number" min="1" max="999" value="100"/></label><button id="applyRange" class="square-button" aria-label="번호 범위 적용">${icon('check')}</button></div><p class="field-help">최대 999개 구슬이 한 번에 출발해요.</p></div><div id="nameFields" hidden><textarea id="names" rows="4" placeholder="번호 또는 이름을 쉼표, 줄바꿈으로 구분해 주세요" aria-label="참가 번호 또는 이름"></textarea><button id="applyNames" class="button secondary full-width">참가자 적용</button></div>
 <div class="excluded-head"><label for="excludeInput">제외 번호 / 이름</label><button id="restoreAll" class="text-button">모두 복원</button></div><div class="exclude-field"><input id="excludeInput" placeholder="예: 7, 24, 88"/><button id="applyExclude" class="icon-button" aria-label="참가자 제외">${icon('plus')}</button></div><div id="excludedChips" class="chips"></div><label class="toggle-row"><span>다음 경기에서 우승자 자동 제외</span><input id="autoExclude" type="checkbox" role="switch"/><span class="switch"></span></label></section>
 <section class="control-section playback-section"><label class="toggle-row"><span>구슬 번호 표시</span><input id="showLabels" type="checkbox" role="switch"/><span class="switch"></span></label></section>
 </div><div class="footer-dock"><div class="footer-speed"><div class="field-line"><label for="speed">재생 속도</label><select id="speed"><option value="0.5">0.5× 느리게</option><option value="1">1× 천천히</option><option value="2">2× 기본 · 빠르게</option><option value="3">3× 아주 빠르게</option></select></div></div><div class="control-footer"><button id="shuffle" class="button secondary" title="출발 위치 섞기">${icon('shuffle')} 섞기</button><button id="start" class="button primary">${icon('play')} 경기 시작</button><button id="reset" class="icon-button" title="경기 초기화" aria-label="경기 초기화">${icon('rotate-ccw')}</button></div><p class="keyboard-hint"><kbd>Space</kbd> 시작 / 일시정지 <span>·</span> <kbd>F</kbd> 전체 화면</p></div></aside>
 <div class="main-area"><div class="preview-title"><div><span class="eyebrow">LIVE PREVIEW</span><h2>행운이 굴러가는 중<span>.</span></h2></div><button class="button secondary" id="broadcastSetup">${icon('monitor')} ProPresenter 송출</button></div><section class="game-stage">${stage()}</section><div class="under-stage"><span>${icon('move-up-right')} 별도 게임 화면을 다른 모니터로 옮겨 보세요.</span><span>설정은 여기서, 레이스는 큰 화면에서.</span></div>
 <section class="history-section"><div class="history-heading"><h2>${icon('flag')} 추첨 기록 <span id="historyCount">0</span></h2><button id="export" class="text-button">${icon('download')} CSV 내보내기</button></div><div id="historyList"></div></section><footer class="app-footer"><span>MARBLE STUDIO</span><span>LET LUCK TAKE ITS COURSE.</span><span>최대 999명 · ${MAPS.length}개의 트랙</span></footer></div></main><div id="toast" role="status" aria-live="polite"></div>`;
 $('app').insertAdjacentHTML('beforeend',`<dialog id="broadcastDialog" class="broadcast-dialog" aria-labelledby="broadcastHeading"><form method="dialog"><button class="icon-button dialog-close" aria-label="송출 설정 닫기">×</button></form><span class="eyebrow">LIVE VIDEO OUTPUT</span><h2 id="broadcastHeading">ProPresenter로 게임 보내기</h2><p>컨트롤러는 여기에 두고, 16:9 게임 전용 창을 실시간 영상으로 연결합니다.</p><button id="openBroadcast" class="button primary">${icon('external-link')} 송출 창 열기</button><p id="broadcastConnection" role="status">송출 창 미연결</p><ol><li><strong>게임 창 준비</strong><br/>위 버튼으로 송출 창을 열고 이 컨트롤러를 유지해 주세요.</li><li><strong>OBS에서 게임 창 캡처</strong><br/>새 장면에 macOS 화면 캡처 → 윈도우 캡처를 추가하고 <b>MARBLE STUDIO — ProPresenter 송출</b> 창만 선택합니다. 커서는 숨기고 영상 영역을 1920×1080 화면에 맞춰 주세요.</li><li><strong>OBS에서 NDI로 보내기</strong><br/>NDI 플러그인의 출력 설정에서 전용 장면을 내보내고 소스 이름을 <b>MARBLE STUDIO</b>로 지정합니다.</li><li><strong>ProPresenter에서 받기</strong><br/>설정 → Inputs → 비디오 입력 추가 → NDI에서 해당 소스를 선택합니다. 다른 컴퓨터에서 받을 때는 같은 네트워크에 연결해 주세요.</li></ol><p class="broadcast-note">OBS는 이 창을 직접 캡처해 주세요. OBS 브라우저 소스에 URL만 붙이면 컨트롤러와 연결되지 않습니다. NDI가 없다면 같은 컴퓨터에서는 OBS 가상 카메라를 비디오 입력으로 사용할 수도 있습니다.</p></dialog>`);
 renderer=new Renderer($('game'),config);refreshIcons();
 $('broadcastSetup').onclick=()=>($('broadcastDialog') as HTMLDialogElement).showModal();
 $('openBroadcast').onclick=()=>{
  broadcastPopup=openBroadcastDisplay(session,broadcastPopup,(url,name,features)=>window.open(url,name,features));
  if(!broadcastPopup)toast('송출 창이 차단되었어요. 이 사이트의 팝업을 허용해 주세요.');
 };
 setInterval(()=>{$('broadcastConnection').textContent=Date.now()-lastBroadcast<3000?'송출 창 연결됨 · 16:9 게임 전용 화면':'송출 창 미연결 · 송출 창과 컨트롤러를 열어 주세요';},1000);
 if(isRemote){
  worker={postMessage:command=>{if(Date.now()-lastController>4000){toast('게임 화면과 연결을 확인해 주세요.');return;}channel.postMessage({type:'control',command});}};
  channel.onmessage=e=>{const m=e.data;if(m.type==='state'){
   lastController=Date.now();if(m.config){config=m.config;renderer.setConfig(config);updateTrackText();updateControls();}
   if(m.results){results=m.results;renderHistory();}if(m.frame){round=m.frame.round;receiveFrame(m.frame);}
  }if(m.type==='history'){results=m.results;renderHistory();}};
  channel.postMessage({type:'controller-hello'});
  setInterval(()=>{channel.postMessage({type:'controller-heartbeat'});$('connection').textContent=Date.now()-lastController<4000?'게임 화면 연결됨':'게임 화면 연결 끊김';$('connectionDot').classList.toggle('connected',Date.now()-lastController<4000);},1000);
 }else{
  const engineWorker=new Worker(new URL('./physics.worker.ts',import.meta.url),{type:'module'});worker=engineWorker;
  engineWorker.onmessage=e=>{if(e.data.type==='frame'){receiveFrame(e.data.frame);channel.postMessage({type:'state',frame:e.data.frame});}};
  engineWorker.onerror=()=>toast('물리 엔진을 실행할 수 없어요. 페이지를 새로고침해 주세요.');
  channel.onmessage=e=>{
   const m=e.data;
   if(['hello','heartbeat','controller-hello','controller-heartbeat'].includes(m.type)){
    if(m.output==='broadcast')lastBroadcast=Date.now();else lastPopup=Date.now();if(m.type==='hello'||m.type==='controller-hello')channel.postMessage({type:'state',config,frame,results});if(m.type==='hello'&&m.output!=='broadcast'&&popup&&!popup.closed)askPopupFullscreen(popup,displays.target,session);
   }
   if(m.type==='control'){
    const command=m.command;
    if(command.type==='settings'||command.type==='init'){
     const visualChanged=command.type==='init'||config.map!==command.config.map||config.length!==command.config.length||config.showLabels!==command.config.showLabels;config=command.config;if(command.type==='init'){round=command.round;frame=null;}
     if(visualChanged)renderer.setConfig(config);updateTrackText();updateControls();persist();if(visualChanged)channel.postMessage({type:'state',config});
    }
    if(command.type==='speed'){config.speed=command.speed;persist();}
    if(command.type!=='settings')engineWorker.postMessage(command);
   }
  };
  setInterval(()=>{const connected=Date.now()-lastPopup<3000;$('connection').textContent=connected?(gameWindowFullscreen?'게임 화면 연결됨 · 전체 화면':'게임 화면 연결됨'):'게임 화면 미연결';$('connectionDot').classList.toggle('connected',connected);channel.postMessage({type:'state',frame});},1000);
 }
 const updateDisplays=()=>{
  const select=$('displayTarget') as HTMLSelectElement;
  select.innerHTML='<option value="auto">다른 모니터 자동 선택</option>'+displays.screens.map((s,i)=>`<option value="${escape(displayKey(s))}">${escape(s.label||`디스플레이 ${i+1}`)} · ${s.width}×${s.height}${s.isInternal?' (내장)':''}</option>`).join('');
  select.value=displays.screens.some(s=>displayKey(s)===displays.preferred)?displays.preferred:'auto';
  $('detectDisplays').title=displays.screens.length?`${displays.screens.length}개 화면 감지됨`:'연결된 모니터 감지';
 };
 displays.onChange=updateDisplays;updateDisplays();void displays.restoreGranted();
 $('displayTarget').onchange=()=>displays.setPreferred(($('displayTarget') as HTMLSelectElement).value);
 $('detectDisplays').onclick=async()=>{
  if(!displays.supported){toast('이 브라우저에서는 화면 자동 감지를 지원하지 않아요. 게임 창을 원하는 화면으로 옮겨 주세요.');return;}
  try{const result=await settleDisplayDiscovery(displays.detect(),6000);if(result)toast(`${displays.screens.length}개 화면을 감지했어요. 게임용 디스플레이를 선택할 수 있어요.`);else toast('브라우저의 화면 감지 권한을 확인해 주세요. 기다리지 않고 게임 창을 열 수도 있어요.');}
  catch{toast('화면 감지 권한을 허용하면 다른 모니터에 자동으로 배치할 수 있어요. 수동으로 창을 옮겨도 사용할 수 있어요.');}
 };
 const detachedHost={open:(url:string,name:string,features:string)=>window.open(url,name,features),place:placePopup,requestFullscreen:askPopupFullscreen};
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==popup)return;
  if(e.data?.type==='marble-display-ready'){
   lastPopup=Date.now();askPopupFullscreen(popup!,displays.target,session);
  }
  if(e.data?.type==='marble-display-mode'){
   lastPopup=Date.now();gameWindowFullscreen=!!e.data.fullscreen;
   $('connection').textContent=gameWindowFullscreen?'게임 화면 연결됨 · 전체 화면':'게임 화면 연결됨';
  }
 });
 $('openDisplay').onclick=()=>{
  // Keep this controller tab and its engine exactly where they are. Reserve
  // only a read-only game window while this click still has user activation.
  const target=displays.target;
  const previous=popup;
  popup=openDetachedDisplay(session,target??currentDisplay(),popup,detachedHost);
  if(!popup){toast('게임 창이 차단되었어요. 이 사이트의 팝업을 허용해 주세요.');return;}
  if(previous!==popup)gameWindowFullscreen=false;
  // Discovery can finish after opening, but never holds a blank window open.
  // Reposition only the game window when the selected screen becomes known.
  if(!target){
   const opened=popup;
   void settleDisplayDiscovery(displays.detect().catch(()=>null),6000).then(()=>{
    if(opened.closed||popup!==opened||!displays.target)return;
    placePopup(opened,displays.target);askPopupFullscreen(opened,displays.target,session);
   });
  }
 };
 document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach(b=>b.onclick=()=>{if(locked())return;config.map=b.dataset.map as MapId;rebuild();});
 $('length').onchange=()=>{config.length=Number(($('length') as HTMLSelectElement).value);rebuild();};
 $('speed').onchange=()=>{config.speed=Number(($('speed') as HTMLSelectElement).value);worker.postMessage({type:'speed',speed:config.speed});persist();};
 $('autoExclude').onchange=()=>{config.autoExclude=($('autoExclude') as HTMLInputElement).checked;persist();};
 $('showLabels').onchange=()=>{config.showLabels=($('showLabels') as HTMLInputElement).checked;renderer.setConfig(config);channel.postMessage({type:'state',config,frame});persist();};
 $('applyRange').onclick=()=>{try{config.labels=rangeLabels(Number(($('startNumber') as HTMLInputElement).value),Number(($('endNumber') as HTMLInputElement).value));config.excluded=config.excluded.filter(s=>config.labels.includes(s));rebuild();toast(`${config.labels.length}개 번호를 적용했어요.`);}catch(e){toast((e as Error).message);}};
 $('applyNames').onclick=()=>{try{const labels=parseLabels(($('names') as HTMLTextAreaElement).value);config.labels=labels;config.excluded=config.excluded.filter(s=>labels.includes(s));rebuild();toast(`${labels.length}명의 참가자를 적용했어요.`);}catch(e){toast((e as Error).message);}};
 $('applyExclude').onclick=()=>{const labels=($('excludeInput') as HTMLInputElement).value.split(/[,\n]+/).map(s=>s.trim()).filter(Boolean);const unknown=labels.filter(s=>!config.labels.includes(s));if(unknown.length){toast(`참가자 목록에 없는 번호/이름: ${unknown.slice(0,5).join(', ')}`);return;}config.excluded=[...new Set([...config.excluded,...labels])];($('excludeInput') as HTMLInputElement).value='';rebuild();};
 $('excludeInput').onkeydown=e=>{if(e.key==='Enter')$('applyExclude').click();};
 $('restoreAll').onclick=()=>{config.excluded=[];rebuild();};
 $('numberTab').onclick=()=>setTab(false);$('nameTab').onclick=()=>setTab(true);
 $('shuffle').onclick=()=>{if(!locked()){rebuild();toast('출발 위치를 새롭게 섞었어요.');}};
 $('start').onclick=start;$('reset').onclick=()=>rebuild();$('nextRound').onclick=()=>next(true);$('fullscreen').onclick=()=>fullscreen();
 $('export').onclick=()=>{if(!results.length){toast('아직 내보낼 추첨 기록이 없어요.');return;}const cell=(s:string)=>`"${s.replace(/^[=+@-]/,"'$&").replace(/"/g,'""')}"`;const csv='\uFEFF회차,우승자,트랙,경기시간(초),추첨일시\n'+results.map(r=>[String(r.round),r.label,MAPS.find(m=>m.id===r.map)!.name,r.elapsed.toFixed(2),r.at].map(cell).join(',')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));a.download='marble-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
 document.addEventListener('keydown',e=>{if((e.target as HTMLElement).matches('input,textarea,select')||((e.target as HTMLElement).matches('button')&&!document.fullscreenElement))return;if(e.code==='Space'){e.preventDefault();start();}if(e.code==='KeyF')fullscreen();});
 const numeric=config.labels.every(s=>/^\d+$/.test(s));
 if(numeric){($('startNumber') as HTMLInputElement).value=config.labels[0];($('endNumber') as HTMLInputElement).value=config.labels[config.labels.length-1];}else setTab(true);
 renderHistory();if(isRemote){renderer.setConfig(config);updateTrackText();updateControls();}else rebuild();
}
function setTab(names:boolean){$('numberFields').hidden=names;$('nameFields').hidden=!names;$('nameTab').classList.toggle('active',names);$('numberTab').classList.toggle('active',!names);$('nameTab').setAttribute('aria-selected',String(names));$('numberTab').setAttribute('aria-selected',String(!names));if(names)($('names') as HTMLTextAreaElement).value=config.labels.join(', ');}
function locked(){return frame?.status==='running'||frame?.status==='countdown'||frame?.status==='paused';}
function rebuild(){
 frame=null;renderer.setConfig(config);updateTrackText();persist();updateControls();worker.postMessage({type:'init',config,round});channel.postMessage({type:'state',config});
}
function start(){
 if(frame?.status==='finished'){next(config.autoExclude);return;}
 if(frame?.status==='paused'){worker.postMessage({type:'resume'});return;}
 if(frame?.status==='running'||frame?.status==='countdown'){worker.postMessage({type:'pause'});return;}
 if(!activeLabels(config).length){toast('참가자가 없어요. 제외 번호를 복원하거나 참가자를 추가해 주세요.');return;}
 worker.postMessage({type:'start'});
}
function next(exclude:boolean){
 if(!frame?.winner)return;const winner=frame.winner;
 const nextExcluded=exclude?[...new Set([...config.excluded,winner])]:config.excluded;
 if(!config.labels.some(s=>!nextExcluded.includes(s))){config.excluded=nextExcluded;round++;rebuild();toast('모든 참가자가 추첨되었어요. 제외 번호를 복원하면 새로 시작할 수 있어요.');return;}
 config.excluded=nextExcluded;round++;rebuild();worker.postMessage({type:'start'});
}
function updateTrackText(){const map=MAPS.find(m=>m.id===config.map)!;$('trackTitle').textContent=map.en;$('trackMeta').textContent=`LONG COURSE · ${config.length.toLocaleString()} M`;document.documentElement.style.setProperty('--track-accent',map.color);}
function updateControls(){
 if(isDisplay)return;
 const isLocked=!!locked();document.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('[data-map],#length,#startNumber,#endNumber,#applyRange,#names,#applyNames,#excludeInput,#applyExclude,#restoreAll,#shuffle').forEach(e=>e.disabled=isLocked);
 document.querySelectorAll<HTMLElement>('[data-map]').forEach(e=>e.classList.toggle('selected',e.dataset.map===config.map));
 ($('length') as HTMLSelectElement).value=String(config.length);($('speed') as HTMLSelectElement).value=String(config.speed);($('autoExclude') as HTMLInputElement).checked=config.autoExclude;($('showLabels') as HTMLInputElement).checked=config.showLabels;
 $('activeCount').textContent=`${activeLabels(config).length}명`;
 $('excludedChips').innerHTML=config.excluded.map(s=>`<button class="chip" data-restore="${escape(s)}" ${isLocked?'disabled':''} aria-label="${escape(s)} 복원">${escape(s)} <span>×</span></button>`).join('');
 document.querySelectorAll<HTMLButtonElement>('[data-restore]').forEach(b=>b.onclick=()=>{config.excluded=config.excluded.filter(s=>s!==b.dataset.restore);rebuild();});
 const status=frame?.status;const button=$('start');button.innerHTML=status==='paused'?`${icon('play')} 이어서 진행`:status==='running'||status==='countdown'?`${icon('pause')} 일시정지`:status==='finished'?`${icon('play')} 다음 경기`:`${icon('play')} 경기 시작`;button.setAttribute('aria-label',button.textContent!.trim());refreshIcons();
}
function receiveFrame(nextFrame:Frame){
 const changed=frame?.status!==nextFrame.status;frame=nextFrame;renderer.setFrame(frame);
 const labels={ready:'READY TO ROLL',countdown:'GET READY',running:'RACE IN PROGRESS',paused:'PAUSED',finished:'WE HAVE A WINNER'};
 $('stageStatus').textContent=frame.slowMotion&&frame.status==='running'?'FINAL MOMENT · SLOW MOTION':labels[frame.status];$('stageRound').textContent=`ROUND ${String(frame.round).padStart(2,'0')}`;$('stageParticipants').textContent=`${frame.labels.length} MARBLES`;$('elapsed').textContent=time(frame.elapsed);$('progressBar').style.width=`${frame.progress*100}%`;
 $('countdown').hidden=frame.status!=='countdown'&&frame.status!=='paused';$('countdown').textContent=frame.status==='paused'?'PAUSED':String(frame.countdown);
 $('winnerOverlay').hidden=frame.status!=='finished';
 if(frame.winner){$('winnerLabel').textContent=frame.winner;$('winnerDescription').textContent=`${frame.round}번째 경기 · ${time(frame.elapsed)} 만에 결승선 통과`;
  if(!isDisplay&&!isRemote&&recordedRound!==frame.round){recordedRound=frame.round;results.unshift({label:frame.winner,round:frame.round,elapsed:frame.elapsed,map:config.map,at:new Date().toISOString()});results=results.slice(0,1000);persist();renderHistory();channel.postMessage({type:'history',results});}}
 if(changed&&!isDisplay)updateControls();
}
function renderHistory(){
 $('historyCount').textContent=String(results.length);
 $('historyList').innerHTML=results.length?`<div class="history-table"><div class="history-row table-head"><span>회차</span><span>우승 번호 / 이름</span><span>트랙</span><span>경기 시간</span></div>${results.slice(0,6).map(r=>`<div class="history-row"><span class="round-cell">${String(r.round).padStart(2,'0')}</span><strong><span class="winner-dot"></span>${escape(r.label)}</strong><span>${MAPS.find(m=>m.id===r.map)?.name??''}</span><span class="mono">${time(r.elapsed)}</span></div>`).join('')}</div>`:`<div class="empty-history"><span>${icon('trophy')}</span><div><strong>첫 번째 행운의 주인공을 기다려요</strong><p>경기가 끝나면 우승 번호가 여기에 기록됩니다.</p></div><span class="empty-dashes">— — —</span></div>`;refreshIcons();
}
function fullscreen(){
 if(document.fullscreenElement){void document.exitFullscreen().catch(()=>{});return;}
 const element=isDisplay?document.documentElement:document.querySelector('.game-stage')!;
 void enterGameFullscreen(element,displays.target).catch(()=>toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.'));
}
