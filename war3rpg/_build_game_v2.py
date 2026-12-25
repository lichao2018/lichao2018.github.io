# -*- coding: utf-8 -*-
"""从原始 index.html 构建 v2：6 个 8方向精灵人物 + 中心基地 + 四面八方刷怪"""
import os, glob, json, re, base64

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'index.html')
DST = os.path.join(ROOT, 'cyber_hacker.html')
DIRS = ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east']
STATES = ['Idle', 'attack', 'move']

# ---------- 收集 6 个人物的精灵帧 ----------
def load_char(char):
    out = {}
    for st in STATES:
        out[st] = {}
        if char == 'hacker':
            folder = {'Idle': 'a_cyberpunk_hacker_girl-Idle/Idle/rotations',
                      'attack': 'a_cyberpunk_hacker_girl-attack/attack/rotations',
                      'move': 'a_cyberpunk_hacker_girl-move/move/rotations'}[st]
            base = os.path.join(ROOT, '_assets_extract', folder)
        else:
            base = os.path.join(ROOT, 'characters', char, st, 'rotations')
        for d in DIRS:
            p = os.path.join(base, d + '.png')
            assert os.path.exists(p), f'missing sprite: {p}'
            with open(p, 'rb') as f:
                out[st][d] = 'data:image/png;base64,' + base64.b64encode(f.read()).decode('ascii')
    return out

CHARS = ['hacker', 'archer', 'mage', 'elf', 'skeleton', 'orc']
UNIT_SPRITES = {c: load_char(c) for c in CHARS}

with open(SRC, 'r', encoding='utf-8') as f:
    html = f.read()

def rep(old, new, label, count=1):
    global html
    n = html.count(old)
    assert n >= count, f'ANCHOR NOT FOUND [{label}] expected>={count} got {n}'
    html = html.replace(old, new, count)
    print('OK:', label)

# 0. 去掉平台注入脚本
rep('<script data-page-node-id="4xxBvuQ7eH6yVY3oEKjiwS" src="/page/page_comm/inject.js"></script>\n', '', 'remove-inject')

# 1. 标题 / 品牌 / 文案
rep('夺形者 · 可玩原型', '夺形者：六英雄 · 可玩原型', 'title')
rep('<!--pnid:zUqsGhnDRHwo2qvpie8ZwH-->夺形者</h1>', '<!--pnid:zUqsGhnDRHwo2qvpie8ZwH-->六英雄</h1>', 'brand')
rep('《夺形者》v1.0 可玩原型 · WASD / 方向键 / 虚拟摇杆移动',
    '《夺形者：六英雄》v2.0 · 基地居中 · 敌人四面来袭 · WASD / 方向键 / 虚拟摇杆移动', 'footer')
rep('看清敌人构成，安排接力顺序。你只操控一位角色，但整支小队的光环与克制关系都会替你战斗。',
    '六位英雄全员登场（8 方向待机 / 移动 / 攻击像素精灵）。基地位于战场正中央，敌人从四面八方涌来 —— 看清来势，安排接力顺序，守住核心。', 'hero-copy')
rep('守波次 · 夺碎片 · 合成形态', '守中心 · 抗四面 · 夺碎片 · 合成形态', 'eyebrow')
# element-cycle 文案
html = re.sub(r'(<div[^>]*class="element-cycle">).*?(</div>)',
              r'\1<b style="color:#ff5fd2">迅捷</b> → <b style="color:#a78bfa">奥术</b> → <b style="color:#ff9f43">重装</b> → <b style="color:#ff5fd2">迅捷</b><span>（伤害 +30%）</span>\2',
              html, count=1, flags=re.S)
print('OK: element-cycle')

# 2. CSS 头像图片适配
rep('@media(max-width:760px){',
    '.avatar img,.relay-item img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated;display:block}\n@media(max-width:760px){',
    'css-avatar')

