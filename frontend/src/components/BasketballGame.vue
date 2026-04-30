<template>
  <div class="game-container">
    <canvas
      ref="canvasRef"
      class="game-canvas"
      @mousedown="handleMouseDown"
      @mousemove="handleMouseMove"
      @mouseup="handleMouseUp"
      @mouseleave="handleMouseUp"
      @touchstart="handleTouchStart"
      @touchmove="handleTouchMove"
      @touchend="handleTouchEnd"
    ></canvas>

    <div class="game-ui">
      <div v-if="showModeSelector" class="mode-selector">
        <h1>🏀 投篮小游戏</h1>
        <p class="subtitle">按住鼠标向后拖拽，释放投篮</p>
        
        <div class="mode-buttons">
          <div class="mode-button" @click="startGame('timed')">
            <div class="mode-title">⏱️ 计时模式</div>
            <div class="mode-desc">60秒内尽可能多进球<br>每进一球 +2秒</div>
          </div>
          <div class="mode-button" @click="startGame('challenge')">
            <div class="mode-title">🎯 挑战模式</div>
            <div class="mode-desc">无限时，连续进球加分<br>失误结束游戏</div>
          </div>
        </div>

        <div class="game-controls">
          <button class="btn btn-secondary" @click="showLoginModal = true">
            {{ isAuthenticated ? `欢迎, ${currentUser?.username}` : '登录/注册' }}
          </button>
          <button class="btn btn-secondary" @click="showLeaderboard = true">
            排行榜
          </button>
        </div>
      </div>

      <template v-if="gameState.isPlaying && !gameState.gameOver">
        <div class="score-display">
          <div class="score">{{ gameState.score }}</div>
          <div class="label">得分</div>
        </div>

        <div class="combo-display">
          <div class="combo">{{ gameState.combo }}x</div>
          <div class="label">连击</div>
        </div>

        <div v-if="gameState.mode === 'timed'" class="timer-display" :class="{ warning: gameState.timeLeft <= 10 }">
          <div class="timer">{{ Math.ceil(gameState.timeLeft) }}</div>
        </div>

        <div v-if="gameState.isDragging" class="power-indicator">
          <div class="power-bar" :style="{ width: gameState.power + '%' }"></div>
        </div>

        <div class="control-panel">
          <button class="btn btn-secondary" @click="pauseGame">暂停</button>
        </div>

        <div class="settings-panel">
          <div class="setting-item">
            <label>篮架距离: {{ config.hoopDistance }}</label>
            <input 
              type="range" 
              v-model.number="config.hoopDistance" 
              min="100" 
              max="400" 
              step="10"
              @input="updateGameConfig"
            >
          </div>
          <div class="setting-item">
            <label>篮架高度: {{ config.hoopHeight }}</label>
            <input 
              type="range" 
              v-model.number="config.hoopHeight" 
              min="100" 
              max="350" 
              step="10"
              @input="updateGameConfig"
            >
          </div>
        </div>
      </template>
    </div>

    <div v-if="gameState.gameOver && !showModeSelector" class="modal">
      <div class="modal-content game-over-modal">
        <h2>游戏结束!</h2>
        <div class="final-score">{{ gameState.score }}</div>
        <div class="stats">
          <div class="stat-item">
            <div class="stat-value">{{ gameState.maxCombo }}x</div>
            <div class="stat-label">最高连击</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">{{ localHighScore }}</div>
            <div class="stat-label">本地最高分</div>
          </div>
        </div>
        <div class="buttons">
          <button class="btn btn-primary" @click="restartGame">再来一局</button>
          <button class="btn btn-secondary" @click="backToMenu">返回菜单</button>
        </div>
      </div>
    </div>

    <div v-if="showLoginModal" class="modal">
      <div class="modal-content">
        <h2 v-if="loginMode === 'login'">登录</h2>
        <h2 v-else>注册</h2>
        
        <div class="form-group">
          <label>用户名</label>
          <input 
            type="text" 
            v-model="authForm.username" 
            placeholder="请输入用户名"
          >
        </div>
        <div class="form-group">
          <label>密码</label>
          <input 
            type="password" 
            v-model="authForm.password" 
            placeholder="请输入密码"
          >
        </div>
        
        <p v-if="authError" class="error-message">{{ authError }}</p>
        
        <div class="buttons" style="margin-top: 24px;">
          <button class="btn btn-primary" @click="handleAuth">
            {{ loginMode === 'login' ? '登录' : '注册' }}
          </button>
          <button class="btn btn-secondary" @click="toggleLoginMode">
            {{ loginMode === 'login' ? '去注册' : '去登录' }}
          </button>
          <button class="btn btn-secondary" @click="showLoginModal = false">取消</button>
        </div>
      </div>
    </div>

    <div v-if="showLeaderboard" class="modal">
      <div class="leaderboard">
        <h3>🏆 排行榜 - {{ leaderboardMode === 'timed' ? '计时模式' : '挑战模式' }}</h3>
        
        <div class="mode-tabs">
          <button 
            class="tab-btn" 
            :class="{ active: leaderboardMode === 'timed' }"
            @click="leaderboardMode = 'timed'; fetchLeaderboardData()"
          >计时模式</button>
          <button 
            class="tab-btn" 
            :class="{ active: leaderboardMode === 'challenge' }"
            @click="leaderboardMode = 'challenge'; fetchLeaderboardData()"
          >挑战模式</button>
        </div>
        
        <div class="leaderboard-list">
          <div v-if="loadingLeaderboard" class="loading">加载中...</div>
          <div v-else-if="leaderboard.length === 0" class="empty">暂无数据</div>
          <div v-else v-for="item in leaderboard" :key="item.rank" class="leaderboard-item">
            <div class="rank" :class="`rank-${item.rank}`">
              {{ item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : item.rank }}
            </div>
            <div class="username">{{ item.username }}</div>
            <div class="score">{{ item.score }}</div>
          </div>
        </div>
        
        <div class="buttons" style="margin-top: 20px;">
          <button class="btn btn-secondary" @click="showLeaderboard = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted, computed, watch } from 'vue';
