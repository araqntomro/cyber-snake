/**
 * CYBER SNAKE — Game Logic (script.js)
 * 
 * This file handles all the game mechanics, canvas rendering, 
 * UI state transitions, and Local Storage integration.
 */

/* ════════════════════════════════════════════════════
   1. DOM ELEMENTS
   ════════════════════════════════════════════════════ */
// Screens
const screens = {
  start: document.getElementById('screen-start'),
  game: document.getElementById('screen-game'),
  gameOver: document.getElementById('screen-gameover'),
  leaderboard: document.getElementById('screen-leaderboard')
};

// Canvas & HUD
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('hud-score');
const levelEl = document.getElementById('hud-level');
const pauseOverlay = document.getElementById('pause-overlay');

// Game Over elements
const finalScoreEl = document.getElementById('final-score');
const finalLevelEl = document.getElementById('final-level');
const playerNameInput = document.getElementById('player-name');

// Leaderboard elements
const lbBody = document.getElementById('lb-body');

// Buttons
const btnStart = document.getElementById('btn-start');
const btnLbOpen = document.getElementById('btn-leaderboard-open');
const btnSaveScore = document.getElementById('btn-save-score');
const btnRestart = document.getElementById('btn-restart');
const btnMenu = document.getElementById('btn-menu');
const btnLbPlay = document.getElementById('btn-leaderboard-play');
const btnLbBack = document.getElementById('btn-leaderboard-back');
const btnClearLb = document.getElementById('btn-clear-lb');

// Dynamic Flash message container
let flashContainer;

/* ════════════════════════════════════════════════════
   2. GAME CONFIGURATION & STATE VARIABLES
   ════════════════════════════════════════════════════ */
// Grid configuration
const gridSize = 20;   // Size of each square in pixels
let tileCountX = 0;    // Number of tiles horizontally
let tileCountY = 0;    // Number of tiles vertically

// Snake state
let snake = [];        // Array of coordinate objects {x, y} representing the snake body
let velocity = { x: 0, y: 0 }; // Current movement direction
let nextVelocity = { x: 0, y: 0 }; // Queued direction to prevent reversing into oneself

// Food state
let food = { x: 0, y: 0 };

// Game metrics
let score = 0;
let level = 1;

// Timing & Loop control
let baseSpeed = 150;   // Starting delay in ms (higher is slower)
let currentSpeed = baseSpeed;
let lastRenderTime = 0;
let isPaused = false;
let isGameOver = false;
let animationFrameId;

// Local Storage Key
const STORAGE_KEY = "cyberSnakeLeaders";

/* ════════════════════════════════════════════════════
   3. INITIALIZATION & RESIZING
   ════════════════════════════════════════════════════ */
/**
 * Sets up the canvas dimensions and creates the flash container.
 */
function init() {
  // Create flash message element
  flashContainer = document.createElement('div');
  flashContainer.id = 'flash';
  flashContainer.setAttribute('role', 'alert');
  document.body.appendChild(flashContainer);

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  
  // Attach Event Listeners
  setupEventListeners();
  loadLeaderboard();
}

/**
 * Resizes the canvas based on the window size, snapping to the grid size.
 */
function resizeCanvas() {
  // Calculate size to fit screen nicely but maintain grid squares
  const maxWidth = Math.min(window.innerWidth * 0.9, 800);
  const maxHeight = Math.min(window.innerHeight * 0.6, 600);
  
  tileCountX = Math.floor(maxWidth / gridSize);
  tileCountY = Math.floor(maxHeight / gridSize);
  
  canvas.width = tileCountX * gridSize;
  canvas.height = tileCountY * gridSize;
  
  // Re-draw if paused or game over to prevent blank canvas
  if (isPaused || isGameOver) {
    draw();
  }
}

/* ════════════════════════════════════════════════════
   4. INPUT HANDLING
   ════════════════════════════════════════════════════ */
/**
 * Attaches all UI button and keyboard event listeners.
 */
function setupEventListeners() {
  // Navigation Buttons
  btnStart.addEventListener('click', startGame);
  btnRestart.addEventListener('click', startGame);
  btnLbPlay.addEventListener('click', startGame);
  
  btnLbOpen.addEventListener('click', () => switchScreen('leaderboard'));
  btnMenu.addEventListener('click', () => switchScreen('start'));
  btnLbBack.addEventListener('click', () => switchScreen('start'));
  
  // Data Buttons
  btnSaveScore.addEventListener('click', saveScore);
  btnClearLb.addEventListener('click', clearLeaderboard);

  // Keyboard Controls
  window.addEventListener('keydown', handleInput);
}

/**
 * Handles keyboard input for movement and pausing.
 * @param {KeyboardEvent} e 
 */
