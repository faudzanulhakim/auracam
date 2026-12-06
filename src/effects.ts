import type { EffectType, NormalizedPoint } from "./types";

const EFFECT_DURATION: Record<EffectType, number> = {
  rain: 4.8,
  hearts: 4.4,
  lasers: 4.8,
  thumbsup: 3.5,
  balloons: 4.6,
  confetti: 4.2,
  fireworks: 4.6,
};

interface RainParticle {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  width: number;
}

interface HeartParticle {
  x: number;
  y: number;
  delay: number;
  size: number;
  vx: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  tiltFreq: number;
  phase: number;
}

interface LaserBeam {
  baseAngle: number;
  sweepSpeed: number;
  sweepAmp: number;
  width: number;
  phase: number;
}

interface ThumbsUpParticle {
  x: number;
  y: number;
  delay: number;
  size: number;
  vy: number;
  phase: number;
}

interface BalloonParticle {
  x: number;
  y: number;
  delay: number;
  r: number;
  vy: number;
  sway: number;
  phase: number;
  color: string;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  rotSpeed: number;
  flipSpeed: number;
  color: string;
}

interface FireworkSpark {
  angle: number;
  speed: number;
  size: number;
  hueOffset: number;
}

interface FireworkBurst {
  cx: number;
  cy: number;
  delay: number;
  hue: number;
  sparks: FireworkSpark[];
}

type ActiveEffect =
  | { type: "rain"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: RainParticle[] }
  | { type: "hearts"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: HeartParticle[] }
  | { type: "lasers"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: LaserBeam[] }
  | { type: "thumbsup"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: ThumbsUpParticle[] }
  | { type: "balloons"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: BalloonParticle[] }
  | { type: "confetti"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: ConfettiParticle[] }
  | { type: "fireworks"; origin: NormalizedPoint; fromGesture: boolean; elapsed: number; duration: number; particles: FireworkBurst[] };

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function envelope(elapsed: number, duration: number, fadeIn = 0.42, fadeOut = 0.9): number {
  if (elapsed < 0 || elapsed > duration) return 0;
  if (elapsed < fadeIn) return easeOutCubic(elapsed / fadeIn);
  if (elapsed > duration - fadeOut) {
    const t = clamp((duration - elapsed) / fadeOut, 0, 1);
    return t * t * (3 - 2 * t);
  }
  return 1;
}

export class EffectsEngine {
  private active: ActiveEffect[] = [];
  private cloudSprite: HTMLCanvasElement | null;
  private heartSprite: HTMLCanvasElement | null;

  constructor() {
    this.cloudSprite = this.buildCloudSprite();
    this.heartSprite = this.buildHeartSprite();
  }

  hasBackgroundEffects(): boolean {
    return this.active.some((fx) => fx.type === "lasers" || fx.type === "fireworks");
  }

  private buildCloudSprite(): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 720;
    c.height = 260;
    const g = c.getContext("2d");
    if (!g) return null;

    const puffs: [number, number, number, number][] = [
      [140, 145, 92, 0.85],
      [235, 118, 112, 0.94],
      [360, 96, 128, 0.98],
      [485, 116, 112, 0.94],
      [580, 146, 88, 0.85],
      [295, 152, 98, 0.88],
      [430, 150, 98, 0.88],
    ];

