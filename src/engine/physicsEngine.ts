import { soundEngine } from '../audio/soundEngine';
import { flagCache } from './flagLoader';
import { BACKDROP_THEMES } from './themes';
import { CountryInfo, GameSettings, SimulationStats } from './types';

export const ARENA_RADIUS = 300;
const WALL_THICKNESS = 11;
const SUBSTEPS = 4;
const MAX_PARTICLES = 420;

interface FlagBody {
  id: number;
  country: CountryInfo;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  spin: number;
  hitFlash: number;
  hopCooldown: number;
  exitingBoosted: boolean;
}

interface ExitingFlag {
  country: CountryInfo;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  spin: number;
  alpha: number;
  trail: Array<{ x: number; y: number }>;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  isConfetti: boolean;
  rot: number;
  vRot: number;
}

interface Star {
  x: number; // normalized -1..1
  y: number; // normalized -1..1
  size: number;
  alpha: number;
  twinkleSpeed: number;
  phase: number;
  depth: number;
}

interface BokehOrb {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  speedX: number;
  speedY: number;
  phase: number;
}

export interface StageMetrics {
  topInset: number;
  bottomInset: number;
  stageWidth: number;
  stageHeight: number;
}

export interface EngineCallbacks {
  onStats: (stats: SimulationStats) => void;
  onElimination: (country: CountryInfo, placement: number, elapsedSec: number) => void;
  onWinner: (winner: CountryInfo, elapsedSec: number) => void;
}