# 3. 注入 UNIT_SPRITES 与精灵渲染工具（放在 drawArt 之后）
rep("const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);",
    "const UNIT_SPRITES=" + json.dumps(UNIT_SPRITES, separators=(',', ':')) + ";\n"
    "const unitImages={};Object.entries(UNIT_SPRITES).forEach(([id,st])=>{unitImages[id]={};Object.entries(st).forEach(([s,dirs])=>{unitImages[id][s]={};Object.entries(dirs).forEach(([d,src])=>{const im=new Image();im.src=src;unitImages[id][s][d]=im})})});\n"
    "const DIR8=['east','south-east','south','south-west','west','north-west','north','north-east'];\n"
    "const dir8=angle=>DIR8[Math.round(((angle*180/Math.PI+360)%360)/45)%8];\n"
    "function unitAvatar(id){return '<img src=\"'+UNIT_SPRITES[id].Idle.south+'\" alt=\"'+TYPES[id].name+'\">';}\n"
    "function drawUnitSprite(id,state,angle,size){const st=state==='attack'?'attack':(state==='move'?'move':'Idle');const dir=dir8(angle);const img=unitImages[id]&&unitImages[id][st]&&unitImages[id][st][dir];if(img&&img.complete&&img.naturalWidth)ctx.drawImage(img,-size/2,-size/2,size,size);else{ctx.font='30px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(TYPES[id].icon,0,0)}}\n"
    "const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);",
    'sprites-and-helpers')

# 4. TYPES -> 6 个英雄
rep("const TYPES={bug:{name:'甲虫',icon:'🪲',color:'#ff7b8f',atk:'虫',beats:'bird',desc:'均衡输出 · 攻击光环'},bird:{name:'游隼',icon:'🦅',color:'#ffd166',atk:'鸟',beats:'frog',desc:'迅捷输出 · 攻速光环'},frog:{name:'岩蛙',icon:'🐸',color:'#75da87',atk:'蛙',beats:'bug',desc:'坚韧坦克 · 减伤光环'},moth:{name:'夜蛾',icon:'🦋',color:'#c292ff',atk:'虫',beats:'bird',desc:'秘术治疗 · 治疗光环'},turtle:{name:'铁龟',icon:'🐢',color:'#64c7ff',atk:'蛙',beats:'bug',desc:'重装守卫 · 减伤光环'},phoenix:{name:'焰羽',icon:'🔥',color:'#ff9f43',atk:'鸟',beats:'frog',desc:'高阶治疗 · 治疗光环'}};",
    "const TYPES={hacker:{name:'霓虹骇客',icon:'👩‍💻',color:'#ff5fd2',atk:'swift',beats:'arcane',desc:'数据骇入 · 攻速光环'},archer:{name:'弓箭手',icon:'🏹',color:'#75da87',atk:'swift',beats:'arcane',desc:'精准射击 · 攻击光环'},mage:{name:'大法师',icon:'🔮',color:'#a78bfa',atk:'arcane',beats:'heavy',desc:'奥术增伤 · 攻击光环'},elf:{name:'精灵人',icon:'🧝',color:'#51e5d1',atk:'arcane',beats:'heavy',desc:'圣光剑舞 · 治疗光环'},skeleton:{name:'骷髅人',icon:'💀',color:'#cbd6e8',atk:'heavy',beats:'swift',desc:'亡灵坚韧 · 减伤光环'},orc:{name:'兽族战士',icon:'🪓',color:'#ff9f43',atk:'heavy',beats:'swift',desc:'重装狂战 · 减伤光环'}};",
    'TYPES')

# 4b. ENEMY_ICONS & WEAPONS 补齐新英雄
rep("const ENEMY_ICONS={bug:'🪲',bird:'🦇',frog:'🐸',moth:'🦟',turtle:'🐊',phoenix:'🔥'};",
    "const ENEMY_ICONS={hacker:'👩‍💻',archer:'🏹',mage:'🔮',elf:'🧝',skeleton:'💀',orc:'🪓'};", 'ENEMY_ICONS')
