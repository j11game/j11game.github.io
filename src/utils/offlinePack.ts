import { Language, RetroTheme } from '../types/arcade';

interface PackPalette {
  bg: string;
  glow: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  primary: string;
  primaryInk: string;
  accent: string;
  text: string;
  muted: string;
  cool: string;
  danger: string;
  warn: string;
  scheme: 'dark' | 'light';
}

const PACK_PALETTES: Record<RetroTheme, PackPalette> = {
  botanical: {
    bg: '#0f1d1a',
    glow: 'radial-gradient(ellipse at 50% 0%, #1c3a32 0%, #0f1d1a 58%, #091210 100%)',
    surface: '#162925',
    surfaceAlt: '#1e3731',
    border: 'rgba(229,185,111,0.28)',
    primary: '#e5b96f',
    primaryInk: '#1a1206',
    accent: '#f3d7a3',
    text: '#f3efe6',
    muted: '#9eb6ae',
    cool: '#6ec6b8',
    danger: '#e96f6a',
    warn: '#f0be5b',
    scheme: 'dark',
  },
  alabaster: {
    bg: '#ebe9e4',
    glow: 'radial-gradient(ellipse at 50% -10%, #ffffff 0%, #efede8 52%, #e2dfd8 100%)',
    surface: '#fbfaf7',
    surfaceAlt: '#f2f0eb',
    border: 'rgba(30,41,59,0.14)',
    primary: '#0f766e',
    primaryInk: '#f8fafc',
    accent: '#115e59',
    text: '#18202c',
    muted: '#5a6577',
    cool: '#0369a1',
    danger: '#c83232',
    warn: '#b86e0c',
    scheme: 'light',
  },
  obsidian: {
    bg: '#0c0e13',
    glow: 'radial-gradient(ellipse at 50% -5%, #1d2433 0%, #0e1118 55%, #07080c 100%)',
    surface: '#141821',
    surfaceAlt: '#1c222e',
    border: 'rgba(148,163,184,0.2)',
    primary: '#38bdf8',
    primaryInk: '#04101a',
    accent: '#7dd3fc',
    text: '#f1f5f9',
    muted: '#94a3b8',
    cool: '#a78bfa',
    danger: '#fb7185',
    warn: '#fbbf24',
    scheme: 'dark',
  },
  terracotta: {
    bg: '#1e1413',
    glow: 'radial-gradient(ellipse at 50% -5%, #3d2420 0%, #1e1413 55%, #120b0a 100%)',
    surface: '#2a1c1a',
    surfaceAlt: '#382522',
    border: 'rgba(244,151,108,0.28)',
    primary: '#f4976c',
    primaryInk: '#241009',
    accent: '#fbc4ab',
    text: '#fdf4ef',
    muted: '#c9a79d',
    cool: '#6ee7b7',
    danger: '#f87171',
    warn: '#fbbf24',
    scheme: 'dark',
  },
};

export const OFFLINE_PACK_FILENAME = 'PocketPlay-Offline.html';

