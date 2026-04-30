import { Vector2, Ball, Hoop, Backboard, GameConfig } from '../types';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private config: GameConfig;
  private width: number;
  private height: number;
  
  private ball: Ball;
  private hoop: Hoop;
  private backboard: Backboard;
  
  private playerPosition: Vector2;
  
  constructor(canvas: HTMLCanvasElement, config: GameConfig) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.config = config;
    this.width = canvas.width;
    this.height = canvas.height;
    
    this.playerPosition = {
      x: this.width * 0.15,
      y: this.height * 0.85
    };
    
    this.ball = this.createBall();
    this.hoop = this.createHoop();
    this.backboard = this.createBackboard();
  }
  
  private createBall(): Ball {
    return {
      x: this.playerPosition.x,
      y: this.playerPosition.y - this.config.ballRadius,
      vx: 0,
      vy: 0,
      radius: this.config.ballRadius,
      isFlying: false,
      isScored: false
    };
  }
  
  private createHoop(): Hoop {
    const hoopX = this.width - this.config.hoopDistance;
    const hoopY = this.height - this.config.hoopHeight;
    
    return {
      x: hoopX,
      y: hoopY,
      width: this.config.hoopWidth,
      height: 10,
      rimRadius: 6
    };
  }
  
  private createBackboard(): Backboard {
    return {
      x: this.hoop.x + this.hoop.width - 15,
      y: this.hoop.y - this.config.backboardHeight * 0.3,
      width: this.config.backboardWidth,
      height: this.config.backboardHeight
    };
  }
  
  updateConfig(config: Partial<GameConfig>): void {
    this.config = { ...this.config, ...config };
    this.hoop = this.createHoop();
    this.backboard = this.createBackboard();
  }
  
  getPlayerPosition(): Vector2 {
    return { ...this.playerPosition };
  }
  
  getBall(): Ball {
    return { ...this.ball };
  }
  
  setBallVelocity(vx: number, vy: number): void {
    this.ball.vx = vx;
    this.ball.vy = vy;
    this.ball.isFlying = true;
    this.ball.isScored = false;
  }
  
  resetBall(): void {
    this.ball = this.createBall();
  }
  
  update(): { collision: boolean; score: boolean } {
    if (!this.ball.isFlying) {
      return { collision: false, score: false };
    }
    
    let hasCollision = false;
    let scored = false;
    
    this.ball.vy += this.config.gravity;
    
    const prevY = this.ball.y;
    
    this.ball.x += this.ball.vx;
    this.ball.y += this.ball.vy;
    
    if (this.checkBackboardCollision()) {
      hasCollision = true;
    }
    
    if (this.checkRimCollision()) {
      hasCollision = true;
    }
    
    const scoredThisFrame = this.checkScore(prevY);
    if (scoredThisFrame && !this.ball.isScored) {
      this.ball.isScored = true;
      scored = true;
    }
    
    if (this.ball.y > this.height + 100 || this.ball.x < -100 || this.ball.x > this.width + 100) {
      this.ball.isFlying = false;
    }
    
    return { collision: hasCollision, score: scored };
  }
  
  private checkBackboardCollision(): boolean {
    const ball = this.ball;
    const backboard = this.backboard;
    
    const left = backboard.x - backboard.width / 2;
    const right = backboard.x + backboard.width / 2;
    const top = backboard.y;
    const bottom = backboard.y + backboard.height;
    
    if (ball.x + ball.radius > left && 
        ball.x - ball.radius < right &&
        ball.y + ball.radius > top && 
        ball.y - ball.radius < bottom) {
      
      const overlapLeft = (ball.x + ball.radius) - left;
      const overlapRight = right - (ball.x - ball.radius);
      const overlapTop = (ball.y + ball.radius) - top;
      const overlapBottom = bottom - (ball.y - ball.radius);
      
      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
      
      if (minOverlap === overlapLeft) {
        ball.x = left - ball.radius;
        ball.vx = -Math.abs(ball.vx) * 0.7;
      } else if (minOverlap === overlapRight) {
        ball.x = right + ball.radius;
        ball.vx = Math.abs(ball.vx) * 0.7;
      } else if (minOverlap === overlapTop) {
        ball.y = top - ball.radius;
        ball.vy = -Math.abs(ball.vy) * 0.7;
      } else {
        ball.y = bottom + ball.radius;
        ball.vy = Math.abs(ball.vy) * 0.7;
      }
      
      return true;
    }
    
    return false;
  }
  
  private checkRimCollision(): boolean {
    const ball = this.ball;
    const hoop = this.hoop;
    
    const leftRim = {
      x: hoop.x,
      y: hoop.y,
      radius: hoop.rimRadius
    };
    
    const rightRim = {
      x: hoop.x + hoop.width,
      y: hoop.y,
      radius: hoop.rimRadius
    };
    
    let collided = false;
    
    [leftRim, rightRim].forEach(rim => {
      const dx = ball.x - rim.x;
      const dy = ball.y - rim.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = ball.radius + rim.radius;
      
      if (dist < minDist) {
        collided = true;
        
        const nx = dx / dist;
        const ny = dy / dist;
        
        const overlap = minDist - dist;
        ball.x += nx * overlap;
        ball.y += ny * overlap;
        
        const dotProduct = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dotProduct * nx) * 0.7;
        ball.vy = (ball.vy - 2 * dotProduct * ny) * 0.7;
      }
    });
    
    return collided;
  }
  
  private checkScore(prevY: number): boolean {
    const ball = this.ball;
    const hoop = this.hoop;
    
    const hoopLeft = hoop.x + hoop.rimRadius;
    const hoopRight = hoop.x + hoop.width - hoop.rimRadius;
    const hoopCenterY = hoop.y;
    
    const wasAbove = prevY + ball.radius < hoopCenterY;
    const isBelow = ball.y - ball.radius > hoopCenterY;
    const isWithinX = ball.x > hoopLeft && ball.x < hoopRight;
    
    return wasAbove && isBelow && isWithinX;
  }
  
  draw(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
    
    this.drawCourt();
    this.drawBackboard();
    this.drawHoop();
    this.drawBall();
    this.drawPlayer();
  }
  
  private drawCourt(): void {
    const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(1, '#16213e');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.width, this.height);
    
    this.ctx.fillStyle = '#2d3748';
    this.ctx.fillRect(0, this.height * 0.8, this.width, this.height * 0.2);
    
    this.ctx.strokeStyle = '#4a5568';
    this.ctx.lineWidth = 2;
    this.ctx.setLineDash([10, 5]);
    this.ctx.beginPath();
    this.ctx.moveTo(this.width * 0.3, this.height * 0.8);
    this.ctx.lineTo(this.width * 0.3, this.height);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
  }
  
  private drawBackboard(): void {
    const backboard = this.backboard;
    
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    this.ctx.fillRect(
      backboard.x - backboard.width / 2,
      backboard.y,
      backboard.width,
      backboard.height
    );
    
    this.ctx.strokeStyle = '#e94560';
    this.ctx.lineWidth = 3;
    this.ctx.strokeRect(
      backboard.x - backboard.width / 2,
      backboard.y,
      backboard.width,
      backboard.height
    );
    
    this.ctx.strokeStyle = '#718096';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(
      backboard.x - 25,
      backboard.y + backboard.height * 0.4,
      50,
      backboard.height * 0.4
    );
  }
  
  private drawHoop(): void {
    const hoop = this.hoop;
    
    this.ctx.strokeStyle = '#ff6b35';
    this.ctx.lineWidth = 8;
    this.ctx.lineCap = 'round';
    this.ctx.beginPath();
    this.ctx.moveTo(hoop.x, hoop.y);
    this.ctx.lineTo(hoop.x + hoop.width, hoop.y);
    this.ctx.stroke();
    
    this.ctx.fillStyle = '#e94560';
    this.ctx.beginPath();
    this.ctx.arc(hoop.x, hoop.y, hoop.rimRadius, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.beginPath();
    this.ctx.arc(hoop.x + hoop.width, hoop.y, hoop.rimRadius, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.drawNet();
  }
  
  private drawNet(): void {
    const hoop = this.hoop;
    const netWidth = hoop.width;
    const netHeight = 60;
    
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    this.ctx.lineWidth = 1.5;
    
    const segments = 8;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const topX = hoop.x + t * netWidth;
      const bottomX = hoop.x + netWidth * 0.5 + (t - 0.5) * netWidth * 0.6;
      
      this.ctx.beginPath();
      this.ctx.moveTo(topX, hoop.y);
      this.ctx.lineTo(bottomX, hoop.y + netHeight);
      this.ctx.stroke();
    }
    
    const horizontalSegments = 4;
    for (let i = 1; i <= horizontalSegments; i++) {
      const y = hoop.y + (i / horizontalSegments) * netHeight;
      const widthFactor = 1 - (i / horizontalSegments) * 0.4;
      const startX = hoop.x + netWidth * (1 - widthFactor) / 2;
      const endX = startX + netWidth * widthFactor;
      
      this.ctx.beginPath();
      this.ctx.moveTo(startX, y);
      this.ctx.lineTo(endX, y);
      this.ctx.stroke();
    }
  }
  
  private drawBall(): void {
    const ball = this.ball;
    
    this.ctx.save();
    this.ctx.translate(ball.x, ball.y);
    if (ball.isFlying) {
      const rotation = (ball.vx + ball.vy) * 0.01;
      this.ctx.rotate(rotation);
    }
    
    const gradient = this.ctx.createRadialGradient(-3, -3, 0, 0, 0, ball.radius);
    gradient.addColorStop(0, '#ff8c42');
    gradient.addColorStop(0.5, '#ff6b35');
    gradient.addColorStop(1, '#d84315');
    
    this.ctx.fillStyle = gradient;
    this.ctx.beginPath();
    this.ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.strokeStyle = '#1a1a2e';
    this.ctx.lineWidth = 2;
    
    this.ctx.beginPath();
    this.ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.moveTo(-ball.radius, 0);
    this.ctx.lineTo(ball.radius, 0);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.moveTo(0, -ball.radius);
    this.ctx.lineTo(0, ball.radius);
    this.ctx.stroke();
    
    this.ctx.restore();
  }
  
  private drawPlayer(): void {
    const pos = this.playerPosition;
    
    this.ctx.fillStyle = '#4299e1';
    this.ctx.fillRect(pos.x - 20, pos.y - 50, 40, 50);
    
    this.ctx.fillStyle = '#ffd700';
    this.ctx.beginPath();
    this.ctx.arc(pos.x, pos.y - 70, 20, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.fillStyle = '#2d3748';
    this.ctx.beginPath();
    this.ctx.arc(pos.x - 6, pos.y - 72, 3, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.beginPath();
    this.ctx.arc(pos.x + 6, pos.y - 72, 3, 0, Math.PI * 2);
    this.ctx.fill();
  }
  
  drawAimLine(start: Vector2, end: Vector2): void {
    const dx = start.x - end.x;
    const dy = start.y - end.y;
    
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    
    const power = Math.min(Math.sqrt(dx * dx + dy * dy), 300);
    const maxPower = 300;
    const speed = (power / maxPower) * 25;
    
    const angle = Math.atan2(-dy, dx);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    
    this.drawTrajectory(this.ball.x, this.ball.y, vx, vy);
    
    this.ctx.strokeStyle = 'rgba(255, 215, 0, 0.8)';
    this.ctx.lineWidth = 3;
    this.ctx.setLineDash([10, 5]);
    this.ctx.beginPath();
    this.ctx.moveTo(this.ball.x, this.ball.y);
    this.ctx.lineTo(this.ball.x + dx, this.ball.y + dy);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
    
    const arrowLength = 15;
    const arrowAngle = Math.atan2(dy, dx);
    const arrowEndX = this.ball.x + dx;
    const arrowEndY = this.ball.y + dy;
    
    this.ctx.fillStyle = 'rgba(255, 215, 0, 0.8)';
    this.ctx.beginPath();
    this.ctx.moveTo(arrowEndX, arrowEndY);
    this.ctx.lineTo(
      arrowEndX - arrowLength * Math.cos(arrowAngle - 0.4),
      arrowEndY - arrowLength * Math.sin(arrowAngle - 0.4)
    );
    this.ctx.lineTo(
      arrowEndX - arrowLength * Math.cos(arrowAngle + 0.4),
      arrowEndY - arrowLength * Math.sin(arrowAngle + 0.4)
    );
    this.ctx.closePath();
    this.ctx.fill();
  }
  
  private drawTrajectory(startX: number, startY: number, vx: number, vy: number): void {
    const points: Vector2[] = [];
    let x = startX;
    let y = startY;
    let currentVx = vx;
    let currentVy = vy;
    
    for (let i = 0; i < 100; i++) {
      points.push({ x, y });
      
      currentVy += this.config.gravity;
      x += currentVx;
      y += currentVy;
      
      if (y > this.height + 50) break;
    }
    
    this.ctx.strokeStyle = 'rgba(233, 69, 96, 0.5)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    
    if (points.length > 0) {
      this.ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        this.ctx.lineTo(points[i].x, points[i].y);
      }
    }
    
    this.ctx.stroke();
  }
}
