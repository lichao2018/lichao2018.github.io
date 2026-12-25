# -*- coding: utf-8 -*-
import base64, json, os

ROOT = os.path.dirname(os.path.abspath(__file__))
EXTRACT = os.path.join(ROOT, '_assets_extract')
SRC = os.path.join(ROOT, 'index.html')
DST = os.path.join(ROOT, 'cyber_hacker.html')

STATES = {
    'Idle': 'a_cyberpunk_hacker_girl-Idle/Idle/rotations',
    'move': 'a_cyberpunk_hacker_girl-move/move/rotations',
    'attack': 'a_cyberpunk_hacker_girl-attack/attack/rotations',
}
DIRS = ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east']

sprites = {}
for st, folder in STATES.items():
    sprites[st] = {}
    for d in DIRS:
        p = os.path.join(EXTRACT, folder, d + '.png')
        with open(p, 'rb') as f:
            sprites[st][d] = 'data:image/png;base64,' + base64.b64encode(f.read()).decode('ascii')

with open(SRC, 'r', encoding='utf-8') as f:
    html = f.read()

def rep(old, new, label, count=1):
    global html
    n = html.count(old)
    assert n >= count, f'ANCHOR NOT FOUND [{label}] expected>={count} got {n}'
    html = html.replace(old, new, count)
    print('OK:', label)

# 0. Remove platform inject script (would 404 locally)
rep('<script data-page-node-id="4xxBvuQ7eH6yVY3oEKjiwS" src="/page/page_comm/inject.js"></script>\n', '', 'remove-inject')

# 1. Title / brand / footer / hero copy
rep('<title data-page-node-id="wG2FmvTMJIHPh53Zp45CjT" data-pnid-children="aBqilCZ1PSjEJdWeJi34B5">夺形者 · 可玩原型</title>',
    '<title data-page-node-id="wG2FmvTMJIHPh53Zp45CjT" data-pnid-children="aBqilCZ1PSjEJdWeJi34B5">夺形者：霓虹骇客 · 可玩原型</title>', 'title')
rep('<!--pnid:zUqsGhnDRHwo2qvpie8ZwH-->夺形者</h1>',
    '<!--pnid:zUqsGhnDRHwo2qvpie8ZwH-->霓虹骇客</h1>', 'brand')
rep('《夺形者》v1.0 可玩原型 · WASD / 方向键 / 虚拟摇杆移动',
    '《夺形者：霓虹骇客》v1.1 · 赛博朋克主角 · WASD / 方向键 / 虚拟摇杆移动', 'footer')
rep('看清敌人构成，安排接力顺序。你只操控一位角色，但整支小队的光环与克制关系都会替你战斗。',
    '霓虹骇客作为你的主控登场 —— 8 方向 Idle / 移动 / 攻击三态精灵全开。看清敌人构成，安排接力顺序，整支小队的光环与克制关系都会替你战斗。', 'hero-copy')

# 2. CSS for pixel avatar images
rep('@media(max-width:760px){',
    '.avatar img,.relay-item img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated;display:block}\n@media(max-width:760px){',
    'css-avatar')

# 3. Inject sprites right after 'use strict'
rep("'use strict';",
    "'use strict';\nconst HACKER_SPRITES=" + json.dumps(sprites, separators=(',', ':')) + ";",
    'sprites-data')

# 4. Preload images + hero_hacker art + dir helper, before artImages build
rep("const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);",
    "const hackerImages={};Object.entries(HACKER_SPRITES).forEach(([st,dirs])=>{hackerImages[st]={};Object.entries(dirs).forEach(([d,src])=>{const im=new Image();im.src=src;hackerImages[st][d]=im})});\n"
    "EMOJI_ART.hero_hacker=HACKER_SPRITES.Idle.south;\n"
    "const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);",
    'preload')

# 5. Hacker drawing helper before TYPES
helper = (
    "const HACKER_DIRS=['east','south-east','south','south-west','west','north-west','north','north-east'];\n"
    "function hackerDir(angle){const deg=(angle*180/Math.PI+360)%360;return HACKER_DIRS[Math.round(deg/45)%8]}\n"
    "function unitAvatar(id){return id==='hacker'?'<img src=\"'+HACKER_SPRITES.Idle.south+'\" alt=\"霓虹骇客\">':TYPES[id].icon}\n"
    "function drawHackerSprite(p){const attacking=(p.attackAnim||0)>0;const st=attacking?'attack':(p.moving?'move':'Idle');"
    "const dir=hackerDir(attacking?(p.attackAngle||0):(p.faceAngle||Math.PI/2));"
    "const img=hackerImages[st]&&hackerImages[st][dir];"
    "const bob=st==='move'?Math.sin(battle.time*14)*2.5:st==='Idle'?Math.sin(battle.time*3)*1.2:0;"
    "const lunge=attacking?Math.min(1,p.attackAnim/0.18)*5:0;"
    "ctx.save();if(p.hit>0)ctx.globalAlpha=.6;"
    "if(attacking){const a=p.attackAngle||0;ctx.translate(Math.cos(a)*lunge,Math.sin(a)*lunge)}"
    "ctx.translate(0,5+bob);"
    "if(img&&img.complete&&img.naturalWidth)ctx.drawImage(img,-30,-30,60,60);"
    "else drawArt('hero_hacker',0,0,58,'👩‍💻');"
    "ctx.restore()}\n"
)
rep("const TYPES={bug:", helper + "const TYPES={bug:", 'draw-helper')

