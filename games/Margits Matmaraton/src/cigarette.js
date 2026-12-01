import { TILE_SIZE } from './constants.js';

export const CIGARETTE = {
  speed: 220,
  launchVy: -65,
  gravity: 260,
  lifetime: 0.9,
  cooldown: 1,
  width: 6,
  height: 3,
  step: 2
};

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
    a.y < b.y + b.h && a.y + a.h > b.y;
}

function hitsSolid(projectile, level) {
  const left = Math.floor(projectile.x / TILE_SIZE);
  const right = Math.floor((projectile.x + projectile.w - 0.001) / TILE_SIZE);
  const top = Math.floor(projectile.y / TILE_SIZE);
  const bottom = Math.floor((projectile.y + projectile.h - 0.001) / TILE_SIZE);
  for (let row = top; row <= bottom; row++) {
    for (let col = left; col <= right; col++) {
      if (level.isSolid(col, row)) return true;
    }
  }
  return false;
}

export class Cigarette {
  constructor(player) {
    this.direction = player._facingLeft ? -1 : 1;
    this.w = CIGARETTE.width;
    this.h = CIGARETTE.height;
    this.x = this.direction < 0 ? player.x - this.w : player.right;
    this.y = player.y + 19;
    this.vx = this.direction * CIGARETTE.speed;
    this.vy = CIGARETTE.launchVy;
    this.age = 0;
  }

  update(dt, level, enemies) {
    const remaining = Math.min(dt, CIGARETTE.lifetime - this.age);
    if (remaining <= 0) return { expired: true };
    const travel = Math.max(Math.abs(this.vx), Math.abs(this.vy) + CIGARETTE.gravity * remaining) * remaining;
    const steps = Math.max(1, Math.ceil(travel / CIGARETTE.step));
    const step = remaining / steps;
    for (let i = 0; i <= steps; i++) {
      if (hitsSolid(this, level)) return { expired: true };
      const enemy = enemies.find(e => e.alive && overlaps(this, e));
      if (enemy) return { expired: true, enemy };
      if (i < steps) {
        this.x += this.vx * step;
        this.y += this.vy * step + CIGARETTE.gravity * step * step / 2;
        this.vy += CIGARETTE.gravity * step;
      }
    }
    this.age += remaining;
    return { expired: this.age >= CIGARETTE.lifetime };
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    ctx.fillStyle = '#11131a';
    ctx.fillRect(x, y, this.w, this.h);
    ctx.fillStyle = '#e7e2d3';
    ctx.fillRect(x + 1, y + 1, this.w - 2, 1);
    ctx.fillStyle = '#e87835';
    ctx.fillRect(this.direction > 0 ? x + this.w - 1 : x, y, 1, this.h);
  }
}
