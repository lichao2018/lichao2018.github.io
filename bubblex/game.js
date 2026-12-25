(() => {
  const COLORS = ['#f04f70','#f6a847','#f5d75c','#51c79a','#54a8ed','#a778ec'];
  const OBSTACLES = ['', '❄', '▧', '⌇'];
  const NAMES = ['', '冰冻', '木箱', '藤蔓'];
  const SAMPLE = [
    [[1,0,0,0],[2,0,0,0],[3,1,0,0],[4,0,0,0],[5,0,0,0],[6,0,0,0],[2,0,0,0],[1,0,0,0]],
    [[2,0,0,0],[3,0,0,0],[4,2,1,0],[5,0,0,0],[6,0,0,0],[1,0,0,0],[3,0,0,0],[2,0,0,0]],
    [[3,0,0,0],[4,0,0,0],[5,3,2,1],[6,0,0,0],[1,0,0,0],[2,1,0,0],[4,0,0,0],[3,0,0,0]],
    [[4,0,0,0],[5,0,0,0],[6,2,0,0],[1,0,0,0],[2,0,0,0],[3,0,0,0],[5,1,1,0],[4,0,0,0]],
    [[5,0,0,0],[6,0,0,0],[1,0,0,0],[2,0,0,0],[3,0,0,0],[4,1,0,0],[6,0,0,0],[5,0,0,0]],
    [[0,0,0,0],[2,0,0,0],[3,0,0,0],[4,0,0,0],[5,2,0,0],[6,0,0,0],[1,0,0,0],[0,0,0,0]]
  ];
  const canvas = document.querySelector('#gameCanvas'); const ctx = canvas.getContext('2d');
  const stage = document.querySelector('#gameStage'); const scoreEl = document.querySelector('#score'); const shotsEl = document.querySelector('#shots');
  const nextEl = document.querySelector('#nextBubble'); const messageEl = document.querySelector('#message'); const input = document.querySelector('#configInput'); const errorEl = document.querySelector('#configError');
  let board = [], rows = 0, cols = 0, radius = 21, gap = 37, offsetX = 0, offsetY = 24;
  let score = 0, shots = 25, current = 1, next = 2, flying = null, aiming = null, isOver = false;
  const clone = x => JSON.parse(JSON.stringify(x));
  const randomColor = () => Math.floor(Math.random() * COLORS.length) + 1;
  function normalize(raw) {
    if (!Array.isArray(raw) || !raw.length || !raw.every(r => Array.isArray(r))) throw Error('配置必须是非空二维数组。');
    const width = Math.max(...raw.map(r => r.length)); if (width > 14 || raw.length > 14) throw Error('最多支持 14 × 14 的关卡。');
    return raw.map(row => Array.from({length: width}, (_, c) => {
      const item = row[c] ?? [0,0,0,0]; if (!Array.isArray(item) || item.length !== 4 || !item.every(Number.isInteger)) throw Error('每个位置必须恰好是 4 个整数，例如 [2,1,0,0]。');
      const [bubble,...layers] = item; if (bubble < 0 || bubble > 6 || layers.some(n => n < 0 || n > 3)) throw Error('泡泡仅能为 0–6，障碍仅能为 0–3。');
      return { bubble, layers };
    }));
  }
  function saveConfig() { localStorage.setItem('bubbleQuestConfig', input.value); }
  function start(raw) {
    board = normalize(raw); rows = board.length; cols = board[0].length; score = 0; shots = 25; current = randomColor(); next = randomColor(); flying = null; aiming = null; isOver = false; messageEl.classList.add('hidden'); updateHud(); resize(); draw();
  }
  function updateHud() { scoreEl.textContent = String(score).padStart(5,'0'); shotsEl.textContent = shots; nextEl.className = `mini-bubble color-${next}`; nextEl.style.background = COLORS[next-1]; }
  function resize() { const r = stage.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; canvas.width = Math.round(r.width*dpr); canvas.height = Math.round(r.height*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); const width=r.width, height=r.height; radius = Math.min(25, Math.max(15, (width - 28) / (cols + .5) / 2)); gap = radius * 1.74; offsetX = (width - (cols - 1) * gap) / 2; offsetY = Math.max(radius + 12, 26); shooter = {x:width/2, y:height - Math.max(60, radius*3)}; }
  let shooter = {x:0,y:0};
  function cellPos(row,col) { return { x:offsetX + col*gap + (row%2 ? gap/2 : 0), y:offsetY + row*gap*.86 }; }
  function valid(r,c) { return r>=0 && r<rows && c>=0 && c<cols; }
  function neighbors(r,c) { const odd=r%2; return [[r,c-1],[r,c+1],[r-1,c-(odd?0:1)],[r-1,c+(odd?1:0)],[r+1,c-(odd?0:1)],[r+1,c+(odd?1:0)]].filter(([a,b])=>valid(a,b)); }
  function drawBubble(x,y,color,scale=1) { const rr=radius*scale; const grad=ctx.createRadialGradient(x-rr*.35,y-rr*.45,rr*.1,x,y,rr); grad.addColorStop(0,'#fff'); grad.addColorStop(.13, '#ffffffcc'); grad.addColorStop(.17,COLORS[color-1]); grad.addColorStop(1, shade(COLORS[color-1],-32)); ctx.fillStyle=grad; ctx.beginPath(); ctx.arc(x,y,rr,0,Math.PI*2); ctx.fill(); ctx.lineWidth=1.5; ctx.strokeStyle='#ffffffa8'; ctx.stroke(); }
  function shade(hex, amt) { const n=parseInt(hex.slice(1),16); const ch=x=>Math.max(0,Math.min(255,x+amt)).toString(16).padStart(2,'0'); return `#${ch(n>>16)}${ch((n>>8)&255)}${ch(n&255)}`; }
  function drawObstacle(x,y,layers) { const active=layers.find(x=>x>0); if (!active) return; ctx.save(); ctx.font=`${Math.max(15,radius*.92)}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#182047'; ctx.beginPath(); ctx.arc(x+radius*.48,y+radius*.48,radius*.51,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#fff'; ctx.fillText(OBSTACLES[active],x+radius*.48,y+radius*.48+1); ctx.restore(); }
  function draw() { const {width,height}=stage.getBoundingClientRect(); ctx.clearRect(0,0,width,height); ctx.save(); ctx.globalAlpha=.18; ctx.strokeStyle='#a6baff'; ctx.lineWidth=1; for(let y=offsetY;y<shooter.y-20;y+=gap*.86){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke()} ctx.restore();
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){const cell=board[r][c]; if(cell.bubble){const p=cellPos(r,c); drawBubble(p.x,p.y,cell.bubble); drawObstacle(p.x,p.y,cell.layers);}}
    if (aiming && !flying) { ctx.save();ctx.setLineDash([5,7]);ctx.strokeStyle='#ffffff80';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(shooter.x,shooter.y);ctx.lineTo(aiming.x,aiming.y);ctx.stroke();ctx.restore(); }
    if(flying) drawBubble(flying.x,flying.y,flying.color); else drawBubble(shooter.x,shooter.y,current,1.08);
    ctx.save();ctx.fillStyle='#ffffffbb';ctx.beginPath();ctx.arc(shooter.x,shooter.y,4,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function posFromEvent(e) { const rect=canvas.getBoundingClientRect(); const p=e.touches?e.touches[0]:e; return {x:p.clientX-rect.left,y:p.clientY-rect.top}; }
  function onDown(e) { if(isOver||flying) return; e.preventDefault(); aiming=posFromEvent(e); draw(); }
  function onMove(e) { if(!aiming||flying) return; e.preventDefault(); aiming=posFromEvent(e); draw(); }
  function onUp(e) { if(!aiming||flying||isOver) return; e.preventDefault(); const target=posFromEvent(e); let dx=target.x-shooter.x, dy=target.y-shooter.y; if(dy>-16) {aiming=null;draw();return;} const len=Math.hypot(dx,dy); flying={x:shooter.x,y:shooter.y,color:current,vx:dx/len*10,vy:dy/len*10}; aiming=null; requestAnimationFrame(step); }
  function step() { if(!flying) return; const {width}=stage.getBoundingClientRect(); flying.x+=flying.vx; flying.y+=flying.vy; if(flying.x<radius||flying.x>width-radius){flying.vx*=-1;flying.x=Math.max(radius,Math.min(width-radius,flying.x));} let hit=flying.y<=offsetY; for(let r=0;r<rows&&!hit;r++)for(let c=0;c<cols;c++){if(!board[r][c].bubble)continue;const p=cellPos(r,c);if(Math.hypot(flying.x-p.x,flying.y-p.y)<radius*1.82){hit=true;break;}}
    if(hit) attach(); else {draw();requestAnimationFrame(step);} }
  function closestEmpty() { let best=null, d=Infinity; for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(board[r][c].bubble)continue;const p=cellPos(r,c), dist=Math.hypot(flying.x-p.x,flying.y-p.y); if(dist<d){d=dist;best=[r,c]}} return best; }
  function attach() { const target=closestEmpty(); if(!target) return finish(false,'棋盘已满'); const [r,c]=target; board[r][c].bubble=flying.color; board[r][c].layers=[0,0,0]; flying=null; shots--; const group=getGroup(r,c); if(group.length>=3) resolve(group); else { dropLoose(); updateHud(); checkEnd(); draw(); } }
  function getGroup(r,c) { const wanted=board[r][c].bubble, seen=new Set, found=[]; const walk=(a,b)=>{const key=`${a},${b}`;if(seen.has(key)||!valid(a,b)||board[a][b].bubble!==wanted)return;seen.add(key);found.push([a,b]);neighbors(a,b).forEach(([x,y])=>walk(x,y));};walk(r,c);return found; }
  function resolve(group) { let removed=0, chipped=0; group.forEach(([r,c])=>{const cell=board[r][c];const layer=cell.layers.findIndex(x=>x>0); if(layer!==-1){const obstacle=cell.layers[layer];cell.layers[layer]=0;chipped++; floatingText(r,c,`${NAMES[obstacle]}破除`);}else{cell.bubble=0;removed++;}}); score+=removed*20+chipped*8; setTimeout(()=>{ if(removed) dropLoose(); updateHud();checkEnd();draw(); },150); draw(); }
  function floatingText(r,c,text) { const p=cellPos(r,c); ctx.save();ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(text,p.x,p.y-radius-10);ctx.restore(); }
  function dropLoose() { const attached=new Set, stack=[]; for(let c=0;c<cols;c++)if(board[0][c].bubble)stack.push([0,c]); while(stack.length){const[r,c]=stack.pop(),key=`${r},${c}`;if(attached.has(key))continue;attached.add(key);neighbors(r,c).forEach(([a,b])=>{if(board[a][b].bubble)stack.push([a,b])});} let fallen=0;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)if(board[r][c].bubble&&!attached.has(`${r},${c}`)){board[r][c]={bubble:0,layers:[0,0,0]};fallen++;}if(fallen)score+=fallen*15; }
  function checkEnd() { const left=board.some(row=>row.some(cell=>cell.bubble)); if(!left) finish(true,'关卡完成！'); else if(shots<=0) finish(false,'泡泡用完了'); }
  function finish(win, title) { isOver=true; messageEl.innerHTML=`<div>${win?'✦':'✕'}<br>${title}<br><button class="button primary" id="playAgain">再玩一次</button></div>`;messageEl.classList.remove('hidden');document.querySelector('#playAgain').onclick=()=>start(normalize(JSON.parse(input.value))); }
  function applyConfig() { try { const raw=JSON.parse(input.value); normalize(raw); errorEl.textContent='';saveConfig();start(raw); document.querySelector('.config-panel').classList.remove('open'); }catch(err){errorEl.textContent=`配置错误：${err.message}`;} }
  document.querySelector('#applyConfigBtn').onclick=applyConfig; document.querySelector('#loadSampleBtn').onclick=()=>{input.value=JSON.stringify(SAMPLE,null,2);errorEl.textContent='';}; document.querySelector('#restartBtn').onclick=()=>{try{start(JSON.parse(input.value));}catch{}};
  document.querySelector('#openConfig').onclick=()=>document.querySelector('.config-panel').classList.add('open');document.querySelector('#toggleConfig').onclick=()=>document.querySelector('.config-panel').classList.remove('open');
  canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',()=>{aiming=null;draw();});window.addEventListener('resize',()=>{resize();draw();});
  const saved=localStorage.getItem('bubbleQuestConfig');input.value=saved||JSON.stringify(SAMPLE,null,2);start(JSON.parse(input.value));
})();