    for (const [x, y, r, opacity] of puffs) {
      const grad = g.createRadialGradient(x, y - r * 0.25, r * 0.08, x, y, r);
      grad.addColorStop(0, `rgba(246, 248, 252, ${opacity})`);
      grad.addColorStop(0.58, `rgba(210, 216, 226, ${opacity * 0.92})`);
      grad.addColorStop(1, "rgba(150, 160, 175, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    const under = g.createLinearGradient(0, 140, 0, 245);
    under.addColorStop(0, "rgba(130, 140, 158, 0)");
    under.addColorStop(0.5, "rgba(105, 115, 132, 0.35)");
    under.addColorStop(1, "rgba(105, 115, 132, 0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = under;
    g.fillRect(0, 130, 720, 125);

    return c;
  }

  private buildHeartSprite(): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 160;
    const g = c.getContext("2d");
    if (!g) return null;

    g.translate(80, 84);
    const s = 92;

    g.shadowColor = "rgba(120, 8, 28, 0.35)";
    g.shadowBlur = 14;
    g.shadowOffsetY = 6;

    g.beginPath();
    g.moveTo(0, s * 0.36);
    g.bezierCurveTo(-s * 0.58, -s * 0.05, -s * 0.66, -s * 0.68, 0, -s * 0.3);
    g.bezierCurveTo(s * 0.66, -s * 0.68, s * 0.58, -s * 0.05, 0, s * 0.36);
    g.closePath();

    const grad = g.createRadialGradient(-s * 0.18, -s * 0.24, s * 0.06, 0, 0, s * 0.72);
    grad.addColorStop(0, "#ffa6b4");
    grad.addColorStop(0.32, "#ff3b52");
    grad.addColorStop(1, "#b80d28");
    g.fillStyle = grad;
    g.fill();

    g.shadowColor = "transparent";
    g.fillStyle = "rgba(255, 255, 255, 0.45)";
    g.beginPath();
    g.ellipse(-s * 0.21, -s * 0.22, s * 0.13, s * 0.075, -0.5, 0, Math.PI * 2);
    g.fill();

    return c;
  }

  trigger(
    type: EffectType,
    origin: NormalizedPoint = { x: 0.5, y: 0.5 },
    { fromGesture = false }: { fromGesture?: boolean } = {},
  ): void {
    const duration = EFFECT_DURATION[type];
    const existing = this.active.find((fx) => fx.type === type);

    if (fromGesture) {
      for (const fx of this.active) {
        if (fx.type !== type && fx.fromGesture) {
          fx.duration = Math.min(fx.duration, fx.elapsed + 0.35);
        }
      }
    }

    if (existing) {
      existing.duration = Math.max(existing.duration, existing.elapsed + duration * 0.72);
      existing.origin = origin;
      existing.fromGesture = existing.fromGesture || fromGesture;
      return;
    }

    const base = { origin, fromGesture, elapsed: 0, duration };
    switch (type) {
      case "rain":
        this.active.push({ ...base, type: "rain", particles: this.createRainParticles() });
        break;
      case "hearts":
        this.active.push({ ...base, type: "hearts", particles: this.createHeartParticles(origin) });
        break;
      case "lasers":
        this.active.push({ ...base, type: "lasers", particles: this.createLaserBeams() });
        break;
      case "thumbsup":
        this.active.push({ ...base, type: "thumbsup", particles: this.createThumbsUpParticles() });
        break;
      case "balloons":
        this.active.push({ ...base, type: "balloons", particles: this.createBalloonParticles() });
        break;
      case "confetti":
        this.active.push({ ...base, type: "confetti", particles: this.createConfettiParticles() });
        break;
      case "fireworks":
        this.active.push({ ...base, type: "fireworks", particles: this.createFireworkBursts() });
        break;
    }
  }

  keepAlive(type: EffectType): void {
    const fx = this.active.find((item) => item.type === type);
    if (fx) {
      fx.duration = Math.max(fx.duration, fx.elapsed + 1.1);
    }
  }

  release(type: EffectType, fadeSec = 0.55): void {
    const fx = this.active.find((item) => item.type === type && item.fromGesture);
    if (fx) {
      fx.duration = Math.min(fx.duration, fx.elapsed + fadeSec);
    }
  }

  private createRainParticles(): RainParticle[] {
    return Array.from({ length: 240 }, (_, i) => {
      const layer = i % 3;
      return {
        x: rand(0.1, 0.9),
        y: rand(0.08, 1.05),
        len: layer === 2 ? rand(48, 86) : layer === 1 ? rand(32, 56) : rand(20, 38),
        speed: layer === 2 ? rand(1.65, 2.2) : rand(1.1, 1.6),
        alpha: layer === 2 ? rand(0.45, 0.75) : rand(0.22, 0.44),
        width: layer === 2 ? 1.8 : 1.15,
      };
    });
  }

  private createHeartParticles(origin: NormalizedPoint): HeartParticle[] {
    const ox = clamp(origin?.x ?? 0.5, 0.25, 0.75);
    const oy = clamp(origin?.y ?? 0.54, 0.3, 0.66);
    return Array.from({ length: 16 }, (_, i) => ({
      x: ox + rand(-0.09, 0.09),
      y: oy + rand(-0.03, 0.05),
      delay: i * 0.1,
      size: rand(56, 98),
      vx: rand(-0.03, 0.03),
      vy: rand(0.13, 0.22),
      swayAmp: rand(0.01, 0.025),
      swayFreq: rand(1.7, 2.8),
      tiltFreq: rand(1.4, 2.4),
      phase: rand(0, Math.PI * 2),
    }));
  }

  private createLaserBeams(): LaserBeam[] {
    // 6 spotlight utama lebar (mengipas penuh termasuk samping bahu) + 6 sinar laser cepat multi-warna
    const mainAngles = [
      -Math.PI * 1.04,
      -Math.PI * 0.88,
      -Math.PI * 0.68,
      -Math.PI * 0.32,
      -Math.PI * 0.12,
      Math.PI * 0.04,
    ];
    const mainBeams = mainAngles.map((baseAngle, i) => ({
      baseAngle,
      sweepSpeed: (1.6 + i * 0.2) * (i % 2 === 0 ? 1 : -1),
      sweepAmp: 0.24,
      width: 0.105,
      phase: i * 1.15,
    }));
    const accentAngles = [
      -Math.PI * 0.96,
      -Math.PI * 0.78,
      -Math.PI * 0.58,
      -Math.PI * 0.42,
      -Math.PI * 0.22,
      -Math.PI * 0.04,
    ];
    const accentBeams = accentAngles.map((baseAngle, i) => ({
      baseAngle,
      sweepSpeed: (2.8 + i * 0.28) * (i % 2 === 0 ? -1 : 1),
      sweepAmp: 0.32,
      width: 0.028,
      phase: i * 1.7 + 0.6,
    }));
    return [...mainBeams, ...accentBeams];
  }

  private createThumbsUpParticles(): ThumbsUpParticle[] {
    return Array.from({ length: 16 }, (_, i) => ({
      x: rand(0.18, 0.82),
      y: rand(0.46, 0.72),
      delay: i * 0.06,
      size: rand(28, 46),
      vy: rand(0.2, 0.34),
      phase: rand(0, Math.PI * 2),
    }));
  }

  private createBalloonParticles(): BalloonParticle[] {
    const palette = ["#ff453a", "#ffd60a", "#30d158", "#0a84ff", "#ff375f", "#bf5af2"];
    return Array.from({ length: 18 }, (_, i) => ({
      x: rand(0.12, 0.88),
      y: rand(0.62, 0.82),
      delay: i * 0.05,
      r: rand(22, 36),
      vy: rand(0.22, 0.36),
      sway: rand(0.012, 0.03),
      phase: rand(0, Math.PI * 2),
      color: palette[i % palette.length],
    }));
  }

  private createConfettiParticles(): ConfettiParticle[] {
    const palette = ["#ff3b30", "#ffcc00", "#34c759", "#00c7be", "#007aff", "#ff2d55"];
    return Array.from({ length: 90 }, () => ({
      x: rand(0.04, 0.96),
      y: rand(-0.12, 0.14),
      vx: rand(-0.06, 0.06),
      vy: rand(0.22, 0.48),
      w: rand(7, 13),
      h: rand(10, 18),
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-5, 5),
      flipSpeed: rand(4, 8),
      color: palette[Math.floor(Math.random() * palette.length)],
    }));
  }