rep("const WEAPONS={bug:['sword','🗡️'],bird:['bow','🏹'],frog:['hammer','🔨'],moth:['wand','🪄'],turtle:['hammer','🔨'],phoenix:['bow','🏹']};",
    "const WEAPONS={hacker:['pulse','⚡'],archer:['bow','🏹'],mage:['wand','🪄'],elf:['sword','🗡️'],skeleton:['sword','🗡️'],orc:['hammer','🪓']};", 'WEAPONS')

# 5. LEVELS -> 新人物编成，去掉"固定路线"描述
rep("const LEVELS=[{name:'苔痕边境',sub:'虫群探路',desc:'固定路线上的甲虫群，适合熟悉接力与光环。',types:['bug','bird'],enemy:['bug','bug','bird'],count:3,color:'#51e5d1'},{name:'沉没湿地',sub:'蛙蛾混编',desc:'复用甲虫与游隼，并加入蛙群和远程夜蛾。',types:['bug','bird','frog','moth'],enemy:['bug','bird','frog','moth'],count:4,color:'#75da87'},{name:'暮色巢穴',sub:'全员来袭',desc:'前面关卡敌人全员回归，夜蛾、铁龟和凤凰加入。',types:['bug','bird','frog','moth','turtle','phoenix'],enemy:['bug','bird','frog','moth','turtle','phoenix'],count:4,color:'#ffd166'}];",
    "const LEVELS=[{name:'霓虹边境',sub:'近战试探',desc:'弓箭手与骇客从四面逼近，熟悉接力与光环。',types:['hacker','archer'],enemy:['archer','hacker','archer'],count:3,color:'#51e5d1'},{name:'奥术回廊',sub:'法术混编',desc:'大法师与精灵人加入战局，远程火力更猛。',types:['hacker','archer','mage','elf'],enemy:['archer','mage','elf','hacker'],count:4,color:'#75da87'},{name:'亡者围城',sub:'全员来袭',desc:'骷髅人与兽族战士领衔，六英雄从四面合围。',types:['hacker','archer','mage','elf','skeleton','orc'],enemy:['archer','mage','elf','skeleton','orc','hacker'],count:4,color:'#ffd166'}];",
    'LEVELS')

# 6. 初始存档
rep("let save={unlocked:1,cores:0,units:[{id:'bug',rank:1,level:1},{id:'bird',rank:1,level:1}],shards:{bug:4,bird:4,frog:0,moth:0,turtle:0,phoenix:0},highShards:{phoenix:0},squad:['bug','bird'],clears:{}};",
    "let save={unlocked:1,cores:0,units:[{id:'hacker',rank:1,level:1},{id:'archer',rank:1,level:1}],shards:{hacker:4,archer:4,mage:0,elf:0,skeleton:0,orc:0},highShards:{orc:0},squad:['hacker','archer'],clears:{}};",
    'save')
html = html.replace('shapeShifterSave', 'sixHeroesSave')

# 7. 渲染函数里的图标/高级碎片判断
rep("t==='frog'?'frog':t==='bird'?'bird':'bug'", "t.atk==='heavy'?'frog':t.atk==='swift'?'bird':'bug'", 'renderLevels-tag')
rep("id==='phoenix'?(save.highShards.phoenix||0):save.shards[id]||0,need=id==='phoenix'?20:10",
    "id==='orc'?(save.highShards.orc||0):save.shards[id]||0,need=id==='orc'?20:10", 'collection-count')
rep("${id==='phoenix'?'高级':'普通'}碎片", "${id==='orc'?'高级':'普通'}碎片", 'collection-label')
rep("const id=b.dataset.summon,need=id==='phoenix'?20:10;if(id==='phoenix'){if((save.highShards.phoenix||0)<need)return;save.highShards.phoenix-=need}else{",
    "const id=b.dataset.summon,need=id==='orc'?20:10;if(id==='orc'){if((save.highShards.orc||0)<need)return;save.highShards.orc-=need}else{",
    'summon')
# 头像渲染（所有 avatar 用精灵）
rep('<div class="avatar" style="color:${t.color};background:${t.color}18">${t.icon}</div><div><h4>${t.name} · ${u.rank}阶</h4>',
    '<div class="avatar" style="color:${t.color};background:${t.color}18">${unitAvatar(u.id)}</div><div><h4>${t.name} · ${u.rank}阶</h4>', 'avatar-roster')
