/* ============================================================
 * 《夺形者》数据层 Data Layer
 * 属性 / 角色 / 敌人 / 光环 / 碎片 / 关卡 全部配置化，便于调参
 * ============================================================ */
(function () {
  'use strict';
  var DZ = (window.DZ = window.DZ || {});

  /* ---------------- 属性克制环 ----------------
   * 虫 → 鸟 → 蛙 → 虫
   * 软克制：克制方 +30%，被克方 -20%
   * Boss 关硬克制：克制方 +50%（被克方仍 -20%）
   */
  var TYPES = {
    bug:  { key: 'bug',  name: '虫', icon: '🐛', color: '#8bd450', dark: '#37561f', beats: 'bird' },
    bird: { key: 'bird', name: '鸟', icon: '🐦', color: '#4db8f5', dark: '#1d5377', beats: 'frog' },
    frog: { key: 'frog', name: '蛙', icon: '🐸', color: '#b483f0', dark: '#563775', beats: 'bug'  }
  };
  var TYPE_KEYS = ['bug', 'bird', 'frog'];

  // 返回 1=攻击方克制防御方, -1=攻击方被克制, 0=无关
  function counterRelation(atkType, defType) {
    if (TYPES[atkType] && TYPES[atkType].beats === defType) return 1;
    if (TYPES[defType] && TYPES[defType].beats === atkType) return -1;
    return 0;
  }
  function damageMultiplier(atkType, defType, hard) {
    var rel = counterRelation(atkType, defType);
    if (rel === 1) return hard ? 1.5 : 1.3;
    if (rel === -1) return 0.8;
    return 1;
  }

  /* ---------------- 光环 ---------------- */
  var AURAS = {
    attack: { key: 'attack', name: '攻击光环', stat: 'atk',   desc: '全队伤害提升',   base: 0.10, per: 0.04,  max: 0.26,  color: '#ff6b5b' },
    speed:  { key: 'speed',  name: '攻速光环', stat: 'aspd',  desc: '全队攻速提升',   base: 0.15, per: 0.05,  max: 0.35,  color: '#ffd45b' },
    heal:   { key: 'heal',   name: '治疗光环', stat: 'regen', desc: '全队每秒回血',   base: 0.010, per: 0.003, max: 0.025, color: '#5be08a' },
    reduce: { key: 'reduce', name: '减伤光环', stat: 'reduce',desc: '全队受伤降低',   base: 0.10, per: 0.03,  max: 0.22,  color: '#5b9be0' },
    move:   { key: 'move',   name: '移速光环', stat: 'mspd',  desc: '全队移速提升',   base: 0.08, per: 0.03,  max: 0.20,  color: '#b48bff' }
  };
  // 总增益上限（移速无额外上限，用光环自身上限约束）
  var GLOBAL_CAPS = { atk: 0.40, aspd: 0.50, reduce: 0.35, regen: 0.03 };

  function auraValue(auraKey, tier) {
    var a = AURAS[auraKey];
    if (!a) return 0;
    return Math.min(a.max, a.base + a.per * ((tier || 1) - 1));
  }

  /* ---------------- 角色（6 名，覆盖 5 种光环） ---------------- */
  // role: 输出 / 坦克 / 治疗 / 辅助
  // attack: melee / ranged
  // skill.type: aoe / volley / shield / healburst / snipe / poison
  var CHARACTERS = {
    grub: {
      id: 'grub', name: '甲虫勇士', type: 'bug', role: '输出', aura: 'attack',
      attack: 'melee', shape: 'beetle', color: '#8bd450',
      desc: '高攻低血，近战旋风斩清怪，适合主控输出。攻击光环提升全队伤害。',
      stats: { hp: 240, atk: 28, aspd: 1.15, mspd: 140, range: 38, armor: 3 },
      skill: { name: '旋风斩', cd: 6, type: 'aoe', mult: 2.2, radius: 96, desc: '对周围敌人造成 2.2 倍伤害' }
    },
    sparrow: {
      id: 'sparrow', name: '飞鸟游侠', type: 'bird', role: '输出', aura: 'speed',
      attack: 'ranged', shape: 'bird', color: '#4db8f5',
      desc: '远程三连射，攻速快。攻速光环让全队出手更频繁。',
      stats: { hp: 155, atk: 22, aspd: 1.40, mspd: 152, range: 215, armor: 0 },
      skill: { name: '三重箭', cd: 5, type: 'volley', mult: 1.6, count: 3, desc: '射出 3 支高伤穿透箭' }
    },
    toad: {
      id: 'toad', name: '巨蛙守卫', type: 'frog', role: '坦克', aura: 'reduce',
      attack: 'melee', shape: 'toad', color: '#b483f0',
      desc: '高血高甲，减伤光环 + 护盾嘲讽，接力救场的中坚。',
      stats: { hp: 430, atk: 18, aspd: 0.85, mspd: 116, range: 42, armor: 10 },
      skill: { name: '大地护盾', cd: 10, type: 'shield', shield: 0.30, taunt: 3, desc: '获得 30% 最大生命护盾并嘲讽周围敌人 3 秒' }
    },
    hive: {
      id: 'hive', name: '蜂群医师', type: 'bug', role: '治疗', aura: 'heal',
      attack: 'ranged', shape: 'bee', color: '#e8c24b',
      desc: '治疗光环持续回血，技能范围治疗队友，续航核心。',
      stats: { hp: 175, atk: 14, aspd: 1.00, mspd: 136, range: 190, armor: 1 },
      skill: { name: '治疗蜂群', cd: 9, type: 'healburst', heal: 0.25, radius: 150, desc: '为范围内友军恢复 25% 最大生命' }
    },
    hawk: {
      id: 'hawk', name: '鹰眼哨兵', type: 'bird', role: '辅助', aura: 'move',
      attack: 'ranged', shape: 'hawk', color: '#7fd4ff',
      desc: '移速光环提升全队机动，狙击单体高伤并击退。',
      stats: { hp: 190, atk: 20, aspd: 1.10, mspd: 148, range: 205, armor: 2 },
      skill: { name: '鹰击长空', cd: 7, type: 'snipe', mult: 3.0, knockback: 90, desc: '对单体造成 3 倍伤害并击退' }
    },
    toxin: {
      id: 'toxin', name: '毒蟾术士', type: 'frog', role: '辅助', aura: 'attack',
      attack: 'ranged', shape: 'toad', color: '#9de06b',
      desc: '攻击光环强化全队，毒雾造成持续伤害并减速敌人。',
      stats: { hp: 185, atk: 17, aspd: 1.00, mspd: 132, range: 188, armor: 1 },
      skill: { name: '腐蚀毒雾', cd: 8, type: 'poison', radius: 96, dps: 9, duration: 5, slow: 0.3, desc: '范围毒雾，持续伤害并减速 30%' }
    }
  };
  var CHARACTER_IDS = Object.keys(CHARACTERS);

  // 角色在指定阶位/等级下的实际数值
  function heroStats(charId, tier, level) {
    var c = CHARACTERS[charId];
    tier = tier || 1; level = level || 1;
    var tm = Math.pow(1.28, tier - 1);
    var lm = 1 + (level - 1) * 0.06;
    var s = c.stats;
    return {
      maxHp: Math.round(s.hp * tm * lm),
      atk: Math.round(s.atk * Math.pow(1.22, tier - 1) * lm),
      aspd: s.aspd,
      mspd: s.mspd,
      range: s.range,
      armor: s.armor + (tier - 1) * 2
    };
  }
  function skillMult(charId, tier) {
    var sk = CHARACTERS[charId].skill;
    return (sk.mult || 1) + (tier - 1) * 0.3;
  }

  /* ---------------- 敌人 ----------------
   * behavior 决定新行为（进阶敌人至少新增一种行为，非纯换皮）
   * normal / charge / multishot / shield / healer / sniper / poison / summon / dive / stomp
   */
  var ENEMIES = {
    // ---- 普通敌人 tier1 ----
    mGrub:    { id:'mGrub',    name:'甲虫兵',   type:'bug',  tier:1, color:'#79b845', shape:'beetle', attack:'melee',  behavior:'normal',    stats:{hp:70,  atk:10, aspd:0.90, mspd:46, range:30,  armor:0}, size:11, drop:{shard:'grub',    rate:0.30}, score:10 },
    mSparrow: { id:'mSparrow', name:'飞鸟兵',   type:'bird', tier:1, color:'#3f9fd6', shape:'bird',   attack:'ranged', behavior:'normal',    stats:{hp:55,  atk:11, aspd:1.10, mspd:52, range:170, armor:0}, size:10, drop:{shard:'sparrow', rate:0.30}, score:12 },
    mToad:    { id:'mToad',    name:'巨蛙兵',   type:'frog', tier:1, color:'#9666cf', shape:'toad',   attack:'melee',  behavior:'normal',    stats:{hp:135, atk:13, aspd:0.70, mspd:36, range:34,  armor:5}, size:15, drop:{shard:'toad',    rate:0.30}, score:16 },
    mHive:    { id:'mHive',    name:'蜂群兵',   type:'bug',  tier:1, color:'#cfa93b', shape:'bee',    attack:'ranged', behavior:'normal',    stats:{hp:60,  atk:9,  aspd:1.20, mspd:48, range:150, armor:0}, size:10, drop:{shard:'hive',    rate:0.30}, score:12 },
    mHawk:    { id:'mHawk',    name:'鹰眼兵',   type:'bird', tier:1, color:'#5fb0d6', shape:'hawk',   attack:'ranged', behavior:'normal',    stats:{hp:66,  atk:12, aspd:0.90, mspd:44, range:178, armor:1}, size:11, drop:{shard:'hawk',    rate:0.30}, score:14 },
    mToxin:   { id:'mToxin',   name:'毒蟾兵',   type:'frog', tier:1, color:'#7cbf55', shape:'toad',   attack:'ranged', behavior:'poison',   stats:{hp:78,  atk:10, aspd:0.95, mspd:40, range:162, armor:2}, size:12, drop:{shard:'toxin',   rate:0.30}, score:14 },

    // ---- 精英敌人 tier2（每个至少新增 1 个行为） ----
    eGrub:    { id:'eGrub',    name:'冲锋甲虫', type:'bug',  tier:2, color:'#a8e85e', shape:'beetle', attack:'melee',  behavior:'charge',    stats:{hp:190, atk:19, aspd:1.05, mspd:58, range:32,  armor:3}, size:14, drop:{eshard:'grub',    rate:0.20}, score:45 },
    eSparrow: { id:'eSparrow', name:'连射飞鸟', type:'bird', tier:2, color:'#66ccff', shape:'bird',   attack:'ranged', behavior:'multishot', stats:{hp:145, atk:16, aspd:1.25, mspd:60, range:195, armor:1}, size:12, drop:{eshard:'sparrow', rate:0.20}, score:48 },
    eToad:    { id:'eToad',    name:'壁垒巨蛙', type:'frog', tier:2, color:'#c79aff', shape:'toad',   attack:'melee',  behavior:'shield',    stats:{hp:360, atk:20, aspd:0.80, mspd:40, range:38,  armor:10},size:19, drop:{eshard:'toad',    rate:0.20}, score:60 },
    eHive:    { id:'eHive',    name:'育母蜂',   type:'bug',  tier:2, color:'#ffd45b', shape:'bee',    attack:'ranged', behavior:'healer',    stats:{hp:170, atk:12, aspd:1.10, mspd:50, range:165, armor:2}, size:13, drop:{eshard:'hive',    rate:0.20}, score:55 },
    eHawk:    { id:'eHawk',    name:'狙击鹰',   type:'bird', tier:2, color:'#9ae6ff', shape:'hawk',   attack:'ranged', behavior:'sniper',    stats:{hp:160, atk:26, aspd:0.75, mspd:48, range:230, armor:2}, size:13, drop:{eshard:'hawk',    rate:0.20}, score:58 },
    eToxin:   { id:'eToxin',   name:'瘟疫毒蟾', type:'frog', tier:2, color:'#a6f070', shape:'toad',   attack:'ranged', behavior:'poison',   stats:{hp:210, atk:16, aspd:1.00, mspd:44, range:180, armor:4}, size:16, drop:{eshard:'toxin',   rate:0.20}, score:58 },

    // ---- Boss tier3 ----
    bossBug:  { id:'bossBug',  name:'虫巢女王', type:'bug',  tier:3, boss:true, color:'#ff7a4d', shape:'beetle', attack:'melee',  behavior:'summon', stats:{hp:2600, atk:34, aspd:1.00, mspd:34, range:46,  armor:12}, size:34, drop:{eshards:['grub','hive'], rate:1, cores:120}, score:400 },
    bossBird: { id:'bossBird', name:'苍穹之鹰', type:'bird', tier:3, boss:true, color:'#ff5b7f', shape:'hawk',   attack:'ranged', behavior:'dive',    stats:{hp:2200, atk:40, aspd:1.20, mspd:62, range:210, armor:8},  size:32, drop:{eshards:['sparrow','hawk'], rate:1, cores:140}, score:420 },
    bossFrog: { id:'bossFrog', name:'深渊巨蟾', type:'frog', tier:3, boss:true, color:'#8f5bff', shape:'toad',   attack:'melee',  behavior:'stomp',   stats:{hp:3400, atk:36, aspd:0.85, mspd:30, range:52,  armor:16}, size:38, drop:{eshards:['toad','toxin'], rate:1, cores:160}, score:460 }
  };

  /* ---------------- 碎片与合成 ----------------
   * 普通碎片 shard_<角色>：10 片合成角色
   * 升阶：1→2 需 20 普通片；2→3 需 30 普通片 + 10 高级片；3 阶封顶
   * 高级碎片 eshard_<角色>：精英/Boss 掉落
   * 保底：每 10 击杀必掉 1 片（对应最后击杀敌人的碎片）
   */
  var SYNTH_COST = 10;
  var MAX_TIER = 3;
  function upgradeCost(tier) {
    if (tier === 1) return { shards: 20, eshards: 0 };
    if (tier === 2) return { shards: 30, eshards: 10 };
    return null;
  }

  /* ---------------- 关卡 ---------------- */
  // 辅助：g=敌人组(type,数量,间隔,延迟)，w=一波
  function g(type, count, interval, delay) { return { type: type, count: count, interval: interval || 0.8, delay: delay || 0 }; }
  function w() { return { groups: Array.prototype.slice.call(arguments) }; }

  var LEVELS = [
    {
      id: 1, name: '虫巢边境', sub: '第一道防线', rec: 'frog', scale: 1.0,
      desc: '甲虫与蜂群从腐叶堆涌出。蛙克虫，带上蛙系角色更轻松。',
      bg: '#0e1812', accent: '#8bd450',
      baseHp: 680,
      waves: [
        w(g('mGrub', 5, 0.95)),
        w(g('mGrub', 7, 0.75), g('mHive', 2, 1.8, 5)),
        w(g('mGrub', 9, 0.60), g('mHive', 4, 1.2, 3))
      ],
      reward: { cores: 60, shards: { grub: 3, hive: 2 } }
    },
    {
      id: 2, name: '林间哨站', sub: '羽翼来袭', rec: 'bug', scale: 1.15,
      desc: '飞鸟与鹰眼从树梢俯冲。虫克鸟，甲虫勇士是这里的主力。',
      bg: '#0e151f', accent: '#4db8f5',
      baseHp: 720,
      waves: [
        w(g('mSparrow', 5, 1.0)),
        w(g('mSparrow', 7, 0.8), g('mHawk', 2, 2.0, 5)),
        w(g('mSparrow', 8, 0.7), g('mHawk', 4, 1.4, 4))
      ],
      reward: { cores: 70, shards: { sparrow: 3, hawk: 2 } }
    },
    {
      id: 3, name: '三岔路口', sub: '虫鸟混编', rec: 'frog', scale: 1.3,
      desc: '虫鸟混编波次，逼你带上多属性角色。通关解锁第 3 上场位。',
      bg: '#14181a', accent: '#e8c24b',
      baseHp: 780,
      waves: [
        w(g('mGrub', 6, 0.8), g('mSparrow', 4, 1.1, 3)),
        w(g('mGrub', 8, 0.65), g('mHive', 3, 1.4, 4), g('mHawk', 3, 1.6, 6)),
        w(g('mSparrow', 8, 0.7), g('mGrub', 8, 0.7, 2), g('mHawk', 4, 1.3, 5))
      ],
      reward: { cores: 90, shards: { grub: 3, sparrow: 3 }, unlockSlot: 3 }
    },
    {
      id: 4, name: '沼泽边缘', sub: '蛙族领地', rec: 'bird', scale: 1.5,
      desc: '巨蛙与毒蟾厚甲高血。鸟克蛙，远程克制阵容在此吃香。',
      bg: '#0d1a16', accent: '#b483f0',
      baseHp: 840,
      waves: [
        w(g('mToad', 4, 1.4)),
        w(g('mToad', 6, 1.1), g('mToxin', 3, 1.6, 4)),
        w(g('mToad', 7, 1.0), g('mToxin', 5, 1.2, 3))
      ],
      reward: { cores: 100, shards: { toad: 3, toxin: 3 } }
    },
    {
      id: 5, name: '三族混战', sub: '环形克制', rec: 'bug', scale: 1.7,
      desc: '三属性同时出现，环形克制全面考验编队。',
      bg: '#181218', accent: '#ff8a5b',
      baseHp: 900,
      waves: [
        w(g('mGrub', 6, 0.8), g('mSparrow', 5, 1.0, 2)),
        w(g('mSparrow', 7, 0.75), g('mToad', 5, 1.2, 3), g('mHive', 4, 1.3, 5)),
        w(g('mToad', 6, 1.0), g('mGrub', 8, 0.7, 2), g('mHawk', 5, 1.2, 6))
      ],
      reward: { cores: 120, shards: { grub: 3, sparrow: 3, toad: 3 } }
    },
    {
      id: 6, name: '精英前哨', sub: '进阶敌人', rec: 'bird', scale: 2.0,
      desc: '精英敌人登场：冲锋、连射、护盾各有新行为，会掉高级碎片。',
      bg: '#101820', accent: '#ff6b5b',
      baseHp: 960,
      waves: [
        w(g('mGrub', 6, 0.8), g('eGrub', 1, 1, 5)),
        w(g('eSparrow', 2, 2.2), g('mSparrow', 6, 0.8, 2)),
        w(g('eToad', 2, 2.5), g('mToad', 5, 1.1, 3), g('eGrub', 2, 1.8, 6))
      ],
      reward: { cores: 140, shards: { hive: 4, hawk: 4 } }
    },
    {
      id: 7, name: '虫潮精英', sub: '回头刷高级片', rec: 'frog', scale: 2.3,
      desc: '大量精英虫族。来这里刷高级碎片，给角色升阶。',
      bg: '#121a0e', accent: '#a8e85e',
      baseHp: 1020,
      waves: [
        w(g('eGrub', 3, 1.8), g('mGrub', 8, 0.6, 3)),
        w(g('eHive', 2, 2.4), g('eGrub', 3, 1.6, 3), g('mHive', 6, 0.9, 5)),
        w(g('eGrub', 5, 1.3), g('eHive', 3, 1.8, 4), g('mGrub', 10, 0.5, 6))
      ],
      reward: { cores: 160, shards: { grub: 5, hive: 5 } }
    },
    {
      id: 8, name: '空袭要塞', sub: '制空权', rec: 'bug', scale: 2.6,
      desc: '精英飞行单位密集，狙击鹰超远射程。通关解锁第 4 上场位。',
      bg: '#0c1620', accent: '#66ccff',
      baseHp: 1080,
      waves: [
        w(g('eSparrow', 3, 1.6), g('eHawk', 1, 1, 6)),
        w(g('eSparrow', 4, 1.3), g('eHawk', 3, 1.8, 4), g('mSparrow', 8, 0.7, 2)),
        w(g('eHawk', 4, 1.5), g('eSparrow', 5, 1.1, 3), g('mHawk', 6, 1.0, 5))
      ],
      reward: { cores: 180, shards: { sparrow: 5, hawk: 5 }, unlockSlot: 4 }
    },
    {
      id: 9, name: '蛙神祭坛', sub: 'BOSS · 深渊巨蟾', rec: 'bird', scale: 3.0,
      desc: 'Boss 关硬克制：克制方伤害 +50%。巨蟾震地 AOE，注意分散。',
      bg: '#100c1c', accent: '#8f5bff', boss: true,
      baseHp: 1160,
      waves: [
        w(g('mToad', 6, 1.0), g('mToxin', 4, 1.3, 3)),
        w(g('eToad', 2, 2.2), g('eToxin', 2, 2.2, 4), g('mToad', 6, 0.9, 2)),
        w(g('bossFrog', 1, 1), g('mToxin', 6, 1.0, 6))
      ],
      reward: { cores: 220, shards: { toad: 5, toxin: 5 } }
    },
    {
      id: 10, name: '夺形者决战', sub: '最终 Boss', rec: 'frog', scale: 3.5,
      desc: '三系 Boss 轮番登场。带上高阶阵容与硬克制角色，赢下最终决战。',
      bg: '#1a0e14', accent: '#ff5b7f', boss: true,
      baseHp: 1400,
      waves: [
        w(g('eGrub', 3, 1.4), g('eSparrow', 3, 1.4, 3), g('eToad', 2, 1.8, 5)),
        w(g('bossBug', 1, 1), g('bossBird', 1, 1, 12)),
        w(g('bossFrog', 1, 1), g('eGrub', 3, 1.5, 4), g('eSparrow', 3, 1.5, 8))
      ],
      reward: { cores: 300, shards: { grub: 6, sparrow: 6, toad: 6 } }
    }
  ];

  // 编队人数联动系数
  var TEAM_SCALE = { 2: 1.0, 3: 1.2, 4: 1.4 };

  /* ---------------- 导出 ---------------- */
  DZ.Data = {
    TYPES: TYPES,
    TYPE_KEYS: TYPE_KEYS,
    counterRelation: counterRelation,
    damageMultiplier: damageMultiplier,
    AURAS: AURAS,
    GLOBAL_CAPS: GLOBAL_CAPS,
    auraValue: auraValue,
    CHARACTERS: CHARACTERS,
    CHARACTER_IDS: CHARACTER_IDS,
    heroStats: heroStats,
    skillMult: skillMult,
    ENEMIES: ENEMIES,
    SYNTH_COST: SYNTH_COST,
    MAX_TIER: MAX_TIER,
    upgradeCost: upgradeCost,
    LEVELS: LEVELS,
    TEAM_SCALE: TEAM_SCALE
  };
})();
