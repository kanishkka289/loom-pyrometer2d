const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Procedural Web Audio API Engine (Background Music + SFX)
const AudioEngine = {
  ctx: null,
  muted: false,
  musicTimer: null,
  step: 0,

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  },

  tone(freq, duration, type = "sine", vol = 0.08) {
    if (this.muted || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },

  startMusic() {
    this.init();
    if (this.musicTimer) return;
    const notes = [220, 261.63, 329.63, 392, 329.63, 261.63];
    this.musicTimer = setInterval(() => {
      if (this.muted || gameState !== "playing") return;
      const note = notes[this.step % notes.length];
      this.tone(note, 0.45, "triangle", 0.035);
      this.step++;
    }, 480);
  },

  playLaunch() { this.tone(520, 0.12, "sine", 0.07); },
  playMatch() { this.tone(660, 0.14, "triangle", 0.09); setTimeout(() => this.tone(880, 0.18, "triangle", 0.08), 70); },
  playMismatch() { this.tone(170, 0.18, "sawtooth", 0.06); },
  playBounce() { this.tone(740, 0.09, "square", 0.04); },
  playNodeToggle() { this.tone(440, 0.1, "sine", 0.07); },
  playVictory() { [523, 659, 784, 1046].forEach((n, i) => setTimeout(() => this.tone(n, 0.25, "triangle", 0.09), i * 110)); },
  playGameOver() { [330, 277, 220].forEach((n, i) => setTimeout(() => this.tone(n, 0.28, "sawtooth", 0.07), i * 140)); },
};

// Menu & UI elements
const mainMenu = document.getElementById("mainMenu");
const instructionPanel = document.getElementById("instructionPanel");
const exitPanel = document.getElementById("exitPanel");
const playBtn = document.getElementById("playBtn");
const instructionBtn = document.getElementById("instructionBtn");
const exitBtn = document.getElementById("exitBtn");
const backBtn = document.getElementById("backBtn");
const reopenBtn = document.getElementById("reopenBtn");
const levelCompletePanel = document.getElementById("levelCompletePanel");
const levelResultTitle = document.getElementById("levelResultTitle");
const levelResultStats = document.getElementById("levelResultStats");
const retryLevelBtn = document.getElementById("retryLevelBtn");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const resultMenuBtn = document.getElementById("resultMenuBtn");

const LEVEL_1_WEFT_GOAL = 12;
const LEVEL_2_WEFT_GOAL = 18;
const LEVEL_2_TIME_LIMIT = 75; // seconds
let currentLevel = 1;

function getWeftGoal() {
  return currentLevel === 2 ? LEVEL_2_WEFT_GOAL : LEVEL_1_WEFT_GOAL;
}

// Game state: "menu" | "instructions" | "playing" | "exited" | "level_end"
let gameState = "menu";

function setGameState(nextState) {
  gameState = nextState;
  mainMenu.classList.toggle("hidden", nextState !== "menu");
  instructionPanel.classList.toggle("hidden", nextState !== "instructions");
  exitPanel.classList.toggle("hidden", nextState !== "exited");
  levelCompletePanel.classList.toggle("hidden", nextState !== "level_end");
}

function startLevel(levelNum = 1) {
  currentLevel = levelNum;
  score = 0;
  streak = 0;
  elapsedTime = 0;
  kilnTemp = levelNum === 2 ? 800 : 760;
  wovenWefts.length = 0;
  filaments.length = 0;
  floatingTexts.length = 0;
  particles.length = 0;
  targets.length = 0;
  for (let i = 0; i < 3; i++) spawnTarget();
  pyrometerNodes.forEach((n) => {
    n.active = false;
    n.cooldown = 0;
  });
  fragileCores.forEach((c) => {
    c.integrity = 100;
    c.melted = false;
    c.protected = false;
  });
  player.x = 380;
  player.y = 470;
  player.vx = 0;
  player.vy = 0;
  player.target = null;
  AudioEngine.startMusic();
  setGameState("playing");
}

playBtn.addEventListener("click", () => startLevel(1));
retryLevelBtn.addEventListener("click", () => startLevel(currentLevel));
nextLevelBtn.addEventListener("click", () => startLevel(2));
resultMenuBtn.addEventListener("click", () => setGameState("menu"));
instructionBtn.addEventListener("click", () => setGameState("instructions"));
backBtn.addEventListener("click", () => setGameState("menu"));
exitBtn.addEventListener("click", () => setGameState("exited"));
reopenBtn.addEventListener("click", () => setGameState("menu"));

// Input state
const keys = new Set();