rep('<div class="avatar" style="color:${t.color};background:${t.color}18">${t.icon}</div><div class="info"><b>${t.name} · ${u.rank}阶</b>',
    '<div class="avatar" style="color:${t.color};background:${t.color}18">${unitAvatar(id)}</div><div class="info"><b>${t.name} · ${u.rank}阶</b>', 'avatar-squad')
rep('<div class="avatar" style="color:${t.color};background:${t.color}18">${t.icon}</div><div style="flex:1">',
    '<div class="avatar" style="color:${t.color};background:${t.color}18">${unitAvatar(u.id)}</div><div style="flex:1">', 'avatar-available')
rep("style=\"color:${t.color};background:${t.color}15;${u?'':'filter:grayscale(1);opacity:.5'}\">${t.icon}</div>",
    "style=\"color:${t.color};background:${t.color}15;${u?'':'filter:grayscale(1);opacity:.5'}\">${unitAvatar(id)}</div>", 'avatar-collection')
rep('style="color:${u.color}">${u.icon}<small>${i+1}</small>',
    'style="color:${u.color}">${unitAvatar(u.id)}<small>${i+1}</small>', 'avatar-relay')

# 8. 光环按 desc 关键字通用判定
rep("if(id==='bug')arr.push({icon:'⚔',name:'攻击光环',value:`全队伤害 +${10+(r-1)*4}%`});if(id==='bird')arr.push({icon:'⌁',name:'攻速光环',value:`全队攻速 +${15+(r-1)*5}%`});if(t.desc.includes('减伤'))arr.push({icon:'◈',name:'减伤光环',value:`全队减伤 ${10+(r-1)*3}%`});if(t.desc.includes('治疗'))arr.push({icon:'✚',name:'治疗光环',value:`每秒恢复 ${Math.min(3,1+(r-1)*.3).toFixed(1)}%`})",
    "if(t.desc.includes('攻击'))arr.push({icon:'⚔',name:'攻击光环',value:`全队伤害 +${10+(r-1)*4}%`});if(t.desc.includes('攻速'))arr.push({icon:'⌁',name:'攻速光环',value:`全队攻速 +${15+(r-1)*5}%`});if(t.desc.includes('减伤'))arr.push({icon:'◈',name:'减伤光环',value:`全队减伤 ${10+(r-1)*3}%`});if(t.desc.includes('治疗'))arr.push({icon:'✚',name:'治疗光环',value:`每秒恢复 ${Math.min(3,1+(r-1)*.3).toFixed(1)}%`})",
    'auras')

# 9. 中心基地坐标（替代固定路线 path）
rep("const path=[];function makePath(){path.length=0;const top=H*.18,bottom=H*.84,left=W*.08,right=W*.9;path.push({x:left,y:top+70},{x:W*.28,y:top+70},{x:W*.28,y:bottom-70},{x:W*.58,y:bottom-70},{x:W*.58,y:top+130},{x:right,y:top+130});}\nfunction pointAt(d){let d0=path[0],total=0;for(let i=1;i<path.length;i++){let a=path[i-1],b=path[i],l=Math.hypot(b.x-a.x,b.y-a.y);if(d<=total+l){let t=(d-total)/l;return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}}total+=l}return path[path.length-1]}\nconst pathLength=()=>path.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-path[i].x,p.y-path[i].y),0);",
    "const base={x:W/2,y:H/2};\n"
    "function edgeSpawn(){const a=Math.random()*Math.PI*2,rx=W/2+26,ry=H/2+26,c=Math.cos(a),s=Math.sin(a),t=Math.min(rx/(Math.abs(c)||1e-6),ry/(Math.abs(s)||1e-6));return{x:base.x+c*t,y:base.y+s*t,a}}",
    'base-and-spawn')

