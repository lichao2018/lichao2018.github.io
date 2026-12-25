/* ============================================================
 * 《夺形者》存档与全局状态 State
 * localStorage 持久化，附内存降级，提供角色/碎片/合成/升阶/关卡接口
 * ============================================================ */
(function () {
  'use strict';
  var DZ = (window.DZ = window.DZ || {});
  var D = DZ.Data;
  var KEY = 'duoxingzhe_save_v1';

  var memoryFallback = null;
  var available = (function () {
    try {
      var t = '__dz_test__';
      localStorage.setItem(t, t);
      localStorage.removeItem(t);
      return true;
    } catch (e) { return false; }
  })();

  function defaultSave() {
    var shards = {}, eshards = {}, tiers = {}, levels = {};
    D.CHARACTER_IDS.forEach(function (id) {
      shards[id] = 0; eshards[id] = 0; tiers[id] = 1; levels[id] = 1;
    });
    // 起步资源：保证第 1 关后即可合成新角色，快速跑通核心循环
    shards.grub = 6; shards.toad = 6; shards.sparrow = 6; shards.hive = 6;
    return {
      version: 1,
      unlockedLevel: 1,
      cleared: [],
      slots: 2,
      owned: ['grub', 'toad'],
      shards: shards,
      eshards: eshards,
      tiers: tiers,
      levels: levels,
      cores: 0,
      formation: ['grub', 'toad'],
      stats: { totalKills: 0, totalWins: 0, totalShards: 0 }
    };
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function load() {
    var raw = null;
    if (available) {
      try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    } else if (memoryFallback) {
      raw = memoryFallback;
    }
    if (!raw) { return defaultSave(); }
    try {
      var s = JSON.parse(raw);
      if (!s || s.version !== 1) return defaultSave();
      // 兼容性补全
      var def = defaultSave();
      Object.keys(def).forEach(function (k) { if (s[k] === undefined) s[k] = def[k]; });
      D.CHARACTER_IDS.forEach(function (id) {
        if (s.shards[id] === undefined) s.shards[id] = 0;
        if (s.eshards[id] === undefined) s.eshards[id] = 0;
        if (s.tiers[id] === undefined) s.tiers[id] = 1;
        if (s.levels[id] === undefined) s.levels[id] = 1;
      });
      // 校验编队：去重、去未拥有、裁剪到上场位
      var seen = {}, valid = [];
      (s.formation || []).forEach(function (id) {
        if (D.CHARACTERS[id] && s.owned.indexOf(id) >= 0 && !seen[id]) {
          seen[id] = 1; valid.push(id);
        }
      });
      s.formation = valid.slice(0, s.slots);
      return s;
    } catch (e) {
      return defaultSave();
    }
  }

  function save(s) {
    if (!s) return;
    var raw = JSON.stringify(s);
    if (available) {
      try { localStorage.setItem(KEY, raw); } catch (e) { memoryFallback = raw; }
    } else {
      memoryFallback = raw;
    }
  }

  var S = {
    available: available,
    data: null,

    init: function () { this.data = load(); return this.data; },
    save: function () { save(this.data); },
    reset: function () { this.data = defaultSave(); this.save(); return this.data; },

    /* ---- 角色查询 ---- */
    hasChar: function (id) { return this.data.owned.indexOf(id) >= 0; },
    tier: function (id) { return this.data.tiers[id] || 1; },
    level: function (id) { return this.data.levels[id] || 1; },
    shard: function (id) { return this.data.shards[id] || 0; },
    eshard: function (id) { return this.data.eshards[id] || 0; },

    /* ---- 碎片增减 ---- */
    addShard: function (id, n) {
      if (!D.CHARACTERS[id]) return;
      this.data.shards[id] = (this.data.shards[id] || 0) + n;
      this.data.stats.totalShards += n;
    },
    addEShard: function (id, n) {
      if (!D.CHARACTERS[id]) return;
      this.data.eshards[id] = (this.data.eshards[id] || 0) + n;
    },
    addCores: function (n) { this.data.cores += n; },

    /* ---- 合成角色 ---- */
    canSynthesize: function (id) {
      return !this.hasChar(id) && this.shard(id) >= D.SYNTH_COST;
    },
    synthesize: function (id) {
      if (!this.canSynthesize(id)) return false;
      this.data.shards[id] -= D.SYNTH_COST;
      this.data.owned.push(id);
      this.save();
      return true;
    },

    /* ---- 升阶 ---- */
    canUpgradeTier: function (id) {
      if (!this.hasChar(id)) return false;
      var t = this.tier(id);
      if (t >= D.MAX_TIER) return false;
      var cost = D.upgradeCost(t);
      return this.shard(id) >= cost.shards && this.eshard(id) >= cost.eshards;
    },
    upgradeTier: function (id) {
      if (!this.canUpgradeTier(id)) return false;
      var cost = D.upgradeCost(this.tier(id));
      this.data.shards[id] -= cost.shards;
      this.data.eshards[id] -= cost.eshards;
      this.data.tiers[id] += 1;
      this.save();
      return true;
    },

    /* ---- 等级升级（消耗晶核） ---- */
    levelCost: function (id) { return 20 + this.level(id) * 15; },
    canUpgradeLevel: function (id) {
      return this.hasChar(id) && this.level(id) < 20 && this.data.cores >= this.levelCost(id);
    },
    upgradeLevel: function (id) {
      if (!this.canUpgradeLevel(id)) return false;
      this.data.cores -= this.levelCost(id);
      this.data.levels[id] += 1;
      this.save();
      return true;
    },

    /* ---- 关卡进度 ---- */
    isLevelUnlocked: function (id) { return id <= this.data.unlockedLevel; },
    isLevelCleared: function (id) { return this.data.cleared.indexOf(id) >= 0; },
    clearLevel: function (id, levelCfg) {
      if (this.data.cleared.indexOf(id) < 0) this.data.cleared.push(id);
      if (id + 1 > this.data.unlockedLevel && id + 1 <= D.LEVELS.length) {
        this.data.unlockedLevel = id + 1;
      }
      if (levelCfg.reward) {
        this.addCores(levelCfg.reward.cores || 0);
        var rs = levelCfg.reward.shards || {};
        var self = this;
        Object.keys(rs).forEach(function (k) { self.addShard(k, rs[k]); });
        if (levelCfg.reward.unlockSlot && levelCfg.reward.unlockSlot > this.data.slots) {
          this.data.slots = levelCfg.reward.unlockSlot;
        }
      }
      this.data.stats.totalWins += 1;
      this.save();
    },

    /* ---- 编队 ---- */
    setFormation: function (arr) {
      var seen = {}, valid = [];
      arr.forEach(function (id) {
        if (D.CHARACTERS[id] && S.hasChar(id) && !seen[id] && valid.length < S.data.slots) {
          seen[id] = 1; valid.push(id);
        }
      });
      this.data.formation = valid;
      this.save();
      return valid;
    },
    addToFormation: function (id) {
      if (this.data.formation.indexOf(id) >= 0) return false;
      if (!this.hasChar(id)) return false;
      if (this.data.formation.length >= this.data.slots) return false;
      this.data.formation.push(id);
      this.save();
      return true;
    },
    removeFromFormation: function (id) {
      var i = this.data.formation.indexOf(id);
      if (i < 0) return false;
      this.data.formation.splice(i, 1);
      this.save();
      return true;
    },
    moveFormation: function (from, to) {
      var f = this.data.formation;
      if (from < 0 || to < 0 || from >= f.length || to >= f.length) return false;
      var item = f.splice(from, 1)[0];
      f.splice(to, 0, item);
      this.save();
      return true;
    },

    /* ---- 统计 ---- */
    addKill: function (n) { this.data.stats.totalKills += (n || 1); }
  };

  DZ.State = S;
})();
