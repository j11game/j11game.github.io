import { Language, RetroTheme } from '../types/arcade';

const LAN_PALETTES: Record<RetroTheme, { bg: string; surf: string; alt: string; bd: string; pri: string; ink: string; tx: string; mut: string; cool: string }> = {
  botanical: { bg: '#0f1d1a', surf: '#162925', alt: '#1e3731', bd: 'rgba(229,185,111,0.32)', pri: '#e5b96f', ink: '#1a1206', tx: '#f3efe6', mut: '#9eb6ae', cool: '#6ec6b8' },
  alabaster: { bg: '#ebe9e4', surf: '#fbfaf7', alt: '#f2f0eb', bd: 'rgba(30,41,59,0.16)', pri: '#0f766e', ink: '#f8fafc', tx: '#18202c', mut: '#5a6577', cool: '#0369a1' },
  obsidian: { bg: '#0c0e13', surf: '#141821', alt: '#1c222e', bd: 'rgba(148,163,184,0.22)', pri: '#38bdf8', ink: '#04101a', tx: '#f1f5f9', mut: '#94a3b8', cool: '#a78bfa' },
  terracotta: { bg: '#1e1413', surf: '#2a1c1a', alt: '#382522', bd: 'rgba(244,151,108,0.3)', pri: '#f4976c', ink: '#241009', tx: '#fdf4ef', mut: '#c9a79d', cool: '#6ee7b7' },
};

/**
 * Self-contained multiplayer HTML served directly by the local PC room launcher.
 * Syncs across rooms on the same Wi-Fi (IPv4 or IPv6) with zero internet, zero mic, zero camera.
 */