export function buildOfflinePackHtml(theme: RetroTheme, lang: Language): string {
  const p = PACK_PALETTES[theme] || PACK_PALETTES.botanical;
  const ar = lang === 'ar';
  const closeScript = '<' + '/script>';

  return `<!DOCTYPE html>
<html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="${p.bg}">
<title>PocketPlay — Offline Pack</title>
<style>
:root{
  --bg:${p.bg};--glow:${p.glow};--surf:${p.surface};--alt:${p.surfaceAlt};
  --bd:${p.border};--pri:${p.primary};--ink:${p.primaryInk};--acc:${p.accent};
  --tx:${p.text};--mut:${p.muted};--cool:${p.cool};--bad:${p.danger};--warn:${p.warn};
  color-scheme:${p.scheme};
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none}
html,body{margin:0;padding:0;min-height:100%;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);background-image:var(--glow);background-attachment:fixed;color:var(--tx)}
body{display:flex;flex-direction:column;min-height:100dvh;padding:12px 12px 24px}
.wrap{width:100%;max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.hdr{display:flex;align-items:center;justify-content:space-between;background:var(--surf);border:1px solid var(--bd);border-radius:18px;padding:10px 14px;box-shadow:0 12px 28px -12px rgba(0,0,0,.5)}
.brand{display:flex;align-items:center;gap:9px;font-weight:900;font-size:16px;letter-spacing:-.02em}
.logo{width:30px;height:30px;border-radius:10px;background:linear-gradient(145deg,var(--acc),var(--pri));color:var(--ink);display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 4px 10px -2px rgba(0,0,0,.35)}
.pill{font-size:11px;font-weight:800;padding:5px 10px;border-radius:999px;background:var(--alt);border:1px solid var(--bd);color:var(--pri);display:flex;align-items:center;gap:5px}
.hbtn{background:var(--alt);border:1px solid var(--bd);color:var(--tx);border-radius:12px;width:36px;height:36px;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center}
.tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.tab{background:var(--surf);border:1px solid var(--bd);color:var(--tx);border-radius:14px;padding:7px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px;font-weight:800;transition:transform .1s,border-color .15s}
.tab .em{font-size:17px;line-height:1}
.tab.active{background:var(--pri);color:var(--ink);border-color:var(--pri);box-shadow:0 6px 14px -4px rgba(0,0,0,.45)}
.tab:active{transform:scale(.94)}
.board{background:var(--surf);border:1px solid var(--bd);border-radius:24px;padding:14px;box-shadow:0 20px 44px -18px rgba(0,0,0,.65);display:flex;flex-direction:column;align-items:center;gap:12px}
.bar{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.stat{background:var(--bg);border:1px solid var(--bd);border-radius:12px;padding:6px 12px;font-size:12px;font-weight:800;color:var(--acc);font-variant-numeric:tabular-nums}
.btn{background:var(--alt);border:1px solid var(--bd);color:var(--tx);border-radius:12px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer}
.btn.pri{background:var(--pri);color:var(--ink);border-color:var(--pri)}
.btn:active{transform:scale(.96)}
.status{font-size:14px;font-weight:900;color:var(--pri);min-height:22px;text-align:center}
/* Tic Tac Toe */
.ttt-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%;max-width:290px}
.ttt-cell{aspect-ratio:1;width:100%;height:100%;min-width:0;min-height:0;padding:0;line-height:1;overflow:hidden;background:var(--bg);border:1px solid var(--bd);border-radius:18px;font-size:44px;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .1s;box-shadow:inset 0 2px 6px rgba(0,0,0,.3)}
.ttt-cell:active{transform:scale(.93)}
.ttt-cell.x{color:var(--pri)}.ttt-cell.o{color:var(--cool)}.ttt-cell.win{border-color:var(--pri);background:var(--alt);transform:scale(1.04)}
/* Connect 4 */
.c4-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;width:100%;max-width:340px;background:var(--alt);padding:8px;border-radius:18px;border:1px solid var(--bd)}
.c4-cell{aspect-ratio:1;border-radius:50%;background:var(--bg);box-shadow:inset 0 2px 6px rgba(0,0,0,.45);cursor:pointer;transition:background .15s,transform .12s}
.c4-cell.p1{background:radial-gradient(circle at 35% 30%,#fff6c8,var(--pri) 55%,#9a6f28 100%)}
.c4-cell.p2{background:radial-gradient(circle at 35% 30%,#ffd3cf,var(--bad) 55%,#8a1f1c 100%)}
.c4-cell.win{box-shadow:0 0 0 3px #fff,0 0 14px var(--pri)}
/* 2048 */
.g2048{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;width:100%;max-width:320px;background:var(--bg);padding:8px;border-radius:18px;border:1px solid var(--bd);touch-action:none}
.t2{aspect-ratio:1;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;background:var(--alt);color:var(--tx)}
/* Memory */
.mem-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:100%;max-width:320px}
.mem-card{aspect-ratio:1;border-radius:14px;border:1px solid var(--bd);background:var(--alt);font-size:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .14s,background .15s;color:var(--pri)}
.mem-card.open{background:var(--surf);border-color:var(--pri);transform:scale(1.03)}
.mem-card.done{background:var(--bg);border-color:var(--cool);opacity:.62}
/* Minesweeper */
.ms-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;width:100%;max-width:330px}
.ms-cell{aspect-ratio:1;border-radius:8px;border:1px solid var(--bd);background:var(--alt);color:var(--tx);font-weight:900;font-size:14px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.ms-cell.open{background:var(--bg);border-color:rgba(255,255,255,.06)}
.ms-cell.mine{background:var(--bad);color:#fff}
/* Canvas games */
canvas{display:block;border-radius:16px;border:1px solid var(--bd);background:var(--bg);touch-action:none;max-width:100%}
.dpad{display:grid;grid-template-columns:repeat(3,56px);gap:6px;margin-top:2px}
.dpad button{height:48px;border-radius:14px;border:1px solid var(--bd);background:var(--alt);color:var(--tx);font-size:20px;font-weight:900;cursor:pointer}
.dpad button:active{transform:scale(.92);background:var(--pri);color:var(--ink)}
.foot{text-align:center;font-size:11px;color:var(--mut);opacity:.85}
</style>
</head>
<body>
<div class="wrap">
  <div class="hdr" dir="ltr">
    <div class="brand">
      <div class="logo">◈</div>
      <span>PocketPlay</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px">
      <div class="pill">✈ OFFLINE · 8</div>
      <button class="hbtn" id="sndBtn" aria-label="Sound">🔊</button>
    </div>
  </div>

  <div class="tabs" id="tabs">
    <button class="tab active" data-g="c4"><span class="em">🔴</span><span>4-Row</span></button>
    <button class="tab" data-g="ttt"><span class="em">✕◯</span><span>XO</span></button>
    <button class="tab" data-g="hk"><span class="em">🏒</span><span>2P Hockey</span></button>
    <button class="tab" data-g="g2048"><span class="em">🔢</span><span>2048</span></button>
    <button class="tab" data-g="snake"><span class="em">🐍</span><span>Snake</span></button>
    <button class="tab" data-g="brk"><span class="em">🧱</span><span>Brick</span></button>
    <button class="tab" data-g="mem"><span class="em">🃏</span><span>Match</span></button>
    <button class="tab" data-g="ms"><span class="em">⚑</span><span>Mines</span></button>
  </div>

  <div class="board" id="stage"></div>
  <div class="foot">✈ 100% Standalone · Zero Internet · 8-Game Flight Pack</div>
</div>

<script>
(function(){
  var snd=true, ctx=null, raf=0, active='c4', stage=document.getElementById('stage');
  var sndBtn=document.getElementById('sndBtn');
  var css=getComputedStyle(document.documentElement);
  var C={
    bg:css.getPropertyValue('--bg').trim(),
    surf:css.getPropertyValue('--surf').trim(),
    alt:css.getPropertyValue('--alt').trim(),
    pri:css.getPropertyValue('--pri').trim(),
    ink:css.getPropertyValue('--ink').trim(),
    cool:css.getPropertyValue('--cool').trim(),
    bad:css.getPropertyValue('--bad').trim(),
    warn:css.getPropertyValue('--warn').trim(),
    tx:css.getPropertyValue('--tx').trim()
  };

  function beep(f,d,t){
    if(!snd)return;
    try{
      if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
      if(ctx.state==='suspended')ctx.resume();
      var o=ctx.createOscillator(),g=ctx.createGain();
      o.type=t||'triangle';o.frequency.value=f;
      g.gain.setValueAtTime(.08,ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+(d||.08));
      o.connect(g);g.connect(ctx.destination);
      o.start();o.stop(ctx.currentTime+(d||.08));
    }catch(e){}
  }
  function winSong(){[523,659,784,1047].forEach(function(n,i){setTimeout(function(){beep(n,.18,'triangle')},i*85)})}
  sndBtn.onclick=function(){snd=!snd;sndBtn.textContent=snd?'🔊':'🔇';beep(540,.05)};

  function stopLoop(){if(raf){cancelAnimationFrame(raf);raf=0}}
  var keyHandler=null;
  document.addEventListener('keydown',function(e){if(keyHandler)keyHandler(e)});

  /* Tab switcher */
  var tabBtns=document.querySelectorAll('.tab');
  for(var i=0;i<tabBtns.length;i++){
    tabBtns[i].onclick=function(){
      var g=this.getAttribute('data-g');
      for(var j=0;j<tabBtns.length;j++)tabBtns[j].classList.remove('active');
      this.classList.add('active');
      beep(500,.04);
      mount(g);
    };
  }

  function mount(g){
    stopLoop();keyHandler=null;active=g;stage.innerHTML='';
    if(g==='c4')initC4();
    else if(g==='ttt')initTTT();
    else if(g==='hk')initHockey();
    else if(g==='g2048')init2048();
    else if(g==='snake')initSnake();
    else if(g==='brk')initBreakout();
    else if(g==='mem')initMemory();
    else if(g==='ms')initMines();
  }

  /* ---- 1. CONNECT 4 (2P / CPU) ---- */
  function initC4(){
    var R=6,CL=7,b=[],turn=1,over=false,vsCpu=true,winCells=[];
    function reset(){b=Array.from({length:R},function(){return Array(CL).fill(0)});turn=1;over=false;winCells=[];draw()}
    function checkWin(bd,pl){
      var dr=[[0,1],[1,0],[1,1],[1,-1]];
      for(var r=0;r<R;r++)for(var c=0;c<CL;c++)if(bd[r][c]===pl){
        for(var d=0;d<4;d++){
          var cells=[[r,c]],nr=r,nc=c;
          for(var k=1;k<4;k++){nr+=dr[d][0];nc+=dr[d][1];if(nr>=0&&nr<R&&nc>=0&&nc<CL&&bd[nr][nc]===pl)cells.push([nr,nc]);else break}
          if(cells.length===4)return cells;
        }
      }
      return null;
    }
    function drop(c){
      if(over)return false;
      var r=-1;for(var i=R-1;i>=0;i--)if(b[i][c]===0){r=i;break}
      if(r<0)return false;
      b[r][c]=turn;beep(turn===1?420:360,.05);
      var w=checkWin(b,turn);
      if(w){over=true;winCells=w;winSong();draw();return true}
      if(b[0].every(function(v){return v!==0})){over=true;draw();return true}
      turn=turn===1?2:1;draw();return true;
    }
    function cpuMove(){
      if(over||!vsCpu||turn!==2)return;
      var avail=[];for(var c=0;c<CL;c++)if(b[0][c]===0)avail.push(c);
      if(!avail.length)return;
      for(var t=2;t>=1;t--){
        for(var i=0;i<avail.length;i++){
          var c=avail[i],r=-1;for(var rr=R-1;rr>=0;rr--)if(b[rr][c]===0){r=rr;break}
          b[r][c]=t;var ok=checkWin(b,t);b[r][c]=0;if(ok){drop(c);return}
        }
      }
      avail.sort(function(a,z){return Math.abs(a-3)-Math.abs(z-3)+(Math.random()-.5)*1.8});
      drop(avail[0]);
    }
    function draw(){
      var msg=over?(winCells.length?(turn===1?'🏆 P1':'🏆 '+(vsCpu?'CPU':'P2')):'🤝 Draw'):(turn===1?'● P1':(vsCpu?'● CPU':'● P2'));
      stage.innerHTML='<div class="bar"><button class="btn" id="c4Mode">'+(vsCpu?'1P vs CPU':'2P Local')+'</button><span class="status">'+msg+'</span><button class="btn pri" id="c4R">↻</button></div><div class="c4-grid" id="c4G"></div>';
      var g=document.getElementById('c4G');
      for(var r=0;r<R;r++)for(var c=0;c<CL;c++){
        var d=document.createElement('div');
        var v=b[r][c];
        var isW=winCells.some(function(p){return p[0]===r&&p[1]===c});
        d.className='c4-cell'+(v===1?' p1':v===2?' p2':'')+(isW?' win':'');
        d.setAttribute('data-c',c);
        d.onclick=function(){
          if(vsCpu&&turn===2)return;
          if(drop(+this.getAttribute('data-c'))&&vsCpu&&!over)setTimeout(cpuMove,280);
        };
        g.appendChild(d);
      }
      document.getElementById('c4Mode').onclick=function(){vsCpu=!vsCpu;reset()};
      document.getElementById('c4R').onclick=reset;
    }
    reset();
  }

  /* ---- 2. TIC-TAC-TOE (3x3..5x5 · Easy/Med/Hard · 2P) ---- */
  function initTTT(){
    var N=3,b=[],turn='X',over=false,vsCpu=true,lvl='med',winLine=[];
    function need(){return N===3?3:4}
    function winner(bd){
      var nd=need(),dr=[[0,1],[1,0],[1,1],[1,-1]];
      for(var r=0;r<N;r++)for(var c=0;c<N;c++){
        var m=bd[r*N+c];if(!m)continue;
        for(var d=0;d<4;d++){
          var ln=[r*N+c],ok=true;
          for(var k=1;k<nd;k++){
            var nr=r+dr[d][0]*k,nc=c+dr[d][1]*k;
            if(nr<0||nr>=N||nc<0||nc>=N||bd[nr*N+nc]!==m){ok=false;break}
            ln.push(nr*N+nc);
          }
          if(ok)return ln;
        }
      }
      return null;
    }
    function mm3(bd,isMax,dep){
      var w=winner(bd);if(w)return bd[w[0]]==='O'?100-dep:dep-100;
      if(bd.every(Boolean))return 0;
      var best=isMax?-999:999;
      for(var i=0;i<9;i++)if(!bd[i]){
        bd[i]=isMax?'O':'X';
        var v=mm3(bd,!isMax,dep+1);bd[i]='';
        best=isMax?Math.max(best,v):Math.min(best,v);
      }
      return best;
    }
    function reset(){b=Array(N*N).fill('');turn='X';over=false;winLine=[];draw()}
    function play(i){
      if(over||b[i])return false;
      b[i]=turn;beep(turn==='X'?540:380,.05);
      var w=winner(b);if(w){over=true;winLine=w;winSong();draw();return true}
      if(b.every(Boolean)){over=true;draw();return true}
      turn=turn==='X'?'O':'X';draw();return true;
    }
    function scoreBoard(bd){
      var nd=need(),dr=[[0,1],[1,0],[1,1],[1,-1]],sc=0,mid=(N-1)/2;
      for(var r=0;r<N;r++)for(var c=0;c<N;c++){
        var m=bd[r*N+c];if(m){var bn=Math.max(0,N-Math.abs(r-mid)-Math.abs(c-mid))*2;sc+=m==='O'?bn:-bn}
        for(var d=0;d<4;d++){
          var er=r+dr[d][0]*(nd-1),ec=c+dr[d][1]*(nd-1);
          if(er<0||er>=N||ec<0||ec>=N)continue;
          var mc=0,oc=0;
          for(var k=0;k<nd;k++){var v=bd[(r+dr[d][0]*k)*N+(c+dr[d][1]*k)];if(v==='O')mc++;else if(v==='X')oc++}
          if(mc&&oc)continue;
          if(mc)sc+=mc===nd-1?900:mc===nd-2?100:12;
          else if(oc)sc-=oc===nd-1?1300:oc===nd-2?140:14;
        }
      }
      return sc;
    }
    function cpu(){
      if(over||!vsCpu||turn!=='O')return;
      var emp=[];for(var i=0;i<N*N;i++)if(!b[i])emp.push(i);
      if(!emp.length)return;
      if(lvl==='easy'){play(emp[Math.floor(Math.random()*emp.length)]);return}
      for(var i=0;i<emp.length;i++){var m=emp[i];b[m]='O';if(winner(b)){b[m]='';play(m);return}b[m]=''}
      if(lvl==='hard'||Math.random()<.85){
        for(var i=0;i<emp.length;i++){var m=emp[i];b[m]='X';if(winner(b)){b[m]='';play(m);return}b[m]=''}
      }
      if(N===3&&lvl==='hard'){
        var best=-999,opts=[];
        for(var i=0;i<emp.length;i++){var m=emp[i];b[m]='O';var v=mm3(b,false,0);b[m]='';if(v>best){best=v;opts=[m]}else if(v===best)opts.push(m)}
        play(opts[Math.floor(Math.random()*opts.length)]);return;
      }
      var bestM=emp[0],bestS=-1e9;
      for(var i=0;i<emp.length;i++){
        var m=emp[i];b[m]='O';var sc=scoreBoard(b)+(lvl==='med'?(Math.random()-.5)*40:(Math.random()-.5)*6);b[m]='';
        if(sc>bestS){bestS=sc;bestM=m}
      }
      play(bestM);
    }
    function draw(){
      var msg=over?(winLine.length?'🏆 '+b[winLine[0]]:'🤝 Draw'):turn+' · '+need();
      var szBtns=[3,4,5].map(function(s){return '<button class="btn'+(N===s?' pri':'')+'" data-sz="'+s+'">'+s+'×'+s+'</button>'}).join('');
      var lvBtns=vsCpu?['easy','med','hard'].map(function(l){return '<button class="btn'+(lvl===l?' pri':'')+'" data-lv="'+l+'">'+(l==='easy'?'E':l==='med'?'M':'H')+'</button>'}).join(''):'';
      stage.innerHTML='<div class="bar"><button class="btn" id="tMode">'+(vsCpu?'1P CPU':'2P')+'</button><span class="status">'+msg+'</span><button class="btn pri" id="tR">↻</button></div><div class="bar" style="justify-content:center">'+szBtns+(lvBtns?'<span style="width:6px"></span>'+lvBtns:'')+'</div><div class="ttt-grid" id="tG" style="grid-template-columns:repeat('+N+',minmax(0,1fr));grid-template-rows:repeat('+N+',minmax(0,1fr));aspect-ratio:1;max-width:'+(N>=5?'320':'290')+'px;gap:'+(N>=5?'6':'8')+'px"></div>';
      var g=document.getElementById('tG');
      b.forEach(function(v,i){
        var c=document.createElement('button');
        c.className='ttt-cell'+(v==='X'?' x':v==='O'?' o':'')+(winLine.indexOf(i)>=0?' win':'');
        c.style.fontSize=N===3?'44px':N===4?'32px':'24px';
        c.style.borderRadius=N>=5?'12px':'18px';
        c.textContent=v;
        c.onclick=function(){if(vsCpu&&turn==='O')return;if(play(i)&&vsCpu&&!over)setTimeout(cpu,230)};
        g.appendChild(c);
      });
      stage.querySelectorAll('[data-sz]').forEach(function(bt){bt.onclick=function(){N=+this.getAttribute('data-sz');reset()}});
      stage.querySelectorAll('[data-lv]').forEach(function(bt){bt.onclick=function(){lvl=this.getAttribute('data-lv');draw()}});
      document.getElementById('tMode').onclick=function(){vsCpu=!vsCpu;reset()};
      document.getElementById('tR').onclick=reset;
    }
    reset();
  }

  /* ---- 3. 2048 ---- */
  function init2048(){
    var g=[],score=0,won=false,colors={0:C.alt,2:'#334155',4:'#475569',8:'#d97706',16:'#ea580c',32:'#dc2626',64:'#b91c1c',128:'#ca8a04',256:'#16a34a',512:'#0d9488',1024:'#2563eb',2048:C.pri};
    function spawn(){
      var e=[];for(var i=0;i<16;i++)if(!g[i])e.push(i);
      if(e.length)g[e[Math.floor(Math.random()*e.length)]]=Math.random()<.9?2:4;
    }
    function reset(){g=Array(16).fill(0);score=0;won=false;spawn();spawn();draw()}
    function slide(row){
      var a=row.filter(Boolean),out=[];
      for(var i=0;i<a.length;i++){
        if(a[i]===a[i+1]){var v=a[i]*2;out.push(v);score+=v;if(v===2048&&!won){won=true;winSong()}i++}
        else out.push(a[i]);
      }
      while(out.length<4)out.push(0);
      return out;
    }
    function move(dir){
      var prev=g.join(',');
      for(var i=0;i<4;i++){
        var idx=dir==='L'?[i*4,i*4+1,i*4+2,i*4+3]:dir==='R'?[i*4+3,i*4+2,i*4+1,i*4]:dir==='U'?[i,i+4,i+8,i+12]:[i+12,i+8,i+4,i];
        var next=slide(idx.map(function(k){return g[k]}));
        for(var j=0;j<4;j++)g[idx[j]]=next[j];
      }
      if(g.join(',')!==prev){beep(440,.04);spawn();draw()}
    }
    function draw(){
      stage.innerHTML='<div class="bar"><span class="stat">★ '+score+'</span><button class="btn pri" id="r2048">↻</button></div><div class="g2048" id="b2048" dir="ltr"></div><div class="dpad" dir="ltr"><div></div><button data-d="U">▲</button><div></div><button data-d="L">◄</button><button data-d="D">▼</button><button data-d="R">►</button></div>';
      var b=document.getElementById('b2048');
      g.forEach(function(v){
        var d=document.createElement('div');d.className='t2';
        d.textContent=v||'';
        d.style.background=colors[v]||C.pri;
        d.style.color=v===0?'transparent':v===2048?C.ink:'#fff';
        d.style.fontSize=v>=1024?'18px':v>=128?'21px':'24px';
        b.appendChild(d);
      });
      document.getElementById('r2048').onclick=reset;
      var sx=0,sy=0;
      b.ontouchstart=function(e){sx=e.touches[0].clientX;sy=e.touches[0].clientY};
      b.ontouchend=function(e){
        var dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;
        if(Math.max(Math.abs(dx),Math.abs(dy))>22)move(Math.abs(dx)>Math.abs(dy)?(dx>0?'R':'L'):(dy>0?'D':'U'));
      };
      stage.querySelectorAll('.dpad button').forEach(function(bt){bt.onclick=function(){move(this.getAttribute('data-d'))}});
    }
    keyHandler=function(e){
      var m={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'U',ArrowDown:'D'};
      if(m[e.key]){e.preventDefault();move(m[e.key])}
    };
    reset();
  }

  /* ---- 4. SNAKE ---- */
  function initSnake(){
    var N=16,S=19,sn,dir,nd,food,score,dead,last=0;
    stage.innerHTML='<div class="bar"><span class="stat" id="snS">★ 0</span><span class="status" id="snM"></span><button class="btn pri" id="snR">↻</button></div><canvas id="snC" width="'+N*S+'" height="'+N*S+'"></canvas><div class="dpad" dir="ltr"><div></div><button data-d="0,-1">▲</button><div></div><button data-d="-1,0">◄</button><button data-d="0,1">▼</button><button data-d="1,0">►</button></div>';
    var cv=document.getElementById('snC'),cx=cv.getContext('2d'),sc=document.getElementById('snS'),ms=document.getElementById('snM');
    function place(){
      do{food={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)}}
      while(sn.some(function(p){return p.x===food.x&&p.y===food.y}));
    }
    function reset(){sn=[{x:7,y:8},{x:6,y:8},{x:5,y:8}];dir={x:1,y:0};nd={x:1,y:0};score=0;dead=false;ms.textContent='';sc.textContent='★ 0';place()}
    function setDir(x,y){if(dir.x!==-x||dir.y!==-y)nd={x:x,y:y}}
    function loop(t){
      if(active!=='snake')return;
      if(!dead&&t-last>125){
        last=t;dir=nd;
        var h={x:(sn[0].x+dir.x+N)%N,y:(sn[0].y+dir.y+N)%N};
        if(sn.some(function(p){return p.x===h.x&&p.y===h.y})){dead=true;ms.textContent='✕';beep(160,.25,'sawtooth')}
        else{
          sn.unshift(h);
          if(h.x===food.x&&h.y===food.y){score+=10;sc.textContent='★ '+score;beep(680,.07);place()}
          else sn.pop();
        }
      }
      cx.fillStyle=C.bg;cx.fillRect(0,0,cv.width,cv.height);
      cx.fillStyle='rgba(255,255,255,0.03)';
      for(var y=0;y<N;y++)for(var x=0;x<N;x++)if((x+y)%2===0)cx.fillRect(x*S,y*S,S,S);
      cx.fillStyle=C.bad;cx.beginPath();cx.arc(food.x*S+S/2,food.y*S+S/2,S/2-2,0,7);cx.fill();
      sn.forEach(function(p,i){
        cx.fillStyle=i===0?C.pri:C.cool;
        cx.beginPath();cx.roundRect(p.x*S+1.5,p.y*S+1.5,S-3,S-3,5);cx.fill();
      });
      raf=requestAnimationFrame(loop);
    }
    var sx=0,sy=0;
    cv.ontouchstart=function(e){sx=e.touches[0].clientX;sy=e.touches[0].clientY};
    cv.ontouchend=function(e){
      var dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;
      if(Math.max(Math.abs(dx),Math.abs(dy))>18){
        if(Math.abs(dx)>Math.abs(dy))setDir(dx>0?1:-1,0);else setDir(0,dy>0?1:-1);
      }
    };
    stage.querySelectorAll('.dpad button').forEach(function(bt){
      bt.onclick=function(){var a=this.getAttribute('data-d').split(',');setDir(+a[0],+a[1])};
    });
    keyHandler=function(e){
      if(e.key==='ArrowLeft'){e.preventDefault();setDir(-1,0)}
      if(e.key==='ArrowRight'){e.preventDefault();setDir(1,0)}
      if(e.key==='ArrowUp'){e.preventDefault();setDir(0,-1)}
      if(e.key==='ArrowDown'){e.preventDefault();setDir(0,1)}
    };
    document.getElementById('snR').onclick=reset;
    reset();raf=requestAnimationFrame(loop);
  }

  /* ---- 5. BREAKOUT ---- */
  function initBreakout(){
    var W=304,H=340,px,pw=72,bx,by,vx,vy,bricks,score,over,win;
    stage.innerHTML='<div class="bar"><span class="stat" id="bkS">★ 0</span><span class="status" id="bkM"></span><button class="btn pri" id="bkR">↻</button></div><canvas id="bkC" width="'+W+'" height="'+H+'"></canvas>';
    var cv=document.getElementById('bkC'),cx=cv.getContext('2d'),sc=document.getElementById('bkS'),ms=document.getElementById('bkM');
    function reset(){
      px=W/2-pw/2;bx=W/2;by=H-52;vx=2.6;vy=-3.4;score=0;over=false;win=false;ms.textContent='';sc.textContent='★ 0';
      bricks=[];var cols=[C.bad,C.warn,C.pri,C.cool];
      for(var r=0;r<4;r++)for(var c=0;c<7;c++)bricks.push({x:8+c*41.5,y:34+r*22,w:37,h:16,alive:true,col:cols[r]});
    }
    function moveTo(clientX){
      var rect=cv.getBoundingClientRect();
      var x=(clientX-rect.left)*(W/rect.width);
      px=Math.max(4,Math.min(W-pw-4,x-pw/2));
    }
    cv.onmousemove=function(e){moveTo(e.clientX)};
    cv.ontouchmove=function(e){e.preventDefault();moveTo(e.touches[0].clientX)};
    cv.ontouchstart=function(e){moveTo(e.touches[0].clientX)};
    function loop(){
      if(active!=='brk')return;
      if(!over&&!win){
        bx+=vx;by+=vy;
        if(bx<7||bx>W-7){vx=-vx;beep(380,.03)}
        if(by<7){vy=-vy;beep(400,.03)}
        if(by>H-24&&by<H-10&&bx>px-5&&bx<px+pw+5&&vy>0){
          vy=-Math.abs(vy);vx=(bx-(px+pw/2))*0.11;beep(520,.05);
        }
        var rem=0;
        for(var i=0;i<bricks.length;i++){
          var b=bricks[i];if(!b.alive)continue;rem++;
          if(bx+6>b.x&&bx-6<b.x+b.w&&by+6>b.y&&by-6<b.y+b.h){
            b.alive=false;vy=-vy;score+=10;sc.textContent='★ '+score;beep(620+i*10,.05);rem--;break;
          }
        }
        if(rem===0){win=true;ms.textContent='🏆';winSong()}
        if(by>H+10){over=true;ms.textContent='✕';beep(160,.25,'sawtooth')}
      }
      cx.fillStyle=C.bg;cx.fillRect(0,0,W,H);
      bricks.forEach(function(b){if(!b.alive)return;cx.fillStyle=b.col;cx.beginPath();cx.roundRect(b.x,b.y,b.w,b.h,4);cx.fill()});
      cx.fillStyle=C.pri;cx.beginPath();cx.roundRect(px,H-22,pw,10,5);cx.fill();
      cx.fillStyle=C.tx;cx.beginPath();cx.arc(bx,by,6.5,0,7);cx.fill();
      raf=requestAnimationFrame(loop);
    }
    document.getElementById('bkR').onclick=reset;
    reset();raf=requestAnimationFrame(loop);
  }

  /* ---- 6. MEMORY MATCH ---- */
  function initMemory(){
    var icons=['★','◆','♠','♥','●','▲','☀','♪'],deck=[],open=[],done=0,moves=0,lock=false;
    function reset(){
      deck=icons.concat(icons).map(function(v,i){return{v:v,i:i,f:false,m:false}}).sort(function(){return Math.random()-.5});
      open=[];done=0;moves=0;lock=false;draw();
    }
    function draw(){
      var win=done===icons.length;
      stage.innerHTML='<div class="bar"><span class="stat">'+moves+'</span><span class="status">'+(win?'🏆':'')+'</span><button class="btn pri" id="mmR">↻</button></div><div class="mem-grid" id="mmG"></div>';
      var g=document.getElementById('mmG');
      deck.forEach(function(c,idx){
        var el=document.createElement('button');
        el.className='mem-card'+(c.f?' open':'')+(c.m?' done':'');
        el.textContent=(c.f||c.m)?c.v:'◈';
        el.onclick=function(){
          if(lock||c.f||c.m)return;
          c.f=true;open.push(idx);beep(520,.04);draw();
          if(open.length===2){
            moves++;lock=true;
            var a=deck[open[0]],b=deck[open[1]];
            if(a.v===b.v){
              setTimeout(function(){a.m=b.m=true;done++;open=[];lock=false;if(done===icons.length)winSong();else beep(720,.07);draw()},260);
            }else{
              setTimeout(function(){a.f=b.f=false;open=[];lock=false;draw()},560);
            }
          }
        };
        g.appendChild(el);
      });
      document.getElementById('mmR').onclick=reset;
    }
    reset();
  }

  /* ---- 7. 2P SPLIT-SCREEN AIR HOCKEY (2P / CPU) ---- */
  function initHockey(){
    var W=300,H=400,vsCpu=false,s1=0,s2=0,over=false;
    var p1={x:W/2,y:H-54,vx:0,vy:0,r:22},p2={x:W/2,y:54,vx:0,vy:0,r:22},pk={x:W/2,y:H/2,vx:0,vy:0,r:13};
    stage.innerHTML='<div class="bar"><button class="btn" id="hkM">2P Split</button><span class="status" id="hkS">0 — 0</span><button class="btn pri" id="hkR">↻</button></div><canvas id="hkC" width="'+W+'" height="'+H+'"></canvas>';
    var cv=document.getElementById('hkC'),cx=cv.getContext('2d'),sc=document.getElementById('hkS'),mb=document.getElementById('hkM');
    function serve(dir){pk.x=W/2;pk.y=H/2+(dir||1)*28;pk.vx=(Math.random()-.5)*2;pk.vy=0;p1.x=W/2;p1.y=H-54;p2.x=W/2;p2.y=54}
    function reset(){s1=0;s2=0;over=false;sc.textContent='0 — 0';serve(1)}
    function clampP(p,isTop){p.x=Math.max(p.r+4,Math.min(W-p.r-4,p.x));p.y=isTop?Math.max(p.r+4,Math.min(H/2-p.r-2,p.y)):Math.max(H/2+p.r+2,Math.min(H-p.r-4,p.y))}
    function handlePts(list){
      var rc=cv.getBoundingClientRect();
      for(var i=0;i<list.length;i++){
        var tx=(list[i].clientX-rc.left)*(W/rc.width),ty=(list[i].clientY-rc.top)*(H/rc.height);
        if(ty>=H/2){p1.vx=tx-p1.x;p1.vy=ty-p1.y;p1.x=tx;p1.y=ty;clampP(p1,false)}
        else if(!vsCpu){p2.vx=tx-p2.x;p2.vy=ty-p2.y;p2.x=tx;p2.y=ty;clampP(p2,true)}
      }
    }
    cv.ontouchstart=function(e){e.preventDefault();handlePts(e.touches)};
    cv.ontouchmove=function(e){e.preventDefault();handlePts(e.touches)};
    cv.onmousemove=function(e){if(e.buttons||vsCpu)handlePts([e])};
    function hit(p){
      var dx=pk.x-p.x,dy=pk.y-p.y,d=Math.hypot(dx,dy),mn=pk.r+p.r;
      if(d<mn&&d>0.01){
        var nx=dx/d,ny=dy/d;pk.x=p.x+nx*mn;pk.y=p.y+ny*mn;
        var sp=Math.min(11,Math.hypot(pk.vx,pk.vy)*0.9+Math.hypot(p.vx,p.vy)*0.45+4.2);
        pk.vx=nx*sp+p.vx*0.25;pk.vy=ny*sp+p.vy*0.25;beep(580,.04);
      }
    }
    function loop(){
      if(active!=='hk')return;
      if(!over){
        if(vsCpu){
          var tx=pk.y<H/2?pk.x:W/2,ty=pk.y<H/2?Math.min(H/2-28,pk.y-12):52;
          p2.vx=(tx-p2.x)*0.11;p2.vy=(ty-p2.y)*0.11;p2.x+=p2.vx;p2.y+=p2.vy;clampP(p2,true);
        }
        pk.x+=pk.vx;pk.y+=pk.vy;pk.vx*=0.992;pk.vy*=0.992;
        if(pk.x<pk.r+4){pk.x=pk.r+4;pk.vx=Math.abs(pk.vx);beep(320,.03)}
        if(pk.x>W-pk.r-4){pk.x=W-pk.r-4;pk.vx=-Math.abs(pk.vx);beep(320,.03)}
        var inGoal=pk.x>W*0.3&&pk.x<W*0.7;
        if(pk.y<pk.r+4){
          if(inGoal){s1++;sc.textContent=s1+' — '+s2;if(s1>=7){over=true;sc.textContent='🏆 P1 ('+s1+'-'+s2+')';winSong()}else{beep(760,.12);serve(-1)}}
          else{pk.y=pk.r+4;pk.vy=Math.abs(pk.vy);beep(320,.03)}
        }
        if(pk.y>H-pk.r-4){
          if(inGoal){s2++;sc.textContent=s1+' — '+s2;if(s2>=7){over=true;sc.textContent='🏆 '+(vsCpu?'CPU':'P2')+' ('+s1+'-'+s2+')';winSong()}else{beep(240,.12);serve(1)}}
          else{pk.y=H-pk.r-4;pk.vy=-Math.abs(pk.vy);beep(320,.03)}
        }
        hit(p1);hit(p2);p1.vx*=0.6;p1.vy*=0.6;p2.vx*=0.6;p2.vy*=0.6;
      }
      cx.fillStyle=C.bg;cx.fillRect(0,0,W,H);
      cx.strokeStyle='rgba(255,255,255,.15)';cx.lineWidth=2;
      cx.beginPath();cx.moveTo(0,H/2);cx.lineTo(W,H/2);cx.stroke();
      cx.beginPath();cx.arc(W/2,H/2,42,0,7);cx.stroke();
      cx.fillStyle=C.bad;cx.fillRect(W*0.3,0,W*0.4,5);
      cx.fillStyle=C.pri;cx.fillRect(W*0.3,H-5,W*0.4,5);
      [[p2,C.bad],[p1,C.pri]].forEach(function(it){
        cx.fillStyle=it[1];cx.beginPath();cx.arc(it[0].x,it[0].y,it[0].r,0,7);cx.fill();
        cx.strokeStyle='#fff';cx.lineWidth=3;cx.beginPath();cx.arc(it[0].x,it[0].y,it[0].r*0.5,0,7);cx.stroke();
      });
      cx.fillStyle=C.tx;cx.beginPath();cx.arc(pk.x,pk.y,pk.r,0,7);cx.fill();
      raf=requestAnimationFrame(loop);
    }
    mb.onclick=function(){vsCpu=!vsCpu;mb.textContent=vsCpu?'1P CPU':'2P Split';reset()};
    document.getElementById('hkR').onclick=reset;
    reset();raf=requestAnimationFrame(loop);
  }

  /* ---- 8. MINESWEEPER (8x8 · 10 Mines) ---- */
  function initMines(){
    var N=8,M=10,bd=[],op=[],fl=[],started=false,over=false,won=false,flagMode=false;
    var numCols=['','#38bdf8','#4ade80','#f87171','#a78bfa','#fbbf24','#2dd4bf','#f472b6','#fff'];
    function reset(){bd=Array(N*N).fill(0);op=Array(N*N).fill(false);fl=Array(N*N).fill(false);started=false;over=false;won=false;draw()}
    function seed(safeIdx){
      var placed=0;
      while(placed<M){
        var i=Math.floor(Math.random()*N*N);
        if(i===safeIdx||bd[i]===-1)continue;
        bd[i]=-1;placed++;
      }
      for(var r=0;r<N;r++)for(var c=0;c<N;c++)if(bd[r*N+c]!==-1){
        var cnt=0;
        for(var dr=-1;dr<=1;dr++)for(var dc=-1;dc<=1;dc++){
          var nr=r+dr,nc=c+dc;if(nr>=0&&nr<N&&nc>=0&&nc<N&&bd[nr*N+nc]===-1)cnt++;
        }
        bd[r*N+c]=cnt;
      }
    }
    function flood(i){
      var st=[i];
      while(st.length){
        var cur=st.pop();if(op[cur]||fl[cur])continue;
        op[cur]=true;
        if(bd[cur]===0){
          var r=Math.floor(cur/N),c=cur%N;
          for(var dr=-1;dr<=1;dr++)for(var dc=-1;dc<=1;dc++){
            var nr=r+dr,nc=c+dc;if(nr>=0&&nr<N&&nc>=0&&nc<N&&!op[nr*N+nc])st.push(nr*N+nc);
          }
        }
      }
    }
    function tap(i){
      if(over||won)return;
      if(flagMode){if(!op[i]){fl[i]=!fl[i];beep(480,.04);draw()}return}
      if(fl[i]||op[i])return;
      if(!started){started=true;seed(i)}
      if(bd[i]===-1){over=true;for(var k=0;k<N*N;k++)if(bd[k]===-1)op[k]=true;beep(150,.28,'sawtooth');draw();return}
      flood(i);beep(560,.04);
      var rem=0;for(var k=0;k<N*N;k++)if(!op[k]&&bd[k]!==-1)rem++;
      if(rem===0){won=true;winSong()}
      draw();
    }
    function draw(){
      var left=M-fl.filter(Boolean).length;
      stage.innerHTML='<div class="bar"><button class="btn'+(flagMode?' pri':'')+'" id="msF">'+(flagMode?'⚑ Flag ON':'⛏ Dig')+'</button><span class="status">'+(won?'🏆':over?'💥':'⚑ '+left)+'</span><button class="btn pri" id="msR">↻</button></div><div class="ms-grid" id="msG"></div>';
      var g=document.getElementById('msG');
      for(var i=0;i<N*N;i++){
        var bt=document.createElement('button');
        bt.className='ms-cell'+(op[i]?' open':'')+(op[i]&&bd[i]===-1?' mine':'');
        if(op[i]){bt.textContent=bd[i]===-1?'💣':(bd[i]||'');if(bd[i]>0)bt.style.color=numCols[bd[i]]}
        else if(fl[i])bt.textContent='⚑';
        bt.setAttribute('data-i',i);
        bt.onclick=function(){tap(+this.getAttribute('data-i'))};
        g.appendChild(bt);
      }
      document.getElementById('msF').onclick=function(){flagMode=!flagMode;draw()};
      document.getElementById('msR').onclick=reset;
    }
    reset();
  }

  mount('c4');
})();
${closeScript}
</body>
</html>`;
}

export function downloadOfflinePack(theme: RetroTheme, lang: Language): void {
  const html = buildOfflinePackHtml(theme, lang);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = OFFLINE_PACK_FILENAME;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function shareOrDownloadOfflinePack(
  theme: RetroTheme,
  lang: Language
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const html = buildOfflinePackHtml(theme, lang);
  const file = new File([html], OFFLINE_PACK_FILENAME, { type: 'text/html;charset=utf-8' });

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };

  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: 'PocketPlay Offline (8 Games)',
        text:
          lang === 'ar'
            ? 'افتح ملف HTML مباشرة بدون إنترنت واستمتع بـ 8 ألعاب منها هوكي لشخصين!'
            : 'Open this HTML file directly with zero internet to play 8 games including 2P Air Hockey!',
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to direct file download if Web Share rejects file sharing
    }
  }

  downloadOfflinePack(theme, lang);
  return 'downloaded';
}