  private createFireworkBursts(): FireworkBurst[] {
    // 12 ledakan besar bertahap dengan roket peluncur & cincin ganda di seluruh latar belakang
    const hues = [42, 342, 192, 130, 18, 285, 54, 325, 165, 10, 48, 305];
    return Array.from({ length: 12 }, (_, i) => ({
      cx: rand(0.18, 0.82),
      cy: rand(0.16, 0.46),
      delay: i < 9 ? i * 0.3 : 2.7 + (i - 9) * 0.14,
      hue: hues[i % hues.length],
      sparks: Array.from({ length: 52 }, (__, j) => {
        const isInner = j >= 34;
        return {
          angle: ((j % 34) / (isInner ? 18 : 34)) * Math.PI * 2 + rand(-0.06, 0.06),
          speed: isInner ? rand(0.16, 0.28) : rand(0.32, 0.58),
          size: isInner ? rand(2.8, 4.4) : rand(3.5, 5.6),
          hueOffset: isInner ? 150 + rand(-18, 18) : rand(-18, 18),
        };
      }),
    }));
  }

  advance(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      fx.elapsed += dt;
      if (fx.elapsed >= fx.duration) {
        this.active.splice(i, 1);
      }
    }
  }

  drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    for (const fx of this.active) {
      const alpha = envelope(fx.elapsed, fx.duration);
      if (fx.type === "lasers") {
        ctx.save();
        this.drawLasers(ctx, w, h, fx, alpha);
        ctx.restore();
      } else if (fx.type === "fireworks") {
        ctx.save();
        this.drawFireworks(ctx, w, h, fx, alpha);
        ctx.restore();
      }
    }
  }

  drawForeground(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    for (const fx of this.active) {
      const alpha = envelope(fx.elapsed, fx.duration);
      ctx.save();
      switch (fx.type) {
        case "rain":
          this.drawRain(ctx, w, h, dt, fx, alpha);
          break;
        case "hearts":
          this.drawHearts(ctx, w, h, dt, fx, alpha);
          break;
        case "thumbsup":
          this.drawThumbsUp(ctx, w, h, dt, fx, alpha);
          break;
        case "balloons":
          this.drawBalloons(ctx, w, h, dt, fx, alpha);
          break;
        case "confetti":
          this.drawConfetti(ctx, w, h, dt, fx, alpha);
          break;
      }
      ctx.restore();
    }
  }

  private drawRain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    fx: Extract<ActiveEffect, { type: "rain" }>,
    alpha: number,
  ): void {
    ctx.fillStyle = `rgba(24, 30, 42, ${0.14 * alpha})`;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(232, 240, 250, 0.85)";
    ctx.lineCap = "round";

    // Batching per layer (3 stroke calls total, jauh lebih ringan dari 240 stroke calls)
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      ctx.lineWidth = layer === 2 ? 1.8 : 1.15;
      ctx.globalAlpha = (layer === 2 ? 0.62 : layer === 1 ? 0.38 : 0.22) * alpha;

      for (let i = layer; i < fx.particles.length; i += 3) {
        const p = fx.particles[i];
        p.y += p.speed * dt;
        if (p.y > 1.06) {
          p.y = rand(0.06, 0.14);
          p.x = rand(0.1, 0.9);
        }
        if (p.y < 0.08) continue;

        const px = p.x * w;
        const py = p.y * h;
        ctx.moveTo(px, py);
        ctx.lineTo(px - 1.5, py + p.len);
      }
      ctx.stroke();
    }

    if (this.cloudSprite) {
      const slide = easeOutCubic(clamp(fx.elapsed / 0.55, 0, 1));
      const bob = Math.sin(fx.elapsed * 1.15) * 3;
      const isPortrait = w < h;
      const cloudW = isPortrait ? w * 0.94 : Math.min(w * 0.85, Math.max(w * 0.58, 380));
      const cloudH = cloudW * (260 / 720);
      const cx = (w - cloudW) * 0.5;
      const topPad = isPortrait ? Math.max(44, h * 0.075) : 0;
      const cy = topPad - cloudH * 0.14 + (slide - 1) * 45 + bob;
      ctx.globalAlpha = alpha;
      ctx.drawImage(this.cloudSprite, cx, cy, cloudW, cloudH);
    }
  }

  private drawHearts(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    fx: Extract<ActiveEffect, { type: "hearts" }>,
    alpha: number,
  ): void {
    if (!this.heartSprite) return;
    const sizeScale = clamp(Math.min(w, h) / 720, 0.58, 1.15);

    for (const p of fx.particles) {
      const localT = fx.elapsed - p.delay;
      if (localT <= 0) continue;

      p.y -= p.vy * dt;
      p.x += p.vx * dt;

      const appear = clamp(localT / 0.25, 0, 1);
      const pop = easeOutBack(clamp(localT / 0.45, 0, 1));
      const grow = 0.82 + clamp(localT / 1.9, 0, 0.35);
      const swayX = Math.sin(localT * p.swayFreq + p.phase) * p.swayAmp;
      const tilt3D = 0.84 + 0.16 * Math.cos(localT * p.tiltFreq + p.phase);

      const x = (p.x + swayX) * w;
      const y = p.y * h;
      const topFade = p.y < 0.2 ? clamp(p.y / 0.2, 0, 1) : 1;

      const drawW = p.size * sizeScale * pop * grow * tilt3D;
      const drawH = p.size * sizeScale * pop * grow;

      ctx.globalAlpha = alpha * appear * topFade;
      ctx.drawImage(this.heartSprite, x - drawW * 0.5, y - drawH * 0.5, drawW, drawH);
    }
  }

  private drawLasers(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    fx: Extract<ActiveEffect, { type: "lasers" }>,
    alpha: number,
  ): void {
    // Siklus warna disko: Pink -> Oranye -> Hijau -> Cyan -> Pink
    const cycle = (fx.elapsed % 3.6) / 3.6;
    let mainHue: number;
    if (cycle < 0.3) {
      mainHue = 328 + (cycle / 0.3) * 60; // Pink -> Oranye
    } else if (cycle < 0.6) {
      mainHue = 28 + ((cycle - 0.3) / 0.3) * 95; // Oranye -> Hijau
    } else if (cycle < 0.82) {
      mainHue = 123 + ((cycle - 0.6) / 0.22) * 72; // Hijau -> Cyan
    } else {
      mainHue = 195 + ((cycle - 0.82) / 0.18) * 133; // Cyan -> Pink
    }
    mainHue = mainHue % 360;

    const beat = 0.82 + 0.18 * Math.sin(fx.elapsed * 9.0);
    const strobe = 0.85 + 0.15 * Math.sin(fx.elapsed * 18.0);

    // Latar ruangan meredup pekat agar sorot neon kontras maksimal
    ctx.fillStyle = `hsla(${mainHue}, 62%, 6%, ${0.74 * alpha})`;
    ctx.fillRect(0, 0, w, h);

    const isPortrait = w < h;
    const originX = w * 0.5;
    const originY = isPortrait ? h * 0.56 : h * 0.66;
    const reach = Math.hypot(w, h) * 1.2;

    ctx.globalCompositeOperation = "lighter";

    // Pijar sumber cahaya pusat lebar berdenyut mengikuti beat
    const coreRadius = Math.min(w, h) * 0.38 * beat;
    const coreGrad = ctx.createRadialGradient(originX, originY, 2, originX, originY, coreRadius);
    coreGrad.addColorStop(0, `rgba(255, 255, 255, ${0.98 * alpha})`);
    coreGrad.addColorStop(0.24, `hsla(${mainHue}, 100%, 74%, ${0.84 * alpha * beat})`);
    coreGrad.addColorStop(0.58, `hsla(${(mainHue + 52) % 360}, 98%, 54%, ${0.36 * alpha})`);
    coreGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(originX, originY, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    // Berkas spotlight & sinar laser menyapu multi-warna dari pusat belakang badan
    for (let i = 0; i < fx.particles.length; i++) {
      const beam = fx.particles[i];
      const isAccent = i >= 6;
      const angle = beam.baseAngle + Math.sin(fx.elapsed * beam.sweepSpeed + beam.phase) * beam.sweepAmp;
      const hueShift = isAccent ? 165 : (i % 3) * 48;
      const beamHue = (mainHue + hueShift) % 360;
      const spread = beam.width;

      const x1 = originX + Math.cos(angle - spread) * reach;
      const y1 = originY + Math.sin(angle - spread) * reach;
      const x2 = originX + Math.cos(angle + spread) * reach;
      const y2 = originY + Math.sin(angle + spread) * reach;

      const fanGrad = ctx.createLinearGradient(originX, originY, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
      fanGrad.addColorStop(0, `hsla(${beamHue}, 100%, 76%, ${(isAccent ? 0.52 : 0.44) * alpha * beat})`);
      fanGrad.addColorStop(0.48, `hsla(${beamHue}, 98%, 58%, ${(isAccent ? 0.24 : 0.18) * alpha})`);
      fanGrad.addColorStop(1, `hsla(${beamHue}, 95%, 50%, 0.02)`);

      ctx.fillStyle = fanGrad;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();

      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(x1, y1);
      ctx.moveTo(originX, originY);
      ctx.lineTo(x2, y2);

      ctx.strokeStyle = `hsla(${beamHue}, 100%, 68%, ${(isAccent ? 0.34 : 0.24) * alpha})`;
      ctx.lineWidth = isAccent ? 7 : 13;
      ctx.stroke();

      ctx.strokeStyle = `hsla(${beamHue}, 100%, 92%, ${(isAccent ? 0.78 : 0.58) * alpha * strobe})`;
      ctx.lineWidth = isAccent ? 2.4 : 3.2;
      ctx.stroke();
    }

    // 4 sinar laser menyilang dari sudut atas kiri & kanan seperti lampu panggung konser
    const cornerSpots = [
      { sx: w * 0.08, sy: h * 0.02, base: Math.PI * 0.34, amp: 0.24, speed: 2.3, hue: (mainHue + 185) % 360 },
      { sx: w * 0.08, sy: h * 0.02, base: Math.PI * 0.22, amp: 0.2, speed: -2.9, hue: (mainHue + 55) % 360 },
      { sx: w * 0.92, sy: h * 0.02, base: Math.PI * 0.66, amp: 0.24, speed: -2.3, hue: (mainHue + 185) % 360 },
      { sx: w * 0.92, sy: h * 0.02, base: Math.PI * 0.78, amp: 0.2, speed: 2.9, hue: (mainHue + 55) % 360 },
    ];
    for (let c = 0; c < cornerSpots.length; c++) {
      const spot = cornerSpots[c];
      const ang = spot.base + Math.sin(fx.elapsed * spot.speed + c * 1.4) * spot.amp;
      const ex = spot.sx + Math.cos(ang) * reach;
      const ey = spot.sy + Math.sin(ang) * reach;

      ctx.beginPath();
      ctx.moveTo(spot.sx, spot.sy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = `hsla(${spot.hue}, 100%, 66%, ${0.28 * alpha * beat})`;
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.strokeStyle = `hsla(${spot.hue}, 100%, 92%, ${0.72 * alpha * strobe})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Partikel kilau disko melayang di udara
    for (let m = 0; m < 14; m++) {
      const mx = ((Math.sin(m * 19.7 + fx.elapsed * 0.45) * 0.5 + 0.5) * 0.88 + 0.06) * w;
      const my = ((Math.cos(m * 13.3 + fx.elapsed * 0.38) * 0.5 + 0.5) * 0.72 + 0.08) * h;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(fx.elapsed * 4.5 + m * 2.1));
      const mHue = (mainHue + m * 27) % 360;
      ctx.fillStyle = `hsla(${mHue}, 100%, 82%, ${0.65 * alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(mx, my, 2.2 + (m % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawThumbsUp(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    fx: Extract<ActiveEffect, { type: "thumbsup" }>,
    alpha: number,
  ): void {
    const sizeScale = clamp(Math.min(w, h) / 720, 0.65, 1.15);
    for (const p of fx.particles) {
      const localT = fx.elapsed - p.delay;
      if (localT <= 0) continue;

      p.y -= p.vy * dt;
      const appear = clamp(localT / 0.25, 0, 1);
      const pop = easeOutBack(clamp(localT / 0.38, 0, 1));
      const x = (p.x + Math.sin(localT * 3 + p.phase) * 0.02) * w;
      const y = p.y * h;
      const fade = p.y < 0.16 ? clamp(p.y / 0.16, 0, 1) : 1;
      const sz = p.size * sizeScale;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha * appear * fade;

      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, sz * 0.75);
      grad.addColorStop(0, "rgba(255, 214, 10, 0.38)");
      grad.addColorStop(1, "rgba(10, 132, 255, 0.14)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.75, 0, Math.PI * 2);
      ctx.fill();

      const s = sz * 0.42;
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath();
      ctx.roundRect(-s * 0.55, -s * 0.1, s * 0.35, s * 0.68, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-s * 0.18, -s * 0.15, s * 0.75, s * 0.72, 6);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-s * 0.12, -s * 0.7, s * 0.3, s * 0.62, 6);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBalloons(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    fx: Extract<ActiveEffect, { type: "balloons" }>,
    alpha: number,
  ): void {
    const sizeScale = clamp(Math.min(w, h) / 720, 0.65, 1.15);
    for (const b of fx.particles) {
      const localT = fx.elapsed - b.delay;
      if (localT <= 0) continue;

      b.y -= b.vy * dt;
      const appear = clamp(localT / 0.3, 0, 1);
      const x = (b.x + Math.sin(localT * 2 + b.phase) * b.sway) * w;
      const y = b.y * h;
      const r = b.r * sizeScale;

      ctx.save();
      ctx.globalAlpha = alpha * appear;

      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y + r * 1.15);
      ctx.quadraticCurveTo(x + 8, y + r * 1.65, x - 4, y + r * 2.2);
      ctx.stroke();

      const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r * 1.2);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.25, b.color);
      grad.addColorStop(1, "#111111");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.88, r * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawConfetti(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    fx: Extract<ActiveEffect, { type: "confetti" }>,
    alpha: number,
  ): void {
    for (const c of fx.particles) {
      c.y += c.vy * dt;
      c.x += c.vx * dt;
      c.rot += c.rotSpeed * dt;
      const scaleY = Math.cos(fx.elapsed * c.flipSpeed + c.rot);

      ctx.save();
      ctx.translate(c.x * w, c.y * h);
      ctx.rotate(c.rot);
      ctx.scale(1, scaleY);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      ctx.restore();
    }
  }

  private drawFireworks(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    fx: Extract<ActiveEffect, { type: "fireworks" }>,
    alpha: number,
  ): void {
    // Langit malam pekat di belakang badan agar cahaya roket & ledakan kontras maksimal
    ctx.fillStyle = `rgba(4, 6, 16, ${0.68 * alpha})`;
    ctx.fillRect(0, 0, w, h);

    const scale = Math.min(w, h);
    ctx.globalCompositeOperation = "lighter";
    const launchDur = 0.32;

    for (const burst of fx.particles) {
      const sinceDelay = fx.elapsed - burst.delay;
      if (sinceDelay < -launchDur || sinceDelay > 2.2) continue;

      const bx = burst.cx * w;
      const by = burst.cy * h;

      // Fase 1: Roket meluncur cepat dari bawah sebelum meledak
      if (sinceDelay < 0) {
        const p = clamp((sinceDelay + launchDur) / launchDur, 0, 1);
        const eased = easeOutCubic(p);
        const startY = h * 0.98;
        const ry = startY + (by - startY) * eased;
        const tailY = startY + (by - startY) * Math.max(0, eased - 0.18);

        ctx.strokeStyle = `hsla(${burst.hue}, 100%, 78%, ${0.85 * alpha})`;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, tailY);
        ctx.lineTo(bx, ry);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * alpha})`;
        ctx.beginPath();
        ctx.arc(bx, ry, 3.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // Fase 2: Ledakan besar + kilatan langit + percikan ganda bercahaya
      const t = sinceDelay;
      const life = clamp(t / 2.2, 0, 1);
      const burstAlpha = alpha * (1 - life * life);

      if (t < 0.75) {
        const flashR = scale * 0.38 * easeOutCubic(clamp(t / 0.4, 0, 1));
        const flashA = (1 - t / 0.75) * 0.85 * alpha;
        const grad = ctx.createRadialGradient(bx, by, 2, bx, by, flashR);
        grad.addColorStop(0, `rgba(255, 255, 255, ${flashA})`);
        grad.addColorStop(0.28, `hsla(${burst.hue}, 100%, 68%, ${flashA * 0.75})`);
        grad.addColorStop(0.65, `hsla(${burst.hue}, 95%, 52%, ${flashA * 0.28})`);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, flashR, 0, Math.PI * 2);
        ctx.fill();
      }

      const drag = 1 - Math.exp(-t * 2.0);
      const gravity = 0.11 * t * t * scale;
      const tailT = Math.max(0, t - 0.14);
      const tailDrag = 1 - Math.exp(-tailT * 2.0);
      const tailGravity = 0.11 * tailT * tailT * scale;
      const flicker = t > 1.05 ? 0.55 + 0.45 * Math.sin(t * 42 + burst.cx * 25) : 1;

      ctx.lineCap = "round";
      for (let j = 0; j < burst.sparks.length; j++) {
        const s = burst.sparks[j];
        const distNow = s.speed * scale * 0.92 * drag;
        const distPrev = s.speed * scale * 0.92 * tailDrag;
        const sx = bx + Math.cos(s.angle) * distNow;
        const sy = by + Math.sin(s.angle) * distNow + gravity;
        const px = bx + Math.cos(s.angle) * distPrev;
        const py = by + Math.sin(s.angle) * distPrev + tailGravity;
        const hue = (burst.hue + s.hueOffset + 360) % 360;

        ctx.strokeStyle = `hsla(${hue}, 100%, 76%, ${burstAlpha * 0.92 * flicker})`;
        ctx.lineWidth = s.size * 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
    }
  }
}