import { GameEngine } from '../engine/GameEngine';
import { useAuth, useLeaderboard, useGameScore } from '../composables/useApi';
import type { GameState, GameConfig, Vector2 } from '../types';

const canvasRef = ref<HTMLCanvasElement | null>(null);
let gameEngine: GameEngine | null = null;
let animationFrameId: number | null = null;
let timerInterval: number | null = null;

const { 
  getCurrentUser, 
  getIsAuthenticated, 
  checkAuth, 
  login, 
  register, 
  logout 
} = useAuth();

const { leaderboard, loading: loadingLeaderboard, fetchLeaderboard } = useLeaderboard();
const { submitScore, fetchUserBestScore } = useGameScore();

const currentUser = computed(() => getCurrentUser.value);
const isAuthenticated = computed(() => getIsAuthenticated.value);

const showModeSelector = ref(true);
const showLoginModal = ref(false);
const showLeaderboard = ref(false);
const loginMode = ref<'login' | 'register'>('login');
const leaderboardMode = ref<'timed' | 'challenge'>('timed');
const localHighScore = ref(0);

const authForm = reactive({
  username: '',
  password: ''
});
const authError = ref('');

const config = reactive<GameConfig>({
  hoopDistance: 250,
  hoopHeight: 200,
  gravity: 0.5,
  ballRadius: 15,
  hoopWidth: 80,
  backboardWidth: 100,
  backboardHeight: 150
});

const gameState = reactive<GameState>({
  score: 0,
  combo: 0,
  maxCombo: 0,
  timeLeft: 60,
  isPlaying: false,
  isDragging: false,
  dragStart: null,
  dragEnd: null,
  power: 0,
  angle: 0,
  mode: 'timed',
  gameOver: false
});

const shotFired = ref(false);

onMounted(async () => {
  initCanvas();
  await checkAuth();
  loadLocalHighScore();
  startRenderLoop();
});