# 10. startLevel：玩家在基地周围出生，初始化动画字段
rep("currentLevel=i;makePath();const squad=save.squad.map((id,index)=>{",
    "currentLevel=i;base.x=W/2;base.y=H/2;const squad=save.squad.map((id,index)=>{", 'start-base')
rep("team:'player',r:22,x:W*.22+index*35,y:H*.48+index*35,",
    "team:'player',r:22,x:base.x+70+index*32,y:base.y-10+index*32,", 'start-pos')

# 11. spawnEnemy：四面八方边缘生成，朝中心
rep("const p=pointAt(0);battle.enemies.push({type,team:'enemy',...t,x:p.x,y:p.y,hp,maxHp,speed,dist:0,atkCd:Math.random(),hit:0,boss,adv,ranged:type==='bird'||type==='phoenix'||type==='moth'||boss,r:boss?26:adv?19:15,slow:0,shootCd:2+Math.random()*2,windup:0,attackTarget:null});",
    "const p=edgeSpawn();battle.enemies.push({type,team:'enemy',...t,x:p.x,y:p.y,hp,maxHp,speed,atkCd:Math.random(),hit:0,boss,adv,ranged:type==='archer'||type==='mage'||type==='hacker'||boss,faceAngle:Math.atan2(base.y-p.y,base.x-p.x),attackAnim:0,r:boss?26:adv?19:15,slow:0,shootCd:2+Math.random()*2,windup:0,attackTarget:null});",
    'spawnEnemy')
rep("adv=type==='phoenix'||type==='turtle'||boss,", "adv=type==='orc'||type==='skeleton'||boss,", 'spawnEnemy-adv')
rep("battle.drops.push({x:e.x+15,y:e.y,type:'phoenix',high:true,life:15})",
    "battle.drops.push({x:e.x+15,y:e.y,type:'orc',high:true,life:15})", 'boss-drop')

# 12. 战斗速度/攻速/伤害克制里的旧 id
rep("let rate=p.id==='bird'?.38:.5;", "let rate=(p.id==='archer'||p.id==='hacker')?.38:.5;", 'attack-rate')
rep("const cyc={bug:'bird',bird:'frog',frog:'bug'};", "const cyc={swift:'arcane',arcane:'heavy',heavy:'swift'};", 'damage-cyc')
rep("showToast(p.name+' · 夺形爆发');", "showToast(p.name+(p.id==='hacker'?' · 骇入脉冲':' · 英雄爆发'));", 'skill-toast')
rep("p.skillCd=8;const cx=p.x,cy=p.y;", "p.skillCd=8;p.attackAnim=0.35;const cx=p.x,cy=p.y;", 'skill-anim')

# 13. update：敌人朝中心推进，到达中心扣血
old_enemy_move = "const pos=pointAt(e.dist);e.x=pos.x;e.y=pos.y;e.dist+=e.speed*dt;const end=pointAt(pathLength());if(dist(e,end)<12){"
new_enemy_move = "const ea=Math.atan2(base.y-e.y,base.x-e.x);e.faceAngle=ea;e.x+=Math.cos(ea)*e.speed*dt;e.y+=Math.sin(ea)*e.speed*dt;e.attackAnim=Math.max(0,(e.attackAnim||0)-dt);if(dist(e,base)<34){"
rep(old_enemy_move, new_enemy_move, 'enemy-move')
# 敌人发起攻击时播放 attack 精灵
rep("e.atkCd=e.boss?1.5:1.8;e.windup=e.boss?.7:.5;e.attackTarget=target",
    "e.atkCd=e.boss?1.5:1.8;e.windup=e.boss?.7:.5;e.attackTarget=target;e.attackAnim=.28;e.faceAngle=Math.atan2(target.y-e.y,target.x-e.x)",
    'enemy-attack-anim')
# 玩家攻击触发
rep("const target=nearestEnemy(p,attackRange());if(!target)return;let rate=",
    "const target=nearestEnemy(p,attackRange());if(!target)return;p.attackAnim=0.18;p.attackAngle=Math.atan2(target.y-p.y,target.x-p.x);let rate=", 'player-attack-anim')