// Shuttle - Weft & Filament Launching state
const filamentColors = [
  { name: "Crimson", hex: "#e11d48" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Sky", hex: "#38bdf8" },
  { name: "Emerald", hex: "#10b981" },
  { name: "Violet", hex: "#a855f7" },
];
let activeColorIndex = 0;
const filaments = [];
const wovenWefts = []; // { y, color }
let shuttleBurst = 0; // 0..1 animation progress when a filament hits the loom
let mousePos = { x: 280, y: 300 };

// Two-Node Pyrometer System (Kiln Zone)
const pyrometerNodes = [
  { id: "A", label: "Node A", x: 615, y: 235, radius: 14, active: false, cooldown: 0 },
  { id: "B", label: "Node B", x: 720, y: 315, radius: 14, active: false, cooldown: 0 },
];

// Kiln Temperature Regulation & Real-Time Tracking
let kilnTemp = 760; // °C
const KILN_MIN_TEMP = 400;
const KILN_MAX_TEMP = 1100;
const KILN_OPT_LOW = 700;
const KILN_OPT_HIGH = 850;
const KILN_TARGET_TEMP = 775;

// Fragile Cores with Temperature Limits & Melting Conditions
const fragileCores = [
  { name: "Silk Core", x: 560, y: 385, radius: 13, maxTemp: 820, integrity: 100, melted: false },
  { name: "Glass Core", x: 665, y: 395, radius: 13, maxTemp: 860, integrity: 100, melted: false },
  { name: "Ceramic Core", x: 760, y: 385, radius: 13, maxTemp: 900, integrity: 100, melted: false },
];

// Angled Bumper Walls for Indirect Rebound Shots
const bumpers = [
  { x1: 410, y1: 120, x2: 495, y2: 185, restitution: 0.96, flash: 0 },
  { x1: 445, y1: 310, x2: 525, y2: 245, restitution: 0.96, flash: 0 },
  { x1: 110, y1: 150, x2: 175, y2: 215, restitution: 0.96, flash: 0 },
];

// Solid Loft Obstacles (Yarn Rack, Loom Frame Posts, Kiln Chimney)
const baseObstacles = [
  { x: 36, y: 250, w: 88, h: 180 },   // Yarn & Bobbin Rack
  { x: 185, y: 200, w: 18, h: 235 },  // Loom Left Post
  { x: 385, y: 200, w: 18, h: 235 },  // Loom Right Post
  { x: 650, y: 0, w: 36, h: 180 },    // Kiln Chimney
];

// Additional Level 2 Obstacles
const level2Obstacles = [
  { x: 430, y: 185, w: 46, h: 42, label: "Dye Vat" },
  { x: 470, y: 345, w: 54, h: 52, label: "Spool Crate" },
];

// Moving Tangled Warp Threads (Animated Hazards)
const tangledThreads = [
  { x: 425, baseY: 270, y: 270, amp: 55, speed: 2.1, phase: 0, radius: 15 },
  { x: 505, baseY: 220, y: 220, amp: 65, speed: 1.7, phase: 2.1, radius: 15 },
];
function getActiveObstacles() {
  return currentLevel === 2 ? baseObstacles.concat(level2Obstacles) : baseObstacles;
}
// Color-matching targets & score state
let score = 0;
let streak = 0;
let elapsedTime = 0; // seconds in active play
const targets = [];
const floatingTexts = [];
const particles = [];

function spawnParticles(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    if (particles.length >= 120) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 140;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color,
      life: 0.45 + Math.random() * 0.25,
    });
  }
}

function spawnTarget() {
  // Level 1 uses 3 basic colors; Level 2 uses all 5 colors
  const poolSize = currentLevel === 2 ? filamentColors.length : 3;
  const colorObj = filamentColors[Math.floor(Math.random() * poolSize)];
  targets.push({
    x: 225 + Math.random() * 135, // inside loom warp area
    y: 230 + Math.random() * 140,
    radius: 14,
    color: colorObj.hex,
    colorName: colorObj.name,
  });
}

// Initialize 3 color targets
for (let i = 0; i < 3; i++) {
  spawnTarget();
}

function launchFilament() {
  if (gameState !== "playing") return;
  const startX = player.x + player.size / 2;
  const startY = player.y + player.size / 2;
  const dx = mousePos.x - startX;
  const dy = mousePos.y - startY;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = 520;
  const activeColor = filamentColors[activeColorIndex];

  filaments.push({
    x: startX,
    y: startY,
    vx: (dx / dist) * speed,
    vy: (dy / dist) * speed,
    color: activeColor.hex,
    trail: [{ x: startX, y: startY }],
    life: 2.0,
  });
  AudioEngine.playLaunch();
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && (gameState === "playing" || gameState === "instructions")) {
    setGameState("menu");
    keys.clear();
    return;
  }
  if (e.code === "KeyR" && (gameState === "playing" || gameState === "level_end")) {
    startLevel(currentLevel);
    return;
  }
  if (e.code === "KeyM") {
    AudioEngine.muted = !AudioEngine.muted;
    return;
  }
  if (gameState === "playing") {
    if (e.code === "Space") {
      e.preventDefault();
      launchFilament();
      return;
    }
    if (e.key >= "1" && e.key <= "5") {
      activeColorIndex = Number(e.key) - 1;
      return;
    }
    if (e.code === "KeyQ") {
      activeColorIndex = (activeColorIndex - 1 + filamentColors.length) % filamentColors.length;
      return;
    }
    if (e.code === "KeyE") {
      activeColorIndex = (activeColorIndex + 1) % filamentColors.length;
      return;
    }
  }
  keys.add(e.code);
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

// Starter game state
const player = {
  x: canvas.width / 2 - 20,
  y: canvas.height / 2 - 20,
  vx: 0,
  vy: 0,
  size: 40,
  maxSpeed: 280, // pixels per second
  accel: 1800,   // pixels per second^2
  friction: 10,  // damping factor
  color: "#38bdf8",
  target: null,  // { x, y } for mouse click-to-move
};

