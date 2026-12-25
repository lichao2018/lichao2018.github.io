/* ============================================================
 * 《夺形者》战斗引擎 Game Engine
 * 2D 俯视角：守波次 / 主控手操 / 队友AI / 光环 / 克制 / 接力 / 掉落
 * ============================================================ */
(function () {
  'use strict';
  var DZ = (window.DZ = window.DZ || {});
  var D = DZ.Data;

  var W = 1000, H = 600;              // 逻辑世界尺寸
  var BASE_X = 78, BASE_Y = 300;      // 基地位置
  var SPAWN_X = 1040;                  // 敌人出生 x
  var LANES = [110, 205, 300, 395, 490];

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function notify(name) {
    var u = DZ.UI;
    if (u && typeof u[name] === 'function') u[name].apply(u, Array.prototype.slice.call(arguments, 1));
  }

  var G = {
    canvas: null, ctx: null,
    running: false, raf: 0, lastT: 0,
    scale: 1, offX: 0, offY: 0, dpr: 1,
    paused: false,

    level: null, levelId: 0, formation: [],
    heroes: [], enemies: [], bullets: [], shards: [], particles: [], grounds: [],
    mainIdx: 0,
    baseHp: 0, baseMaxHp: 0,
    waveIdx: -1, waveTimer: 0, spawnQueue: [], betweenWaves: 0,
    kills: 0, killsSinceDrop: 0,
    hard: false, teamScale: 1,
    result: null,
    input: { mx: 0, my: 0, joyX: 0, joyY: 0, keyW: 0, keyA: 0, keyS: 0, keyD: 0 },
    tick: 0, hudAcc: 0,

    /* ---------------- 初始化 ---------------- */
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.resize();
      if (!this._resizeBound) {
        this._resizeBound = true;
        var self = this;
        window.addEventListener('resize', function () { self.resize(); });
      }
    },
    resize: function () {
      if (!this.canvas) return;
      var cw = this.canvas.clientWidth || window.innerWidth;
      var ch = this.canvas.clientHeight || window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(cw * this.dpr);
      this.canvas.height = Math.round(ch * this.dpr);
      this.scale = Math.min(cw / W, ch / H);
      this.offX = (cw - W * this.scale) / 2;
      this.offY = (ch - H * this.scale) / 2;
    },
    screenToWorld: function (sx, sy) {
      return { x: (sx - this.offX) / this.scale, y: (sy - this.offY) / this.scale };
    },

    /* ---------------- 开局 ---------------- */
    start: function (levelId) {
      var S = DZ.State;
      this.level = D.LEVELS[levelId - 1];
      if (!this.level) return;
      this.levelId = levelId;
      this.formation = S.data.formation.slice();
      if (this.formation.length === 0) this.formation = S.data.owned.slice(0, 1);
      this.hard = !!this.level.boss;
      this.teamScale = D.TEAM_SCALE[this.formation.length] || 1.0;

      this.enemies = []; this.bullets = []; this.shards = []; this.particles = []; this.grounds = [];
      this.kills = 0; this.killsSinceDrop = 0; this.waveIdx = -1; this.waveTimer = 0;
      this.spawnQueue = []; this.betweenWaves = 1.5; this.result = null;
      this.baseMaxHp = this.level.baseHp; this.baseHp = this.baseMaxHp;
      this.mainIdx = 0; this.tick = 0; this.hudAcc = 0; this.paused = false;

      // 创建英雄
      var self = this;
      this.heroes = this.formation.map(function (id, i) {
        var st = D.heroStats(id, S.tier(id), S.level(id));
        return {
          id: id, name: D.CHARACTERS[id].name, type: D.CHARACTERS[id].type,
          tier: S.tier(id), aura: D.CHARACTERS[id].aura,
          shape: D.CHARACTERS[id].shape, attack: D.CHARACTERS[id].attack,
          skill: D.CHARACTERS[id].skill, color: D.CHARACTERS[id].color,
          x: 330 - i * 34, y: 300 + (i % 2 ? 45 : -45) * (i + 1),
          hp: st.maxHp, maxHp: st.maxHp, atk: st.atk, aspd: st.aspd,
          mspd: st.mspd, range: st.range, armor: st.armor,
          state: 'alive', reviveT: 0,
          attackCd: 0, skillCd: 0, dashCd: 0, invuln: 0,
          shield: 0, taunt: 0, heavyCd: 0,
          dirX: -1, dirY: 0, flash: 0, isMain: i === 0
        };
      });
      this.recomputeBuffs();

      this.running = true;
      this.lastT = performance.now();
      var loop = function (t) {
        if (!self.running) return;
        var dt = Math.min((t - self.lastT) / 1000, 0.05);
        self.lastT = t;
        if (!self.paused) self.update(dt);
        self.render();
        self.raf = requestAnimationFrame(loop);
      };
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(loop);
      notify('onBattleStart', this.level);
    },

    stop: function () {
      this.running = false;
      cancelAnimationFrame(this.raf);
    },

    /* ---------------- 光环计算 ---------------- */
    recomputeBuffs: function () {
      var best = { attack: 0, speed: 0, heal: 0, reduce: 0, move: 0 };
      var self = this;
      this.heroes.forEach(function (h) {
        if (h.state !== 'alive') return;
        var v = D.auraValue(h.aura, h.tier);
        if (v > best[h.aura]) best[h.aura] = v;
      });
      var caps = D.GLOBAL_CAPS;
      this.buffs = {
        atk: Math.min(caps.atk, best.attack),
        aspd: Math.min(caps.aspd, best.speed),
        regen: Math.min(caps.regen, best.heal),
        reduce: Math.min(caps.reduce, best.reduce),
        mspd: Math.min(0.20, best.move),
        raw: best
      };
    },

    /* ---------------- 主更新 ---------------- */
    update: function (dt) {
      this.tick += dt;
      this.recomputeBuffs();
      this.updateWaves(dt);
      this.updateHeroes(dt);
      this.updateEnemies(dt);
      this.updateBullets(dt);
      this.updateShards(dt);
      this.updateParticles(dt);
      this.updateGrounds(dt);

      this.hudAcc += dt;
      if (this.hudAcc > 0.08) { this.hudAcc = 0; notify('onHud', this.hudState()); }

      if (this.baseHp <= 0 && !this.result) this.finish(false, '基地被攻破');
    },

    /* ---------------- 波次 ---------------- */
    updateWaves: function (dt) {
      var waves = this.level.waves;
      if (this.waveIdx >= waves.length && this.enemies.length === 0 && this.spawnQueue.length === 0) {
        if (!this.result) this.finish(true, '全部波次已清除');
        return;
      }
      if (this.spawnQueue.length > 0) {
        this.waveTimer += dt;
        while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveTimer) {
          var sp = this.spawnQueue.shift();
          this.spawnEnemy(sp.type);
        }
      } else if (this.waveIdx < waves.length - 1 || (this.waveIdx === waves.length - 1 && this.enemies.length === 0)) {
        this.betweenWaves -= dt;
        if (this.betweenWaves <= 0 && this.enemies.length === 0 && this.spawnQueue.length === 0) {
          this.startNextWave();
        }
      }
    },

    startNextWave: function () {
      this.waveIdx++;
      var waves = this.level.waves;
      if (this.waveIdx >= waves.length) return;
      var wave = waves[this.waveIdx];
      this.waveTimer = 0;
      this.betweenWaves = 2.2;
      this.spawnQueue = [];
      var self = this;
      wave.groups.forEach(function (grp) {
        for (var i = 0; i < grp.count; i++) {
          self.spawnQueue.push({ type: grp.type, t: (grp.delay || 0) + i * grp.interval });
        }
      });
      this.spawnQueue.sort(function (a, b) { return a.t - b.t; });
      notify('onBanner', '第 ' + (this.waveIdx + 1) + ' 波', '共 ' + waves.length + ' 波');
    },

    spawnEnemy: function (typeId) {
      var cfg = D.ENEMIES[typeId];
      if (!cfg) return;
      var sc = this.level.scale * this.teamScale;
      var hp = Math.round(cfg.stats.hp * sc);
      var e = {
        id: cfg.id, name: cfg.name, type: cfg.type, tier: cfg.tier, boss: !!cfg.boss,
        color: cfg.color, shape: cfg.shape, attack: cfg.attack, behavior: cfg.behavior,
        size: cfg.size, drop: cfg.drop, score: cfg.score,
        x: SPAWN_X + rnd(0, 40), y: pick(LANES) + rnd(-18, 18),
        hp: hp, maxHp: hp,
        atk: cfg.stats.atk * sc, aspd: cfg.stats.aspd,
        mspd: cfg.stats.mspd, range: cfg.stats.range, armor: cfg.stats.armor,
        attackCd: rnd(0.2, 0.8), behaviorT: rnd(0, 2), charging: 0,
        shield: 0, slow: 0, poison: 0, poisonT: 0, flash: 0,
        targetMain: null, snipeT: 0, dead: false
      };
      if (cfg.behavior === 'shield') e.shield = hp * 0.4;
      if (cfg.boss) e.shield = hp * 0.15;
      this.enemies.push(e);
      if (cfg.boss) notify('onBanner', '⚠ ' + cfg.name, 'BOSS 波次 · 硬克制生效');
    },

    /* ---------------- 英雄更新 ---------------- */
    updateHeroes: function (dt) {
      var self = this;
      this.heroes.forEach(function (h, idx) {
        if (h.state === 'retreat') return;
        if (h.state === 'down') {
          h.reviveT -= dt;
          if (h.reviveT <= 0) {
            h.state = 'alive'; h.hp = Math.round(h.maxHp * 0.5);
            notify('onToast', h.name + ' 已复活', 'good');
          }
          return;
        }
        // 计时器
        h.attackCd = Math.max(0, h.attackCd - dt);
        h.skillCd = Math.max(0, h.skillCd - dt);
        h.dashCd = Math.max(0, h.dashCd - dt);
        h.heavyCd = Math.max(0, h.heavyCd - dt);
        h.invuln = Math.max(0, h.invuln - dt);
        h.flash = Math.max(0, h.flash - dt);
        h.taunt = Math.max(0, h.taunt - dt);
        h.slow = Math.max(0, (h.slow || 0) - dt);
        // 光环回血
        if (self.buffs.regen > 0) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * self.buffs.regen * dt);
        if (h.shield > 0 && h.shieldRegen) h.shield = Math.min(h.maxHp * 0.3, h.shield + h.maxHp * 0.05 * dt);

        if (h.isMain) self.updateMain(h, dt);
        else self.updateAlly(h, dt);

        if (h.hp <= 0) self.onHeroDeath(idx);
      });
    },

    updateMain: function (h, dt) {
      var inp = this.input;
      var mx = inp.mx, my = inp.my;
      if (inp.keyA) mx -= 1; if (inp.keyD) mx += 1;
      if (inp.keyW) my -= 1; if (inp.keyS) my += 1;
      if (inp.joyX || inp.joyY) { mx = inp.joyX; my = inp.joyY; }
      var m = Math.hypot(mx, my);
      if (m > 0.05) {
        mx /= m; my /= m;
        var sp = h.mspd * (1 + this.buffs.mspd) * (h.slow > 0 ? 0.7 : 1);
        h.x = clamp(h.x + mx * sp * dt, 24, W - 24);
        h.y = clamp(h.y + my * sp * dt, 24, H - 24);
        h.dirX = mx; h.dirY = my;
      }
      // 自动攻击最近敌人
      var target = this.nearestEnemy(h.x, h.y, h.range * 1.05);
      if (target) {
        h.dirX = (target.x - h.x) / (dist(h.x, h.y, target.x, target.y) || 1);
        h.dirY = (target.y - h.y) / (dist(h.x, h.y, target.x, target.y) || 1);
        if (h.attackCd <= 0) {
          this.heroAttack(h, target, 1);
          h.attackCd = 1 / (h.aspd * (1 + this.buffs.aspd));
        }
      }
    },

    updateAlly: function (h, dt) {
      var main = this.heroes[this.mainIdx];
      if (!main || main.state !== 'alive') main = this.heroes.find(function (x) { return x.state === 'alive'; });
      if (!main) return;
      // 跟随主控，保持 2~4 身位
      var d = dist(h.x, h.y, main.x, main.y);
      var follow = 70;
      if (d > follow) {
        var dx = (main.x - h.x) / d, dy = (main.y - h.y) / d;
        var sp = h.mspd * (1 + this.buffs.mspd) * (d > 160 ? 1.35 : 0.9) * (h.slow > 0 ? 0.7 : 1);
        h.x = clamp(h.x + dx * sp * dt, 24, W - 24);
        h.y = clamp(h.y + dy * sp * dt, 24, H - 24);
      }
      // 攻击：主控附近敌人优先，否则最近
      var target = null;
      if (main) {
        var nearMain = this.enemies.filter(function (e) { return e.state !== 'dead' && dist(e.x, e.y, main.x, main.y) < 190; });
        if (nearMain.length) {
          target = nearMain.reduce(function (a, b) {
            return dist(a.x, a.y, main.x, main.y) < dist(b.x, b.y, main.x, main.y) ? a : b;
          });
        } else {
          target = this.nearestEnemy(h.x, h.y, 240);
        }
      }
      if (target && dist(h.x, h.y, target.x, target.y) <= h.range * 1.05) {
        h.dirX = (target.x - h.x) / (dist(h.x, h.y, target.x, target.y) || 1);
        h.dirY = (target.y - h.y) / (dist(h.x, h.y, target.x, target.y) || 1);
        if (h.attackCd <= 0) {
          this.heroAttack(h, target, 0.65); // 队友伤害 65%
          h.attackCd = 1 / (h.aspd * (1 + this.buffs.aspd));
        }
      }
      // 治疗位自动放技能（治疗光环外的主动奶）
      if (h.skill.type === 'healburst' && h.skillCd <= 0) {
        var hurt = this.heroes.find(function (x) {
          return x.state === 'alive' && x.hp < x.maxHp * 0.7 && dist(x.x, x.y, h.x, h.y) < h.skill.radius;
        });
        var mainHurt = main.state === 'alive' && main.hp < main.maxHp * 0.5;
        if (hurt || mainHurt) { this.castSkill(h); }
      }
    },

    /* ---------------- 英雄攻击 ---------------- */
    heroAttack: function (h, target, dmgScale) {
      var mult = D.damageMultiplier(h.type, target.type, this.hard);
      var dmg = h.atk * dmgScale * mult * (1 + this.buffs.atk) * rnd(0.92, 1.08);
      if (h.attack === 'ranged') {
        this.bullets.push({
          x: h.x, y: h.y, vx: h.dirX * 520, vy: h.dirY * 520,
          dmg: dmg, type: h.type, team: 'hero', life: 1.4,
          color: h.color, radius: 5, pierce: 0, knockback: 0
        });
      } else {
        this.damageEnemy(target, dmg, h.type);
        this.burst(target.x, target.y, h.color, 5);
      }
      if (mult > 1.2) this.floatText(target.x, target.y - 18, '克制!', '#55e0a8');
    },

    castSkill: function (h) {
      if (h.state !== 'alive') return;
      var sk = h.skill;
      h.skillCd = sk.cd;
      var self = this;
      var mult = D.skillMult(h.id, h.tier);
      if (sk.type === 'aoe') {
        this.enemies.forEach(function (e) {
          if (e.state !== 'dead' && dist(e.x, e.y, h.x, h.y) <= sk.radius) {
            var dm = h.atk * sk.mult * D.damageMultiplier(h.type, e.type, self.hard) * (1 + self.buffs.atk);
            self.damageEnemy(e, dm, h.type);
          }
        });
        this.ring(h.x, h.y, sk.radius, h.color);
        notify('onToast', h.name + ' · ' + sk.name, 'good');
      } else if (sk.type === 'volley') {
        for (var i = -1; i <= 1; i++) {
          var a = Math.atan2(h.dirY, h.dirX) + i * 0.22;
          this.bullets.push({ x: h.x, y: h.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560,
            dmg: h.atk * sk.mult * mult * (1 + this.buffs.atk), type: h.type, team: 'hero',
            life: 1.5, color: h.color, radius: 7, pierce: 2, knockback: 30 });
        }
        notify('onToast', h.name + ' · ' + sk.name, 'good');
      } else if (sk.type === 'shield') {
        h.shield = h.maxHp * sk.shield;
        h.shieldRegen = true;
        h.taunt = sk.taunt;
        this.ring(h.x, h.y, 80, '#5b9be0');
        notify('onToast', '护盾展开 · 嘲讽 ' + sk.taunt + '秒', 'good');
      } else if (sk.type === 'healburst') {
        this.heroes.forEach(function (x) {
          if (x.state === 'alive' && dist(x.x, x.y, h.x, h.y) <= sk.radius) {
            x.hp = Math.min(x.maxHp, x.hp + x.maxHp * sk.heal);
            self.floatText(x.x, x.y - 20, '+' + Math.round(x.maxHp * sk.heal), '#5be08a');
          }
        });
        this.ring(h.x, h.y, sk.radius, '#5be08a');
        notify('onToast', h.name + ' · 群体治疗', 'good');
      } else if (sk.type === 'snipe') {
        var t = this.nearestEnemy(h.x, h.y, h.range * 1.6);
        if (t) {
          var dm = h.atk * sk.mult * D.damageMultiplier(h.type, t.type, this.hard) * (1 + this.buffs.atk);
          this.damageEnemy(t, dm, h.type, sk.knockback);
          this.beam(h.x, h.y, t.x, t.y, h.color);
        }
        notify('onToast', h.name + ' · ' + sk.name, 'good');
      } else if (sk.type === 'poison') {
        this.grounds.push({ x: h.x, y: h.y, r: sk.radius, dps: sk.dps, slow: sk.slow,
          life: sk.duration, maxLife: sk.duration, color: '#9de06b' });
        notify('onToast', h.name + ' · 腐蚀毒雾', 'good');
      }
    },

    dash: function () {
      var h = this.heroes[this.mainIdx];
      if (!h || h.state !== 'alive' || h.dashCd > 0) return;
      h.dashCd = 3.5;
      h.invuln = 0.45;
      var m = Math.hypot(h.dirX, h.dirY) || 1;
      h.x = clamp(h.x + (h.dirX / m) * 120, 24, W - 24);
      h.y = clamp(h.y + (h.dirY / m) * 120, 24, H - 24);
      this.ring(h.x, h.y, 60, '#4db8f5');
    },

    heavyAttack: function () {
      var h = this.heroes[this.mainIdx];
      if (!h || h.state !== 'alive' || h.heavyCd > 0) return;
      var t = this.nearestEnemy(h.x, h.y, h.range * 1.3);
      if (!t) return;
      h.heavyCd = 3;
      var dm = h.atk * 1.8 * D.damageMultiplier(h.type, t.type, this.hard) * (1 + this.buffs.atk);
      if (h.attack === 'ranged') {
        this.bullets.push({ x: h.x, y: h.y, vx: h.dirX * 700, vy: h.dirY * 700,
          dmg: dm, type: h.type, team: 'hero', life: 1.2, color: '#ffd45b', radius: 9, pierce: 1, knockback: 40 });
      } else {
        this.damageEnemy(t, dm, h.type, 40);
        this.burst(t.x, t.y, '#ffd45b', 10);
      }
    },

    useSkill: function () {
      var h = this.heroes[this.mainIdx];
      if (h && h.state === 'alive' && h.skillCd <= 0) this.castSkill(h);
    },

    /* ---------------- 主控死亡与接力 ---------------- */
    onHeroDeath: function (idx) {
      var h = this.heroes[idx];
      if (h.isMain) {
        h.state = 'retreat'; h.hp = 0;
        this.burst(h.x, h.y, h.color, 18);
        notify('onToast', h.name + ' 退场 · 启动接力', 'bad');
        // 单向接力：找后续未退场角色
        var next = -1;
        for (var i = idx + 1; i < this.heroes.length; i++) {
          if (this.heroes[i].state === 'alive' || this.heroes[i].state === 'down') {
            if (this.heroes[i].state === 'down') continue;
            next = i; break;
          }
        }
        if (next < 0) {
          // 检查是否还有前面倒地但未复活的队友（理论上不可接力，判负）
          var anyAlive = this.heroes.some(function (x) { return x.state === 'alive'; });
          if (!anyAlive) { this.finish(false, '全队退场'); return; }
          // 前面还有存活队友但没有后续顺序 → 全灭处理
          this.finish(false, '接力链已断'); return;
        }
        this.mainIdx = next;
        this.heroes.forEach(function (x, i) { x.isMain = (i === next); });
        var nh = this.heroes[next];
        nh.invuln = 1.0;          // 接力 1 秒无敌
        nh.skillCd = 0; nh.dashCd = 0; // 接力技能刷新（增强续命爽感）
        this.recomputeBuffs();
        notify('onBanner', '接力 · ' + nh.name, '1 秒无敌 · 技能已刷新');
      } else {
        h.state = 'down'; h.reviveT = 10; h.hp = 0;
        this.burst(h.x, h.y, '#8d9caf', 12);
        notify('onToast', h.name + ' 倒下 · 10 秒后复活', 'bad');
      }
    },

    /* ---------------- 敌人更新 ---------------- */
    updateEnemies: function (dt) {
      var self = this;
      for (var i = this.enemies.length - 1; i >= 0; i--) {
        var e = this.enemies[i];
        if (e.state === 'dead') { this.enemies.splice(i, 1); continue; }
        e.attackCd = Math.max(0, e.attackCd - dt);
        e.behaviorT += dt;
        e.flash = Math.max(0, e.flash - dt);
        if (e.slow > 0) e.slow = Math.max(0, e.slow - dt);
        if (e.poisonT > 0) {
          e.poisonT -= dt;
          e.hp -= e.poison * dt;
          if (e.hp <= 0) { this.killEnemy(e); this.enemies.splice(i, 1); continue; }
        }

        // 新行为
        this.enemyBehavior(e, dt);

        // 目标选择：优先附近英雄（主控仇恨更高）
        var target = this.pickTarget(e);
        var tx = BASE_X, ty = BASE_Y, isHero = false;
        if (target) { tx = target.x; ty = target.y; isHero = true; }

        var d = dist(e.x, e.y, tx, ty);
        var sp = e.mspd * (e.charging > 0 ? 2.2 : 1) * (e.slow > 0 ? 0.6 : 1);
        var atkRange = isHero ? e.range + 12 : 34;

        if (d > atkRange) {
          var dx = (tx - e.x) / (d || 1), dy = (ty - e.y) / (d || 1);
          e.x += dx * sp * dt; e.y += dy * sp * dt;
        } else if (e.attackCd <= 0) {
          e.attackCd = 1 / e.aspd;
          if (isHero) {
            this.enemyAttackHero(e, target);
          } else {
            this.baseHp -= Math.max(4, Math.round(e.atk * 1.6));
            this.burst(BASE_X + 20, e.y, '#ffd45b', 6);
            notify('onToast', '基地受击 -' + Math.max(4, Math.round(e.atk * 1.6)), 'bad');
          }
        }
        // 到达基地直接消失
        if (!isHero && e.x < BASE_X + 30) {
          this.baseHp -= Math.max(4, Math.round(e.atk * 1.6));
          this.burst(BASE_X + 20, e.y, '#ffd45b', 8);
          e.state = 'dead'; this.enemies.splice(i, 1);
        }
      }
    },

    enemyBehavior: function (e, dt) {
      var b = e.behavior;
      if (b === 'charge' || b === 'dive') {
        var period = b === 'dive' ? 7 : 5;
        if (e.behaviorT >= period) { e.behaviorT = 0; e.charging = b === 'dive' ? 0.8 : 1.3; }
        if (e.charging > 0) {
          e.charging -= dt;
          if (b === 'dive') {
            var m = this.heroes[this.mainIdx];
            if (m && m.state === 'alive' && e.behaviorT < 0.1) e._diveTarget = { x: m.x, y: m.y };
          }
        }
      } else if (b === 'healer') {
        if (e.behaviorT >= 4) {
          e.behaviorT = 0;
          var self = this;
          this.enemies.forEach(function (o) {
            if (o !== e && o.state !== 'dead' && dist(o.x, o.y, e.x, e.y) < 150) {
              o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.18);
              self.floatText(o.x, o.y - 16, '+', '#5be08a');
            }
          });
          this.ring(e.x, e.y, 100, '#ffd45b');
        }
      } else if (b === 'sniper') {
        if (e.snipeT > 0) {
          e.snipeT -= dt;
          if (e.snipeT <= 0 && e._snipeTarget) {
            var t = e._snipeTarget;
            if (t.state === 'alive') {
              var dm = e.atk * 2.2 * D.damageMultiplier(e.type, t.type, this.hard);
              this.damageHero(t, dm);
              this.beam(e.x, e.y, t.x, t.y, '#ff5b7f');
              e._snipeTarget = null;
            }
          }
        } else if (e.attackCd <= 0.3 && !e._snipeTarget) {
          var tgt = this.pickTarget(e);
          if (tgt) { e._snipeTarget = tgt; e.snipeT = 1.0; e.attackCd = 1 / e.aspd; }
        }
      } else if (b === 'summon') {
        if (e.behaviorT >= 8) {
          e.behaviorT = 0;
          for (var k = 0; k < 3; k++) {
            var cfg = D.ENEMIES.mGrub;
            this.enemies.push({
              id: 'mGrub', name: cfg.name, type: cfg.type, tier: 1, boss: false,
              color: cfg.color, shape: cfg.shape, attack: cfg.attack, behavior: 'normal',
              size: cfg.size, drop: cfg.drop, score: cfg.score,
              x: e.x + rnd(-30, 30), y: e.y + rnd(-30, 30),
              hp: 60 * this.level.scale, maxHp: 60 * this.level.scale,
              atk: 9 * this.level.scale, aspd: cfg.stats.aspd, mspd: cfg.stats.mspd,
              range: cfg.stats.range, armor: 0, attackCd: 0.5, behaviorT: 0, charging: 0,
              shield: 0, slow: 0, poison: 0, poisonT: 0, flash: 0, dead: false
            });
          }
          notify('onToast', '虫巢女王召唤援军', 'bad');
        }
      } else if (b === 'stomp') {
        if (e.behaviorT >= 6) {
          e.behaviorT = 0;
          var self2 = this;
          this.heroes.forEach(function (hh) {
            if (hh.state === 'alive' && dist(hh.x, hh.y, e.x, e.y) < 160) {
              self2.damageHero(hh, e.atk * 1.5);
              var a = Math.atan2(hh.y - e.y, hh.x - e.x);
              hh.x = clamp(hh.x + Math.cos(a) * 40, 24, W - 24);
              hh.y = clamp(hh.y + Math.sin(a) * 40, 24, H - 24);
            }
          });
          this.ring(e.x, e.y, 160, '#8f5bff');
          notify('onToast', '深渊巨蟾 · 震地！', 'bad');
        }
      }
    },

    pickTarget: function (e) {
      var best = null, bestScore = Infinity;
      var self = this;
      this.heroes.forEach(function (h) {
        if (h.state !== 'alive') return;
        var d = dist(e.x, e.y, h.x, h.y);
        if (d > 165) return;
        // 主控仇恨 x1.5（距离折算更近），队友 x0.7
        var score = d / (h.isMain ? 1.5 : 0.7);
        if (h.taunt > 0) score *= 0.3; // 嘲讽：强制优先攻击嘲讽者
        if (score < bestScore) { bestScore = score; best = h; }
      });
      return best;
    },

    enemyAttackHero: function (e, h) {
      var mult = D.damageMultiplier(e.type, h.type, this.hard);
      var dmg = e.atk * mult * rnd(0.9, 1.1);
      if (e.attack === 'ranged') {
        var count = e.behavior === 'multishot' ? 3 : 1;
        var base = Math.atan2(h.y - e.y, h.x - e.x);
        for (var i = 0; i < count; i++) {
          var a = base + (count === 3 ? (i - 1) * 0.2 : 0);
          this.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380,
            dmg: dmg / (count > 1 ? 1.5 : 1), type: e.type, team: 'enemy', life: 2,
            color: e.color, radius: 5, pierce: 0, knockback: 0, slow: e.behavior === 'poison' ? 0.3 : 0 });
        }
      } else {
        this.damageHero(h, dmg);
        if (e.behavior === 'poison') { h.slow = 1; }
      }
    },

    damageHero: function (h, dmg) {
      if (h.invuln > 0 || h.state !== 'alive') return;
      var reduced = dmg * (1 - this.buffs.reduce) * (100 / (100 + h.armor * 5));
      reduced = Math.max(1, reduced);
      if (h.shield > 0) {
        var absorbed = Math.min(h.shield, reduced);
        h.shield -= absorbed; reduced -= absorbed;
      }
      h.hp -= reduced;
      h.flash = 0.15;
      this.floatText(h.x, h.y - 20, '-' + Math.round(reduced), '#ff5b6b');
      this.burst(h.x, h.y, '#ff5b6b', 4);
    },

    damageEnemy: function (e, dmg, atkType, knockback) {
      if (e.state === 'dead') return;
      dmg = Math.max(1, dmg * (100 / (100 + e.armor * 4)));
      if (e.shield > 0) {
        var ab = Math.min(e.shield, dmg);
        e.shield -= ab; dmg -= ab;
      }
      e.hp -= dmg; e.flash = 0.12;
      if (knockback) {
        var a = Math.atan2(e.y - BASE_Y, e.x - BASE_X);
        e.x += Math.cos(a) * knockback * 0.1;
        e.y += Math.sin(a) * knockback * 0.1;
      }
      if (e.hp <= 0) this.killEnemy(e);
    },

    killEnemy: function (e) {
      if (e.state === 'dead') return;
      e.state = 'dead';
      this.kills++; this.killsSinceDrop++;
      DZ.State.addKill(1);
      this.burst(e.x, e.y, e.color, e.boss ? 30 : 10);
      if (e.boss) { this.ring(e.x, e.y, 120, e.color); notify('onToast', e.name + ' 已被击败！', 'gold'); }
      // 碎片掉落
      var drop = e.drop || {};
      var shouldDrop = false;
      if (drop.eshards && drop.rate >= 1) shouldDrop = true;
      else if (drop.eshard || drop.shard) shouldDrop = Math.random() < (drop.rate || 0.3);
      // 保底：每 10 杀必掉
      var guaranteed = false;
      if (this.killsSinceDrop >= 10) { shouldDrop = true; guaranteed = true; this.killsSinceDrop = 0; }
      if (shouldDrop) {
        if (drop.eshards) {
          var self = this;
          drop.eshards.forEach(function (cid) {
            for (var i = 0; i < 3; i++) self.shards.push({ x: e.x + rnd(-20, 20), y: e.y + rnd(-20, 20), cid: cid, advanced: true, life: 12, t: 0 });
          });
        } else {
          var cid2 = drop.eshard || drop.shard;
          if (cid2) this.shards.push({ x: e.x + rnd(-12, 12), y: e.y + rnd(-12, 12), cid: cid2, advanced: !!drop.eshard, life: 12, t: 0 });
        }
        if (guaranteed && !drop.eshards) {
          var gc = drop.eshard || drop.shard;
          if (gc) this.shards.push({ x: e.x + rnd(-12, 12), y: e.y + rnd(-12, 12), cid: gc, advanced: !!drop.eshard, life: 12, t: 0 });
        }
      }
      // Boss 晶核
      if (drop.cores) DZ.State.addCores(drop.cores);
    },

    /* ---------------- 投射物 ---------------- */
    updateBullets: function (dt) {
      for (var i = this.bullets.length - 1; i >= 0; i--) {
        var b = this.bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) {
          this.bullets.splice(i, 1); continue;
        }
        if (b.team === 'hero') {
          var hit = false;
          for (var j = 0; j < this.enemies.length; j++) {
            var e = this.enemies[j];
            if (e.state === 'dead') continue;
            if (dist(b.x, b.y, e.x, e.y) < e.size + b.radius) {
              this.damageEnemy(e, b.dmg, b.type, b.knockback);
              if (b.slow) e.slow = 1.2;
              this.burst(b.x, b.y, b.color, 4);
              if (b.pierce > 0) { b.pierce--; b.dmg *= 0.7; }
              else { hit = true; }
              break;
            }
          }
          if (hit) this.bullets.splice(i, 1);
        } else {
          for (var k = 0; k < this.heroes.length; k++) {
            var h = this.heroes[k];
            if (h.state !== 'alive') continue;
            if (dist(b.x, b.y, h.x, h.y) < 18 + b.radius) {
              this.damageHero(h, b.dmg);
              if (b.slow) h.slow = 1;
              this.burst(b.x, b.y, b.color, 4);
              this.bullets.splice(i, 1);
              break;
            }
          }
        }
      }
    },

    /* ---------------- 碎片拾取 ---------------- */
    updateShards: function (dt) {
      var main = this.heroes[this.mainIdx];
      for (var i = this.shards.length - 1; i >= 0; i--) {
        var s = this.shards[i];
        s.life -= dt; s.t += dt;
        if (s.life <= 0) { this.shards.splice(i, 1); continue; }
        if (main && main.state === 'alive' && dist(s.x, s.y, main.x, main.y) < 34) {
          if (s.advanced) DZ.State.addEShard(s.cid, 1);
          else DZ.State.addShard(s.cid, 1);
          this.floatText(main.x, main.y - 26, '+' + D.CHARACTERS[s.cid].name + '碎片', s.advanced ? '#ffd45b' : '#55e0a8');
          this.burst(s.x, s.y, s.advanced ? '#ffd45b' : '#55e0a8', 6);
          this.shards.splice(i, 1);
        }
      }
    },

    /* ---------------- 特效 ---------------- */
    updateParticles: function (dt) {
      for (var i = this.particles.length - 1; i >= 0; i--) {
        var p = this.particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        p.vx *= 0.94; p.vy *= 0.94;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
    },
    updateGrounds: function (dt) {
      var self = this;
      for (var i = this.grounds.length - 1; i >= 0; i--) {
        var g = this.grounds[i];
        g.life -= dt;
        this.enemies.forEach(function (e) {
          if (e.state !== 'dead' && dist(e.x, e.y, g.x, e.y) < g.r + e.size) {
            e.hp -= g.dps * dt;
            e.slow = 0.5;
            if (e.hp <= 0) self.killEnemy(e);
          }
        });
        if (g.life <= 0) this.grounds.splice(i, 1);
      }
    },
    burst: function (x, y, color, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = rnd(30, 130);
        this.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rnd(0.25, 0.6), maxLife: 0.6, color: color, r: rnd(1.5, 3.5) });
      }
    },
    ring: function (x, y, r, color) {
      this.particles.push({ x: x, y: y, vx: 0, vy: 0, life: 0.4, maxLife: 0.4, color: color, ring: true, r: r });
    },
    beam: function (x1, y1, x2, y2, color) {
      this.particles.push({ x: x1, y: y1, x2: x2, y2: y2, vx: 0, vy: 0, life: 0.18, maxLife: 0.18, color: color, beam: true });
    },
    floatText: function (x, y, text, color) {
      this.particles.push({ x: x, y: y, vx: 0, vy: -34, life: 0.9, maxLife: 0.9, color: color, text: text });
    },

    nearestEnemy: function (x, y, range) {
      var best = null, bd = range;
      for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.state === 'dead') continue;
        var d = dist(x, y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    },

    /* ---------------- 结束 ---------------- */
    finish: function (win, reason) {
      if (this.result) return;
      this.result = { win: win, reason: reason };
      this.paused = true;
      // 波次结束：未拾取的碎片自动结算
      var self = this;
      this.shards.forEach(function (s) {
        if (s.advanced) DZ.State.addEShard(s.cid, 1);
        else DZ.State.addShard(s.cid, 1);
      });
      this.shards = [];
      if (win) DZ.State.clearLevel(this.levelId, this.level);
      else DZ.State.save();
      notify('onHud', this.hudState());
      notify('onEnd', this.result);
    },

    hudState: function () {
      var main = this.heroes[this.mainIdx];
      return {
        baseHp: Math.max(0, Math.round(this.baseHp)), baseMax: this.baseMaxHp,
        wave: this.waveIdx + 1, waveTotal: this.level ? this.level.waves.length : 0,
        enemiesLeft: this.enemies.length + this.spawnQueue.length,
        hero: main, heroes: this.heroes, mainIdx: this.mainIdx,
        buffs: this.buffs, levelName: this.level ? this.level.name : ''
      };
    },

    /* ---------------- 渲染 ---------------- */
    render: function () {
      var ctx = this.ctx;
      if (!ctx) return;
      var cw = this.canvas.width, ch = this.canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#05080c'; ctx.fillRect(0, 0, cw, ch);
      ctx.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale,
        this.dpr * this.offX, this.dpr * this.offY);

      // 战场背景
      var lvl = this.level || { bg: '#0e1418', accent: '#55e0a8' };
      ctx.fillStyle = lvl.bg; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,.035)'; ctx.lineWidth = 1;
      for (var gx = 0; gx <= W; gx += 50) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (var gy = 0; gy <= H; gy += 50) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      // 进攻通道
      ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 2; ctx.setLineDash([8, 12]);
      LANES.forEach(function (ly) { ctx.beginPath(); ctx.moveTo(W - 10, ly); ctx.lineTo(BASE_X + 30, BASE_Y); ctx.stroke(); });
      ctx.setLineDash([]);
      // 边界
      ctx.strokeStyle = 'rgba(85,224,168,.18)'; ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      this.drawBase(ctx);
      this.grounds.forEach(function (g) { drawGround(ctx, g); });
      this.shards.forEach(function (s) { drawShard(ctx, s); });
      this.heroes.forEach(function (h) { if (h.state !== 'retreat') drawHero(ctx, h); });
      this.enemies.forEach(function (e) { if (e.state !== 'dead') drawEnemy(ctx, e); });
      this.bullets.forEach(function (b) { drawBullet(ctx, b); });
      this.particles.forEach(function (p) { drawParticle(ctx, p); });

      // 主控光环指示
      var m = this.heroes[this.mainIdx];
      if (m && m.state === 'alive') {
        ctx.strokeStyle = 'rgba(85,224,168,.35)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(m.x, m.y, 26, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(85,224,168,.85)'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('YOU', m.x, m.y - 32);
      }
      ctx.textAlign = 'left';
    },

    drawBase: function (ctx) {
      var pulse = 0.6 + Math.sin(this.tick * 3) * 0.15;
      var ratio = clamp(this.baseHp / this.baseMaxHp, 0, 1);
      ctx.save();
      ctx.translate(BASE_X, BASE_Y);
      ctx.shadowColor = ratio > 0.3 ? '#ffd45b' : '#ff5b6b'; ctx.shadowBlur = 22 * pulse;
      ctx.fillStyle = ratio > 0.3 ? 'rgba(255,212,91,.22)' : 'rgba(255,91,107,.22)';
      ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0d1219'; ctx.strokeStyle = ratio > 0.3 ? '#ffd45b' : '#ff5b6b'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 - Math.PI / 2;
        var x = Math.cos(a) * 30, y = Math.sin(a) * 30;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ratio > 0.3 ? '#ffd45b' : '#ff5b6b'; ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('◈', 0, 8);
      ctx.font = '10px sans-serif'; ctx.fillStyle = '#8d9caf'; ctx.fillText('基地', 0, 52);
      ctx.restore(); ctx.textAlign = 'left';
    }
  };

  /* ---------------- 绘制辅助 ---------------- */
  function hpBar(ctx, x, y, w, ratio, color) {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2, y, w, 5);
    ctx.fillStyle = color; ctx.fillRect(x - w / 2, y, w * clamp(ratio, 0, 1), 5);
  }
  function drawHero(ctx, h) {
    var r = 16;
    // 光环圈
    if (h.state === 'alive' && h.aura) {
      var a = D.AURAS[h.aura];
      ctx.strokeStyle = hexA(a.color, 0.28); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, r + 8, 0, Math.PI * 2); ctx.stroke();
    }
    if (h.state === 'down') {
      ctx.fillStyle = 'rgba(120,130,145,.5)';
      ctx.beginPath(); ctx.ellipse(h.x, h.y, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8d9caf'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(Math.ceil(h.reviveT) + 's', h.x, h.y - 14); ctx.textAlign = 'left';
      return;
    }
    if (h.invuln > 0) {
      ctx.strokeStyle = 'rgba(85,224,168,' + (0.4 + Math.sin(h.invuln * 30) * 0.3) + ')';
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(h.x, h.y, r + 6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save(); ctx.translate(h.x, h.y);
    ctx.fillStyle = h.flash > 0 ? '#ffffff' : h.color;
    ctx.shadowColor = h.color; ctx.shadowBlur = 12;
    drawShape(ctx, h.shape, r);
    ctx.restore();
    // 护盾
    if (h.shield > 0) {
      ctx.strokeStyle = 'rgba(91,155,224,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(h.x, h.y, r + 5, 0, Math.PI * 2); ctx.stroke();
    }
    hpBar(ctx, h.x, h.y - r - 12, 36, h.hp / h.maxHp, h.isMain ? '#55e0a8' : '#5b9be0');
    // 属性字
    ctx.fillStyle = D.TYPES[h.type].color; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(D.TYPES[h.type].name, h.x, h.y - r - 16); ctx.textAlign = 'left';
  }
  function drawEnemy(ctx, e) {
    var r = e.size;
    ctx.save(); ctx.translate(e.x, e.y);
    ctx.fillStyle = e.flash > 0 ? '#fff' : e.color;
    ctx.shadowColor = e.color; ctx.shadowBlur = e.boss ? 20 : 8;
    if (e.charging > 0) { ctx.shadowColor = '#ff5b6b'; ctx.shadowBlur = 18; }
    drawShape(ctx, e.shape, r);
    ctx.restore();
    if (e.shield > 0) {
      ctx.strokeStyle = 'rgba(91,155,224,.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, r + 4, 0, Math.PI * 2); ctx.stroke();
    }
    hpBar(ctx, e.x, e.y - r - 10, Math.max(26, r * 2), e.hp / e.maxHp, e.boss ? '#ff5b7f' : '#ff8a5b');
    // 属性图标（克制高亮）
    ctx.fillStyle = D.TYPES[e.type].color; ctx.font = (e.boss ? 'bold 12px' : 'bold 9px') + ' sans-serif';
    ctx.textAlign = 'center';
    var label = D.TYPES[e.type].icon + D.TYPES[e.type].name;
    ctx.fillText(label, e.x, e.y - r - 14); ctx.textAlign = 'left';
    if (e.boss) {
      ctx.fillStyle = '#ff5b7f'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('BOSS', e.x, e.y + r + 14); ctx.textAlign = 'left';
    }
  }
  function drawShape(ctx, shape, r) {
    ctx.beginPath();
    if (shape === 'beetle') {
      ctx.ellipse(0, 0, r * 0.9, r * 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(-1, -r, 2, r * 2);
    } else if (shape === 'bird') {
      ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.7); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r, r * 0.7);
      ctx.closePath(); ctx.fill();
    } else if (shape === 'toad') {
      ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.35, -r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
    } else if (shape === 'bee') {
      ctx.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(-r * 0.5, -r * 0.8, 2.5, r * 1.6);
      ctx.fillRect(r * 0.3, -r * 0.8, 2.5, r * 1.6);
    } else if (shape === 'hawk') {
      ctx.moveTo(0, -r * 1.2); ctx.lineTo(r * 1.2, 0); ctx.lineTo(0, r * 0.6); ctx.lineTo(-r * 1.2, 0);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  function drawBullet(ctx, b) {
    ctx.fillStyle = b.color; ctx.shadowColor = b.color; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  function drawShard(ctx, s) {
    var bob = Math.sin(s.t * 5) * 3;
    ctx.save(); ctx.translate(s.x, s.y + bob);
    ctx.fillStyle = s.advanced ? '#ffd45b' : '#55e0a8';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, 0); ctx.lineTo(0, 7); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.restore();
  }
  function drawGround(ctx, g) {
    ctx.save(); ctx.globalAlpha = clamp(g.life / g.maxLife, 0, 1) * 0.4;
    ctx.fillStyle = g.color; ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawParticle(ctx, p) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.strokeStyle = p.color; ctx.fillStyle = p.color;
    if (p.ring) {
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + (1 - p.life / p.maxLife) * 0.4), 0, Math.PI * 2); ctx.stroke();
    } else if (p.beam) {
      ctx.lineWidth = 4; ctx.shadowColor = p.color; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
    } else if (p.text) {
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore(); ctx.textAlign = 'left';
  }
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  DZ.Game = G;
})();