function normalizeAngle(a: number): number {
  let res = a % (Math.PI * 2);
  if (res > Math.PI) res -= Math.PI * 2;
  if (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export class BattleRoyaleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;

  private flags: FlagBody[] = [];
  private exitingFlags: ExitingFlag[] = [];
  private particles: Particle[] = [];
  private stars: Star[] = [];
  private bokeh: BokehOrb[] = [];

  private totalFlags = 0;
  private ringAngle = -Math.PI / 2; // Start with gap at top/side
  private elapsedSec = 0;
  private timeSinceLastElim = 0;
  private showdownTriggered = false;
  private isPaused = true;
  private isRunningSimulation = false;
  private winnerDeclared = false;
  private streamMode = false;
  private stageMetrics: StageMetrics | null = null;

  private smoothAntiStuckFactor = 0;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private lastStatsEmit = 0;

  // Spatial hash buckets reused each substep to avoid GC churn
  private gridBuckets = new Map<number, number[]>();
  private gridPool: number[][] = [];

  constructor(
    canvas: HTMLCanvasElement,
    settings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.settings = { ...settings };
    this.callbacks = callbacks;

    this.initStarfield();
    this.resize();
  }

  private initStarfield(): void {
    this.stars = [];
    for (let i = 0; i < 125; i++) {
      this.stars.push({
        x: Math.random() * 2 - 1,
        y: Math.random() * 2 - 1,
        size: 0.75 + Math.random() * 1.7,
        alpha: 0.2 + Math.random() * 0.55,
        twinkleSpeed: 0.6 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        depth: 0.35 + Math.random() * 0.65,
      });
    }

    this.bokeh = [];
    for (let i = 0; i < 20; i++) {
      this.bokeh.push({
        x: Math.random(),
        y: Math.random(),
        radius: 14 + Math.random() * 36,
        alpha: 0.04 + Math.random() * 0.075,
        speedX: (Math.random() - 0.5) * 0.015,
        speedY: (Math.random() - 0.5) * 0.012,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    soundEngine.setMuted(next.muted);
  }

  public setStreamMode(enabled: boolean): void {
    this.streamMode = enabled;
    this.resize();
  }

  public setStageMetrics(metrics: StageMetrics | null): void {
    this.stageMetrics = metrics;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const viewportW = window.innerWidth || 360;
    const viewportH = window.innerHeight || 640;
    const cssW = rect.width >= 10 ? Math.round(rect.width) : Math.round(viewportW);
    const cssH = rect.height >= 10 ? Math.round(rect.height) : Math.round(viewportH);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    const styleW = `${cssW}px`;
    const styleH = `${cssH}px`;
    if (this.canvas.style.width !== styleW) {
      this.canvas.style.width = styleW;
    }
    if (this.canvas.style.height !== styleH) {
      this.canvas.style.height = styleH;
    }
  }


  public setupMatch(countries: CountryInfo[]): void {
    this.flags = [];
    this.exitingFlags = [];
    this.particles = [];
    this.elapsedSec = 0;
    this.timeSinceLastElim = 0;
    this.showdownTriggered = false;
    this.winnerDeclared = false;
    this.smoothAntiStuckFactor = 0;
    this.ringAngle = Math.random() * Math.PI * 2;
    this.totalFlags = countries.length;

    // Shuffle country order cleanly
    const shuffled = [...countries];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    // Dynamic flag radius so 50..253 flags pack comfortably inside ARENA_RADIUS
    const r = Math.max(11.5, Math.min(22, ARENA_RADIUS * Math.sqrt(0.35 / Math.max(1, shuffled.length))));

    // Golden-angle Vogel spiral placement inside 82% of arena radius
    const maxSpawnR = ARENA_RADIUS - r * 2.2;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < shuffled.length; i++) {
      const frac = (i + 0.5) / shuffled.length;
      const dist = Math.sqrt(frac) * maxSpawnR;
      const theta = i * goldenAngle + Math.random() * 0.15;
      const x = Math.cos(theta) * dist;
      const y = Math.sin(theta) * dist;

      // Energetic initial swirl + upward toss so flags start lively and airborne
      const speed = 135 + Math.random() * 145;
      const velAngle = theta + Math.PI / 2 + (Math.random() - 0.5) * 1.4;

      this.flags.push({
        id: i,
        country: shuffled[i],
        x,
        y,
        vx: Math.cos(velAngle) * speed,
        vy: Math.sin(velAngle) * speed - 45,
        r,
        angle: (Math.random() - 0.5) * 0.4,
        spin: (Math.random() - 0.5) * 4.5,
        hitFlash: 0,
        hopCooldown: Math.random() * 0.8,
        exitingBoosted: false,
      });
    }

    this.emitStats(true);
  }

  public setPlaying(playing: boolean): void {
    this.isPaused = !playing;
    this.isRunningSimulation = playing;
  }

  public shuffleVelocities(): void {
    for (const f of this.flags) {
      const a = Math.random() * Math.PI * 2;
      const impulse = 220 + Math.random() * 220;
      f.vx += Math.cos(a) * impulse;
      f.vy += Math.sin(a) * impulse - 65;
      f.spin = (Math.random() - 0.5) * 10;
    }
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.step(dt, now);
      this.render(now);

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private getEffectiveDynamics(): {
    ringSpeed: number;
    gapDegrees: number;
    restitution: number;
    isShowdown: boolean;
    isAntiStuck: boolean;
  } {
    const remaining = this.flags.length;
    const isShowdown = remaining <= 10 && remaining > 1;
    const isAntiStuck =
      !this.winnerDeclared &&
      remaining > 1 &&
      this.timeSinceLastElim > 12;

    const showdownMult = isShowdown ? 1.38 : 1.0;
    const ringSpeed = this.settings.ringSpeed * showdownMult;
    const baseGap = Math.max(14, Math.min(45, this.settings.gapDegrees));
    // Cap late-game / anti-stuck expansion strictly to +8° max so the gate stays tight
    const extraGap = Math.min(8, this.smoothAntiStuckFactor * 5 + (isShowdown ? 3 : 0));
    const gapDegrees = baseGap + extraGap;
    // Keep restitution high (0.85–0.98) for lively juggling and energetic rebounds
    const restitution = Math.min(
      0.98,
      Math.max(0.85, this.settings.restitution) + (isShowdown ? 0.04 : 0) + this.smoothAntiStuckFactor * 0.06
    );

    return { ringSpeed, gapDegrees, restitution, isShowdown, isAntiStuck };
  }

  private step(dt: number, now: number): void {
    // Always animate particles, exiting flags, and subtle idle rotation on ring
    this.updateParticles(dt);
    this.updateExitingFlags(dt);

    if (this.isPaused || !this.isRunningSimulation) {
      // Gentle idle ring rotation when waiting on countdown/title screen
      if (!this.winnerDeclared) {
        this.ringAngle += this.settings.ringSpeed * 0.32 * dt;
      }
      return;
    }

    if (this.winnerDeclared) {
      // Keep celebratory confetti going!
      if (Math.random() < 0.35) {
        this.spawnConfettiBurst(1);
      }
      return;
    }

    this.elapsedSec += dt;
    this.timeSinceLastElim += dt;

    // Smooth anti-stuck factor once per physics tick so physics & render always see identical gapDegrees
    const targetAnti = !this.winnerDeclared && this.flags.length > 1 && this.timeSinceLastElim > 12 ? 1 : 0;
    const antiBlend = 1 - Math.exp(-3.5 * dt);
    this.smoothAntiStuckFactor += (targetAnti - this.smoothAntiStuckFactor) * antiBlend;

    const dyn = this.getEffectiveDynamics();

    // Check Final Showdown transition
    if (dyn.isShowdown && !this.showdownTriggered) {
      this.showdownTriggered = true;
      soundEngine.playShowdownAlert();
    }

    const subDt = dt / SUBSTEPS;
    const gapHalfRad = ((dyn.gapDegrees * Math.PI) / 180) / 2;

    for (let s = 0; s < SUBSTEPS; s++) {
      this.ringAngle += dyn.ringSpeed * subDt;

      // Anti-stuck late-game periodic energy kick if stalled > 12s
      const antiKick = dyn.isAntiStuck && Math.random() < 0.08;

      // 1. Integrate velocities, lighter gravity & periodic upward micro-hops
      for (let i = 0; i < this.flags.length; i++) {
        const f = this.flags[i];
        f.vy += this.settings.gravity * subDt;

        // Very light air drag so flags stay bouncy and energetic
        const drag = Math.pow(0.9985, subDt * 60);
        f.vx *= drag;
        f.vy *= drag;

        // Periodic upward micro-hops when flags slow down or settle in lower arena
        f.hopCooldown -= subDt;
        const speedSq = f.vx * f.vx + f.vy * f.vy;
        if (f.hopCooldown <= 0 && !f.exitingBoosted) {
          if (speedSq < 190 * 190 || f.y > ARENA_RADIUS * 0.3) {
            const hopUp = 125 + Math.random() * 115;
            const hopSide = (Math.random() - 0.5) * 145;
            f.vy -= hopUp;
            f.vx += hopSide;
            f.spin += (Math.random() - 0.5) * 4;
          }
          f.hopCooldown = 0.38 + Math.random() * 0.72;
        }

        if (antiKick) {
          f.vx += (Math.random() - 0.5) * 155;
          f.vy -= 110 + Math.random() * 145;
        }

        // Clamp max speed to prevent extreme tunneling
        const newSpeedSq = f.vx * f.vx + f.vy * f.vy;
        if (newSpeedSq > 980 * 980) {
          const inv = 980 / Math.sqrt(newSpeedSq);
          f.vx *= inv;
          f.vy *= inv;
        }

        f.x += f.vx * subDt;
        f.y += f.vy * subDt;

        // Gentle rotation tied to spin and horizontal velocity
        f.angle += (f.spin + f.vx * 0.008) * subDt;
        f.spin *= Math.pow(0.985, subDt * 60);
        if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - subDt * 4);
      }

      // 2. Circle-vs-circle collisions via Spatial Hash Grid (with anti-clumping repulsion)
      this.resolveFlagCollisions(dyn.restitution);

      // 3. Rotating circular ring wall + rim-sliding + smooth gap exit
      this.resolveRingCollisions(dyn.ringSpeed, gapHalfRad, dyn.restitution, subDt);
    }

    // 4. Check eliminations (center outside arena radius)
    this.checkEliminations();

    // 5. Throttled HUD stats update (~15Hz so React never bottlenecks 60fps Canvas)
    if (now - this.lastStatsEmit > 66) {
      this.emitStats(false);
      this.lastStatsEmit = now;
    }
  }

  private resolveFlagCollisions(restitution: number): void {
    const count = this.flags.length;
    if (count < 2) return;

    const r = this.flags[0].r;
    const cellSize = r * 2.3;
    const invCell = 1 / cellSize;

    // Return previous buckets to pool
    for (const bucket of this.gridBuckets.values()) {
      bucket.length = 0;
      this.gridPool.push(bucket);
    }
    this.gridBuckets.clear();

    // Populate buckets
    for (let i = 0; i < count; i++) {
      const f = this.flags[i];
      const cx = Math.floor(f.x * invCell);
      const cy = Math.floor(f.y * invCell);
      const key = ((cx + 512) << 12) | (cy + 512);
      let bucket = this.gridBuckets.get(key);
      if (!bucket) {
        bucket = this.gridPool.pop() || [];
        this.gridBuckets.set(key, bucket);
      }
      bucket.push(i);
    }

    // Resolve pairs
    for (let i = 0; i < count; i++) {
      const a = this.flags[i];
      const cx = Math.floor(a.x * invCell);
      const cy = Math.floor(a.y * invCell);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const key = ((cx + ox + 512) << 12) | (cy + oy + 512);
          const bucket = this.gridBuckets.get(key);
          if (!bucket) continue;

          for (let bIdx = 0; bIdx < bucket.length; bIdx++) {
            const j = bucket[bIdx];
            if (j <= i) continue;

            const b = this.flags[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.r + b.r;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq) || 0.001;
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = minDist - dist;

              // Equal-mass separation
              const sep = overlap * 0.54;
              a.x -= nx * sep;
              a.y -= ny * sep;
              b.x += nx * sep;
              b.y += ny * sep;

              // Relative velocity along normal
              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;

              if (velAlongNormal < 0) {
                const jImpulse = (-(1 + restitution) * velAlongNormal) * 0.5;
                a.vx -= jImpulse * nx;
                a.vy -= jImpulse * ny;
                b.vx += jImpulse * nx;
                b.vy += jImpulse * ny;

                // Tangential spin exchange on hard hit
                const tx = -ny;
                const ty = nx;
                const vt = rvx * tx + rvy * ty;
                a.spin += vt * 0.018;
                b.spin -= vt * 0.018;

                if (velAlongNormal < -180) {
                  a.hitFlash = 0.55;
                  b.hitFlash = 0.55;
                }
              }

              // Anti-clumping separation / repulsion impulse when overlapping flags get sluggish
              if (overlap > 1.0 || Math.abs(velAlongNormal) < 42) {
                const repel = 20 + Math.min(48, overlap * 16);
                a.vx -= nx * repel;
                a.vy -= ny * repel - 8;
                b.vx += nx * repel;
                b.vy += ny * repel - 8;
              }
            }
          }
        }
      }
    }
  }

  private resolveRingCollisions(
    ringSpeed: number,
    gapHalfRad: number,
    restitution: number,
    subDt: number
  ): void {
    const innerR = ARENA_RADIUS - WALL_THICKNESS * 0.5;
    // Exact round end-cap radius matching rendered stroke lineCap='round'
    const capRadius = WALL_THICKNESS * 0.5;

    // Precompute the two gate end-cap positions matching renderArenaRing
    const angleA = this.ringAngle - gapHalfRad;
    const angleB = this.ringAngle + gapHalfRad;
    const capAx = Math.cos(angleA) * ARENA_RADIUS;
    const capAy = Math.sin(angleA) * ARENA_RADIUS;
    const capBx = Math.cos(angleB) * ARENA_RADIUS;
    const capBy = Math.sin(angleB) * ARENA_RADIUS;

    // Tight rim-sliding zone right beside the open gate
    const guideZoneRad = gapHalfRad + 0.14;

    for (let i = 0; i < this.flags.length; i++) {
      const f = this.flags[i];
      const distSq = f.x * f.x + f.y * f.y;
      const dist = Math.sqrt(distSq) || 0.001;

      // Only check wall if near or outside inner ring boundary
      if (dist + f.r < innerR - 4) continue;

      const theta = Math.atan2(f.y, f.x);
      const signedDiff = normalizeAngle(theta - this.ringAngle);
      const diff = Math.abs(signedDiff);
      const inGap = diff < gapHalfRad;

      if (inGap) {
        // Collide against exact rendered end-cap circles so flags never clip closed wall tips
        this.collideWithPoint(f, capAx, capAy, capRadius, angleA, ringSpeed, restitution);
        this.collideWithPoint(f, capBx, capBy, capRadius, angleB, ringSpeed, restitution);

        // Re-check distance after cap collision before applying smooth outward ejection
        const postDist = Math.hypot(f.x, f.y) || 0.001;
        if (postDist + f.r * 0.45 >= innerR) {
          const outX = f.x / postDist;
          const outY = f.y / postDist;
          if (!f.exitingBoosted) {
            f.exitingBoosted = true;
            f.vx += outX * 145;
            f.vy += outY * 145;
          } else {
            f.vx += outX * 420 * subDt;
            f.vy += outY * 420 * subDt;
          }
        }
        continue;
      }

      // Solid ring wall collision (never allow tunneling through closed walls)
      if (dist + f.r > innerR) {
        const nx = -f.x / dist;
        const ny = -f.y / dist;

        // Clamp strictly inside the solid wall
        f.x = -nx * (innerR - f.r);
        f.y = -ny * (innerR - f.r);

        // Tangential wall velocity from rotation
        const wallVx = -Math.sin(theta) * ringSpeed * innerR;
        const wallVy = Math.cos(theta) * ringSpeed * innerR;

        const relVx = f.vx - wallVx;
        const relVy = f.vy - wallVy;
        const vn = relVx * nx + relVy * ny;

        if (vn < 0) {
          const tx = -ny;
          const ty = nx;
          const vt = relVx * tx + relVy * ty;

          // High-energy normal rebound + tangential swirl transfer from rotating ring
          let newVn = -vn * restitution;
          // Ensure flags hitting the lower rim or resting against the wall get an energetic bounce back up
          const minHop = ny < -0.15 ? 165 + Math.random() * 110 : 105 + Math.random() * 65;
          if (newVn < minHop) {
            newVn = minHop;
          }

          // Blend tangential grip so rotating wall swirls flags cleanly
          const newVt = vt * 0.91 + (Math.random() - 0.5) * 28;

          f.vx = wallVx * 0.35 + nx * newVn + tx * newVt;
          f.vy = wallVy * 0.35 + ny * newVn + ty * newVt;

          // Rim-sliding assistance: if touching wall right beside the gap, nudge tangent toward gap
          if (diff < guideZoneRad) {
            const towardGapDir = signedDiff > 0 ? -1 : 1; // direction along tangent toward ringAngle
            f.vx += tx * towardGapDir * 95;
            f.vy += ty * towardGapDir * 95;
          }

          f.spin = (newVt / f.r) * 0.42;

          if (vn < -140) {
            f.hitFlash = 0.65;
            soundEngine.playWallBounce(Math.min(1, Math.abs(vn) / 420));
          }
        } else {
          // Even if moving inward slowly while touching wall, gently separate & nudge
          f.vx += nx * 55;
          f.vy += ny * 55;
        }
      }
    }
  }

  private collideWithPoint(
    f: FlagBody,
    px: number,
    py: number,
    pr: number,
    capAngle: number,
    ringSpeed: number,
    restitution: number
  ): void {
    const dx = f.x - px;
    const dy = f.y - py;
    const minDist = f.r + pr;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) return;

    const dist = Math.sqrt(distSq) || 0.001;
    const nx = dx / dist;
    const ny = dy / dist;

    f.x = px + nx * minDist;
    f.y = py + ny * minDist;

    const wallVx = -Math.sin(capAngle) * ringSpeed * ARENA_RADIUS;
    const wallVy = Math.cos(capAngle) * ringSpeed * ARENA_RADIUS;

    const rvx = f.vx - wallVx;
    const rvy = f.vy - wallVy;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      f.vx -= (1 + restitution) * vn * nx;
      f.vy -= (1 + restitution) * vn * ny;
      f.hitFlash = 0.75;
      soundEngine.playWallBounce(0.75);
    }
  }

  private checkEliminations(): void {
    const exitThreshold = ARENA_RADIUS + 6;

    for (let i = this.flags.length - 1; i >= 0; i--) {
      const f = this.flags[i];
      const distSq = f.x * f.x + f.y * f.y;

      if (distSq > exitThreshold * exitThreshold) {
        const placement = this.flags.length;
        this.flags.splice(i, 1);
        this.timeSinceLastElim = 0;

        // Move to visual exiting flags list with crisp motion trail
        this.exitingFlags.push({
          country: f.country,
          x: f.x,
          y: f.y,
          vx: f.vx * 1.18,
          vy: f.vy * 1.18,
          r: f.r,
          angle: f.angle,
          spin: f.spin * 1.35,
          alpha: 1,
          trail: [{ x: f.x, y: f.y }],
        });

        this.spawnEliminationBurst(f.x, f.y, f.country.colors);
        soundEngine.playElimination(this.flags.length);
        this.callbacks.onElimination(f.country, placement, this.elapsedSec);

        // Check Winner!
        if (this.flags.length === 1 && !this.winnerDeclared) {
          this.winnerDeclared = true;
          const winner = this.flags[0];
          this.spawnConfettiBurst(85);
          soundEngine.playVictoryFanfare();
          this.emitStats(true);
          this.callbacks.onWinner(winner.country, this.elapsedSec);
          break;
        }
      }
    }
  }

  private spawnEliminationBurst(x: number, y: number, colors: [string, string, string?]): void {
    const count = 14;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 220;
      const col = colors[i % colors.length] || '#38bdf8';
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.5 + Math.random() * 3.5,
        color: col,
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        isConfetti: false,
        rot: 0,
        vRot: 0,
      });
    }
  }

  private spawnConfettiBurst(count: number): void {
    const palette = ['#fbbf24', '#38bdf8', '#f43f5e', '#34d399', '#ffffff', '#f97316'];
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 140 + Math.random() * 360;
      this.particles.push({
        x: (Math.random() - 0.5) * 90,
        y: (Math.random() - 0.5) * 90,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        size: 4 + Math.random() * 5,
        color: palette[i % palette.length],
        alpha: 1,
        life: 0,
        maxLife: 1.6 + Math.random() * 1.4,
        isConfetti: true,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 12,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.isConfetti) {
        p.vy += 280 * dt;
        p.vx *= Math.pow(0.97, dt * 60);
        p.rot += p.vRot * dt;
      } else {
        p.vx *= Math.pow(0.93, dt * 60);
        p.vy *= Math.pow(0.93, dt * 60);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private updateExitingFlags(dt: number): void {
    for (let i = this.exitingFlags.length - 1; i >= 0; i--) {
      const ef = this.exitingFlags[i];
      ef.trail.push({ x: ef.x, y: ef.y });
      if (ef.trail.length > 7) ef.trail.shift();
      ef.vy += this.settings.gravity * 1.1 * dt;
      ef.x += ef.vx * dt;
      ef.y += ef.vy * dt;
      ef.angle += ef.spin * dt;
      ef.alpha -= dt * 1.45;
      if (ef.alpha <= 0) {
        this.exitingFlags.splice(i, 1);
      }
    }
  }

  private emitStats(force: boolean): void {
    const dyn = this.getEffectiveDynamics();
    if (!force && !this.isRunningSimulation) return;
    this.callbacks.onStats({
      remaining: this.flags.length,
      total: this.totalFlags,
      elapsedSec: this.elapsedSec,
      isFinalShowdown: dyn.isShowdown,
      isAntiStuckActive: dyn.isAntiStuck,
      effectiveGapDegrees: Math.round(dyn.gapDegrees),
      effectiveRingSpeed: Number(dyn.ringSpeed.toFixed(2)),
    });
  }

  private render(now: number): void {
    // Always sync backing store with exact CSS display dimensions before drawing
    this.resize();

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w <= 0 || h <= 0) return;

    const t = now * 0.001;
    const theme = BACKDROP_THEMES[this.settings.bgTheme] ?? BACKDROP_THEMES.broadcast;

    // Uniform DPR and 1:1 CSS dimensions (guarantees zero aspect distortion)
    const viewportW = window.innerWidth || 360;
    const viewportH = window.innerHeight || 640;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = w / dpr;
    const cssH = h / dpr;

    let cxCss = cssW * 0.5;
    let cyCss = cssH * 0.5;
    let rCss: number;

    if (
      this.streamMode &&
      this.stageMetrics &&
      this.stageMetrics.stageWidth > 40 &&
      this.stageMetrics.stageHeight > 40
    ) {
      const topClearance = Math.min(cssH * 0.4, Math.max(0, this.stageMetrics.topInset));
      const bottomClearance = Math.min(cssH * 0.45, Math.max(0, this.stageMetrics.bottomInset));
      const stageWidth = Math.max(120, this.stageMetrics.stageWidth);
      const stageHeight = Math.max(
        120,
        Math.min(cssH - topClearance - bottomClearance, this.stageMetrics.stageHeight)
      );
      rCss = Math.max(60, Math.min(stageWidth, stageHeight) * 0.43);
      cyCss = topClearance + stageHeight * 0.5;
    } else if (this.streamMode) {
      rCss = Math.max(60, Math.min(viewportW, viewportH) * 0.35);
      cyCss = cssH * 0.42;
    } else {
      const sideClearance = cssW >= 1280 ? 592 : cssW >= 1024 ? 528 : 0;
      const stageWidth = Math.max(120, cssW - sideClearance);
      const stageHeight = Math.max(120, cssH);
      rCss = Math.max(60, Math.min(stageWidth, stageHeight) * 0.43);
    }

    // Clamp scalar R so true 1:1 circle fits cleanly inside canvas bounds
    const maxFittingR = Math.max(60, Math.min(cssW, cssH) * 0.465);
    const clampedRCss = Math.min(rCss, maxFittingR);
    const pixelRadius = Math.round(clampedRCss * dpr);
    const cx = Math.round(
      Math.max(pixelRadius + 4, Math.min(w - pixelRadius - 4, cxCss * dpr))
    );
    const cy = Math.round(
      Math.max(pixelRadius + 4, Math.min(h - pixelRadius - 4, cyCss * dpr))
    );
    const scale = pixelRadius / ARENA_RADIUS;

    // 1. Vivid diagonal + radial multi-stop broadcast base
    const diagGrad = ctx.createLinearGradient(0, 0, w, h);
    diagGrad.addColorStop(0, theme.diagStart);
    diagGrad.addColorStop(0.52, theme.diagMid);
    diagGrad.addColorStop(1, theme.diagEnd);
    ctx.fillStyle = diagGrad;
    ctx.fillRect(0, 0, w, h);

    const maxR = Math.hypot(w, h) * 0.64;
    const radialLift = ctx.createRadialGradient(cx, cy, pixelRadius * 0.12, cx, cy, maxR);
    radialLift.addColorStop(0, theme.radialCenter);
    radialLift.addColorStop(0.48, theme.radialMid);
    radialLift.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radialLift;
    ctx.fillRect(0, 0, w, h);

    // 2. Three soft, clearly visible drifting ambient light blooms with screen blend
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const blooms = [
      {
        x: w * 0.18 + Math.sin(t * 0.14) * w * 0.055,
        y: h * 0.2 + Math.cos(t * 0.11) * h * 0.055,
        r: Math.max(w, h) * 0.52,
        color: theme.bloomTopLeft,
      },
      {
        x: w * 0.84 + Math.cos(t * 0.12) * w * 0.055,
        y: h * 0.36 + Math.sin(t * 0.13) * h * 0.06,
        r: Math.max(w, h) * 0.48,
        color: theme.bloomRight,
      },
      {
        x: w * 0.46 + Math.sin(t * 0.09 + 1.4) * w * 0.065,
        y: h * 0.86 + Math.cos(t * 0.1 + 0.8) * h * 0.045,
        r: Math.max(w, h) * 0.46,
        color: theme.bloomBottom,
      },
    ];

    for (const b of blooms) {
      const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      grad.addColorStop(0, b.color);
      grad.addColorStop(0.55, b.color.replace(/[\d.]+\)$/, '0.08)'));
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Arena center ambient stage halo (static intensity, zero pulsing)
    const dyn = this.getEffectiveDynamics();
    const bgGlow = ctx.createRadialGradient(cx, cy, pixelRadius * 0.12, cx, cy, pixelRadius * 1.55);
    if (dyn.isShowdown) {
      bgGlow.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
      bgGlow.addColorStop(0.55, 'rgba(239, 68, 68, 0.08)');
      bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      bgGlow.addColorStop(0, theme.arenaGlow);
      bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w, h);

    // 3. Soft parallax bokeh orbs drifting behind the arena
    for (let i = 0; i < this.bokeh.length; i++) {
      const orb = this.bokeh[i];
      const bx = ((orb.x + Math.sin(t * 0.18 + orb.phase) * 0.025 + t * orb.speedX) % 1 + 1) % 1 * w;
      const by = ((orb.y + Math.cos(t * 0.16 + orb.phase) * 0.025 + t * orb.speedY) % 1 + 1) % 1 * h;
      const br = orb.radius * dpr;
      const bokehGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bokehGrad.addColorStop(0, `rgba(${theme.bokehColor}, ${orb.alpha.toFixed(3)})`);
      bokehGrad.addColorStop(0.65, `rgba(${theme.bokehColor}, ${(orb.alpha * 0.35).toFixed(3)})`);
      bokehGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bokehGrad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Crisp broadcast polar telemetry / radar rings & bearing ticks centered on (cx, cy)
    ctx.save();
    ctx.strokeStyle = theme.gridStroke;
    ctx.lineWidth = Math.max(1, dpr * 0.9);

    for (const mult of [0.32, 0.56, 0.82, 1.18, 1.54, 1.98]) {
      ctx.beginPath();
      ctx.arc(cx, cy, pixelRadius * mult, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle outer telemetry degree ticks on 1.54R ring
    ctx.strokeStyle = theme.gridAccent;
    ctx.lineWidth = Math.max(1, dpr);
    const tickRingR = pixelRadius * 1.54;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const tickLen = (k % 3 === 0 ? 9 : 4.5) * dpr;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (tickRingR - tickLen), cy + Math.sin(a) * (tickRingR - tickLen));
      ctx.lineTo(cx + Math.cos(a) * (tickRingR + tickLen), cy + Math.sin(a) * (tickRingR + tickLen));
      ctx.stroke();
    }

    // Faint cardinal & 45-deg bearing hairlines extending outward from arena center
    ctx.strokeStyle = theme.gridStroke;
    ctx.lineWidth = Math.max(1, dpr * 0.85);
    const outerLine = Math.max(w, h) * 0.75;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * pixelRadius * 0.2, cy + Math.sin(a) * pixelRadius * 0.2);
      ctx.lineTo(cx + Math.cos(a) * outerLine, cy + Math.sin(a) * outerLine);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * pixelRadius * 0.2, cy - Math.sin(a) * pixelRadius * 0.2);
      ctx.lineTo(cx - Math.cos(a) * outerLine, cy - Math.sin(a) * outerLine);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Crisp depth-graded parallax star pinpoints
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const twinkle = 0.6 + 0.4 * Math.sin(t * s.twinkleSpeed + s.phase);
      const driftX = Math.sin(t * 0.08 + s.phase) * 0.008 * s.depth;
      const driftY = Math.cos(t * 0.07 + s.phase) * 0.008 * s.depth;
      ctx.fillStyle = `rgba(235, 244, 255, ${(s.alpha * twinkle).toFixed(3)})`;
      const sx = ((s.x + driftX) * 0.5 + 0.5) * w;
      const sy = ((s.y + driftY) * 0.5 + 0.5) * h;
      const dotSize = Math.max(1, s.size * dpr);
      ctx.fillRect(sx, sy, dotSize, dotSize);
    }

    // 6. Soft outer radial vignette mask to frame the illuminated stage without flattening it
    const vignette = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.34, cx, cy, Math.hypot(w, h) * 0.56);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(0.68, 'rgba(3, 6, 15, 0.14)');
    vignette.addColorStop(1, 'rgba(2, 4, 10, 0.54)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    // Apply rock-solid locked arena transform (zero shake, zero wobble)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // 4. Draw exiting flags with brief motion trail and subtle launch glow
    for (let i = 0; i < this.exitingFlags.length; i++) {
      const ef = this.exitingFlags[i];
      const sprite = flagCache.getSprite(ef.country.code);
      if (!sprite) continue;
      const baseAlpha = Math.max(0, ef.alpha);

      if (ef.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        const trailColor = ef.country.colors[0] || '#38bdf8';
        for (let tIdx = 0; tIdx < ef.trail.length - 1; tIdx++) {
          const p0 = ef.trail[tIdx];
          const p1 = ef.trail[tIdx + 1];
          const frac = (tIdx + 1) / ef.trail.length;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = trailColor;
          ctx.globalAlpha = baseAlpha * frac * 0.42;
          ctx.lineWidth = ef.r * 1.15 * frac;
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.translate(ef.x, ef.y);

      // Brief bright launch glow ring
      ctx.beginPath();
      ctx.arc(0, 0, ef.r * 1.28, 0, Math.PI * 2);
      ctx.fillStyle = ef.country.colors[0] || '#38bdf8';
      ctx.globalAlpha = baseAlpha * 0.28;
      ctx.fill();

      ctx.globalAlpha = baseAlpha;
      ctx.rotate(ef.angle);
      ctx.drawImage(sprite, -ef.r, -ef.r, ef.r * 2, ef.r * 2);
      ctx.restore();
    }

    // 5. Draw active flags inside arena
    const showLabels = this.flags.length <= 5 && this.flags.length > 0;
    for (let i = 0; i < this.flags.length; i++) {
      const f = this.flags[i];
      const sprite = flagCache.getSprite(f.country.code);
      if (!sprite) continue;

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.drawImage(sprite, -f.r, -f.r, f.r * 2, f.r * 2);

      if (f.hitFlash > 0.05) {
        ctx.beginPath();
        ctx.arc(0, 0, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(f.hitFlash * 0.35).toFixed(2)})`;
        ctx.fill();
      }
      ctx.restore();

      if (showLabels) {
        ctx.save();
        ctx.font = '700 13px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 4;
        ctx.fillText(f.country.name.toUpperCase(), f.x, f.y - f.r - 8);
        ctx.restore();
      }
    }

    // 6. Draw glowing rotating arena ring with single exit gap (fixed radius, smooth rotation only)
    this.renderArenaRing(ctx, dyn.gapDegrees, dyn.isShowdown, dyn.isAntiStuck);

    // 7. Draw particles & confetti
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.isConfetti) {
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private renderArenaRing(
    ctx: CanvasRenderingContext2D,
    gapDegrees: number,
    isShowdown: boolean,
    isAntiStuck: boolean
  ): void {
    const gapHalfRad = ((gapDegrees * Math.PI) / 180) / 2;
    const startAngle = this.ringAngle + gapHalfRad;
    const endAngle = this.ringAngle + Math.PI * 2 - gapHalfRad;

    const primaryColor = isShowdown
      ? '#f59e0b'
      : isAntiStuck
      ? '#34d399'
      : '#38bdf8';
    const coreColor = isShowdown ? '#fef3c7' : '#e0f2fe';

    ctx.save();
    ctx.lineCap = 'round';

    // Constant outer glow halo (zero pulsing/oscillation)
    ctx.beginPath();
    ctx.arc(0, 0, ARENA_RADIUS, startAngle, endAngle);
    ctx.strokeStyle = primaryColor;
    ctx.globalAlpha = isShowdown ? 0.28 : 0.22;
    ctx.lineWidth = WALL_THICKNESS + 14;
    ctx.stroke();

    // Mid neon ring
    ctx.beginPath();
    ctx.arc(0, 0, ARENA_RADIUS, startAngle, endAngle);
    ctx.strokeStyle = primaryColor;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = WALL_THICKNESS;
    ctx.stroke();

    // Crisp bright inner core line
    ctx.beginPath();
    ctx.arc(0, 0, ARENA_RADIUS, startAngle, endAngle);
    ctx.strokeStyle = coreColor;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Perimeter tick marks on outer rim so rotation is visually crisp
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 1.6;
    const tickCount = 36;
    for (let i = 0; i < tickCount; i++) {
      const a = this.ringAngle + (i / tickCount) * Math.PI * 2;
      const diff = Math.abs(normalizeAngle(a - this.ringAngle));
      if (diff <= gapHalfRad + 0.04) continue;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (ARENA_RADIUS + 8), Math.sin(a) * (ARENA_RADIUS + 8));
      ctx.lineTo(Math.cos(a) * (ARENA_RADIUS + 14), Math.sin(a) * (ARENA_RADIUS + 14));
      ctx.stroke();
    }

    // Bright exit-gate edge beacons
    for (const edgeAngle of [startAngle, endAngle]) {
      const gx = Math.cos(edgeAngle) * ARENA_RADIUS;
      const gy = Math.sin(edgeAngle) * ARENA_RADIUS;

      ctx.beginPath();
      ctx.arc(gx, gy, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = isShowdown ? '#fbbf24' : '#ffffff';
      ctx.globalAlpha = 0.95;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(gx, gy, 13, 0, Math.PI * 2);
      ctx.strokeStyle = primaryColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }
}