# 6. Register hacker type
rep("Object.keys(TYPES).forEach(id=>{TYPES[id].enemyIcon=ENEMY_ICONS[id];TYPES[id].weapon=WEAPONS[id][0];TYPES[id].weaponIcon=WEAPONS[id][1]});",
    "Object.keys(TYPES).forEach(id=>{TYPES[id].enemyIcon=ENEMY_ICONS[id];TYPES[id].weapon=WEAPONS[id][0];TYPES[id].weaponIcon=WEAPONS[id][1]});\n"
    "TYPES.hacker={name:'霓虹骇客',icon:'👩‍💻',color:'#ff5fd2',atk:'鸟',beats:'frog',desc:'数据骇入 · 攻速光环',enemyIcon:'👩‍💻',weapon:'pulse',weaponIcon:'⚡'};",
    'hacker-type')

# 7. Save defaults + dedicated storage key
rep("let save={unlocked:1,cores:0,units:[{id:'bug',rank:1,level:1},{id:'bird',rank:1,level:1}],shards:{bug:4,bird:4,frog:0,moth:0,turtle:0,phoenix:0},highShards:{phoenix:0},squad:['bug','bird'],clears:{}};",
    "let save={unlocked:1,cores:0,units:[{id:'hacker',rank:1,level:1},{id:'bug',rank:1,level:1},{id:'bird',rank:1,level:1}],shards:{hacker:4,bug:4,bird:4,frog:0,moth:0,turtle:0,phoenix:0},highShards:{phoenix:0},squad:['hacker','bug'],clears:{}};",
    'save-defaults')
html = html.replace('shapeShifterSave', 'neonHackerSave')

# 8. Menu / roster / squad / available / collection avatars use real sprite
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

# 9. Aura for hacker
rep("if(id==='bird')arr.push({icon:'⌁',name:'攻速光环',value:`全队攻速 +${15+(r-1)*5}%`});",
    "if(id==='bird'||id==='hacker')arr.push({icon:'⌁',name:'攻速光环',value:`全队攻速 +${15+(r-1)*5}%`});", 'aura')

# 10. Squad init extra animation fields
rep('inv:1,hit:0,orb:0}});',
    "inv:1,hit:0,orb:0,attackAnim:0,attackAngle:Math.PI/2,moving:false,faceAngle:Math.PI/2}});", 'squad-fields')

# 11. Attack animation trigger
rep('const target=nearestEnemy(p,attackRange());if(!target)return;let rate=',
    'const target=nearestEnemy(p,attackRange());if(!target)return;p.attackAnim=0.18;p.attackAngle=Math.atan2(target.y-p.y,target.x-p.x);let rate=', 'attack-trigger')

# 12. Skill animation + hacker toast
rep('p.skillCd=8;const cx=p.x,cy=p.y;',
    'p.skillCd=8;p.attackAnim=0.35;const cx=p.x,cy=p.y;', 'skill-trigger')
rep("showToast(p.name+' · 夺形爆发');",
    "showToast(p.name+(p.id==='hacker'?' · 骇入脉冲':' · 夺形爆发'));", 'skill-toast')

# 13. Movement facing / moving state for active player
rep('const sp=190;active.x=clamp(active.x+dx*sp*dt,20,W-20);active.y=clamp(active.y+dy*sp*dt,20,H-20);playerAttack(active,dt);',
    'const sp=190;active.moving=len>0.05;if(active.moving)active.faceAngle=Math.atan2(dy,dx);active.x=clamp(active.x+dx*sp*dt,20,W-20);active.y=clamp(active.y+dy*sp*dt,20,H-20);playerAttack(active,dt);', 'active-facing')

# 14. Decay attackAnim & AI teammate facing
rep('for(const p of battle.squad){p.inv=Math.max(0,p.inv-dt);',
    'for(const p of battle.squad){p.attackAnim=Math.max(0,(p.attackAnim||0)-dt);p.inv=Math.max(0,p.inv-dt);', 'decay')
rep('if(p!==active){const d=dist(p,active);if(d>95){',
    'if(p!==active){const d=dist(p,active);p.moving=d>55||d>95;if(d>1)p.faceAngle=Math.atan2(active.y-p.y,active.x-p.x);if(d>95){', 'ai-facing')

# 15. Draw: skip separate weapon for hacker & use sprite renderer
rep('function drawPlayerWeapon(p){const target=',
    "function drawPlayerWeapon(p){if(p.id==='hacker')return;const target=", 'skip-weapon')
rep("drawArt('hero_'+p.id,0,5,58,p.icon);",
    "if(p.id==='hacker')drawHackerSprite(p);else drawArt('hero_'+p.id,0,5,58,p.icon);", 'draw-player')

with open(DST, 'w', encoding='utf-8') as f:
    f.write(html)
print('WROTE', DST, os.path.getsize(DST), 'bytes')