function buildLanRoomHtml(theme: RetroTheme, lang: Language): string {
  const p = LAN_PALETTES[theme] || LAN_PALETTES.botanical;
  const ar = lang === 'ar';
  const closeScript = '<' + '/script>';

  return `<!DOCTYPE html>
<html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>PocketPlay — Home Wi-Fi Room</title>
<style>
:root{--bg:${p.bg};--s:${p.surf};--a:${p.alt};--bd:${p.bd};--p:${p.pri};--i:${p.ink};--t:${p.tx};--m:${p.mut};--c:${p.cool}}
*{box-sizing:border-box;user-select:none}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--t);min-height:100vh}
.wrap{max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.card{background:var(--s);border:1px solid var(--bd);border-radius:20px;padding:14px;box-shadow:0 12px 30px -12px rgba(0,0,0,.5)}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.btn{background:var(--a);color:var(--t);border:1px solid var(--bd);border-radius:12px;padding:9px 14px;font-weight:800;font-size:13px;cursor:pointer}
.btn.pri{background:var(--p);color:var(--i);border-color:var(--p)}
.btn:active{transform:scale(.96)}
.pill{background:var(--a);border:1px solid var(--bd);border-radius:999px;padding:4px 10px;font-size:11px;font-weight:800;display:inline-flex;align-items:center;gap:6px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c)}
.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.tab{padding:10px 6px;text-align:center;border-radius:14px;background:var(--a);border:1px solid var(--bd);font-weight:900;font-size:13px;cursor:pointer}
.tab.active{background:var(--p);color:var(--i);border-color:var(--p)}
.c4{background:linear-gradient(155deg,#2563eb,#1d4ed8 45%,#1e3a8a);border-radius:18px;padding:10px;display:grid;grid-template-columns:repeat(7,1fr);gap:6px;max-width:430px;width:100%;margin:0 auto;box-shadow:0 16px 32px rgba(0,0,0,.5),inset 0 2px 3px rgba(255,255,255,.35);direction:ltr}
.hole{aspect-ratio:1/1;border-radius:50%;background:radial-gradient(circle at 35% 30%,rgba(0,0,0,.55),rgba(10,16,32,.9));position:relative;cursor:pointer;display:flex;align-items:center;justify-content:center;border:0;padding:0}
.disc{width:88%;height:88%;border-radius:50%;transition:transform .2s,opacity .2s}
.d1{background:radial-gradient(circle at 32% 28%,#fef9c3,#facc15 48%,#b45309)}
.d2{background:radial-gradient(circle at 32% 28%,#fecaca,#ef4444 48%,#991b1b)}
.win{transform:scale(1.12);box-shadow:0 0 0 3px #fff,0 0 18px rgba(255,255,255,.95)!important}
.dim{opacity:.35}
.badge{position:absolute;top:-5px;right:-5px;width:20px;height:20px;border-radius:50%;background:#fff;color:#0f172a;font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #0f172a}
.xo{display:grid;gap:6px;width:100%;max-width:390px;aspect-ratio:1/1;margin:0 auto;direction:ltr}
.xc{aspect-ratio:1/1;min-width:0;min-height:0;overflow:hidden;border-radius:12px;background:var(--a);border:2px solid var(--bd);display:flex;align-items:center;justify-content:center;position:relative;cursor:pointer;padding:0}
.xc svg{width:56%;height:56%;display:block}
.xc.win{border-color:#facc15;box-shadow:0 0 16px rgba(250,204,21,.75)}
.uno-hand{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;direction:ltr}
.uc{width:52px;height:76px;border-radius:10px;border:2px solid rgba(255,255,255,.75);color:#fff;font-weight:900;font-size:18px;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 14px rgba(0,0,0,.4)}
.uc.big{width:76px;height:110px;font-size:28px;cursor:default}
.uc:disabled{opacity:.45;cursor:not-allowed}
.ipbox{font-family:monospace;font-size:14px;font-weight:900;background:var(--a);padding:8px 12px;border-radius:12px;border:1px solid var(--bd);direction:ltr;text-align:center;user-select:all}
.msg{text-align:center;font-weight:900;font-size:14px;color:var(--p);min-height:20px}
.emotes{display:flex;justify-content:center;gap:6px}
.toast{position:fixed;top:16px;left:50%;transform:translateX(-50%);background:var(--p);color:var(--i);font-size:26px;padding:6px 18px;border-radius:999px;font-weight:900;box-shadow:0 10px 25px rgba(0,0,0,.45);display:none;z-index:20}
</style>
</head>
<body>
<div class="toast" id="toast"></div>
<div class="wrap">
  <div class="card">
    <div class="row">
      <div style="font-weight:900;font-size:16px">PocketPlay — ${ar ? 'غرفة المنزل' : 'Home Room'}</div>
      <div class="pill"><span class="dot" id="dot"></span><span id="roleTxt">${ar ? 'جاري الاتصال...' : 'Connecting...'}</span></div>
    </div>
    <div style="margin-top:8px;font-size:11px;color:var(--m)">${ar ? 'افتح هذا العنوان في الكمبيوتر الثاني (نفس الواي فاي، بدون إنترنت):' : 'Open this address on the second PC (same Wi-Fi, no internet):'}</div>
    <div class="ipbox" id="ips" style="margin-top:6px">...</div>
  </div>

  <div class="card" style="display:flex;flex-direction:column;gap:10px">
    <div class="row" style="justify-content:center">
      <button class="btn" id="r1" onclick="claimRole(1)">${ar ? 'أنا اللاعب 1 (الأب)' : 'I am Player 1'}</button>
      <button class="btn" id="r2" onclick="claimRole(2)">${ar ? 'أنا اللاعب 2 (الابن)' : 'I am Player 2'}</button>
    </div>
    <div class="tabs">
      <div class="tab active" id="tab-c4" onclick="switchGame('c4')">${ar ? 'أربعة تربح' : 'Connect 4'}</div>
      <div class="tab" id="tab-xo" onclick="switchGame('xo')">XO</div>
      <div class="tab" id="tab-uno" onclick="switchGame('uno')">UNO</div>
    </div>
    <div class="msg" id="status"></div>
    <div id="stage"></div>
    <div class="row" style="justify-content:center">
      <button class="btn pri" onclick="resetCurrent()">${ar ? 'جولة جديدة' : 'New Round'}</button>
    </div>
    <div class="emotes">
      ${['👏','😂','🔥','💪','🤝'].map((e) => `<button class="btn" style="font-size:18px;padding:6px 10px" onclick="emote('${e}')">${e}</button>`).join('')}
    </div>
  </div>
</div>
<script>
const AR=${ar ? 'true' : 'false'};
let myRole=Number(localStorage.getItem('pp_lan_role'))||0;
if(!myRole){myRole=location.hostname==='127.0.0.1'||location.hostname==='localhost'?1:2;localStorage.setItem('pp_lan_role',String(myRole));}
let lastSeq=0;
let gameState={game:'c4',turn:1,winner:0,winLine:[],c4:Array.from({length:6},()=>Array(7).fill(0)),xoSize:4,xo:Array(16).fill(0),unoTop:null,unoColor:'red',unoHands:{1:[],2:[]},unoDeck:[]};
let revealCount=0,revealTimer=null;

function beep(f,d){try{const c=beep.c||(beep.c=new(window.AudioContext||window.webkitAudioContext)());const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=f;g.gain.value=.08;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+(d||.08));}catch(e){}}
function showToast(t){const el=document.getElementById('toast');el.textContent=t;el.style.display='block';clearTimeout(showToast.t);showToast.t=setTimeout(()=>el.style.display='none',1600);}
function updateRoleBtns(){document.getElementById('r1').className='btn'+(myRole===1?' pri':'');document.getElementById('r2').className='btn'+(myRole===2?' pri':'');document.getElementById('roleTxt').textContent=AR?(myRole===1?'اللاعب 1 (أصفر/X)':'اللاعب 2 (أحمر/O)'):(myRole===1?'P1 (Yellow/X)':'P2 (Red/O)');}
function claimRole(r){myRole=r;localStorage.setItem('pp_lan_role',String(r));updateRoleBtns();render();}

async function postMsg(msg){try{const r=await fetch('/api/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(msg)});if(r.ok)await poll();}catch(e){}}
function switchGame(g){gameState=freshGame(g,gameState.xoSize||4);stopReveal();postMsg({type:'STATE',state:gameState});render();}
function resetCurrent(){gameState=freshGame(gameState.game,gameState.xoSize||4);stopReveal();postMsg({type:'STATE',state:gameState});render();}
function emote(e){showToast(e);beep(660,.08);postMsg({type:'EMOTE',e});}

function freshGame(g,sz){
  if(g==='xo')return{game:'xo',turn:1,winner:0,winLine:[],c4:[],xoSize:sz||4,xo:Array((sz||4)*(sz||4)).fill(0),unoTop:null,unoColor:'red',unoHands:{1:[],2:[]},unoDeck:[]};
  if(g==='uno'){
    const cols=['red','blue','green','yellow'],vals=['0','1','2','3','4','5','6','7','8','9','⊘','+2'],dk=[];
    cols.forEach(c=>vals.forEach(v=>{dk.push({c,v});if(v!=='0')dk.push({c,v});}));
    for(let i=0;i<3;i++)dk.push({c:'wild',v:'✦'});
    for(let i=dk.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[dk[i],dk[j]]=[dk[j],dk[i]];}
    const h1=dk.splice(0,7),h2=dk.splice(0,7);let top=dk.pop();while(top.c==='wild'){dk.unshift(top);top=dk.pop();}
    return{game:'uno',turn:1,winner:0,winLine:[],c4:[],xoSize:4,xo:[],unoTop:top,unoColor:top.c,unoHands:{1:h1,2:h2},unoDeck:dk};
  }
  return{game:'c4',turn:1,winner:0,winLine:[],c4:Array.from({length:6},()=>Array(7).fill(0)),xoSize:4,xo:[],unoTop:null,unoColor:'red',unoHands:{1:[],2:[]},unoDeck:[]};
}

function stopReveal(){clearInterval(revealTimer);revealTimer=null;revealCount=0;}
function startReveal(len){
  stopReveal();if(!len)return;
  const notes=[523,659,784,1046,1175];
  revealCount=1;beep(notes[0],.12);render();
  revealTimer=setInterval(()=>{
    if(revealCount>=len){clearInterval(revealTimer);revealTimer=null;return;}
    revealCount++;beep(notes[Math.min(revealCount-1,notes.length-1)],.12);render();
  },360);
}

function checkC4(b){
  const dirs=[[0,1],[1,0],[1,1],[1,-1]];
  for(let r=0;r<6;r++)for(let c=0;c<7;c++){
    const v=b[r][c];if(!v)continue;
    for(const[dr,dc]of dirs){
      const line=[[r,c]];
      for(let k=1;k<4;k++){const nr=r+dr*k,nc=c+dc*k;if(nr<0||nr>5||nc<0||nc>6||b[nr][nc]!==v)break;line.push([nr,nc]);}
      if(line.length===4)return{w:v,line};
    }
  }
  return null;
}
function checkXO(b,s){
  const need=s===3?3:4,dirs=[[0,1],[1,0],[1,1],[1,-1]];
  for(let r=0;r<s;r++)for(let c=0;c<s;c++){
    const v=b[r*s+c];if(!v)continue;
    for(const[dr,dc]of dirs){
      const line=[r*s+c];
      for(let k=1;k<need;k++){const nr=r+dr*k,nc=c+dc*k;if(nr<0||nr>=s||nc<0||nc>=s||b[nr*s+nc]!==v)break;line.push(nr*s+nc);}
      if(line.length===need)return{w:v,line};
    }
  }
  return null;
}

function dropC4(col){
  if(gameState.winner||gameState.turn!==myRole)return;
  let row=-1;for(let r=5;r>=0;r--)if(!gameState.c4[r][col]){row=r;break;}
  if(row<0)return;
  gameState.c4[row][col]=myRole;beep(380+row*30,.06);
  const res=checkC4(gameState.c4);
  if(res){gameState.winner=res.w;gameState.winLine=res.line;startReveal(res.line.length);}
  else if(gameState.c4[0].every(Boolean)){gameState.winner=3;}
  else gameState.turn=myRole===1?2:1;
  postMsg({type:'STATE',state:gameState});render();
}
function tapXO(i){
  if(gameState.winner||gameState.turn!==myRole||gameState.xo[i])return;
  gameState.xo[i]=myRole;beep(520,.05);
  const res=checkXO(gameState.xo,gameState.xoSize);
  if(res){gameState.winner=res.w;gameState.winLine=res.line;startReveal(res.line.length);}
  else if(gameState.xo.every(Boolean)){gameState.winner=3;}
  else gameState.turn=myRole===1?2:1;
  postMsg({type:'STATE',state:gameState});render();
}
function setXOSize(s){gameState=freshGame('xo',s);stopReveal();postMsg({type:'STATE',state:gameState});render();}

const UHEX={red:'#dc2626',blue:'#2563eb',green:'#16a34a',yellow:'#ca8a04',wild:'#0f172a'};
function canPlayUno(card){return card.c==='wild'||card.c===gameState.unoColor||card.v===gameState.unoTop.v;}
function playUno(idx){
  if(gameState.winner||gameState.turn!==myRole)return;
  const h=gameState.unoHands[myRole],card=h[idx];if(!card||!canPlayUno(card))return;
  h.splice(idx,1);gameState.unoTop=card;
  gameState.unoColor=card.c==='wild'?['red','blue','green','yellow'][Math.floor(Math.random()*4)]:card.c;
  beep(600,.06);
  const opp=myRole===1?2:1;
  if(h.length===0){gameState.winner=myRole;}
  else if(card.v==='+2'){for(let k=0;k<2&&gameState.unoDeck.length;k++)gameState.unoHands[opp].push(gameState.unoDeck.pop());gameState.turn=myRole;}
  else if(card.v==='⊘'){gameState.turn=myRole;}
  else gameState.turn=opp;
  postMsg({type:'STATE',state:gameState});render();
}
function drawUno(){
  if(gameState.winner||gameState.turn!==myRole)return;
  if(gameState.unoDeck.length)gameState.unoHands[myRole].push(gameState.unoDeck.pop());
  gameState.turn=myRole===1?2:1;beep(440,.06);
  postMsg({type:'STATE',state:gameState});render();
}

function render(){
  ['c4','xo','uno'].forEach(g=>document.getElementById('tab-'+g).className='tab'+(gameState.game===g?' active':''));
  const st=document.getElementById('status');
  if(gameState.winner===3)st.textContent=AR?'تعادل!':'Draw!';
  else if(gameState.winner)st.textContent=(gameState.winner===myRole?(AR?'فزت أنت! ★':'YOU WIN! ★'):(AR?'فاز الطرف الآخر!':'OPPONENT WINS!'))+(gameState.winLine.length?(' · '+Math.min(revealCount,gameState.winLine.length)+'/'+gameState.winLine.length):'');
  else st.textContent=gameState.turn===myRole?(AR?'دورك الآن!':'Your Turn!'):(AR?'بانتظار حركة الطرف الآخر...':'Waiting for opponent...');

  const el=document.getElementById('stage');
  if(gameState.game==='c4'){
    let html='<div class="c4">';
    for(let r=0;r<6;r++)for(let c=0;c<7;c++){
      const v=gameState.c4[r][c];
      const wi=gameState.winLine.findIndex(x=>x[0]===r&&x[1]===c);
      const showW=wi>=0&&wi<revealCount;
      const dim=gameState.winner&&v&&!showW;
      html+='<button class="hole" onclick="dropC4('+c+')">'+(v?'<span class="disc d'+v+(showW?' win':'')+(dim?' dim':'')+'"></span>':'')+(showW?'<span class="badge">'+(wi+1)+'</span>':'')+'</button>';
    }
    el.innerHTML=html+'</div>';
  }else if(gameState.game==='xo'){
    const s=gameState.xoSize||4;
    let html='<div class="row" style="justify-content:center;margin-bottom:8px">'+[3,4,5,6].map(n=>'<button class="btn'+(s===n?' pri':'')+'" onclick="setXOSize('+n+')">'+n+'×'+n+'</button>').join('')+'</div>';
    html+='<div class="xo" style="grid-template-columns:repeat('+s+',minmax(0,1fr));grid-template-rows:repeat('+s+',minmax(0,1fr))">';
    for(let i=0;i<s*s;i++){
      const v=gameState.xo[i];const wi=gameState.winLine.indexOf(i);const showW=wi>=0&&wi<revealCount;
      const svg=v===1?'<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="#facc15" stroke-width="3.2" stroke-linecap="round"/></svg>':v===2?'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" fill="none" stroke="#38bdf8" stroke-width="3.2"/></svg>':'';
      html+='<button class="xc'+(showW?' win':'')+'" onclick="tapXO('+i+')" style="opacity:'+(gameState.winner&&v&&!showW?.35:1)+'">'+svg+(showW?'<span class="badge">'+(wi+1)+'</span>':'')+'</button>';
    }
    el.innerHTML=html+'</div>';
  }else{
    const hand=gameState.unoHands[myRole]||[];
    const oppCnt=(gameState.unoHands[myRole===1?2:1]||[]).length;
    const top=gameState.unoTop||{c:'red',v:'0'};
    el.innerHTML='<div style="text-align:center;margin-bottom:8px;font-weight:800;font-size:12px">'+(AR?'أوراق الخصم: ':'Opponent cards: ')+oppCnt+'</div>'
      +'<div style="display:flex;justify-content:center;gap:14px;align-items:center;margin-bottom:12px">'
      +'<button class="uc big" style="background:#334155" onclick="drawUno()" '+(gameState.turn!==myRole?'disabled':'')+'>'+(AR?'سحب':'DRAW')+'</button>'
      +'<div class="uc big" style="background:'+(UHEX[gameState.unoColor]||'#dc2626')+'">'+top.v+'</div></div>'
      +'<div class="uno-hand">'+hand.map((c,i)=>'<button class="uc" style="background:'+(UHEX[c.c]||'#0f172a')+'" '+(gameState.turn!==myRole||!canPlayUno(c)?'disabled':'')+' onclick="playUno('+i+')">'+c.v+'</button>').join('')+'</div>';
  }
}

async function poll(){
  try{
    const r=await fetch('/api/poll?since='+lastSeq);
    if(!r.ok)return;
    const d=await r.json();
    document.getElementById('dot').style.background='var(--c)';
    if(d.messages&&d.messages.length){
      d.messages.forEach(m=>{
        if(m.seq>lastSeq)lastSeq=m.seq;
        if(m.type==='STATE'&&m.state){
          const prevW=gameState.winner;
          gameState=m.state;
          if(gameState.winner&&!prevW&&gameState.winLine&&gameState.winLine.length)startReveal(gameState.winLine.length);
          if(!gameState.winner)stopReveal();
          render();
        }else if(m.type==='EMOTE'&&m.e){showToast(m.e);}
      });
    }
  }catch(e){document.getElementById('dot').style.background='#ef4444';}
}

async function loadInfo(){
  try{
    const r=await fetch('/api/info');const d=await r.json();
    document.getElementById('ips').textContent=(d.urls||[location.origin]).join('   |   ');
  }catch(e){document.getElementById('ips').textContent=location.origin;}
}

updateRoleBtns();
render();
loadInfo();
setInterval(poll,380);
${closeScript}
</body>
</html>`;
}