function handleInput(e) {
  // Ignore input if we are typing a name
  if (document.activeElement === playerNameInput) return;

  // Toggle Pause with 'P'
  if (e.key.toLowerCase() === 'p') {
    if (screens.game.classList.contains('active') && !isGameOver) {
      togglePause();
    }
    return;
  }

  // Movement Controls (Arrows & WASD)
  // We check the *current* velocity so the snake can't immediately reverse into itself
  switch (e.key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      if (velocity.y !== 1) nextVelocity = { x: 0, y: -1 };
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
      if (velocity.y !== -1) nextVelocity = { x: 0, y: 1 };
      break;
    case 'ArrowLeft':
    case 'a':
    case 'A':
      if (velocity.x !== 1) nextVelocity = { x: -1, y: 0 };
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
      if (velocity.x !== -1) nextVelocity = { x: 1, y: 0 };
      break;
  }
}

/* ════════════════════════════════════════════════════
   5. GAME LOOP
   ════════════════════════════════════════════════════ */
/**
 * Starts or restarts the game by resetting state variables.
 */
function startGame() {
  // Reset game state
  snake = [
    { x: Math.floor(tileCountX / 2), y: Math.floor(tileCountY / 2) }
  ];
  velocity = { x: 0, y: 0 };
  nextVelocity = { x: 0, y: 0 };
  score = 0;
  level = 1;
  currentSpeed = baseSpeed;
  isPaused = false;
  isGameOver = false;

  // Update UI
  updateHUD();
  pauseOverlay.classList.add('hidden');
  switchScreen('game');
  
  // Spawn initial food
  spawnFood();

  // Cancel any existing loop and start a new one
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  lastRenderTime = performance.now();
  animationFrameId = requestAnimationFrame(gameLoop);
}

/**
 * The main game loop powered by requestAnimationFrame.
 * @param {number} currentTime - Timestamp provided by rAF
 */
function gameLoop(currentTime) {
  if (isGameOver) return; // Stop loop if game over

  animationFrameId = requestAnimationFrame(gameLoop);

  if (isPaused) return; // Skip update/draw if paused

  // Calculate elapsed time since last frame
  const secondsSinceLastRender = currentTime - lastRenderTime;

  // Only update if enough time has passed (controls speed)
  if (secondsSinceLastRender < currentSpeed) return;

  lastRenderTime = currentTime;

  update();
  draw();
}

/**
 * Toggles the pause state and UI.
 */
function togglePause() {
  isPaused = !isPaused;
  if (isPaused) {
    pauseOverlay.classList.remove('hidden');
  } else {
    pauseOverlay.classList.add('hidden');
    lastRenderTime = performance.now(); // Reset timer to prevent sudden jump
  }
}

/* ════════════════════════════════════════════════════
   6. UPDATE LOGIC
   ════════════════════════════════════════════════════ */
/**
 * Updates the game state: moves the snake, checks collisions, and handles eating food.
 */
function update() {
  // Update velocity to the queued velocity
  velocity = { ...nextVelocity };

  // If no velocity, the game hasn't "started" yet (waiting for first input)
  if (velocity.x === 0 && velocity.y === 0) return;

  // Calculate new head position
  const head = { 
    x: snake[0].x + velocity.x, 
    y: snake[0].y + velocity.y 
  };

  // 1. Check Wall Collision (Game Over)
  if (head.x < 0 || head.x >= tileCountX || head.y < 0 || head.y >= tileCountY) {
    return triggerGameOver();
  }

  // 2. Check Self Collision (Game Over)
  // Loop through all snake body parts to see if the head hit them
  for (let i = 0; i < snake.length; i++) {
    if (snake[i].x === head.x && snake[i].y === head.y) {
      return triggerGameOver();
    }
  }

  // Move snake: add new head
  snake.unshift(head);

  // 3. Check Food Collision
  if (head.x === food.x && head.y === food.y) {
    handleFoodEaten();
  } else {
    // If no food eaten, remove the tail piece so the snake "moves"
    snake.pop();
  }
}

/**
 * Handles logic when the snake eats food: score, level up, speed up, and respawning food.
 */
function handleFoodEaten() {
  score += 1;
  
  // Increase level every 10 points
  if (score % 10 === 0) {
    level++;
    // Decrease delay (increase speed) down to a minimum cap
    currentSpeed = Math.max(50, baseSpeed - (level * 8));
    showFlash(`LEVEL UP: ${level}`);
  }

  updateHUD();
  
  // Add CSS animation bump to the score for feedback
  scoreEl.classList.remove('bump');
  void scoreEl.offsetWidth; // Trigger reflow
  scoreEl.classList.add('bump');

  spawnFood();
}

/**
 * Randomly places food on the grid, ensuring it doesn't spawn on the snake.
 */
function spawnFood() {
  let isOccupied;
  do {
    isOccupied = false;
    food = {
      x: Math.floor(Math.random() * tileCountX),
      y: Math.floor(Math.random() * tileCountY)
    };
    
    // Check if new food position is on top of the snake
    for (let part of snake) {
      if (part.x === food.x && part.y === food.y) {
        isOccupied = true;
        break;
      }
    }
  } while (isOccupied);
}

/* ════════════════════════════════════════════════════
   7. DRAWING LOGIC (CANVAS)
   ════════════════════════════════════════════════════ */