let isMouseDown = false;

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

function setMouseTarget(e) {
  if (gameState !== "playing") return;
  const pos = getCanvasCoords(e);
  player.target = {
    x: Math.max(0, Math.min(canvas.width - player.size, pos.x - player.size / 2)),
    y: Math.max(0, Math.min(canvas.height - player.size, pos.y - player.size / 2)),
  };
}

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  isMouseDown = true;
  setMouseTarget(e);
});

canvas.addEventListener("mousemove", (e) => {
  mousePos = getCanvasCoords(e);
  if (!isMouseDown) return;
  setMouseTarget(e);
});

canvas.addEventListener("contextmenu", (e) => {
  if (gameState === "playing") {
    e.preventDefault();
    launchFilament();
  }
});

window.addEventListener("mouseup", () => {
  isMouseDown = false;
});

let lastTime = 0;

/**
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  elapsedTime += dt;
  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

  // Keyboard input overrides mouse target
  if (dx !== 0 || dy !== 0) {
    player.target = null;
    const inv = 1 / Math.hypot(dx, dy);
    dx *= inv;
    dy *= inv;
  } else if (player.target) {
    const tx = player.target.x - player.x;
    const ty = player.target.y - player.y;
    const dist = Math.hypot(tx, ty);

    if (dist < 6) {
      player.target = null;
    } else {
      dx = tx / dist;
      dy = ty / dist;
    }
  }

  // Smooth acceleration and damping
  if (dx !== 0 || dy !== 0) {
    player.vx += dx * player.accel * dt;
    player.vy += dy * player.accel * dt;

    const speed = Math.hypot(player.vx, player.vy);
    if (speed > player.maxSpeed) {
      player.vx = (player.vx / speed) * player.maxSpeed;
      player.vy = (player.vy / speed) * player.maxSpeed;
    }
  } else {
    const damping = Math.exp(-player.friction * dt);
    player.vx *= damping;
    player.vy *= damping;
    if (Math.hypot(player.vx, player.vy) < 1) {
      player.vx = 0;
      player.vy = 0;
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep player inside canvas bounds
  player.x = Math.max(0, Math.min(canvas.width - player.size, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.size, player.y));

  // Animate Moving Tangled Warp Threads & Level 2 Moving Dye Vat
  const speedMult = currentLevel === 2 ? 1.35 : 1.0;
  if (currentLevel === 2) {
    level2Obstacles[0].x = 430 + Math.sin(elapsedTime * 1.6) * 38;
  }
  const playerCX = player.x + player.size / 2;
  const playerCY = player.y + player.size / 2;
  tangledThreads.forEach((thread) => {
    thread.y = thread.baseY + Math.sin(elapsedTime * thread.speed * speedMult + thread.phase) * thread.amp;
    const dist = Math.hypot(playerCX - thread.x, playerCY - thread.y);
    if (dist < thread.radius + player.size / 2) {
      player.vx *= 0.5;
      player.vy *= 0.5;
    }
  });

  // Update Two-Node Pyrometer proximity activation
  const playerCenterX = player.x + player.size / 2;
  const playerCenterY = player.y + player.size / 2;
  pyrometerNodes.forEach((node) => {
    if (node.cooldown > 0) node.cooldown = Math.max(0, node.cooldown - dt);
    const dist = Math.hypot(playerCenterX - node.x, playerCenterY - node.y);
    if (dist <= node.radius + 28 && node.cooldown === 0) {
      node.active = !node.active;
      node.cooldown = 0.6;
      floatingTexts.push({
        x: node.x,
        y: node.y - 16,
        text: `${node.label}: ${node.active ? "ON" : "OFF"}`,
        color: node.active ? "#34d399" : "#94a3b8",
        life: 0.9,
      });
    }
  });

  // Real-time Kiln Temperature Regulation
  const nodeAActive = pyrometerNodes[0].active;
  const nodeBActive = pyrometerNodes[1].active;
  if (nodeAActive && nodeBActive) {
    // Dual-node active: stabilize toward optimal target temperature
    kilnTemp += (KILN_TARGET_TEMP - kilnTemp) * 1.4 * dt;
  } else if (nodeAActive) {
    // Node A (Flue Vent): cools kiln
    kilnTemp -= 38 * dt;
  } else if (nodeBActive) {
    // Node B (Firebox): heats kiln
    kilnTemp += 38 * dt;
  } else {
    // Unregulated drift: faster heat-up in Level 2
    const driftRate = currentLevel === 2 ? 28 : 16;
    kilnTemp += driftRate * dt;
  }
  kilnTemp = Math.max(KILN_MIN_TEMP, Math.min(KILN_MAX_TEMP, kilnTemp));

  // Update Fragile Cores, Melting Conditions & Player Core Protection
  fragileCores.forEach((core) => {
    if (core.melted) return;
    const playerDist = Math.hypot(playerCenterX - core.x, playerCenterY - core.y);
    core.protected = playerDist <= core.radius + 36;

    if (kilnTemp > core.maxTemp && !core.protected) {
      const excess = kilnTemp - core.maxTemp;
      core.integrity = Math.max(0, core.integrity - (8 + excess * 0.35) * dt);
      if (core.integrity <= 0) {
        core.melted = true;
        score = Math.max(0, score - 150);
        floatingTexts.push({
          x: core.x,
          y: core.y - 20,
          text: `${core.name} MELTED!`,
          color: "#ef4444",
          life: 1.4,
        });
      }
    } else if (core.integrity < 100) {
      const recoverRate = core.protected ? 18 : 4;
      core.integrity = Math.min(100, core.integrity + recoverRate * dt);
    }
  });

  // Update launched filaments & check target / loom warp collision
  const loomWarp = { left: 209, right: 379, top: 218, bottom: 385 };
  for (let i = filaments.length - 1; i >= 0; i--) {
    const f = filaments[i];
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.life -= dt;

    // 0. Check rebound against Angled Bumper Walls
    for (const b of bumpers) {
      const abx = b.x2 - b.x1;
      const aby = b.y2 - b.y1;
      const abLenSq = abx * abx + aby * aby;
      const t = Math.max(0, Math.min(1, ((f.x - b.x1) * abx + (f.y - b.y1) * aby) / abLenSq));
      const closestX = b.x1 + t * abx;
      const closestY = b.y1 + t * aby;
      const dx = f.x - closestX;
      const dy = f.y - closestY;
      const dist = Math.hypot(dx, dy);

      if (dist <= 7 && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        const dot = f.vx * nx + f.vy * ny;
        if (dot < 0) {
          f.vx = (f.vx - 2 * dot * nx) * b.restitution;
          f.vy = (f.vy - 2 * dot * ny) * b.restitution;
          f.x = closestX + nx * 7.5;
          f.y = closestY + ny * 7.5;
          b.flash = 1;
          AudioEngine.playBounce();
          spawnParticles(closestX, closestY, "#fde047", 6);
        }
      }
    }

    f.trail.push({ x: f.x, y: f.y });
    if (f.trail.length > 14) f.trail.shift();

    // 1. Check collision with color targets
    let hitTarget = false;
    for (let t = targets.length - 1; t >= 0; t--) {
      const target = targets[t];
      const dist = Math.hypot(f.x - target.x, f.y - target.y);
      if (dist <= target.radius + 6) {
        hitTarget = true;
        if (f.color === target.color) {
          streak++;
          const points = 100 * streak;
          score += points;
          wovenWefts.push({ y: target.y, color: f.color });
          if (wovenWefts.length > 24) wovenWefts.shift();
          shuttleBurst = 1;
          AudioEngine.playMatch();
          spawnParticles(target.x, target.y, f.color, 14);
          floatingTexts.push({
            x: target.x,
            y: target.y - 10,
            text: `+${points} Match!`,
            color: "#fde047",
            life: 1.0,
          });
          targets.splice(t, 1);
          spawnTarget();
        } else {
          streak = 0;
          AudioEngine.playMismatch();
          floatingTexts.push({
            x: target.x,
            y: target.y - 10,
            text: "Color Mismatch!",
            color: "#f87171",
            life: 1.0,
          });
        }
        filaments.splice(i, 1);
        break;
      }
    }
    if (hitTarget) continue;

    // 1b. Check collision with Pyrometer Nodes
    let hitNode = false;
    for (const node of pyrometerNodes) {
      if (Math.hypot(f.x - node.x, f.y - node.y) <= node.radius + 6) {
        hitNode = true;
        node.active = !node.active;
        AudioEngine.playNodeToggle();
        spawnParticles(node.x, node.y, "#34d399", 8);
        floatingTexts.push({
          x: node.x,
          y: node.y - 16,
          text: `${node.label}: ${node.active ? "ON" : "OFF"}`,
          color: node.active ? "#34d399" : "#94a3b8",
          life: 0.9,
        });
        filaments.splice(i, 1);
        break;
      }
    }
    if (hitNode) continue;

    // 1c. Check collision with Solid Obstacles (AABB vs Circle)
    let hitObstacle = false;
    for (const obs of getActiveObstacles()) {
      const closestX = Math.max(obs.x, Math.min(f.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(f.y, obs.y + obs.h));
      const dx = f.x - closestX;
      const dy = f.y - closestY;
      if (dx * dx + dy * dy <= 25) {
        hitObstacle = true;
        floatingTexts.push({
          x: f.x,
          y: f.y - 8,
          text: "Blocked!",
          color: "#94a3b8",
          life: 0.5,
        });
        filaments.splice(i, 1);
        break;
      }
    }
    if (hitObstacle) continue;

    // 1d. Check collision with Moving Tangled Warp Threads
    let hitThread = false;
    for (const thread of tangledThreads) {
      if (Math.hypot(f.x - thread.x, f.y - thread.y) <= thread.radius + 5) {
        hitThread = true;
        streak = 0;
        floatingTexts.push({
          x: thread.x,
          y: thread.y - 12,
          text: "Tangled!",
          color: "#fb923c",
          life: 0.75,
        });
        filaments.splice(i, 1);
        break;
      }
    }
    if (hitThread) continue;

    // 2. Fallback: Check if filament hits the loom's warp threads
    if (
      f.x >= loomWarp.left &&
      f.x <= loomWarp.right &&
      f.y >= loomWarp.top &&
      f.y <= loomWarp.bottom
    ) {
      wovenWefts.push({ y: f.y, color: f.color });
      if (wovenWefts.length > 24) wovenWefts.shift();
      shuttleBurst = 1;
      filaments.splice(i, 1);
      continue;
    }

    if (f.life <= 0 || f.x < 0 || f.x > canvas.width || f.y < 0 || f.y > canvas.height) {
      filaments.splice(i, 1);
    }
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    floatingTexts[i].y -= 28 * dt;
    floatingTexts[i].life -= dt;
    if (floatingTexts[i].life <= 0) {
      floatingTexts.splice(i, 1);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (shuttleBurst > 0) {
    shuttleBurst = Math.max(0, shuttleBurst - dt * 2.5);
  }

  bumpers.forEach((b) => {
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 4);
  });

  // Check Level Win / Loss conditions
  const intactCores = fragileCores.filter((c) => !c.melted).length;
  const goal = getWeftGoal();
  if (wovenWefts.length >= goal) {
    const mins = String(Math.floor(elapsedTime / 60)).padStart(2, "0");
    const secs = String(Math.floor(elapsedTime % 60)).padStart(2, "0");
    levelResultTitle.textContent =
      currentLevel === 2 ? "Victory! Master Weaver!" : "Level 1 Complete!";
    levelResultStats.textContent = `Score: ${score}  |  Time: ${mins}:${secs}  |  Cores Intact: ${intactCores}/3`;
    nextLevelBtn.classList.toggle("hidden", currentLevel !== 1);
    AudioEngine.playVictory();
    setGameState("level_end");
  } else if (intactCores === 0) {
    levelResultTitle.textContent = "Game Over: Kiln Meltdown!";
    levelResultStats.textContent = `All fragile cores melted. Final Score: ${score} (Press R to Instant Restart)`;
    nextLevelBtn.classList.add("hidden");
    AudioEngine.playGameOver();
    setGameState("level_end");
  } else if (currentLevel === 2 && elapsedTime >= LEVEL_2_TIME_LIMIT) {
    levelResultTitle.textContent = "Game Over: Time's Up!";
    levelResultStats.textContent = `Time limit reached. Wefts: ${wovenWefts.length}/${goal}  |  Score: ${score} (Press R to Instant Restart)`;
    nextLevelBtn.classList.add("hidden");
    AudioEngine.playGameOver();
    setGameState("level_end");
  }
}

/**
 * Draw the 2D tapestry weaving loft background with machine and kiln zones.
 * @param {number} time - Elapsed time in seconds for subtle animations.
 */
