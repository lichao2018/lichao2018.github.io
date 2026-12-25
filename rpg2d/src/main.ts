import './style.css'
import { startGame } from './metroidvania.ts'

document.title = 'Echoes of the Hollow'

const app = document.querySelector<HTMLDivElement>('#app')

if (!app) {
  throw new Error('App root not found')
}

app.innerHTML = `
  <main class="shell">
    <section class="game-frame">
      <section class="status-bar" aria-label="Game status">
        <div class="stat-item">
          <p class="label">Area</p>
          <p id="area-name" class="value">Lower Gate</p>
        </div>
        <div class="stat-item">
          <p class="label">Boss</p>
          <p id="boss-health" class="value narrow">Dormant</p>
        </div>
        <div class="stat-item">
          <p class="label">Vital</p>
          <p id="health" class="value">5 / 5</p>
        </div>
        <div class="stat-item">
          <p class="label">Abilities</p>
          <p id="abilities" class="value narrow">None</p>
        </div>
      </section>
      <canvas id="game" width="960" height="540" aria-label="Echoes of the Hollow game canvas"></canvas>
      <button id="menu-toggle" class="menu-toggle" type="button" aria-expanded="false" aria-controls="game-menu">菜单</button>
      <aside id="game-menu" class="game-menu" hidden>
        <p class="menu-title">Echoes of the Hollow</p>
        <p class="menu-subtitle">Controls</p>
        <div class="menu-list">
          <p><span>A D</span> 移动</p>
          <p><span>Space</span> 跳跃 / 二段跳</p>
          <p><span>Shift</span> 冲刺</p>
          <p><span>J</span> 攻击</p>
          <p><span>L</span> Echo Blade</p>
        </div>
      </aside>
      <div class="banner" id="hint">Climb upward. The first altar is reachable with basic jumps.</div>
      <section class="mobile-controls" aria-label="Touch controls">
        <div class="control-cluster move-cluster">
          <button class="touch-btn move-btn" type="button" data-input-code="KeyA" aria-label="Move left">←</button>
          <button class="touch-btn move-btn" type="button" data-input-code="KeyD" aria-label="Move right">→</button>
        </div>
        <div class="control-cluster action-cluster">
          <button class="touch-btn action-btn jump-btn" type="button" data-input-code="Space" aria-label="Jump">跳</button>
          <button class="touch-btn action-btn dash-btn" type="button" data-input-code="ShiftLeft" aria-label="Dash">冲</button>
          <button class="touch-btn action-btn attack-btn" type="button" data-input-code="KeyJ" aria-label="Attack">斩</button>
          <button class="touch-btn action-btn skill-btn" type="button" data-input-code="KeyL" aria-label="Echo Blade">刃</button>
        </div>
      </section>
    </section>
  </main>
`

const canvas = document.querySelector<HTMLCanvasElement>('#game')
const menuToggle = document.querySelector<HTMLButtonElement>('#menu-toggle')
const gameMenu = document.querySelector<HTMLElement>('#game-menu')
const areaName = document.querySelector<HTMLParagraphElement>('#area-name')
const bossHealth = document.querySelector<HTMLParagraphElement>('#boss-health')
const health = document.querySelector<HTMLParagraphElement>('#health')
const abilities = document.querySelector<HTMLParagraphElement>('#abilities')
const hint = document.querySelector<HTMLDivElement>('#hint')

if (!canvas || !menuToggle || !gameMenu || !areaName || !bossHealth || !health || !abilities || !hint) {
  throw new Error('Game UI failed to initialize')
}

menuToggle.addEventListener('click', () => {
  const isHidden = gameMenu.hidden
  gameMenu.hidden = !isHidden
  menuToggle.setAttribute('aria-expanded', String(isHidden))
})

startGame({
  canvas,
  areaName,
  bossHealth,
  health,
  abilities,
  hint,
})