onUnmounted(() => {
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
  }
  if (timerInterval) {
    clearInterval(timerInterval);
  }
});

function initCanvas(): void {
  const canvas = canvasRef.value;
  if (!canvas) return;
  
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  
  gameEngine = new GameEngine(canvas, { ...config });
  
  window.addEventListener('resize', handleResize);
}

function handleResize(): void {
  const canvas = canvasRef.value;
  if (!canvas || !gameEngine) return;
  
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  
  gameEngine.updateConfig({ ...config });
}

function updateGameConfig(): void {
  if (gameEngine) {
    gameEngine.updateConfig({ ...config });
  }
}

function startRenderLoop(): void {
  function render(): void {
    if (gameEngine) {
      gameEngine.draw();
      
      if (gameState.isDragging && gameState.dragStart && gameState.dragEnd) {
        gameEngine.drawAimLine(gameState.dragStart, gameState.dragEnd);
      }
    }
    
    animationFrameId = requestAnimationFrame(render);
  }
  
  render();
}

function startGame(mode: 'timed' | 'challenge'): void {
  gameState.mode = mode;
  gameState.score = 0;
  gameState.combo = 0;
  gameState.maxCombo = 0;
  gameState.timeLeft = 60;
  gameState.isPlaying = true;
  gameState.gameOver = false;
  gameState.isDragging = false;
  shotFired.value = false;
  
  showModeSelector.value = false;
  
  if (gameEngine) {
    gameEngine.resetBall();
  }
  
  if (mode === 'timed') {
    startTimer();
  }
}

function startTimer(): void {
  if (timerInterval) {
    clearInterval(timerInterval);
  }
  
  timerInterval = window.setInterval(() => {
    if (gameState.isPlaying && !gameState.gameOver) {
      gameState.timeLeft -= 0.1;
      
      if (gameState.timeLeft <= 0) {
        gameState.timeLeft = 0;
        endGame();
      }
    }
  }, 100);
}

function pauseGame(): void {
  gameState.isPlaying = false;
  if (timerInterval) {
    clearInterval(timerInterval);
  }
  showModeSelector.value = true;
}

function restartGame(): void {
  startGame(gameState.mode);
}

function backToMenu(): void {
  gameState.gameOver = false;
  showModeSelector.value = true;
}

async function endGame(): Promise<void> {
  gameState.isPlaying = false;
  gameState.gameOver = true;
  
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  
  if (gameState.score > localHighScore.value) {
    localHighScore.value = gameState.score;
    saveLocalHighScore();
  }
  
  if (isAuthenticated.value) {
    await submitScore(gameState.score, gameState.mode, gameState.maxCombo);
  }
}

function getCanvasPosition(e: MouseEvent | Touch): Vector2 {
  const canvas = canvasRef.value;
  if (!canvas) return { x: 0, y: 0 };
  
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top
  };
}

function handleMouseDown(e: MouseEvent): void {
  if (!gameState.isPlaying || gameState.gameOver || shotFired.value) return;
  
  const ball = gameEngine?.getBall();
  if (ball && ball.isFlying) return;
  
  const pos = getCanvasPosition(e);
  gameState.isDragging = true;
  gameState.dragStart = pos;
  gameState.dragEnd = pos;
}

function handleMouseMove(e: MouseEvent): void {
  if (!gameState.isDragging) return;
  
  gameState.dragEnd = getCanvasPosition(e);
  updatePowerAndAngle();
}

function handleMouseUp(): void {
  if (!gameState.isDragging || !gameState.isPlaying) {
    gameState.isDragging = false;
    return;
  }
  
  shoot();
  gameState.isDragging = false;
}

function handleTouchStart(e: TouchEvent): void {
  e.preventDefault();
  const touch = e.touches[0];
  handleMouseDown({ clientX: touch.clientX, clientY: touch.clientY } as MouseEvent);
}

function handleTouchMove(e: TouchEvent): void {
  e.preventDefault();
  const touch = e.touches[0];
  handleMouseMove({ clientX: touch.clientX, clientY: touch.clientY } as MouseEvent);
}