/**
 * Generates a single zero-install Windows `.bat` launcher (uses built-in PowerShell + .NET TcpListener).
 * No Admin rights, no Node.js, no Python, no internet, supports IPv4 AND IPv6 home Wi-Fi / hotspots!
 */
export function buildWindowsLanLauncher(theme: RetroTheme, lang: Language): string {
  const html = buildLanRoomHtml(theme, lang);
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$port = 8787
$selfText = [System.IO.File]::ReadAllText($env:PP_BAT_PATH, [System.Text.Encoding]::UTF8)
$htmlMarker = '###HTML' + 'START###'
$hIdx = $selfText.IndexOf($htmlMarker)
$htmlBytes = [System.Text.Encoding]::UTF8.GetBytes($selfText.Substring($hIdx + $htmlMarker.Length).TrimStart())

$urls = New-Object System.Collections.Generic.List[string]
try {
  $nics = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()
  foreach ($nic in $nics) {
    if ($nic.OperationalStatus -ne 'Up' -or $nic.NetworkInterfaceType -eq 'Loopback') { continue }
    $props = $nic.GetIPProperties()
    foreach ($ua in $props.UnicastAddresses) {
      $ip = $ua.Address
      if ($ip.AddressFamily -eq 'InterNetwork') {
        $s = $ip.ToString()
        if ($s -notlike '169.254.*') { $urls.Add("http://$($s):$port") }
      } elseif ($ip.AddressFamily -eq 'InterNetworkV6' -and -not $ip.IsIPv6LinkLocal) {
        $urls.Add("http://[$($ip.ToString())]:$port")
      }
    }
  }
} catch {}
if ($urls.Count -eq 0) { $urls.Add("http://127.0.0.1:$port") }

$listener = $null
try {
  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::IPv6Any, $port)
  $listener.Server.DualMode = $true
  $listener.Start()
} catch {
  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $port)
  $listener.Start()
}

