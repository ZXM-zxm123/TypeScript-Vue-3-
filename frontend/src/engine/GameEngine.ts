import { Vector2, Ball, Hoop, Backboard, GameConfig } from '../types';

interface PhysicsMaterial {
  restitution: number;
  friction: number;
}

interface CollisionResult {
  hasCollision: boolean;
  normal: Vector2;
  penetration: number;
  point: Vector2;
}

interface RaycastResult {
  hit: boolean;
  time: number;
  point: Vector2;
  normal: Vector2;
}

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
  
  private readonly SUB_STEPS = 4;
  private readonly MAX_VELOCITY = 50;
  
  private backboardMaterial: PhysicsMaterial = {
    restitution: 0.75,
    friction: 0.3
  };
  
  private rimMaterial: PhysicsMaterial = {
    restitution: 0.85,
    friction: 0.2
  };
  
  private previousBallState: { x: number; y: number; vx: number; vy: number } | null = null;
  private ballTrail: Vector2[] = [];
  private readonly TRAIL_LENGTH = 8;
  
  private rimCollisionSinceLastShot: boolean = false;
  private backboardCollisionSinceLastShot: boolean = false;
  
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
      rimRadius: 8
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
    const speed = Math.sqrt(vx * vx + vy * vy);
    if (speed > this.MAX_VELOCITY) {
      const scale = this.MAX_VELOCITY / speed;
      vx *= scale;
      vy *= scale;
    }
    
    this.ball.vx = vx;
    this.ball.vy = vy;
    this.ball.isFlying = true;
    this.ball.isScored = false;
    
    this.previousBallState = {
      x: this.ball.x,
      y: this.ball.y,
      vx: this.ball.vx,
      vy: this.ball.vy
    };
    
    this.ballTrail = [];
    this.rimCollisionSinceLastShot = false;
    this.backboardCollisionSinceLastShot = false;
  }
  
  resetBall(): void {
    this.ball = this.createBall();
    this.previousBallState = null;
    this.ballTrail = [];
    this.rimCollisionSinceLastShot = false;
    this.backboardCollisionSinceLastShot = false;
  }
  
  update(): { collision: boolean; score: boolean } {
    if (!this.ball.isFlying) {
      return { collision: false, score: false };
    }
    
    this.previousBallState = {
      x: this.ball.x,
      y: this.ball.y,
      vx: this.ball.vx,
      vy: this.ball.vy
    };
    
    this.ballTrail.push({ x: this.ball.x, y: this.ball.y });
    if (this.ballTrail.length > this.TRAIL_LENGTH) {
      this.ballTrail.shift();
    }
    
    let hasCollision = false;
    let scored = false;
    
    const scoredBeforeStep = this.checkScoreWithContinuousDetection();
    if (scoredBeforeStep && !this.ball.isScored) {
      this.ball.isScored = true;
      scored = true;
    }
    
    const dt = 1.0 / this.SUB_STEPS;
    
    for (let step = 0; step < this.SUB_STEPS; step++) {
      const stepCollision = this.subStepUpdate(dt);
      if (stepCollision) {
        hasCollision = true;
      }
      
      const scoredDuringStep = this.checkScoreWithContinuousDetection();
      if (scoredDuringStep && !this.ball.isScored) {
        this.ball.isScored = true;
        scored = true;
      }
    }
    
    if (this.ball.y > this.height + 200 || 
        this.ball.x < -200 || 
        this.ball.x > this.width + 200) {
      this.ball.isFlying = false;
    }
    
    return { collision: hasCollision, score: scored };
  }
  
  private subStepUpdate(dt: number): boolean {
    const stepPrevState = {
      x: this.ball.x,
      y: this.ball.y,
      vx: this.ball.vx,
      vy: this.ball.vy
    };
    
    this.ball.vy += this.config.gravity * dt;
    
    const speed = Math.sqrt(this.ball.vx * this.ball.vx + this.ball.vy * this.ball.vy);
    if (speed > this.MAX_VELOCITY) {
      const scale = this.MAX_VELOCITY / speed;
      this.ball.vx *= scale;
      this.ball.vy *= scale;
    }
    
    let hasCollision = false;
    
    const ccdResult = this.performCCD(
      stepPrevState.x, stepPrevState.y,
      this.ball.x + this.ball.vx * dt, 
      this.ball.y + this.ball.vy * dt
    );
    
    if (ccdResult.hit) {
      this.ball.x = stepPrevState.x + (this.ball.vx * dt) * ccdResult.time * 0.95;
      this.ball.y = stepPrevState.y + (this.ball.vy * dt) * ccdResult.time * 0.95;
      
      hasCollision = true;
    } else {
      this.ball.x += this.ball.vx * dt;
      this.ball.y += this.ball.vy * dt;
    }
    
    if (this.checkBackboardCollision()) {
      hasCollision = true;
    }
    
    if (this.checkRimCollision()) {
      hasCollision = true;
    }
    
    return hasCollision;
  }
  
  private performCCD(
    startX: number, startY: number,
    endX: number, endY: number
  ): RaycastResult {
    const dirX = endX - startX;
    const dirY = endY - startY;
    const distance = Math.sqrt(dirX * dirX + dirY * dirY);
    
    if (distance < 0.001) {
      return { hit: false, time: 1, point: { x: endX, y: endY }, normal: { x: 0, y: 0 } };
    }
    
    const normDirX = dirX / distance;
    const normDirY = dirY / distance;
    
    let earliestHit: RaycastResult = { 
      hit: false, 
      time: 1, 
      point: { x: endX, y: endY }, 
      normal: { x: 0, y: 0 } 
    };
    
    const backboardHit = this.raycastAgainstBackboard(
      startX, startY, normDirX, normDirY, distance
    );
    if (backboardHit.hit && backboardHit.time < earliestHit.time) {
      earliestHit = backboardHit;
    }
    
    const leftRimHit = this.raycastAgainstCircle(
      startX, startY, normDirX, normDirY, distance,
      this.hoop.x, this.hoop.y, this.hoop.rimRadius + this.ball.radius
    );
    if (leftRimHit.hit && leftRimHit.time < earliestHit.time) {
      earliestHit = leftRimHit;
    }
    
    const rightRimHit = this.raycastAgainstCircle(
      startX, startY, normDirX, normDirY, distance,
      this.hoop.x + this.hoop.width, this.hoop.y, this.hoop.rimRadius + this.ball.radius
    );
    if (rightRimHit.hit && rightRimHit.time < earliestHit.time) {
      earliestHit = rightRimHit;
    }
    
    return earliestHit;
  }
  
  private raycastAgainstBackboard(
    rayX: number, rayY: number,
    dirX: number, dirY: number,
    maxDist: number
  ): RaycastResult {
    const left = this.backboard.x - this.backboard.width / 2;
    const right = this.backboard.x + this.backboard.width / 2;
    const top = this.backboard.y;
    const bottom = this.backboard.y + this.backboard.height;
    
    let tMin = 0;
    let tMax = maxDist;
    let normalX = 0;
    let normalY = 0;
    
    if (Math.abs(dirX) < 0.0001) {
      if (rayX < left || rayX > right) {
        return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
      }
    } else {
      let t1 = (left - rayX) / dirX;
      let t2 = (right - rayX) / dirX;
      let n1 = -1;
      let n2 = 1;
      
      if (t1 > t2) {
        [t1, t2] = [t2, t1];
        [n1, n2] = [n2, n1];
      }
      
      if (t1 > tMin) {
        tMin = t1;
        normalX = n1;
        normalY = 0;
      }
      tMax = Math.min(tMax, t2);
      
      if (tMin > tMax) {
        return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
      }
    }
    
    if (Math.abs(dirY) < 0.0001) {
      if (rayY < top || rayY > bottom) {
        return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
      }
    } else {
      let t1 = (top - rayY) / dirY;
      let t2 = (bottom - rayY) / dirY;
      let n1 = -1;
      let n2 = 1;
      
      if (t1 > t2) {
        [t1, t2] = [t2, t1];
        [n1, n2] = [n2, n1];
      }
      
      if (t1 > tMin) {
        tMin = t1;
        normalX = 0;
        normalY = n1;
      }
      tMax = Math.min(tMax, t2);
      
      if (tMin > tMax) {
        return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
      }
    }
    
    const expandedLeft = left - this.ball.radius;
    const expandedRight = right + this.ball.radius;
    const expandedTop = top - this.ball.radius;
    const expandedBottom = bottom + this.ball.radius;
    
    let closestX = rayX;
    let closestY = rayY;
    
    if (rayX < expandedLeft) closestX = expandedLeft;
    else if (rayX > expandedRight) closestX = expandedRight;
    
    if (rayY < expandedTop) closestY = expandedTop;
    else if (rayY > expandedBottom) closestY = expandedBottom;
    
    const distX = rayX - closestX;
    const distY = rayY - closestY;
    const dist = Math.sqrt(distX * distX + distY * distY);
    
    if (dist <= this.ball.radius * 0.1) {
      return {
        hit: true,
        time: 0,
        point: { x: closestX, y: closestY },
        normal: {
          x: distX / (dist || 1),
          y: distY / (dist || 1)
        }
      };
    }
    
    if (tMin > 0 && tMin <= maxDist) {
      return {
        hit: true,
        time: tMin / maxDist,
        point: {
          x: rayX + dirX * tMin,
          y: rayY + dirY * tMin
        },
        normal: { x: normalX, y: normalY }
      };
    }
    
    return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
  }
  
  private raycastAgainstCircle(
    rayX: number, rayY: number,
    dirX: number, dirY: number,
    maxDist: number,
    circleX: number, circleY: number, radius: number
  ): RaycastResult {
    const dx = rayX - circleX;
    const dy = rayY - circleY;
    
    const a = dirX * dirX + dirY * dirY;
    const b = 2 * (dx * dirX + dy * dirY);
    const c = dx * dx + dy * dy - radius * radius;
    
    const discriminant = b * b - 4 * a * c;
    
    if (discriminant < 0) {
      return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
    }
    
    const sqrtDisc = Math.sqrt(discriminant);
    let t = (-b - sqrtDisc) / (2 * a);
    
    if (t < 0) {
      t = (-b + sqrtDisc) / (2 * a);
    }
    
    if (t >= 0 && t <= maxDist) {
      const hitX = rayX + dirX * t;
      const hitY = rayY + dirY * t;
      
      const normalDist = Math.sqrt((hitX - circleX) ** 2 + (hitY - circleY) ** 2) || 1;
      
      return {
        hit: true,
        time: t / maxDist,
        point: { x: hitX, y: hitY },
        normal: {
          x: (hitX - circleX) / normalDist,
          y: (hitY - circleY) / normalDist
        }
      };
    }
    
    return { hit: false, time: 1, point: { x: 0, y: 0 }, normal: { x: 0, y: 0 } };
  }
  
  private checkBackboardCollision(): boolean {
    const ball = this.ball;
    const backboard = this.backboard;
    
    const left = backboard.x - backboard.width / 2;
    const right = backboard.x + backboard.width / 2;
    const top = backboard.y;
    const bottom = backboard.y + backboard.height;
    
    let closestX = ball.x;
    let closestY = ball.y;
    
    if (ball.x < left) closestX = left;
    else if (ball.x > right) closestX = right;
    
    if (ball.y < top) closestY = top;
    else if (ball.y > bottom) closestY = bottom;
    
    const distX = ball.x - closestX;
    const distY = ball.y - closestY;
    const distSquared = distX * distX + distY * distY;
    const radius = ball.radius;
    
    if (distSquared >= radius * radius) {
      return false;
    }
    
    const dist = Math.sqrt(distSquared) || 0.001;
    const penetration = radius - dist;
    
    const normalX = distX / dist;
    const normalY = distY / dist;
    
    ball.x += normalX * penetration;
    ball.y += normalY * penetration;
    
    this.reflectVelocity(normalX, normalY, this.backboardMaterial);
    
    this.backboardCollisionSinceLastShot = true;
    return true;
  }
  
  private checkRimCollision(): boolean {
    const ball = this.ball;
    const hoop = this.hoop;
    
    let collided = false;
    
    const rims = [
      { x: hoop.x, y: hoop.y },
      { x: hoop.x + hoop.width, y: hoop.y }
    ];
    
    for (const rim of rims) {
      const dx = ball.x - rim.x;
      const dy = ball.y - rim.y;
      const distSquared = dx * dx + dy * dy;
      const minDist = ball.radius + hoop.rimRadius;
      const minDistSquared = minDist * minDist;
      
      if (distSquared >= minDistSquared) {
        continue;
      }
      
      collided = true;
      
      const dist = Math.sqrt(distSquared) || 0.001;
      const penetration = minDist - dist;
      
      const normalX = dx / dist;
      const normalY = dy / dist;
      
      ball.x += normalX * penetration;
      ball.y += normalY * penetration;
      
      this.reflectVelocity(normalX, normalY, this.rimMaterial);
    }
    
    if (collided) {
      this.rimCollisionSinceLastShot = true;
    }
    
    return collided;
  }
  
  private reflectVelocity(normalX: number, normalY: number, material: PhysicsMaterial): void {
    const ball = this.ball;
    
    const dotProduct = ball.vx * normalX + ball.vy * normalY;
    
    let tangentX = -normalY;
    let tangentY = normalX;
    
    const tangentDot = ball.vx * tangentX + ball.vy * tangentY;
    
    ball.vx = (-dotProduct * material.restitution) * normalX + 
               (tangentDot * (1 - material.friction)) * tangentX;
    ball.vy = (-dotProduct * material.restitution) * normalY + 
               (tangentDot * (1 - material.friction)) * tangentY;
    
    const minSpeed = 0.5;
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed < minSpeed && speed > 0) {
      const scale = minSpeed / speed;
      ball.vx *= scale;
      ball.vy *= scale;
    }
  }
  
  private checkScoreWithContinuousDetection(): boolean {
    const ball = this.ball;
    const hoop = this.hoop;
    
    if (ball.isScored) {
      return false;
    }
    
    const hoopLeft = hoop.x + hoop.rimRadius;
    const hoopRight = hoop.x + hoop.width - hoop.rimRadius;
    const hoopPlaneY = hoop.y;
    
    const ballRadius = ball.radius;
    
    if (!this.previousBallState) {
      return false;
    }
    
    const prevX = this.previousBallState.x;
    const prevY = this.previousBallState.y;
    const currX = ball.x;
    const currY = ball.y;
    const currVy = ball.vy;
    
    const wasAboveRim = prevY < hoopPlaneY - ballRadius * 0.3;
    const isNowBelowRim = currY > hoopPlaneY + ballRadius * 0.5;
    
    const isMovingDown = currVy > 0;
    
    if (!(wasAboveRim && isNowBelowRim && isMovingDown)) {
      return false;
    }
    
    const t = (hoopPlaneY - prevY) / (currY - prevY);
    
    if (t < 0 || t > 1) {
      return false;
    }
    
    const xAtCrossing = prevX + t * (currX - prevX);
    
    const isWithinCylinder = 
      xAtCrossing > hoopLeft + ballRadius * 0.1 && 
      xAtCrossing < hoopRight - ballRadius * 0.1;
    
    if (!isWithinCylinder) {
      return false;
    }
    
    const wasWithinX = prevX > hoopLeft && prevX < hoopRight;
    const isWithinX = currX > hoopLeft && currX < hoopRight;
    
    if (!(wasWithinX || isWithinX)) {
      const ballLeft = xAtCrossing - ballRadius;
      const ballRight = xAtCrossing + ballRadius;
      
      const significantOverlap = 
        ballRight > hoopLeft + ballRadius * 0.3 && 
        ballLeft < hoopRight - ballRadius * 0.3;
      
      if (!significantOverlap) {
        return false;
      }
    }
    
    return true;
  }
  
  private checkScore(prevY: number): boolean {
    return this.checkScoreWithContinuousDetection();
  }
  
  draw(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
    
    this.drawCourt();
    this.drawBallTrail();
    this.drawBackboard();
    this.drawHoop();
    this.drawBall();
    this.drawPlayer();
  }
  
  private drawBallTrail(): void {
    if (this.ballTrail.length < 2) return;
    
    for (let i = 1; i < this.ballTrail.length; i++) {
      const alpha = (i / this.ballTrail.length) * 0.3;
      const size = (i / this.ballTrail.length) * this.ball.radius * 0.5;
      
      this.ctx.fillStyle = `rgba(255, 107, 53, ${alpha})`;
      this.ctx.beginPath();
      this.ctx.arc(this.ballTrail[i].x, this.ballTrail[i].y, size, 0, Math.PI * 2);
      this.ctx.fill();
    }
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
    
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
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
    
    this.ctx.shadowColor = 'rgba(255, 107, 53, 0.5)';
    this.ctx.shadowBlur = 15;
    
    const gradient = this.ctx.createRadialGradient(-3, -3, 0, 0, 0, ball.radius);
    gradient.addColorStop(0, '#ff8c42');
    gradient.addColorStop(0.5, '#ff6b35');
    gradient.addColorStop(1, '#d84315');
    
    this.ctx.fillStyle = gradient;
    this.ctx.beginPath();
    this.ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.shadowBlur = 0;
    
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
    
    const subSteps = 2;
    
    for (let i = 0; i < 200; i++) {
      points.push({ x, y });
      
      for (let step = 0; step < subSteps; step++) {
        currentVy += this.config.gravity / subSteps;
        x += currentVx / subSteps;
        y += currentVy / subSteps;
      }
      
      if (y > this.height + 50) break;
      if (x < -50 || x > this.width + 50) break;
    }
    
    if (points.length < 2) return;
    
    this.ctx.beginPath();
    this.ctx.moveTo(points[0].x, points[0].y);
    
    for (let i = 1; i < points.length; i++) {
      const alpha = 1 - (i / points.length) * 0.7;
      this.ctx.strokeStyle = `rgba(233, 69, 96, ${alpha * 0.6})`;
      this.ctx.lineWidth = 2;
      
      this.ctx.beginPath();
      this.ctx.moveTo(points[i - 1].x, points[i - 1].y);
      this.ctx.lineTo(points[i].x, points[i].y);
      this.ctx.stroke();
    }
    
    const lastIdx = points.length - 1;
    this.ctx.fillStyle = 'rgba(233, 69, 96, 0.8)';
    this.ctx.beginPath();
    this.ctx.arc(points[lastIdx].x, points[lastIdx].y, 4, 0, Math.PI * 2);
    this.ctx.fill();
  }
}
