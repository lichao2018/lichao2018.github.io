/* ============================================================
 * 《夺形者》入口
 * ============================================================ */
(function () {
  'use strict';
  var DZ = window.DZ;

  function boot() {
    if (!DZ || !DZ.Data || !DZ.State || !DZ.Game || !DZ.UI) {
      console.error('[夺形者] 模块加载失败');
      return;
    }
    DZ.State.init();
    DZ.UI.init();
    // 暴露调试接口（控制台可用）
    window.DuoXingZhe = DZ;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