/**
 * Renders the entire game state onto the canvas.
 */
function draw() {
  // Clear the canvas
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--clr-bg').trim() || '#030712';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw Grid Lines (Subtle)
  ctx.strokeStyle = 'rgba(0, 230, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for(let x=0; x<canvas.width; x+=gridSize) { ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); }
  for(let y=0; y<canvas.height; y+=gridSize) { ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); }
  ctx.stroke();

  // Draw Food (Magenta glowing square)
  ctx.shadowBlur = 15;
  ctx.shadowColor = '#ff00cc';
  ctx.fillStyle = '#ff00cc';
  ctx.fillRect(food.x * gridSize + 2, food.y * gridSize + 2, gridSize - 4, gridSize - 4);

  // Draw Snake (Cyan glowing blocks)
  ctx.shadowBlur = 10;
  ctx.shadowColor = '#00e6ff';
  
  snake.forEach((part, index) => {
    // Head is slightly brighter
    if (index === 0) {
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = '#00e6ff';
    }
    
    ctx.fillRect(part.x * gridSize + 1, part.y * gridSize + 1, gridSize - 2, gridSize - 2);
  });

  // Reset shadow so it doesn't affect subsequent draws
  ctx.shadowBlur = 0;
}

/* ════════════════════════════════════════════════════
   8. GAME OVER & LOCAL STORAGE LEADERBOARD
   ════════════════════════════════════════════════════ */
/**
 * Ends the game and shows the Game Over screen.
 */
function triggerGameOver() {
  isGameOver = true;
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  
  // Apply visual glitch/shake to canvas
  canvas.style.transform = 'translate(4px, 4px)';
  setTimeout(() => canvas.style.transform = 'translate(-4px, -4px)', 50);
  setTimeout(() => canvas.style.transform = 'translate(0, 0)', 100);

  // Update Game Over UI
  finalScoreEl.textContent = score;
  finalLevelEl.textContent = level;
  playerNameInput.value = ''; // Clear previous input

  setTimeout(() => switchScreen('gameOver'), 500); // slight delay
}

/**
 * Retrieves the leaderboard array from Local Storage.
 * @returns {Array} List of score objects
 */
function getLeaderboard() {
  const data = localStorage.getItem(STORAGE_KEY);
  return data ? JSON.parse(data) : [];
}

/**
 * Saves the current score to Local Storage if a name is provided.
 */
function saveScore() {
  const name = playerNameInput.value.trim().toUpperCase() || 'ANONYMOUS';
  
  const entry = {
    name: name,
    score: score,
    level: level,
    date: new Date().toISOString()
  };

  let lb = getLeaderboard();
  lb.push(entry);
  
  // Sort descending by score
  lb.sort((a, b) => b.score - a.score);
  
  // Keep only top 5
  lb = lb.slice(0, 5);
  
  // Save back to Local Storage
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lb));
  
  showFlash('SCORE SAVED TO DATABANK');
  loadLeaderboard();
  switchScreen('leaderboard');
}

/**
 * Loads the leaderboard from Local Storage and injects it into the table.
 */
function loadLeaderboard() {
  const lb = getLeaderboard();
  lbBody.innerHTML = '';

  if (lb.length === 0) {
    lbBody.innerHTML = `<tr><td colspan="4" class="lb-empty">NO DATA FOUND. BE THE FIRST.</td></tr>`;
    return;
  }

  lb.forEach((entry, index) => {
    const rank = index + 1;
    // Add specific class for Top 3 ranks to color them
    const rankClass = rank <= 3 ? `rank-${rank}` : '';
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="${rankClass}">#${rank}</td>
      <td>${entry.name}</td>
      <td>${entry.score}</td>
      <td>${entry.level}</td>
    `;
    lbBody.appendChild(tr);
  });
}

/**
 * Clears the leaderboard data from Local Storage.
 */
function clearLeaderboard() {
  localStorage.removeItem(STORAGE_KEY);
  loadLeaderboard();
  showFlash('DATABANK PURGED');
}

/* ════════════════════════════════════════════════════
   9. UI NAVIGATION & HELPERS
   ════════════════════════════════════════════════════ */
/**
 * Switches the active UI screen.
 * @param {string} screenName - 'start', 'game', 'gameOver', 'leaderboard'
 */
function switchScreen(screenName) {
  // Hide all screens
  Object.values(screens).forEach(s => s.classList.remove('active'));
  
  // Show target screen
  screens[screenName].classList.add('active');
}

/**
 * Updates the in-game HUD score and level displays.
 */
function updateHUD() {
  scoreEl.textContent = score;
  levelEl.textContent = level;
}

/**
 * Displays a temporary flashing message at the bottom of the screen.
 * @param {string} msg - The text to display
 */
function showFlash(msg) {
  flashContainer.textContent = msg;
  flashContainer.classList.add('show');
  
  setTimeout(() => {
    flashContainer.classList.remove('show');
  }, 2000);
}

// Kick off initialization when DOM is ready
document.addEventListener('DOMContentLoaded', init);