Clear-Host
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "  PocketPlay - Home Wi-Fi Room (No Internet Needed!)" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Open ANY of these addresses on the other PC:" -ForegroundColor Cyan
foreach ($u in $urls) { Write-Host "    -> $u" -ForegroundColor White }
Write-Host ""
Write-Host "  Keep this window open while playing. Close to stop." -ForegroundColor Gray
Write-Host "=====================================================" -ForegroundColor Yellow

Start-Process "http://127.0.0.1:$port"

$messages = New-Object System.Collections.Generic.List[object]
$seq = 0

function Send-Resp($stream, $status, $ctype, [byte[]]$body) {
  $hdr = "HTTP/1.1 $status\`r\`nContent-Type: $ctype\`r\`nContent-Length: $($body.Length)\`r\`nCache-Control: no-store\`r\`nAccess-Control-Allow-Origin: *\`r\`nConnection: close\`r\`n\`r\`n"
  $hb = [System.Text.Encoding]::ASCII.GetBytes($hdr)
  $stream.Write($hb, 0, $hb.Length)
  if ($body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
  $stream.Flush()
}

while ($true) {
  $client = $null
  try {
    $client = $listener.AcceptTcpClient()
    $client.ReceiveTimeout = 2500
    $client.SendTimeout = 2500
    $stream = $client.GetStream()
    $buf = New-Object byte[] 65536
    $total = 0
    $headerEnd = -1
    $contentLen = 0

    while ($true) {
      $n = $stream.Read($buf, $total, $buf.Length - $total)
      if ($n -le 0) { break }
      $total += $n
      $raw = [System.Text.Encoding]::UTF8.GetString($buf, 0, $total)
      if ($headerEnd -lt 0) {
        $idx = $raw.IndexOf("\`r\`n\`r\`n")
        if ($idx -ge 0) {
          $headerEnd = $idx + 4
          if ($raw -match 'Content-Length:\\s*(\\d+)') { $contentLen = [int]$matches[1] }
        }
      }
      if ($headerEnd -ge 0 -and $total -ge ($headerEnd + $contentLen)) { break }
      if ($total -ge $buf.Length) { break }
    }

    if ($total -le 0) { continue }
    $reqText = [System.Text.Encoding]::UTF8.GetString($buf, 0, $total)
    $firstLine = ($reqText -split "\`r\`n")[0]
    $parts = $firstLine -split ' '
    if ($parts.Length -lt 2) { continue }
    $method = $parts[0]
    $path = $parts[1]

    if ($method -eq 'OPTIONS') {
      Send-Resp $stream '204 No Content' 'text/plain' ([byte[]]@())
    } elseif ($path -eq '/' -or $path -eq '/index.html') {
      Send-Resp $stream '200 OK' 'text/html; charset=utf-8' $htmlBytes
    } elseif ($path -eq '/api/info') {
      $json = @{ urls = $urls.ToArray() } | ConvertTo-Json -Compress
      Send-Resp $stream '200 OK' 'application/json; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes($json))
    } elseif ($path -like '/api/poll*') {
      $since = 0
      if ($path -match 'since=(\\d+)') { $since = [int]$matches[1] }
      $out = New-Object System.Collections.Generic.List[object]
      foreach ($m in $messages) { if ($m.seq -gt $since) { $out.Add($m) } }
      $json = @{ messages = $out.ToArray() } | ConvertTo-Json -Depth 10 -Compress
      Send-Resp $stream '200 OK' 'application/json; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes($json))
    } elseif ($path -eq '/api/send' -and $method -eq 'POST') {
      $bodyText = if ($headerEnd -gt 0 -and $total -gt $headerEnd) {
        [System.Text.Encoding]::UTF8.GetString($buf, $headerEnd, $total - $headerEnd)
      } else { '{}' }
      $obj = $bodyText | ConvertFrom-Json
      $seq++
      $entry = @{ seq = $seq; type = $obj.type; state = $obj.state; e = $obj.e }
      $messages.Add($entry)
      if ($messages.Count -gt 40) { $messages.RemoveAt(0) }
      Send-Resp $stream '200 OK' 'application/json; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes('{"ok":true}'))
    } else {
      Send-Resp $stream '404 Not Found' 'text/plain' ([System.Text.Encoding]::UTF8.GetBytes('Not found'))
    }
  } catch {
  } finally {
    if ($client) { try { $client.Close() } catch {} }
  }
}
`;

  const batHeader = [
    '@echo off',
    'title PocketPlay Home Wi-Fi Room',
    'set "PP_BAT_PATH=%~f0"',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:PP_BAT_PATH,[Text.Encoding]::UTF8);$m=\'###PS\'+\'START###\';$e=\'###HTML\'+\'START###\';$i=$t.IndexOf($m);$j=$t.IndexOf($e);if($i -ge 0 -and $j -gt $i){iex $t.Substring($i+$m.Length,$j-$i-$m.Length)}"',
    'pause',
    'exit /b',
    '###PSSTART###',
  ].join('\r\n');

  return `${batHeader}\r\n${psScript}\r\n###HTMLSTART###\r\n${html}`;
}

