export interface Vector2 {
  x: number;
  y: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isFlying: boolean;
  isScored: boolean;
}

export interface Hoop {
  x: number;
  y: number;
  width: number;
  height: number;
  rimRadius: number;
}

export interface Backboard {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GameState {
  score: number;
  combo: number;
  maxCombo: number;
  timeLeft: number;
  isPlaying: boolean;
  isDragging: boolean;
  dragStart: Vector2 | null;
  dragEnd: Vector2 | null;
  power: number;
  angle: number;
  mode: 'timed' | 'challenge';
  gameOver: boolean;
}

export interface User {
  id: number;
  username: string;
}

export interface LeaderboardItem {
  rank: number;
  username: string;
  score: number;
  max_combo: number;
  date: string;
}

export interface GameConfig {
  hoopDistance: number;
  hoopHeight: number;
  gravity: number;
  ballRadius: number;
  hoopWidth: number;
  backboardWidth: number;
  backboardHeight: number;
}
