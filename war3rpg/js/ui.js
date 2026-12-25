/* ============================================================
 * 《夺形者》界面层 UI
 * 局外：指挥部 / 选关 / 编队 / 合成升阶 / 玩法
 * 局内：HUD 更新 / 输入 / 结算与暂停弹窗
 * ============================================================ */
(function () {
  'use strict';
  var DZ = (window.DZ = window.DZ || {});
  var D = DZ.Data, G = null;
  var SHAPE_EMOJI = { beetle: '🪲', bird: '🐦', toad: '🐸', bee: '🐝', hawk: '🦅' };
  var AURA_SHORT = { attack: '伤害', speed: '攻速', heal: '回血', reduce: '减伤', move: '移速' };
  var currentTab = 'home', refLevelId = 1, shardSnapshot = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(a, b) { return b > 0 ? Math.round(a / b * 100) : 0; }

  var UI = {
    init: function () {
      G = DZ.Game;
      this.bindTabs();
      this.bindActions();
      this.bindBattleInputs();
      this.refreshAll();
    },

    /* ---------------- 顶部资源 / Tab ---------------- */
    refreshAll: function () {
      var S = DZ.State;
      $('resCores').textContent = S.data.cores;
      $('resSlots').textContent = S.data.slots;
      $('resProgress').textContent = S.data.unlockedLevel + '/' + D.LEVELS.length;
      refLevelId = clamp(S.data.unlockedLevel, 1, D.LEVELS.length);
      this.renderHome();
      this.renderLevels();
      this.renderTeam();
      this.renderForge();
      this.renderHelp();
    },
    bindTabs: function () {
      var self = this;
      $('tabs').addEventListener('click', function (e) {
        var b = e.target.closest('.tab');
        if (!b) return;
        self.switchTab(b.getAttribute('data-tab'));
      });
    },
    switchTab: function (name) {
      currentTab = name;
      var tabs = document.querySelectorAll('.tab');
      for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === name);
      var screens = document.querySelectorAll('.screen');
      for (var j = 0; j < screens.length; j++) screens[j].classList.toggle('active', screens[j].id === 'screen-' + name);
      if (name === 'team') this.renderTeam();
      if (name === 'forge') this.renderForge();
    },

    /* ---------------- 指挥部 ---------------- */
    renderHome: function () {
      var S = DZ.State;
      var cleared = S.data.cleared.length;
      $('screen-home').innerHTML =
        '<div class="hero-banner">' +
          '<h1>夺形者 · SHAPE TAKER</h1>' +
          '<p>守波次打敌人 → 掉碎片合成敌人角色 → 编队（主控 1 人 + AI 队友）用克制关系打后续关卡 → 回头刷高级碎片合成高级角色。一场关于"夺形"与"接力"的轻策略动作战。</p>' +
          '<div class="loop">' +
            '<span class="loop-node">选关看敌人</span><span class="loop-arrow">→</span>' +
            '<span class="loop-node">编队排接力</span><span class="loop-arrow">→</span>' +
            '<span class="loop-node">守 3~5 波</span><span class="loop-arrow">→</span>' +
            '<span class="loop-node">掉碎片合成</span><span class="loop-arrow">→</span>' +
            '<span class="loop-node">回头刷高级片</span>' +
          '</div>' +
          '<div class="start-row">' +
            '<button class="btn primary" data-act="goto-levels">⚔ 开始出击</button>' +
            '<button class="btn" data-act="goto-team">▤ 调整编队</button>' +
            '<button class="btn" data-act="goto-forge">◈ 合成角色</button>' +
          '</div>' +
        '</div>' +
        '<div class="section-label">当前战力概览</div>' +
        '<div class="stat-cards">' +
          statCard('拥有角色', S.data.owned.length + ' / ' + D.CHARACTER_IDS.length) +
          statCard('已通关', cleared + ' / ' + D.LEVELS.length) +
          statCard('晶核储备', S.data.cores) +
          statCard('累计击杀', S.data.stats.totalKills) +
          statCard('上场位', S.data.slots) +
        '</div>' +
        '<div class="section-label">核心玩法支柱</div>' +
        '<div class="help-grid">' +
          helpMini('夺形收集', '打什么敌人掉什么碎片，攒够碎片合成该敌人角色。') +
          helpMini('编队配合', '光环/治疗被动持续生效，编队即策略。') +
          helpMini('单控操作', '任何时刻只控 1 个主控，队友 AI 跟随协防。') +
          helpMini('单向接力', '主控死亡自动接力，顺序局前定死，局内不可换人。') +
          helpMini('环形克制', '虫 → 鸟 → 蛙 → 虫。克制方 +30%，Boss 关 +50%。') +
          helpMini('回头刷', '高级敌人掉高级碎片，合成高阶角色再打后期关。') +
        '</div>';
    },

    /* ---------------- 选关 ---------------- */
    renderLevels: function () {
      var S = DZ.State;
      var html = '<div class="page-head"><div class="page-title">关卡选择</div>' +
        '<div class="page-desc">敌人构成固定，波次递增。看清属性与推荐克制，编好接力顺序再出击。通关第 3 / 8 关解锁更多上场位。</div></div>' +
        '<div class="grid levels">';
      D.LEVELS.forEach(function (lv) {
        var unlocked = S.isLevelUnlocked(lv.id);
        var cleared = S.isLevelCleared(lv.id);
        var types = {};
        lv.waves.forEach(function (wv) {
          wv.groups.forEach(function (g) {
            var cfg = D.ENEMIES[g.type];
            if (cfg) types[cfg.type] = (types[cfg.type] || 0) + g.count;
          });
        });
        var chips = Object.keys(types).map(function (t) {
          return '<span class="chip type-' + t + '">' + D.TYPES[t].icon + ' ' + D.TYPES[t].name + '×' + types[t] + '</span>';
        }).join('');
        var hasBoss = lv.waves.some(function (wv) { return wv.groups.some(function (g) { return D.ENEMIES[g.type] && D.ENEMIES[g.type].boss; }); });
        if (hasBoss) chips += '<span class="chip hard">★ BOSS</span>';
        var rec = D.TYPES[lv.rec];
        html += '<div class="card level-card ' + (unlocked ? '' : 'locked') + ' ' + (cleared ? 'cleared' : '') + '">' +
          '<div class="lv-head"><div class="lv-num">' + String(lv.id).padStart(2, '0') + '</div>' +
            '<div><div class="lv-name">' + esc(lv.name) + '</div><div class="lv-sub">' + esc(lv.sub) + '</div></div></div>' +
          '<div class="lv-desc">' + esc(lv.desc) + '</div>' +
          '<div class="enemy-chips">' + chips + '</div>' +
          '<div class="rec-tip">推荐克制：' + rec.icon + ' ' + rec.name + '属性 · 强度 ×' + lv.scale.toFixed(1) + '</div>' +
          '<div class="lv-foot"><span class="lv-state ' + (cleared ? 'done' : '') + '">' +
            (cleared ? '✓ 已通关' : (unlocked ? '未通关' : '🔒 未解锁')) + '</span>' +
            '<button class="btn small ' + (unlocked ? 'primary' : '') + '" data-act="start-level" data-id="' + lv.id + '" ' + (unlocked ? '' : 'disabled') + '>' +
            (unlocked ? '出击 →' : '锁定') + '</button></div>' +
        '</div>';
      });
      html += '</div>';
      $('screen-levels').innerHTML = html;
    },

    /* ---------------- 编队 ---------------- */
    renderTeam: function () {
      var S = DZ.State, Dv = D;
      var form = S.data.formation;
      var slots = S.data.slots;
      var html = '<div class="page-head"><div class="page-title">编队与接力顺序</div>' +
        '<div class="page-desc">第 1 位为主控（手操），死亡后单向接力给下一位。同类型光环取最高不叠加、不同类型可叠。敌人强度随人数联动：2人×1.0 / 3人×1.2 / 4人×1.4。</div></div>' +
        '<div class="team-layout">';

      // 左：上场位
      html += '<div class="panel"><h3>接力顺序 <span class="hint">拖动顺序即策略（用 ↑↓ 调整）</span></h3>';
      for (var i = 0; i < slots; i++) {
        var id = form[i];
        if (id) {
          var c = D.CHARACTERS[id];
          html += '<div class="slot ' + (i === 0 ? 'lead' : '') + '">' +
            '<div class="slot-idx">' + (i + 1) + '</div>' +
            '<div class="avatar" style="width:34px;height:34px;flex-basis:34px;font-size:17px;border-radius:8px">' + SHAPE_EMOJI[c.shape] + '</div>' +
            '<div class="slot-name">' + esc(c.name) + '<div class="slot-tag">' + (i === 0 ? '主控 · 手操' : '接力位 ' + i) + '</div></div>' +
            '<div class="slot-ctrl">' +
              '<button class="icon-btn" data-act="move-up" data-i="' + i + '" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
              '<button class="icon-btn" data-act="move-down" data-i="' + i + '" ' + (i === form.length - 1 ? 'disabled' : '') + '>↓</button>' +
              '<button class="icon-btn" data-act="remove" data-id="' + id + '">✕</button>' +
            '</div></div>';
        } else {
          html += '<div class="slot empty">空位 ' + (i + 1) + ' · 从右侧选择角色上场</div>';
        }
      }
      // 光环预览
      var buffs = this.computeTeamBuffs(form);
      html += '<div class="aura-preview"><div style="font-size:11px;color:var(--muted);margin-bottom:6px">当前光环叠加预览</div>';
      var any = false;
      Object.keys(D.AURAS).forEach(function (k) {
        var v = buffs.raw[k];
        if (v > 0) {
          any = true;
          var a = D.AURAS[k];
          html += '<div class="row"><span>' + a.name + '</span><b style="color:' + a.color + '">+' + fmtPct(v, k) + '</b></div>';
        }
      });
      if (!any) html += '<div class="row"><span>暂无光环角色上场</span></div>';
      html += '</div>';

      // 克制提示（参考当前关卡）
      var lv = D.LEVELS[refLevelId - 1];
      var etypes = {};
      lv.waves.forEach(function (wv) { wv.groups.forEach(function (g) {
        var cfg = D.ENEMIES[g.type]; if (cfg) etypes[cfg.type] = (etypes[cfg.type] || 0) + g.count;
      }); });
      var mineTypes = {}; form.forEach(function (id) { mineTypes[D.CHARACTERS[id].type] = 1; });
      var tip = '<div class="counter-preview"><b>参考关卡：' + esc(lv.name) + '</b><br>敌人属性：';
      Object.keys(etypes).forEach(function (t) { tip += D.TYPES[t].icon + D.TYPES[t].name + '×' + etypes[t] + ' '; });
      tip += '<br>克制覆盖：';
      var covered = false;
      Object.keys(etypes).forEach(function (t) {
        var counter = D.TYPE_KEYS.find(function (k) { return D.TYPES[k].beats === t; });
        if (mineTypes[counter]) { tip += '<span class="good">✓' + D.TYPES[t].name + '</span> '; covered = true; }
        else { tip += '<span class="bad">✗' + D.TYPES[t].name + '</span> '; }
      });
      if (!covered && Object.keys(etypes).length === 0) tip += '—';
      tip += '<br><span style="color:var(--dim)">推荐克制属性：' + D.TYPES[lv.rec].icon + ' ' + D.TYPES[lv.rec].name + '</span></div>';
      html += tip + '</div>';

      // 右：角色列表
      html += '<div class="panel"><h3>角色池 <span class="hint">点击「上场」加入编队（上场位 ' + slots + '）</span></h3>';
      D.CHARACTER_IDS.forEach(function (id) {
        var c = D.CHARACTERS[id], owned = S.hasChar(id), inForm = form.indexOf(id) > -1;
        var tier = S.tier(id);
        html += '<div class="roster-item ' + (owned ? '' : 'locked') + '">' +
          '<div class="avatar" style="background:' + c.color + '22;border-color:' + c.color + '55">' + SHAPE_EMOJI[c.shape] + (owned ? '<span class="tier-dot">' + tier + '阶</span>' : '') + '</div>' +
          '<div class="roster-info"><div class="n">' + esc(c.name) + '</div>' +
            '<div class="m"><span class="badge type-' + c.type + '">' + D.TYPES[c.type].name + '</span> ' +
            c.role + ' · ' + D.AURAS[c.aura].name + ' · ' + c.attack + '</div></div>' +
          (owned
            ? '<button class="btn small ' + (inForm ? '' : 'primary') + '" data-act="' + (inForm ? 'remove' : 'add') + '" data-id="' + id + '" ' + (!inForm && form.length >= slots ? 'disabled' : '') + '>' + (inForm ? '下场' : '上场') + '</button>'
            : '<button class="btn small" data-act="goto-forge">未拥有</button>') +
          '</div>';
      });
      html += '</div></div>';
      $('screen-team').innerHTML = html;
    },

    /* ---------------- 合成 / 升阶 ---------------- */
    renderForge: function () {
      var S = DZ.State;
      var html = '<div class="page-head"><div class="page-title">合成 / 升阶</div>' +
        '<div class="page-desc">打什么掉什么：击杀敌人掉对应碎片。普通碎片 10 枚合成角色；升阶 1→2 需 20 普通片，2→3 需 30 普通片 + 10 高级片。高级片来自精英与 Boss。</div></div>' +
        '<div class="grid cols-3">';
      D.CHARACTER_IDS.forEach(function (id) {
        var c = D.CHARACTERS[id], owned = S.hasChar(id), tier = S.tier(id);
        var sh = S.shard(id), es = S.eshard(id);
        var aura = D.AURAS[c.aura];
        var curAura = D.auraValue(c.aura, tier);
        var nextAura = tier < D.MAX_TIER ? D.auraValue(c.aura, tier + 1) : null;
        html += '<div class="card char-card forge-card">' +
          '<div class="top"><div class="avatar" style="background:' + c.color + '22;border-color:' + c.color + '55">' + SHAPE_EMOJI[c.shape] + (owned ? '<span class="tier-dot">' + tier + '阶</span>' : '') + '</div>' +
            '<div><div class="char-name">' + esc(c.name) + '</div>' +
              '<div class="char-meta"><span class="badge type-' + c.type + '">' + D.TYPES[c.type].name + '</span>' +
              '<span class="badge role">' + c.role + '</span><span class="badge aura">' + aura.name + '</span></div></div></div>' +
          '<div class="char-desc">' + esc(c.desc) + '</div>' +
          '<div class="stat-line"><span>光环效果</span><b style="color:' + aura.color + '">' + AURA_SHORT[c.aura] + ' +' + fmtPct(curAura, c.aura) + (nextAura !== null ? ' → +' + fmtPct(nextAura, c.aura) : ' (满)') + '</b></div>' +
          '<div class="stat-line"><span>技能</span><b>' + esc(c.skill.name) + '</b></div>';

        if (!owned) {
          html += '<div class="shard-row"><span>碎片</span><div class="progress"><i style="width:' + pct(sh, D.SYNTH_COST) + '%"></i></div><span>' + sh + '/' + D.SYNTH_COST + '</span></div>' +
            '<div class="actions"><button class="btn primary full" data-act="synth" data-id="' + id + '" ' + (S.canSynthesize(id) ? '' : 'disabled') + '>' +
            (S.canSynthesize(id) ? '◈ 合成角色' : '碎片不足（' + sh + '/' + D.SYNTH_COST + '）') + '</button></div>';
        } else if (tier >= D.MAX_TIER) {
          html += '<div class="shard-row"><span>普通片</span><b>' + sh + '</b><span>高级片</span><b style="color:var(--gold)">' + es + '</b></div>' +
            '<div class="actions"><button class="btn full" disabled>阶位已满（' + D.MAX_TIER + '阶）</button></div>';
        } else {
          var cost = D.upgradeCost(tier);
          html += '<div class="cost-line"><span>升阶消耗</span><span>' +
            '<b class="' + (sh >= cost.shards ? 'ok' : 'no') + '">普通 ' + sh + '/' + cost.shards + '</b> · ' +
            '<b class="' + (es >= cost.eshards ? 'ok' : 'no') + '">高级 ' + es + '/' + cost.eshards + '</b></span></div>' +
            '<div class="cost-line"><span>等级</span><span>Lv.' + S.level(id) + ' · 升级需 ' + S.levelCost(id) + ' 晶核</span></div>' +
            '<div class="actions">' +
              '<button class="btn gold full" data-act="upgrade-tier" data-id="' + id + '" ' + (S.canUpgradeTier(id) ? '' : 'disabled') + '>↑ 升阶至 ' + (tier + 1) + ' 阶</button>' +
              '<button class="btn full" data-act="upgrade-level" data-id="' + id + '" ' + (S.canUpgradeLevel(id) ? '' : 'disabled') + '>等级 +1（' + S.levelCost(id) + ' 晶核）</button>' +
            '</div>';
        }
        html += '</div>';
      });
      html += '</div>';
      $('screen-forge').innerHTML = html;
    },

    /* ---------------- 玩法说明 ---------------- */
    renderHelp: function () {
      $('screen-help').innerHTML = '<div class="page-head"><div class="page-title">玩法说明</div>' +
        '<div class="page-desc">一页看懂核心规则。局的胜负只由"基地血量归零"或"全部上场角色退场"触发。</div></div>' +
        '<div class="help-grid">' +
        helpBlock('① 核心循环', '<p>选关 → 看敌人构成 → 编队排接力顺序 → 守 3~5 波 → 主控死亡自动接力 → 掉碎片 → 局外合成/升阶 → 回头刷高级碎片 → 打后期关。</p>') +
        helpBlock('② 操作', '<ul><li><b>PC：</b>WASD / 方向键移动；自动攻击最近敌人；<b>空格</b>放技能，<b>Shift</b>闪避（0.45秒无敌+位移），<b>J</b>或鼠标左键强击（1.8倍，3秒CD），<b>Esc</b>暂停。</li><li><b>手机：</b>左下虚拟摇杆移动，右下三个按钮：强击 / 技能 / 闪避。</li></ul>') +
        helpBlock('③ 属性克制环', '<div class="cycle"><span class="badge type-bug">🐛 虫</span>→<span class="badge type-bird">🐦 鸟</span>→<span class="badge type-frog">🐸 蛙</span>→<span class="badge type-bug">🐛 虫</span></div><p>克制方伤害 <b>+30%</b>，被克方 <b>-20%</b>。Boss 关硬克制：克制方 <b>+50%</b>。</p>') +
        helpBlock('④ 主控与队友', '<p>只控 1 个主控；队友 AI 自动跟随（保持 2~4 身位）、攻击与放光环。队友伤害为主控 <b>65%</b>，被击倒后 <b>10 秒复活</b>；主控死亡则<b>永久退场</b>并触发接力。</p>') +
        helpBlock('⑤ 接力规则', '<p>顺序 = 编队顺序，局前定死，局内不可切换。主控死亡 → <b>1 秒无敌</b> → 下一位接替（技能刷新）。退场角色光环永久失效，新主控光环生效。全部退场或基地归零即失败。</p>') +
        helpBlock('⑥ 光环', '<p>编队即生效、被动持续。<b>同类型取最高不叠加，不同类型可叠</b>。总增益上限：攻速 +50%、伤害 +40%、减伤 -35%、回血 3%/秒。角色被击倒期间光环失效，复活恢复。</p>') +
        helpBlock('⑦ 碎片与合成', '<p>指定掉落为主：打什么掉什么。普通敌人掉率 <b>30%</b>，合成需 <b>10</b> 片；精英掉高级片 <b>20%</b>，合成需 <b>20</b> 片；保底每 <b>10 杀</b>必掉 1 片。主控拾取碎片，波次结束自动结算未拾取的。</p>') +
        helpBlock('⑧ 上场位', '<p>开局 2 位（1 主控 + 1 队友），通关第 3 关解锁第 3 位，通关第 8 关解锁第 4 位。同一角色不能重复上场。敌人强度：2人×1.0 / 3人×1.2 / 4人×1.4。</p>') +
        helpBlock('⑨ 存档管理', '<p>进度自动保存在本机浏览器（localStorage）。如需从零体验，可点击下方按钮重置。</p>' +
          '<button class="btn danger small" data-act="reset-save">重置存档</button>') +
        '</div>';
    },

    /* ---------------- 事件委托 ---------------- */
    bindActions: function () {
      var self = this, S = DZ.State;
      document.addEventListener('click', function (e) {
        var el = e.target.closest('[data-act]');
        if (!el) return;
        var act = el.getAttribute('data-act');
        var id = el.getAttribute('data-id');
        var i = parseInt(el.getAttribute('data-i'), 10);
        switch (act) {
          case 'goto-levels': self.switchTab('levels'); break;
          case 'goto-team': self.switchTab('team'); break;
          case 'goto-forge': self.switchTab('forge'); break;
          case 'start-level': self.startLevel(parseInt(id, 10)); break;
          case 'add': S.addToFormation(id); self.renderTeam(); break;
          case 'remove': S.removeFromFormation(id); self.renderTeam(); break;
          case 'move-up': S.moveFormation(i, i - 1); self.renderTeam(); break;
          case 'move-down': S.moveFormation(i, i + 1); self.renderTeam(); break;
          case 'synth': if (S.synthesize(id)) self.toast('合成成功：' + D.CHARACTERS[id].name, 'gold'); self.renderForge(); self.refreshTop(); break;
          case 'upgrade-tier': if (S.upgradeTier(id)) self.toast('升阶成功：' + D.CHARACTERS[id].name + ' ' + S.tier(id) + '阶', 'gold'); self.renderForge(); self.refreshTop(); break;
          case 'upgrade-level': if (S.upgradeLevel(id)) self.toast('等级提升：Lv.' + S.level(id), 'good'); self.renderForge(); self.refreshTop(); break;
          case 'pause': self.showPause(); break;
          case 'resume': self.hideModal(); G.paused = false; break;
          case 'retry': self.hideModal(); G.stop(); self.startLevel(G.levelId); break;
          case 'retreat': self.hideModal(); self.leaveBattle(); break;
          case 'next-level': self.hideModal(); G.stop(); self.startLevel(Math.min(G.levelId + 1, D.LEVELS.length)); break;
          case 'back-home': self.hideModal(); self.leaveBattle(); break;
          case 'reset-save': self.confirmReset(); break;
          case 'reset-yes': S.reset(); self.hideModal(); self.refreshAll(); self.toast('存档已重置', 'bad'); break;
        }
      });
    },
    refreshTop: function () {
      var S = DZ.State;
      $('resCores').textContent = S.data.cores;
      $('resSlots').textContent = S.data.slots;
      $('resProgress').textContent = S.data.unlockedLevel + '/' + D.LEVELS.length;
    },
    confirmReset: function () {
      this.showModal('<h2 class="defeat">重置存档？</h2><div class="sub">将清空所有角色、碎片、关卡进度，不可恢复。</div>' +
        '<div class="actions"><button class="btn danger" data-act="reset-yes">确认重置</button><button class="btn" data-act="resume">取消</button></div>');
    },

    /* ---------------- 战斗启动 / 离开 ---------------- */
    startLevel: function (levelId) {
      var S = DZ.State;
      if (S.data.formation.length === 0) {
        this.toast('请先在编队界面选择上场角色', 'bad');
        this.switchTab('team');
        return;
      }
      if (!S.isLevelUnlocked(levelId)) { this.toast('关卡未解锁', 'bad'); return; }
      shardSnapshot = JSON.parse(JSON.stringify(S.data.shards));
      $('screens').classList.add('hidden');
      document.querySelector('.topbar').classList.add('hidden');
      $('battle').classList.remove('hidden');
      G.init($('gameCanvas'));
      G.start(levelId);
    },
    leaveBattle: function () {
      G.stop();
      $('battle').classList.add('hidden');
      $('screens').classList.remove('hidden');
      document.querySelector('.topbar').classList.remove('hidden');
      this.hideModal();
      this.refreshAll();
      this.switchTab('home');
    },

    /* ---------------- 战斗输入 ---------------- */
    bindBattleInputs: function () {
      var self = this, G2 = DZ.Game;
      // 键盘
      window.addEventListener('keydown', function (e) {
        if (!G2.running) return;
        var k = e.key.toLowerCase();
        if (k === 'w' || k === 'arrowup') G2.input.keyW = 1;
        if (k === 's' || k === 'arrowdown') G2.input.keyS = 1;
        if (k === 'a' || k === 'arrowleft') G2.input.keyA = 1;
        if (k === 'd' || k === 'arrowright') G2.input.keyD = 1;
        if (k === ' ') { e.preventDefault(); G2.useSkill(); }
        if (k === 'shift') G2.dash();
        if (k === 'j') G2.heavyAttack();
        if (k === 'escape') { if ($('modalLayer').classList.contains('hidden')) self.showPause(); else self.hideModal(); }
      });
      window.addEventListener('keyup', function (e) {
        var k = e.key.toLowerCase();
        if (k === 'w' || k === 'arrowup') G2.input.keyW = 0;
        if (k === 's' || k === 'arrowdown') G2.input.keyS = 0;
        if (k === 'a' || k === 'arrowleft') G2.input.keyA = 0;
        if (k === 'd' || k === 'arrowright') G2.input.keyD = 0;
      });
      // 鼠标
      var canvas = $('gameCanvas');
      canvas.addEventListener('mousedown', function () { if (G2.running && !G2.paused) G2.heavyAttack(); });
      // 战斗按钮
      $('btnSkill').addEventListener('click', function () { G2.useSkill(); });
      $('btnDash').addEventListener('click', function () { G2.dash(); });
      $('btnAttack').addEventListener('click', function () { G2.heavyAttack(); });
      $('btnPause').addEventListener('click', function () { self.showPause(); });
      // 虚拟摇杆
      var joy = $('joystick'), knob = $('joyKnob'), base = $('joyBase');
      var active = false, jid = null;
      function updateJoy(e) {
        var r = base.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = e.clientX - cx, dy = e.clientY - cy;
        var max = r.width * 0.42;
        var len = Math.hypot(dx, dy);
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        G2.input.joyX = dx / max; G2.input.joyY = dy / max;
      }
      joy.addEventListener('touchstart', function (e) {
        e.preventDefault(); active = true; jid = e.changedTouches[0].identifier; updateJoy(e.changedTouches[0]);
      }, { passive: false });
      joy.addEventListener('touchmove', function (e) {
        e.preventDefault();
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === jid) updateJoy(e.changedTouches[i]);
        }
      }, { passive: false });
      function endJoy() { active = false; jid = null; knob.style.transform = ''; G2.input.joyX = 0; G2.input.joyY = 0; }
      joy.addEventListener('touchend', endJoy);
      joy.addEventListener('touchcancel', endJoy);
      // 摇杆也支持鼠标
      joy.addEventListener('mousedown', function (e) { active = true; updateJoy(e); });
      window.addEventListener('mousemove', function (e) { if (active) updateJoy(e); });
      window.addEventListener('mouseup', function () { if (active) endJoy(); });
    },

    /* ---------------- 战斗回调 ---------------- */
    onBattleStart: function (level) {
      this.toast('进入 ' + level.name, 'good');
      this.banner(level.name, level.sub || '');
      this.updateActionButtons();
    },
    onHud: function (s) {
      $('baseHpBar').style.width = pct(s.baseHp, s.baseMax) + '%';
      $('baseHpBar').parentNode.classList.toggle('danger', s.baseHp / s.baseMax < 0.3);
      $('baseHpTxt').textContent = s.baseHp + ' / ' + s.baseMax;
      $('waveTitle').textContent = s.wave > 0 ? ('第 ' + s.wave + ' / ' + s.waveTotal + ' 波') : '准备中';
      $('waveSub').textContent = '场敌 ' + s.enemiesLeft + ' · 击杀 ' + DZ.Game.kills;
      var h = s.hero;
      if (h) {
        $('heroName').textContent = h.name;
        $('heroType').textContent = D.TYPES[h.type].name;
        $('heroType').className = 'badge type-badge type-' + h.type;
        $('heroTier').textContent = h.tier + '阶 · Lv.' + DZ.State.level(h.id);
        $('heroHpBar').style.width = pct(h.hp, h.maxHp) + '%';
        $('heroHpBar').parentNode.classList.toggle('danger', h.hp / h.maxHp < 0.3);
        $('skillName').textContent = h.skill.name;
        $('skillCd').textContent = h.skillCd > 0 ? Math.ceil(h.skillCd) : '';
        $('btnSkill').classList.toggle('disabled', h.skillCd > 0);
        $('dashCd').textContent = h.dashCd > 0 ? Math.ceil(h.dashCd) : '';
        $('btnDash').classList.toggle('disabled', h.dashCd > 0);
        $('atkCd').textContent = h.heavyCd > 0 ? Math.ceil(h.heavyCd) : '';
        $('btnAttack').classList.toggle('disabled', h.heavyCd > 0);
        // buff 图标
        var b = s.buffs.raw, html = '';
        Object.keys(D.AURAS).forEach(function (k) {
          if (b[k] > 0) html += '<span class="buff-ico">' + AURA_SHORT[k] + '</span>';
        });
        $('heroBuffs').innerHTML = html;
      }
      this.updateRelay(s);
    },
    updateRelay: function (s) {
      var html = '';
      s.heroes.forEach(function (h, i) {
        if (i > 0) html += '<span class="relay-arrow">›</span>';
        var cls = h.state === 'retreat' ? 'dead' : (h.isMain ? 'active' : '');
        html += '<div class="relay-node ' + cls + '"><span class="face">' + SHAPE_EMOJI[h.shape] + '</span><span class="nm">' + esc(h.name) + '</span></div>';
      });
      $('relayBar').innerHTML = html;
    },
    updateActionButtons: function () {
      // 按钮尺寸固定，文本由 onHud 更新
    },
    onToast: function (msg, type) { this.toast(msg, type); },
    toast: function (msg, type) {
      var layer = $('toastLayer');
      if (!layer) return;
      var d = document.createElement('div');
      d.className = 'toast ' + (type || '');
      d.textContent = msg;
      layer.appendChild(d);
      while (layer.children.length > 5) layer.removeChild(layer.firstChild);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2200);
    },
    onBanner: function (title, sub) {
      var b = $('banner');
      b.innerHTML = esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '');
      b.classList.remove('hidden');
      var self = this;
      clearTimeout(this._bannerT);
      this._bannerT = setTimeout(function () { b.classList.add('hidden'); }, 2000);
    },
    onEnd: function (result) {
      var S = DZ.State, lv = D.LEVELS[DZ.Game.levelId - 1];
      var gained = {};
      Object.keys(S.data.shards).forEach(function (k) {
        var before = shardSnapshot && shardSnapshot[k] !== undefined ? shardSnapshot[k] : 0;
        var diff = S.data.shards[k] - before;
        if (diff > 0) gained[k] = diff;
      });
      var gainHtml = Object.keys(gained).map(function (k) {
        return '<div class="reward-line"><span>' + D.TYPES[D.CHARACTERS[k].type].icon + ' ' + D.CHARACTERS[k].name + '碎片</span><b>+' + gained[k] + '</b></div>';
      }).join('') || '<div class="reward-line"><span>碎片</span><b>无</b></div>';
      var unlockedSlot = lv.reward && lv.reward.unlockSlot;
      var slotMsg = (result.win && unlockedSlot) ? '<div class="reward-line"><span>🎖 解锁上场位</span><b>' + unlockedSlot + ' 位</b></div>' : '';
      var nextUnlock = result.win && S.data.unlockedLevel <= D.LEVELS.length && S.data.unlockedLevel > DZ.Game.levelId
        ? '<div class="reward-line"><span>🗺 解锁关卡</span><b>第 ' + S.data.unlockedLevel + ' 关</b></div>' : '';
      var actions = result.win
        ? (DZ.Game.levelId < D.LEVELS.length
            ? '<button class="btn primary" data-act="next-level">下一关 →</button><button class="btn" data-act="back-home">返回指挥部</button>'
            : '<button class="btn primary" data-act="back-home">通关全部！返回指挥部</button>')
        : '<button class="btn primary" data-act="retry">重新挑战</button><button class="btn" data-act="back-home">调整编队</button>';
      this.showModal(
        '<h2 class="' + (result.win ? 'victory' : 'defeat') + '">' + (result.win ? '🎉 关卡胜利' : '💀 关卡失败') + '</h2>' +
        '<div class="sub">' + esc(lv.name) + ' · ' + esc(result.reason || '') + '</div>' +
        '<div class="result-grid">' +
          '<div class="result-item">击杀数<b>' + DZ.Game.kills + '</b></div>' +
          '<div class="result-item">晶核结余<b>' + S.data.cores + '</b></div>' +
        '</div>' +
        '<div style="font-size:13px;font-weight:700;margin-bottom:8px">本局碎片</div>' + gainHtml + slotMsg + nextUnlock +
        '<div class="actions">' + actions + '</div>'
      );
    },

    /* ---------------- 弹窗 ---------------- */
    showModal: function (html) {
      $('modalBox').innerHTML = html;
      $('modalLayer').classList.remove('hidden');
      if (DZ.Game.running) DZ.Game.paused = true;
    },
    hideModal: function () {
      $('modalLayer').classList.add('hidden');
      if (DZ.Game.running && !DZ.Game.result) DZ.Game.paused = false;
    },
    showPause: function () {
      this.showModal('<h2>⏸ 暂停</h2><div class="sub">战斗已暂停</div>' +
        '<div class="actions" style="flex-wrap:wrap">' +
          '<button class="btn primary" data-act="resume">继续战斗</button>' +
          '<button class="btn" data-act="retry">重新开始</button>' +
          '<button class="btn danger" data-act="retreat">撤退</button>' +
        '</div>');
    }
  };

  function statCard(k, v) { return '<div class="stat-card"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }
  function helpMini(t, d) { return '<div class="help-block"><h3>' + t + '</h3><p>' + d + '</p></div>'; }
  function helpBlock(t, inner) { return '<div class="help-block"><h3>' + t + '</h3>' + inner + '</div>'; }
  function fmtPct(v, auraKey) {
    if (auraKey === 'heal') return (v * 100).toFixed(1) + '%/秒';
    if (auraKey === 'reduce') return '-' + Math.round(v * 100) + '%';
    return '+' + Math.round(v * 100) + '%';
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  DZ.UI = UI;
})();