/**
 * Generates a single zero-install Python 3 script for Mac/Linux (uses built-in stdlib only!).
 */
export function buildUnixLanLauncher(theme: RetroTheme, lang: Language): string {
  const html = buildLanRoomHtml(theme, lang).replace(/"""/g, '\\"\\"\\"');
  return `#!/usr/bin/env python3
import http.server, json, socket, webbrowser, urllib.parse

PORT = 8787
MESSAGES = []
SEQ = 0
HTML = """${html}""".encode("utf-8")

def get_urls():
    urls = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.0.2.1", 80))
        ip = s.getsockname()[0]
        s.close()
        urls.append(f"http://{ip}:{PORT}")
    except Exception:
        pass
    try:
        s6 = socket.socket(socket.AF_INET6, socket.SOCK_DGRAM)
        s6.connect(("2001:db8::1", 80))
        ip6 = s6.getsockname()[0]
        s6.close()
        if not ip6.startswith("fe80"):
            urls.append(f"http://[{ip6}]:{PORT}")
    except Exception:
        pass
    if not urls:
        urls.append(f"http://127.0.0.1:{PORT}")
    return urls

URLS = get_urls()

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, ctype, data):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self._send(200, "text/html; charset=utf-8", HTML)
        elif self.path == "/api/info":
            self._send(200, "application/json", json.dumps({"urls": URLS}).encode())
        elif self.path.startswith("/api/poll"):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            since = int(q.get("since", ["0"])[0])
            out = [m for m in MESSAGES if m["seq"] > since]
            self._send(200, "application/json", json.dumps({"messages": out}).encode())
        else:
            self._send(404, "text/plain", b"Not found")
    def do_POST(self):
        global SEQ
        if self.path == "/api/send":
            ln = int(self.headers.get("Content-Length", "0"))
            obj = json.loads(self.rfile.read(ln).decode("utf-8") or "{}")
            SEQ += 1
            MESSAGES.append({"seq": SEQ, "type": obj.get("type"), "state": obj.get("state"), "e": obj.get("e")})
            if len(MESSAGES) > 40: del MESSAGES[0]
            self._send(200, "application/json", b'{"ok":true}')
        else:
            self._send(404, "text/plain", b"Not found")

class DualServer(http.server.ThreadingHTTPServer):
    try:
        address_family = socket.AF_INET6
    except Exception:
        pass

print("\\nPocketPlay Home Wi-Fi Room (No Internet Needed!)")
for u in URLS:
    print("  Open on the other PC ->", u)
print("\\nKeep this window open while playing.\\n")
webbrowser.open(f"http://127.0.0.1:{PORT}")
try:
    srv = DualServer(("::", PORT), H)
except Exception:
    srv = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), H)
srv.serve_forever()
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
