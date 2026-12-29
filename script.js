const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Menu & UI elements
const mainMenu = document.getElementById("mainMenu");
const instructionPanel = document.getElementById("instructionPanel");
const exitPanel = document.getElementById("exitPanel");
const playBtn = document.getElementById("playBtn");
const instructionBtn = document.getElementById("instructionBtn");
const exitBtn = document.getElementById("exitBtn");
const backBtn = document.getElementById("backBtn");
const reopenBtn = document.getElementById("reopenBtn");

// Game state: "menu" | "instructions" | "playing" | "exited"
let gameState = "menu";

function setGameState(nextState) {
  gameState = nextState;
  mainMenu.classList.toggle("hidden", nextState !== "menu");
  instructionPanel.classList.toggle("hidden", nextState !== "instructions");
  exitPanel.classList.toggle("hidden", nextState !== "exited");
}

playBtn.addEventListener("click", () => setGameState("playing"));
instructionBtn.addEventListener("click", () => setGameState("instructions"));
backBtn.addEventListener("click", () => setGameState("menu"));
exitBtn.addEventListener("click", () => setGameState("exited"));
reopenBtn.addEventListener("click", () => setGameState("menu"));

// Input state
const keys = new Set();

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && (gameState === "playing" || gameState === "instructions")) {
    setGameState("menu");
    keys.clear();
    return;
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
  size: 40,
  speed: 260, // pixels per second
  color: "#38bdf8",
};

let lastTime = 0;

/**
 * Update game state.
 * @param {number} dt - Delta time in seconds.
 */
function update(dt) {
  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

  // Normalize diagonal movement
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;

  // Keep player inside canvas bounds
  player.x = Math.max(0, Math.min(canvas.width - player.size, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.size, player.y));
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

  // Animated shuttle
  const shuttleX = loomX + 40 + ((Math.sin(time * 2.2) + 1) / 2) * 115;
  ctx.fillStyle = "#eab308";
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

  // Draw player when playing
  if (gameState === "playing") {
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.size, player.size);

    // Draw helper text
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Use WASD or Arrow Keys to move  |  Esc: Menu", 16, canvas.height - 16);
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