function handleTouchEnd(e: TouchEvent): void {
  e.preventDefault();
  handleMouseUp();
}

function updatePowerAndAngle(): void {
  if (!gameState.dragStart || !gameState.dragEnd) return;
  
  const dx = gameState.dragStart.x - gameState.dragEnd.x;
  const dy = gameState.dragStart.y - gameState.dragEnd.y;
  
  const distance = Math.min(Math.sqrt(dx * dx + dy * dy), 300);
  gameState.power = (distance / 300) * 100;
  gameState.angle = Math.atan2(-dy, dx) * (180 / Math.PI);
}

function shoot(): void {
  if (!gameEngine || !gameState.dragStart || !gameState.dragEnd) return;
  
  const playerPos = gameEngine.getPlayerPosition();
  const ball = gameEngine.getBall();
  
  if (ball.isFlying) return;
  
  const dx = gameState.dragStart.x - gameState.dragEnd.x;
  const dy = gameState.dragStart.y - gameState.dragEnd.y;
  
  const power = Math.min(Math.sqrt(dx * dx + dy * dy), 300);
  const maxPower = 300;
  const speed = (power / maxPower) * 25;
  
  if (speed < 3) return;
  
  const angle = Math.atan2(-dy, dx);
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  
  gameEngine.setBallVelocity(vx, vy);
  shotFired.value = true;
  
  waitForShotResult();
}

function waitForShotResult(): void {
  if (!gameEngine) return;
  
  let ballLanded = false;
  let scored = false;
  
  function checkShot(): void {
    if (!gameEngine) return;
    
    const ball = gameEngine.getBall();
    const result = gameEngine.update();
    
    if (result.score && !scored) {
      scored = true;
      handleScore();
    }
    
    if (!ball.isFlying && !ballLanded) {
      ballLanded = true;
      
      if (!scored) {
        handleMiss();
      }
      
      setTimeout(() => {
        if (gameEngine && gameState.isPlaying && !gameState.gameOver) {
          gameEngine.resetBall();
          shotFired.value = false;
        }
      }, 500);
      
      return;
    }
    
    if (ball.isFlying || !ballLanded) {
      requestAnimationFrame(checkShot);
    }
  }
  
  checkShot();
}

function handleScore(): void {
  const points = gameState.mode === 'challenge' 
    ? (gameState.combo + 1) * 2 
    : 2;
  
  gameState.score += points;
  gameState.combo++;
  
  if (gameState.combo > gameState.maxCombo) {
    gameState.maxCombo = gameState.combo;
  }
  
  if (gameState.mode === 'timed') {
    gameState.timeLeft += 2;
  }
}

function handleMiss(): void {
  if (gameState.mode === 'challenge') {
    endGame();
  } else {
    gameState.combo = 0;
  }
}

async function handleAuth(): Promise<void> {
  authError.value = '';
  
  if (!authForm.username || !authForm.password) {
    authError.value = '请输入用户名和密码';
    return;
  }
  
  let result;
  
  if (loginMode.value === 'login') {
    result = await login(authForm.username, authForm.password);
  } else {
    result = await register(authForm.username, authForm.password);
    if (result.success) {
      result = await login(authForm.username, authForm.password);
    }
  }
  
  if (result.success) {
    showLoginModal.value = false;
    authForm.username = '';
    authForm.password = '';
  } else {
    authError.value = result.message;
  }
}

function toggleLoginMode(): void {
  loginMode.value = loginMode.value === 'login' ? 'register' : 'login';
  authError.value = '';
}

async function fetchLeaderboardData(): Promise<void> {
  await fetchLeaderboard(leaderboardMode.value);
}

function loadLocalHighScore(): void {
  const saved = localStorage.getItem('basketball_highscore');
  if (saved) {
    localHighScore.value = parseInt(saved, 10) || 0;
  }
}

function saveLocalHighScore(): void {
  localStorage.setItem('basketball_highscore', localHighScore.value.toString());
}

watch(showLeaderboard, (newVal) => {
  if (newVal) {
    fetchLeaderboardData();
  }
});