function drawLoftBackground(time) {
  const w = canvas.width;
  const h = canvas.height;
  const floorY = 430;

  // 1. Loft Walls & Ceiling
  ctx.fillStyle = "#2b211b";
  ctx.fillRect(0, 0, w, floorY);

  // Subtle brick/plaster texture lines on upper wall
  ctx.strokeStyle = "rgba(255, 235, 210, 0.04)";
  ctx.lineWidth = 1;
  for (let y = 40; y < floorY; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Exposed wooden ceiling beams
  ctx.fillStyle = "#1e1510";
  ctx.fillRect(0, 0, w, 26);
  for (let x = 80; x < w; x += 180) {
    ctx.fillRect(x, 0, 18, floorY);
    // Diagonal brace
    ctx.beginPath();
    ctx.moveTo(x + 18, 26);
    ctx.lineTo(x + 58, 26);
    ctx.lineTo(x + 18, 66);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Industrial Loft Windows (center-left)
  const windows = [130, 310];
  windows.forEach((wx) => {
    // Window frame
    ctx.fillStyle = "#1a1412";
    ctx.fillRect(wx - 4, 60, 118, 170);
    // Glass panes
    ctx.fillStyle = "#3b4d63";
    ctx.fillRect(wx, 64, 110, 162);
    // Mullions
    ctx.fillStyle = "#1a1412";
    ctx.fillRect(wx + 53, 64, 4, 162);
    ctx.fillRect(wx, 118, 110, 4);
    ctx.fillRect(wx, 172, 110, 4);

    // Angled daylight shaft
    const grad = ctx.createLinearGradient(wx, 64, wx + 150, floorY + 80);
    grad.addColorStop(0, "rgba(255, 236, 190, 0.14)");
    grad.addColorStop(1, "rgba(255, 236, 190, 0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(wx, 226);
    ctx.lineTo(wx + 110, 226);
    ctx.lineTo(wx + 210, floorY + 60);
    ctx.lineTo(wx + 40, floorY + 60);
    ctx.closePath();
    ctx.fill();
  });

  // 3. Wooden Plank Floor
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, "#4a3525");
  floorGrad.addColorStop(1, "#2f2016");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Floor plank lines
  ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
  ctx.lineWidth = 1.5;
  for (let y = floorY + 24; y < h; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Zone divider rug / safety line
  ctx.fillStyle = "rgba(217, 119, 6, 0.25)";
  ctx.fillRect(520, floorY, 4, h - floorY);

  // 4. MACHINE ZONE (Left: x = 40..480)
  // Yarn & Bobbin Rack
  ctx.fillStyle = "#3f2a1d";
  ctx.fillRect(36, 250, 12, 180);
  ctx.fillRect(112, 250, 12, 180);
  const spoolColors = ["#e11d48", "#f59e0b", "#3b82f6", "#10b981", "#f43f5e", "#a855f7"];
  for (let row = 0; row < 3; row++) {
    const sy = 275 + row * 42;
    ctx.fillStyle = "#5c3d28";
    ctx.fillRect(36, sy, 88, 6);
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = spoolColors[(row * 3 + col) % spoolColors.length];
      ctx.fillRect(52 + col * 22, sy - 16, 14, 16);
    }
  }

  // Tapestry Loom Machine
  const loomX = 185;
  const loomY = 200;
  // Loom wooden frame
  ctx.fillStyle = "#5c3a21";
  ctx.fillRect(loomX, loomY, 18, 235);
  ctx.fillRect(loomX + 200, loomY, 18, 235);
  ctx.fillRect(loomX - 8, loomY, 234, 18); // Top beam
  ctx.fillRect(loomX - 4, loomY + 185, 226, 14); // Lower beam

  // Warp threads
  ctx.strokeStyle = "rgba(241, 245, 249, 0.35)";
  ctx.lineWidth = 1;
  for (let tx = loomX + 26; tx < loomX + 194; tx += 6) {
    ctx.beginPath();
    ctx.moveTo(tx, loomY + 18);
    ctx.lineTo(tx, loomY + 185);
    ctx.stroke();
  }

  // Woven tapestry in progress
  const tapY = loomY + 95;
  ctx.fillStyle = "#991b1b";
  ctx.fillRect(loomX + 24, tapY, 170, 90);
  // Tapestry geometric pattern
  ctx.fillStyle = "#d97706";
  ctx.fillRect(loomX + 24, tapY + 12, 170, 12);
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(loomX + 54, tapY + 36, 110, 26);
  ctx.fillStyle = "#fef3c7";
  ctx.beginPath();
  ctx.moveTo(loomX + 109, tapY + 38);
  ctx.lineTo(loomX + 129, tapY + 49);
  ctx.lineTo(loomX + 109, tapY + 60);
  ctx.lineTo(loomX + 89, tapY + 49);
  ctx.closePath();
  ctx.fill();

  // Woven wefts from launched filaments
  wovenWefts.forEach((weft) => {
    ctx.strokeStyle = weft.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(loomX + 24, weft.y);
    ctx.lineTo(loomX + 194, weft.y);
    ctx.stroke();
  });

  // Animated shuttle (sweeps faster on filament impact)
  const shuttleSpeed = shuttleBurst > 0 ? time * 12 : time * 2.2;
  const shuttleX = loomX + 40 + ((Math.sin(shuttleSpeed) + 1) / 2) * 115;
  ctx.fillStyle = shuttleBurst > 0 ? "#fde047" : "#eab308";
  ctx.fillRect(shuttleX, tapY - 6, 24, 7);

  // 5. KILN ZONE (Right: x = 540..780)
  // Chimney pipe
  ctx.fillStyle = "#334155";
  ctx.fillRect(650, 0, 36, 180);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(644, 170, 48, 12);

  // Brick Kiln Body
  const kilnX = 575;
  const kilnY = 182;
  ctx.fillStyle = "#7c2d12";
  ctx.fillRect(kilnX, kilnY, 185, 248);
  // Kiln arch top
  ctx.beginPath();
  ctx.arc(kilnX + 92.5, kilnY, 92.5, Math.PI, 0);
  ctx.fill();

  // Brick mortar lines on kiln
  ctx.strokeStyle = "rgba(30, 15, 10, 0.45)";
  ctx.lineWidth = 1.5;
  for (let ky = kilnY + 22; ky < kilnY + 240; ky += 24) {
    ctx.beginPath();
    ctx.moveTo(kilnX, ky);
    ctx.lineTo(kilnX + 185, ky);
    ctx.stroke();
  }

  // Kiln Firebox Opening
  const flicker = 0.85 + Math.sin(time * 9) * 0.15;
  const fireGrad = ctx.createRadialGradient(
    kilnX + 92,
    kilnY + 195,
    8,
    kilnX + 92,
    kilnY + 195,
    95
  );
  fireGrad.addColorStop(0, `rgba(254, 240, 138, ${flicker})`);
  fireGrad.addColorStop(0.45, `rgba(249, 115, 22, ${0.85 * flicker})`);
  fireGrad.addColorStop(1, "rgba(249, 115, 22, 0)");

  // Ambient kiln glow on floor & wall
  ctx.fillStyle = fireGrad;
  ctx.beginPath();
  ctx.arc(kilnX + 92, kilnY + 195, 95, 0, Math.PI * 2);
  ctx.fill();

  // Firebox arch
  ctx.fillStyle = "#1c0a00";
  ctx.beginPath();
  ctx.arc(kilnX + 92, kilnY + 205, 34, Math.PI, 0);
  ctx.lineTo(kilnX + 126, kilnY + 248);
  ctx.lineTo(kilnX + 58, kilnY + 248);
  ctx.closePath();
  ctx.fill();

  // Glowing embers inside firebox
  ctx.fillStyle = `rgba(251, 146, 60, ${flicker})`;
  ctx.beginPath();
  ctx.arc(kilnX + 92, kilnY + 225, 22, Math.PI, 0);
  ctx.fill();

  // Draw Two-Node Pyrometer System & Activation Indicators (Kiln Zone)
  const bothActive = pyrometerNodes[0].active && pyrometerNodes[1].active;
  ctx.strokeStyle = bothActive ? "rgba(52, 211, 153, 0.85)" : "rgba(148, 163, 184, 0.3)";
  ctx.lineWidth = bothActive ? 3 : 1.5;
  ctx.setLineDash(bothActive ? [] : [5, 5]);
  ctx.beginPath();
  ctx.moveTo(pyrometerNodes[0].x, pyrometerNodes[0].y);
  ctx.lineTo(pyrometerNodes[1].x, pyrometerNodes[1].y);
  ctx.stroke();
  ctx.setLineDash([]);

  pyrometerNodes.forEach((node) => {
    // Outer activation ring
    if (node.active) {
      const pulse = 3 + Math.sin(time * 6) * 2;
      ctx.strokeStyle = "rgba(52, 211, 153, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius + pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Node housing
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = node.active ? "#34d399" : "#64748b";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Activation LED indicator
    ctx.fillStyle = node.active ? "#10b981" : "#475569";
    ctx.beginPath();
    ctx.arc(node.x, node.y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Node label & status
    ctx.fillStyle = node.active ? "#a7f3d0" : "#cbd5e1";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.fillText(`${node.label} [${node.active ? "ON" : "OFF"}]`, node.x - 28, node.y - 20);
  });

  if (bothActive) {
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillText("PYROMETER LINK: ACTIVE", 590, 165);
  }

  // Draw Fragile Cores with Temperature Limits & Integrity Bars
  fragileCores.forEach((core) => {
    const overheating = !core.melted && kilnTemp > core.maxTemp;

    if (core.melted) {
      // Melted slag puddle
      ctx.fillStyle = "#451a03";
      ctx.beginPath();
      ctx.ellipse(core.x, core.y + 6, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f87171";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.fillText("MELTED", core.x - 19, core.y - 8);
      return;
    }

    // Core protection shield ring when player is nearby
    if (core.protected) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(core.x, core.y, core.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Core body
    ctx.fillStyle = overheating ? "#ef4444" : "#38bdf8";
    ctx.strokeStyle = overheating ? "#fef08a" : "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Integrity bar
    const barW = 34;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(core.x - barW / 2, core.y - 24, barW, 5);
    ctx.fillStyle = core.integrity > 50 ? "#34d399" : core.integrity > 25 ? "#fbbf24" : "#ef4444";
    ctx.fillRect(core.x - barW / 2, core.y - 24, (core.integrity / 100) * barW, 5);

    // Temp limit label
    ctx.fillStyle = overheating ? "#fca5a5" : "#cbd5e1";
    ctx.font = "10px system-ui, sans-serif";
    ctx.fillText(`${core.maxTemp}°C`, core.x - 14, core.y + 24);
  });

  // Draw Angled Bumper Walls
  bumpers.forEach((b) => {
    ctx.lineCap = "round";
    // Outer brass/copper rail
    ctx.strokeStyle = b.flash > 0 ? "#fde047" : "#d97706";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();

    // Inner highlight
    ctx.strokeStyle = b.flash > 0 ? "#ffffff" : "#fef3c7";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.lineCap = "butt";
  });

  // Draw Level 2 Additional Obstacles
  if (currentLevel === 2) {
    level2Obstacles.forEach((obs) => {
      ctx.fillStyle = "#475569";
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "10px system-ui, sans-serif";
      ctx.fillText(obs.label, obs.x + 4, obs.y + obs.h / 2 + 4);
    });
  }

  // Zone Labels
  ctx.fillStyle = "rgba(226, 232, 240, 0.55)";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText("WEAVING & MACHINE ZONE", 40, 48);
  ctx.fillText("KILN & DYE ZONE", 575, 48);
}

/**
 * Render the current frame.
 */
function render(time) {
  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw 2D tapestry weaving loft background
  drawLoftBackground(time);

  // Draw Moving Tangled Warp Threads
  tangledThreads.forEach((thread) => {
    ctx.save();
    ctx.translate(thread.x, thread.y);
    ctx.rotate(elapsedTime * 1.8 + thread.phase);

    // Knotted yarn strands
    ctx.strokeStyle = "#fb923c";
    ctx.lineWidth = 2.5;
    for (let a = 0; a < 3; a++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.ellipse(0, 0, thread.radius, thread.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center knot
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Draw player when playing
  if (gameState === "playing") {
    // Draw color-matching targets on the loom
    targets.forEach((target) => {
      const pulse = 2 + Math.sin(time * 5) * 2;
      ctx.strokeStyle = target.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.radius + pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = target.color;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.radius - 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw mouse target indicator if active
    if (player.target) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        player.target.x + player.size / 2,
        player.target.y + player.size / 2,
        10,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // Draw launched filaments & trails
    filaments.forEach((f) => {
      if (f.trail.length > 1) {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(f.trail[0].x, f.trail[0].y);
        for (let i = 1; i < f.trail.length; i++) {
          ctx.lineTo(f.trail[i].x, f.trail[i].y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(f.x, f.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw impact particles
    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life * 1.5);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // Draw player with active filament color indicator
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.size, player.size);
    ctx.fillStyle = filamentColors[activeColorIndex].hex;
    ctx.fillRect(player.x + 10, player.y + 10, player.size - 20, player.size - 20);

    // Draw floating match/mismatch feedback
    floatingTexts.forEach((ft) => {
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.fillText(ft.text, ft.x - 30, ft.y);
      ctx.globalAlpha = 1;
    });

    // Draw HUD: Score, Streak & Color Swatches (Top-Left)
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.fillRect(12, 10, 325, 46);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(`Score: ${score}  |  Streak: ${streak}x`, 22, 29);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText("Filament:", 22, 46);

    filamentColors.forEach((c, idx) => {
      const sx = 78 + idx * 26;
      const sy = 34;
      ctx.fillStyle = c.hex;
      ctx.fillRect(sx, sy, 18, 16);
      if (idx === activeColorIndex) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(sx - 2, sy - 2, 22, 20);
      }
    });

    // Draw HUD: Timer & Process Indicators (Top-Center)
    const displayTime = currentLevel === 2 ? Math.max(0, LEVEL_2_TIME_LIMIT - elapsedTime) : elapsedTime;
    const mins = String(Math.floor(displayTime / 60)).padStart(2, "0");
    const secs = String(Math.floor(displayTime % 60)).padStart(2, "0");
    const intactCores = fragileCores.filter((c) => !c.melted).length;
    const goal = getWeftGoal();
    const weavePct = Math.min(1, wovenWefts.length / goal);

    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.fillRect(345, 10, 198, 46);
    ctx.fillStyle = currentLevel === 2 && displayTime <= 15 ? "#f87171" : "#fef3c7";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(`${currentLevel === 2 ? "Left" : "Time"} ${mins}:${secs}`, 355, 28);
    ctx.fillStyle = intactCores === 3 ? "#34d399" : intactCores > 0 ? "#fbbf24" : "#f87171";
    ctx.fillText(`Cores ${intactCores}/3`, 455, 28);

    // Process Indicator: Weave Progress Bar
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(`L${currentLevel} Weave ${wovenWefts.length}/${goal}`, 355, 47);
    ctx.fillStyle = "#334155";
    ctx.fillRect(425, 39, 108, 8);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(425, 39, weavePct * 108, 8);

    // Draw Real-Time Kiln Temperature HUD (top-right)
    const tempRatio = (kilnTemp - KILN_MIN_TEMP) / (KILN_MAX_TEMP - KILN_MIN_TEMP);
    let tempStatus = "OPTIMAL";
    let tempColor = "#34d399";
    if (kilnTemp < KILN_OPT_LOW) {
      tempStatus = "UNDERHEAT";
      tempColor = "#38bdf8";
    } else if (kilnTemp > KILN_OPT_HIGH) {
      tempStatus = "OVERHEAT";
      tempColor = "#f87171";
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fillRect(canvas.width - 250, 10, 238, 46);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(`Kiln: ${Math.round(kilnTemp)}°C`, canvas.width - 240, 28);
    ctx.fillStyle = tempColor;
    ctx.fillText(tempStatus, canvas.width - 95, 28);

    // Temperature bar & optimal range marker
    const barX = canvas.width - 240;
    const barY = 36;
    const barW = 216;
    const barH = 10;
    ctx.fillStyle = "#334155";
    ctx.fillRect(barX, barY, barW, barH);

    const optStart = ((KILN_OPT_LOW - KILN_MIN_TEMP) / (KILN_MAX_TEMP - KILN_MIN_TEMP)) * barW;
    const optEnd = ((KILN_OPT_HIGH - KILN_MIN_TEMP) / (KILN_MAX_TEMP - KILN_MIN_TEMP)) * barW;
    ctx.fillStyle = "rgba(52, 211, 153, 0.35)";
    ctx.fillRect(barX + optStart, barY, optEnd - optStart, barH);

    ctx.fillStyle = tempColor;
    ctx.fillRect(barX, barY, Math.max(4, tempRatio * barW), barH);

    // Draw Level Objectives checklist (bottom-left)
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(12, canvas.height - 96, 250, 58);
    ctx.fillStyle = "#fde68a";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.fillText(`LEVEL ${currentLevel} OBJECTIVES`, 20, canvas.height - 78);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillText(`• Weave & Match Colors: ${wovenWefts.length}/${goal}`, 20, canvas.height - 61);
    ctx.fillText(`• Protect Fragile Cores: ${intactCores}/3 Intact`, 20, canvas.height - 46);

    // Draw helper text
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillText(
      "Move: WASD/Click  |  Launch: Space/Right-Click  |  Color: 1-5  |  R: Restart  |  M: Mute  |  Esc: Menu",
      16,
      canvas.height - 16
    );
  }
}

/**
 * Main game loop.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  if (gameState === "playing") {
    update(dt);
  }
  render(timestamp / 1000);

  requestAnimationFrame(gameLoop);
}

// Start the game
requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  requestAnimationFrame(gameLoop);
});