rep("for(const p of battle.squad){p.inv=Math.max(0,p.inv-dt);",
    "for(const p of battle.squad){p.attackAnim=Math.max(0,(p.attackAnim||0)-dt);p.inv=Math.max(0,p.inv-dt);", 'decay-anim')
rep("const sp=190;active.x=clamp(",
    "const sp=190;active.moving=len>0.05;if(active.moving)active.faceAngle=Math.atan2(dy,dx);active.x=clamp(", 'active-facing')
rep("if(p!==active){const d=dist(p,active);if(d>95){",
    "if(p!==active){const d=dist(p,active);p.moving=d>55||d>95;if(d>1)p.faceAngle=Math.atan2(active.y-p.y,active.x-p.x);if(d>95){", 'ai-facing')

# 14. draw：去掉固定路线绘制，基地画在正中心
s = html.index('if(path.length){')
e = html.index('\n', s)
NEW_BASE = (
    "const bp=base;ctx.save();ctx.translate(bp.x,bp.y);"
    "ctx.strokeStyle='#51e5d122';ctx.lineWidth=1.5;ctx.setLineDash([6,8]);"
    "ctx.beginPath();ctx.arc(0,0,56+Math.sin(battle?battle.time*2:0)*3,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);"
    "ctx.shadowColor='#51e5d1';ctx.shadowBlur=25;ctx.fillStyle='#163b3b';ctx.strokeStyle='#51e5d1';ctx.lineWidth=3;"
    "ctx.beginPath();for(let i=0;i<6;i++){let a=-Math.PI/2+i*Math.PI/3;let x=Math.cos(a)*30,y=Math.sin(a)*30;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath();ctx.fill();ctx.stroke();"
    "ctx.fillStyle='#a6fff2';ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('◈',0,2);ctx.restore()"
)
html = html[:s] + NEW_BASE + html[e:]
print('OK: draw-base-center')

# 15. 玩家/敌人精灵渲染（去掉额外武器）
rep("function drawPlayerWeapon(p){const target=nearestEnemy(p,attackRange()),a=target?Math.atan2(target.y-p.y,target.x-p.x):0;drawArt(p.weapon,Math.cos(a)*33,Math.sin(a)*33,25,p.weaponIcon)}",
    "function drawPlayerWeapon(p){}", 'noop-pweapon')
rep("if(p.hit>0)ctx.globalAlpha=.65;drawArt('hero_'+p.id,0,5,58,p.icon);",
    "if(p.hit>0)ctx.globalAlpha=.65;const pst=(p.attackAnim||0)>0?'attack':(p.moving?'move':'Idle');const pang=(p.attackAnim||0)>0?(p.attackAngle||0):(p.faceAngle||Math.PI/2);drawUnitSprite(p.id,pst,pang,58);",
    'draw-player')
rep("function drawEnemyWeapon(e){const t=e.attackTarget||nearestPlayer(e,220),a=t?Math.atan2(t.y-e.y,t.x-e.x):0;const key=e.ranged?'bow':(e.boss?'hammer':'sword'),fallback=e.ranged?'🏹':(e.boss?'🔨':'🗡️');drawArt(key,Math.cos(a)*(e.r+17),Math.sin(a)*(e.r+17),e.boss?30:24,fallback)}",
    "function drawEnemyWeapon(e){}", 'noop-eweapon')
rep("if(e.hit>0)ctx.globalAlpha=.6;drawArt('enemy_'+e.type,0,4,e.r*3.1,e.enemyIcon);",
    "ctx.fillStyle='#ff627a33';ctx.beginPath();ctx.arc(0,0,e.r+10,0,Math.PI*2);ctx.fill();if(e.hit>0)ctx.globalAlpha=.6;const est=(e.windup>0||(e.attackAnim||0)>0)?'attack':'move';drawUnitSprite(e.type,est,e.faceAngle||0,e.r*3.4);",
    'draw-enemy')

with open(DST, 'w', encoding='utf-8') as f:
    f.write(html)
print('WROTE', DST, os.path.getsize(DST), 'bytes')
