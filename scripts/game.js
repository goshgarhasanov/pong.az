// ════════════════════════════════════════════════════════════
//  Pong oyununun bütün məntiqi və canvas render-i
//  - Tam responsive: canvas-ın ölçüsünə uyğun proporsional rendering
//  - Heç bir letterbox yoxdur — bütün ekran istifadə olunur
//  - Top, raketlər, AI, qığılcımlar, ekran sarsıntısı
// ════════════════════════════════════════════════════════════

import { playPaddle, playWall, playScore } from "./sound.js";

// ───── Palitra (styles/style.css ilə eyni) ─────
const C = {
  bg:      "#04060f",
  tableHi: "#1a468f",
  tableMd: "#10306a",
  tableLo: "#081638",
  line:    "rgba(170, 210, 255, 0.55)",
  lineDim: "rgba(170, 210, 255, 0.18)",
  glowLine:"#7fbaff",
  ball:    "#ffffff",
  p1:   "#ffc43b", p1Hi: "#fff0b8", p1Lo: "#c97a00",
  p2:   "#ff3b6b", p2Hi: "#ffc2d1", p2Lo: "#a30e3a",
};
const TAU = Math.PI * 2;

// ───── Proporsional sabitlər ─────
// Canvas hündürlüyünə görə nisbətlər; faktiki piksel ölçüləri _resize-də hesablanır.
// Çubuqlar üfüqi (alt-üst), top şaquli yönlü hərəkət edir.
const PADDLE_W_RATIO      = 0.24;    // çubuğun uzunluğu (canvas_width × bu)
const PADDLE_H_RATIO      = 0.022;
const PADDLE_MARGIN_RATIO = 0.012;   // çubuqlar kənarın lap dibinə yapışır
const BALL_SIZE_RATIO     = 0.024;
const PADDLE_SPEED_RATIO  = 1.2;
const BALL_INIT_SPEED     = 0.45;
// Sürətin üst həddi YOXDUR — top sonsuza qədər artır, amma artım çox yavaşlayır.
// Diminishing returns: hər zərbədə inc = max(MIN, BASE - speedRatio × DAMPING)
const BALL_INC_BASE       = 1.050;   // başlanğıcda hər zərbə +5% (rahat hiss olunur)
const BALL_INC_MIN        = 1.015;   // yüksək sürətdə də hər zərbə +1.5% (heç vaxt sönmür)
const BALL_INC_DAMPING    = 0.015;   // sürətə görə zəifləmə
const SHAKE_DECAY = 0.86;

// ───── Yardımçı ─────
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
function rand(min, max) { return Math.random() * (max - min) + min; }

// ───── Paddle (raket) — üfüqi çubuq, x boyunca hərəkət edir ─────
class Paddle {
  constructor(side, game) {
    // "left" → bottom çubuq (oyunçu); "right" → top çubuq (AI / 2-ci)
    this.side = side;
    this.game = game;
    this.vx = 0;
    this.color = side === "left" ? C.p1 : C.p2;
    this.hi = side === "left" ? C.p1Hi : C.p2Hi;
    this.lo = side === "left" ? C.p1Lo : C.p2Lo;
    this.hit = 0; // zərbə anında parıltı (1 → 0)
    this.resize();
  }

  resize() {
    const W = this.game.W, H = this.game.H;
    const lenRatio = this._lenOverride ?? PADDLE_W_RATIO;
    this.w = Math.max(60, W * lenRatio);
    this.h = Math.max(8, H * PADDLE_H_RATIO);
    const margin = Math.max(12, H * PADDLE_MARGIN_RATIO);
    this.y = this.side === "left" ? H - margin - this.h : margin;
    if (this.x === undefined) this.x = (W - this.w) / 2;
    this.x = clamp(this.x, 0, W - this.w);
  }

  update(dt) {
    this.x += this.vx * dt;
    this.x = clamp(this.x, 0, this.game.W - this.w);
  }

  /** Toxunma → 1:1 izləmə. */
  snapTo(targetX) {
    const target = clamp(targetX - this.w / 2, 0, this.game.W - this.w);
    this.x = target;
    this.vx = 0;
  }

  setVelocity(direction) {
    // Klaviatura sürəti — game.options.paddleSpeed üzərindən idarə olunur.
    const speedRatio = this.game.options.paddleSpeed ?? PADDLE_SPEED_RATIO;
    this.vx = direction * speedRatio * this.game.W;
  }

  reset() {
    this.x = (this.game.W - this.w) / 2;
    this.vx = 0;
  }

  draw(ctx, t) {
    const { x, y, w, h } = this;
    const r = h / 2;
    const facing = this.side === "left" ? -1 : 1;   // topa baxan tərəf
    const g = this.game;

    // masaya düşən rəngli işıq
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const cx = x + w / 2, cy = y + h / 2 + facing * h * 1.2;
    ctx.translate(cx, cy);
    ctx.scale(1, 0.28);
    const pr = w * 0.8;
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, pr);
    pool.addColorStop(0, hexA(this.color, 0.2 + this.hit * 0.3));
    pool.addColorStop(0.5, hexA(this.color, 0.07 + this.hit * 0.1));
    pool.addColorStop(1, hexA(this.color, 0));
    ctx.fillStyle = pool;
    ctx.fillRect(-pr, -pr, pr * 2, pr * 2);
    ctx.restore();

    // kölgə
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    pill(ctx, x + 3, y + 7, w, h, r);
    ctx.fill();

    // gövdə — parlaq qradiyent + işıltı
    ctx.save();
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 18 + this.hit * 30;
    const body = ctx.createLinearGradient(0, y, 0, y + h);
    body.addColorStop(0, this.hi);
    body.addColorStop(0.45, this.color);
    body.addColorStop(1, this.lo);
    ctx.fillStyle = body;
    pill(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();

    // üst parıltı xətti
    ctx.save();
    pill(ctx, x, y, w, h, r);
    ctx.clip();
    const gloss = ctx.createLinearGradient(0, y, 0, y + h * 0.5);
    gloss.addColorStop(0, "rgba(255,255,255,0.75)");
    gloss.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gloss;
    ctx.fillRect(x + r * 0.6, y + 1.5, w - r * 1.2, h * 0.42);
    // üzərindən keçən işıq zolağı
    const sx = x + ((t * 0.35 + (this.side === "left" ? 0 : 0.5)) % 1.6 - 0.3) * w;
    const sweep = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0);
    sweep.addColorStop(0, "rgba(255,255,255,0)");
    sweep.addColorStop(0.5, "rgba(255,255,255,0.55)");
    sweep.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sweep;
    ctx.fillRect(sx - 40, y, 80, h);
    ctx.restore();

    // ağ isti nüvə — zərbə anında
    if (this.hit > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.hit;
      ctx.fillStyle = "#fff";
      pill(ctx, x + 4, y + h * 0.3, w - 8, h * 0.4, h * 0.2);
      ctx.fill();
      ctx.restore();
    }
    this.hit *= 0.88;
    void g;
  }
}

// ───── Top ─────
class Ball {
  constructor(game) {
    this.game = game;
    this.trail = [];
    this.lastHit = null;
    this.resize();
    this.reset();
  }

  resize() {
    this.size = Math.max(8, this.game.H * BALL_SIZE_RATIO);
  }

  reset(direction = Math.random() < 0.5 ? -1 : 1) {
    const W = this.game.W, H = this.game.H;
    this.x = W / 2 - this.size / 2;
    this.y = H / 2 - this.size / 2;
    const initRatio = this._initOverride ?? BALL_INIT_SPEED;
    this.speed = initRatio * H;
    this.lastHit = null;
    const angle = rand(-Math.PI / 5, Math.PI / 5);
    this.vy = direction * Math.cos(angle) * this.speed;
    this.vx = Math.sin(angle) * this.speed;
    this.trail = [];
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.trail.push({ x: this.x, y: this.y, life: 1 });
    if (this.trail.length > 26) this.trail.shift();
    for (const p of this.trail) p.life -= dt * 4;
  }

  /** Sol/sağ divara dəymə (yan divarlar). */
  bounceX() {
    this.vx = -this.vx;
    if (this.x < 0) this.x = 0;
    if (this.x + this.size > this.game.W) this.x = this.game.W - this.size;
  }

  /** Üfüqi çubuğa dəymə — bucağı çubuğun mərkəzinə nisbətən hesablanır. */
  bouncePaddle(paddle) {
    const ballCenter = this.x + this.size / 2;
    const paddleCenter = paddle.x + paddle.w / 2;
    const offset = (ballCenter - paddleCenter) / (paddle.w / 2); // [-1, 1]
    const bounceAngle = offset * (Math.PI / 3.4);

    // Diminishing returns — sürət artdıqca artım çox az olur, amma heç vaxt 0-a düşmür.
    const speedRatio = this.speed / this.game.H;
    const inc = Math.max(BALL_INC_MIN, BALL_INC_BASE - speedRatio * BALL_INC_DAMPING);
    this.speed = this.speed * inc;
    // "left" = bottom çubuq → top yuxarı qayıdır (vy mənfi)
    // "right" = top çubuq → top aşağı qayıdır (vy müsbət)
    const direction = paddle.side === "left" ? -1 : 1;
    this.lastHit = paddle.side;
    this.vy = direction * Math.cos(bounceAngle) * this.speed;
    this.vx = Math.sin(bounceAngle) * this.speed;

    // Topu çubuqdan kənara çıxar (yapışmasın)
    if (paddle.side === "left") this.y = paddle.y - this.size - 1;       // bottom
    else this.y = paddle.y + paddle.h + 1;                                // top
  }

  draw(ctx, withTrail = true) {
    const r = this.size / 2;
    const cx = this.x + r, cy = this.y + r;
    const tint = this.lastHit === "left" ? C.p1 : this.lastHit === "right" ? C.p2 : C.glowLine;
    const fast = clamp((this.speed / this.game.H - 0.4) / 1.2, 0, 1);

    // iz — rəngli, getdikcə nazikləşən lent
    if (withTrail && this.trail.length > 2) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      const n = this.trail.length;
      for (let i = 1; i < n; i++) {
        const a = this.trail[i - 1], b = this.trail[i];
        const k = i / n;
        ctx.strokeStyle = hexA(tint, 0.05 + k * (0.35 + fast * 0.3));
        ctx.lineWidth = Math.max(1, r * 2 * k * (0.9 + fast * 0.4));
        ctx.beginPath();
        ctx.moveTo(a.x + r, a.y + r);
        ctx.lineTo(b.x + r, b.y + r);
        ctx.stroke();
      }
      ctx.restore();
    }

    // kölgə
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.5, cy + r * 1.1, r * 1.05, r * 0.7, 0, 0, TAU);
    ctx.fill();

    // halo
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * (4 + fast * 2));
    halo.addColorStop(0, hexA(tint, 0.55));
    halo.addColorStop(1, hexA(tint, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (4 + fast * 2), 0, TAU);
    ctx.fill();
    ctx.restore();

    // kürə — parlaq, 3D
    const sphere = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    sphere.addColorStop(0, "#ffffff");
    sphere.addColorStop(0.55, "#eef3ff");
    sphere.addColorStop(1, "#9db4e6");
    ctx.save();
    ctx.shadowColor = tint;
    ctx.shadowBlur = 22;
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.38, r * 0.28, 0, TAU);
    ctx.fill();
  }
}

// ───── Effektlər: qığılcım, konfeti, şok dalğası, toz ─────
class Particle {
  constructor(x, y, color, opts = {}) {
    this.x = x;
    this.y = y;
    const angle = opts.angle ?? rand(0, TAU);
    const spread = opts.spread ?? TAU;
    const a = opts.angle !== undefined ? angle + rand(-spread / 2, spread / 2) : angle;
    const speed = rand(opts.min ?? 160, opts.max ?? 520);
    this.vx = Math.cos(a) * speed;
    this.vy = Math.sin(a) * speed;
    this.life = 1;
    this.decay = rand(1.2, 2.2) * (opts.slow ? 0.45 : 1);
    this.size = rand(1.5, 3.5) * (opts.scale ?? 1);
    this.color = color;
    this.kind = opts.kind || "spark";        // "spark" | "confetti"
    this.rot = rand(0, TAU);
    this.vr = rand(-10, 10);
    this.gravity = this.kind === "confetti" ? 260 : 60;
    // hündürlük (yalnız 3D görünüşdə istifadə olunur)
    this.z = opts.z ?? 4;
    this.vz = this.kind === "confetti" ? rand(500, 1100) : rand(60, 340);
  }
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const drag = this.kind === "confetti" ? 0.97 : 0.93;
    this.vx *= drag;
    this.vy *= drag;
    this.vy += this.gravity * dt;
    this.rot += this.vr * dt;
    this.life -= dt * this.decay;
    this.vz -= (this.kind === "confetti" ? 420 : 900) * dt;
    this.z += this.vz * dt;
    if (this.z < 0) { this.z = 0; this.vz *= -0.35; }
  }
  draw(ctx) {
    if (this.life <= 0) return;
    const a = clamp(this.life, 0, 1);
    if (this.kind === "confetti") {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rot);
      ctx.fillStyle = this.color;
      ctx.fillRect(-this.size * 1.6, -this.size * 0.8 * Math.abs(Math.cos(this.rot * 1.7)), this.size * 3.2, this.size * 1.6);
      ctx.restore();
      return;
    }
    // qığılcım — sürət istiqamətində uzanan işıq xətti
    const len = Math.min(26, Math.hypot(this.vx, this.vy) * 0.035) + this.size;
    const ang = Math.atan2(this.vy, this.vx);
    ctx.strokeStyle = hexA(this.color, a);
    ctx.lineWidth = this.size * a;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - Math.cos(ang) * len, this.y - Math.sin(ang) * len);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * 0.6 * a, 0, TAU);
    ctx.fill();
  }
}

class Ring {
  constructor(x, y, color, max = 90) {
    this.x = x; this.y = y; this.color = color;
    this.r = 4; this.max = max; this.life = 1;
  }
  update(dt) {
    this.r += (this.max - this.r) * Math.min(1, dt * 9);
    this.life -= dt * 2.4;
  }
  draw(ctx) {
    if (this.life <= 0) return;
    ctx.strokeStyle = hexA(this.color, this.life * 0.9);
    ctx.lineWidth = 3 * this.life + 0.5;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y, this.r, this.r * 0.55, 0, 0, TAU);
    ctx.stroke();
  }
}

class Mote {
  constructor(W, H) { this.reset(W, H, true); }
  reset(W, H, anywhere = false) {
    this.x = rand(0, W);
    this.y = anywhere ? rand(0, H) : H + 10;
    this.r = rand(0.6, 2.2);
    this.vy = -rand(6, 22);
    this.vx = rand(-6, 6);
    this.a = rand(0.15, 0.55);
    this.ph = rand(0, TAU);
  }
  update(dt, W, H) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.ph += dt * 2;
    if (this.y < -10) this.reset(W, H);
  }
  draw(ctx) {
    ctx.fillStyle = `rgba(190,220,255,${this.a * (0.6 + 0.4 * Math.sin(this.ph))})`;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fill();
  }
}

// ───── AI ─────
class AI {
  constructor(paddle, ball, difficulty = "medium") {
    this.paddle = paddle;
    this.ball = ball;
    this.difficulty = difficulty;
    this._jitter = 0;
    this._jitterTimer = 0;
  }

  setDifficulty(d) { this.difficulty = d; }

  update(dt) {
    const cfg = {
      easy:        { reactSpeed: 0.06, jitterAmp: 80,  predict: false, errChance: 0.20 },
      medium:      { reactSpeed: 0.12, jitterAmp: 35,  predict: false, errChance: 0.06 },
      hard:        { reactSpeed: 0.22, jitterAmp: 12,  predict: true,  errChance: 0.02 },
      impossible:  { reactSpeed: 0.42, jitterAmp: 0,   predict: true,  errChance: 0.0  },
    }[this.difficulty] || {};

    this._jitterTimer -= dt;
    if (this._jitterTimer <= 0) {
      this._jitter = rand(-cfg.jitterAmp, cfg.jitterAmp);
      this._jitterTimer = rand(0.4, 1.2);
    }

    // AI top çubuq — hədəf X mövqeyi (top yuxarı doğru gəlirsə proqnoz)
    let targetX;
    if (cfg.predict && this.ball.vy < 0) {
      targetX = this._predictBallX();
    } else {
      targetX = this.ball.x + this.ball.size / 2;
    }
    targetX += this._jitter;

    if (Math.random() < cfg.errChance) {
      targetX = this.paddle.x + this.paddle.w / 2;
    }

    const W = this.paddle.game.W;
    const target = clamp(targetX - this.paddle.w / 2, 0, W - this.paddle.w);
    this.paddle.x += (target - this.paddle.x) * cfg.reactSpeed;
  }

  /** Topun haradan keçəcəyini divar əks-sədası ilə proqnozlaşdırır (X). */
  _predictBallX() {
    const W = this.paddle.game.W;
    let x = this.ball.x;
    let y = this.ball.y;
    let vx = this.ball.vx;
    let vy = this.ball.vy;
    const targetY = this.paddle.y + this.paddle.h;  // top çubuğun aşağı kənarı
    let safety = 200;
    // Top yuxarı uçur (vy < 0); paddle.y-yə çatana qədər
    while (vy < 0 && y > targetY && safety-- > 0) {
      const stepY = Math.max(-8, targetY - y);
      const t = stepY / vy;
      x += vx * t;
      y += vy * t;
      if (x < 0) { x = -x; vx = -vx; }
      if (x + this.ball.size > W) { x = (W - this.ball.size) - (x + this.ball.size - W); vx = -vx; }
    }
    return x + this.ball.size / 2;
  }
}

// ───── Yardımçı: kapsul forması və rəng + alfa ─────
function pill(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
}

const _rgbCache = {};
function hexA(hex, a) {
  let c = _rgbCache[hex];
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = _rgbCache[hex] = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }
  return `rgba(${c},${a.toFixed(3)})`;
}

// ───── Game ─────
export class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.options = {
      mode: "pvc",
      difficulty: "medium",
      winScore: 7,
      sound: true,
      particles: true,
      shake: true,
      trail: true,
      ...options,
    };

    // Logical W/H — _resize-də canvas ölçüsünə bərabər təyin olunur
    this.W = 1280;
    this.H = 720;
    this.cssWidth = 0;
    this.cssHeight = 0;
    this.dpr = 1;

    // Əvvəl canvas ölçüsünü oxuyub W/H təyin edirik
    this._resize(/* skipPaddleResize */ true);

    this.left = new Paddle("left", this);
    this.right = new Paddle("right", this);
    this.ball = new Ball(this);
    this.ai = new AI(this.right, this.ball, this.options.difficulty);

    this.scoreLeft = 0;
    this.scoreRight = 0;
    this.particles = [];
    this.rings = [];
    this.motes = this.motes || [];
    this.time = 0;
    this.flashColor = "#ffffff";
    this._bg = null;
    this.shake = 0;
    this.flash = 0;
    this.state = "menu";
    this.scoredTimer = 0;
    this.winner = null;
    this.lastTs = 0;

    this.input = { up: false, down: false, leftUp: false, leftDown: false };
    this.touchX = { left: null, right: null };  // X mövqe (üfüqi çubuq)
    this._touchAnchor = null;                    // hassasiyet>1 üçün relative anchor

    this._onScore = options.onScore || (() => {});
    this._onGameOver = options.onGameOver || (() => {});

    this._loop = this._loop.bind(this);
    // Web-şriftlər yükləndikdən sonra fondakı loqonu yenidən çək
    document.fonts?.ready.then(() => { this._bg = null; });
    window.addEventListener("resize", () => this._resize());
    window.addEventListener("orientationchange", () => setTimeout(() => this._resize(), 100));
  }

  setOption(key, value) {
    this.options[key] = value;
    if (key === "difficulty") this.ai.setDifficulty(value);
    if (key === "paddleLen") {
      // Paddle-ı dərhal yenidən ölçülə (oyun ortasında)
      if (this.left)  { this.left._lenOverride = value; this.left.resize(); }
      if (this.right) { this.right._lenOverride = value; this.right.resize(); }
    }
    if (key === "ballSpeed" && this.ball) {
      this.ball._initOverride = value;
    }
    // paddleSpeed və sensitivity oyun döngüsündə birbaşa istifadə olunur
  }

  start() {
    this.state = "playing";
    this.scoreLeft = 0;
    this.scoreRight = 0;
    this.particles = [];
    this.left.reset();
    this.right.reset();
    this.ball.reset();
    this.lastTs = performance.now();
    if (!this._running) {
      this._running = true;
      requestAnimationFrame(this._loop);
    }
  }

  /** Menyuda çubuqlar yavaşca yellənir ki, səhnə canlı görünsün. */
  _idleDemo() {
    const t = this.time;
    const W = this.W;
    this.left.x = (W - this.left.w) / 2 + Math.sin(t * 0.8) * W * 0.18;
    this.right.x = (W - this.right.w) / 2 + Math.sin(t * 0.8 + 2.2) * W * 0.18;
  }

  /** Menyu arxasında boş court çəkmək üçün — oyun başlamır. */
  idle() {
    this.state = "menu";
    if (!this._running) {
      this._running = true;
      this.lastTs = performance.now();
      requestAnimationFrame(this._loop);
    }
  }

  pause() {
    if (this.state === "playing" || this.state === "scored") {
      this._pausedFrom = this.state;
      this.state = "paused";
    }
  }

  resume() {
    if (this.state === "paused") {
      this.state = this._pausedFrom || "playing";
      this.lastTs = performance.now();
    }
  }

  togglePause() {
    if (this.state === "playing") this.pause();
    else if (this.state === "paused") this.resume();
  }

  // ───── Resize — letterbox-suz, canvas tam ekran istifadə edir ─────
  _resize(skipPaddleResize = false) {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssWidth = rect.width;
    this.cssHeight = rect.height;
    this.canvas.width = Math.max(1, Math.floor(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * this.dpr));

    // Logical W/H = CSS pixel ölçüsü (1:1 mapping, heç bir letterbox yoxdur)
    this.W = Math.max(320, rect.width);
    this.H = Math.max(240, rect.height);
    this._bg = null; // fon yenidən çəkilsin
    this.motes = Array.from({ length: Math.round(this.W * this.H / 26000) }, () => new Mote(this.W, this.H));

    // Paddle/ball ölçülərini yenidən hesabla
    if (!skipPaddleResize) {
      if (this.left) this.left.resize();
      if (this.right) this.right.resize();
      if (this.ball) this.ball.resize();
    }
  }

  // ───── Toxunma giriş — barmağın X mövqeyinə görə çubuq hərəkəti ─────
  // Hassasiyet (1.0 = barmaq mövqesi = çubuq, >1 = çubuq daha çevik) — relative drag.
  setTouchX(side, cssX) {
    const sens = this.options.sensitivity ?? 1.0;
    if (Math.abs(sens - 1.0) < 0.01) {
      // 1:1 — birbaşa snap (klassik)
      this.touchX[side] = clamp(cssX, 0, this.W);
      this._touchAnchor = null;
      return;
    }
    // >1 və ya <1 hassasiyet — relative drag rejimi
    if (!this._touchAnchor) this._touchAnchor = {};
    if (this._touchAnchor[side] === undefined || this.touchX[side] === null) {
      const paddle = side === "left" ? this.left : this.right;
      this._touchAnchor[side] = { fingerX: cssX, paddleX: paddle.x + paddle.w / 2 };
      this.touchX[side] = paddle.x + paddle.w / 2;
    }
    const anchor = this._touchAnchor[side];
    const delta = (cssX - anchor.fingerX) * sens;
    this.touchX[side] = clamp(anchor.paddleX + delta, 0, this.W);
  }
  /** Ekran nöqtəsi → məntiqi X (3D-də perspektivə görə hesablanır). */
  pointerToX(clientX, clientY) {
    if (this.r3d && this.options.view === "3d") return this.r3d.pointerToX(clientX, clientY);
    return null;
  }

  // Geriyə uyğunluq üçün — köhnə main.js setTouchY çağırır; X kimi qəbul edirik
  setTouchY(side, cssX) { this.setTouchX(side, cssX); }

  clearTouch(side) {
    this.touchX[side] = null;
    if (this._touchAnchor) delete this._touchAnchor[side];
  }

  setInput(key, isDown) {
    this.input[key] = isDown;
  }

  _updatePaddles(dt) {
    // Bottom çubuq (left = oyunçu, ən aşağıda)
    if (this.touchX.left !== null) {
      this.left.snapTo(this.touchX.left);
    } else {
      let dir = 0;
      // input.up/down klaviatura mapping-i — sol/sağ kimi şərh olunur
      if (this.input.leftUp) dir -= 1;
      if (this.input.leftDown) dir += 1;
      if (this.options.mode !== "pvp") {
        if (this.input.up) dir -= 1;
        if (this.input.down) dir += 1;
      }
      this.left.setVelocity(dir);
      this.left.update(dt);
    }

    // Top çubuq (right = AI və ya 2-ci insan, ən yuxarıda)
    if (this.options.mode === "pvp") {
      if (this.touchX.right !== null) {
        this.right.snapTo(this.touchX.right);
      } else {
        let dir = 0;
        if (this.input.up) dir -= 1;
        if (this.input.down) dir += 1;
        this.right.setVelocity(dir);
        this.right.update(dt);
      }
    } else {
      this.ai.update(dt);
    }
  }

  _updateBall(dt) {
    this.ball.update(dt);
    const H = this.H, W = this.W;

    // Sol/sağ divar (yan divarlar)
    if (this.ball.x <= 0 || this.ball.x + this.ball.size >= W) {
      this.ball.bounceX();
      playWall();
      if (this.options.particles) {
        const wx = this.ball.x < W / 2 ? 0 : W;
        this._spark(wx, this.ball.y + this.ball.size / 2, C.glowLine, 10, { angle: wx === 0 ? 0 : Math.PI, spread: 2.2 });
      }
      if (this.options.shake) this.shake = Math.max(this.shake, 4);
    }

    // Üfüqi çubuq toqquşması
    const speedRel = this.ball.speed / this.H * 10;
    if (this._collidePaddle(this.left)) {           // bottom çubuq
      this.ball.bouncePaddle(this.left);
      playPaddle(speedRel);
      this._impact(this.left, this.ball.y);
    } else if (this._collidePaddle(this.right)) {   // top çubuq
      this.ball.bouncePaddle(this.right);
      playPaddle(speedRel);
      this._impact(this.right, this.ball.y + this.ball.size);
    }

    // Qol — top alt/üst kənardan keçirsə
    if (this.ball.y + this.ball.size < 0) {
      // Top yuxarıdan çıxıb → bottom (left) qol vurdu
      this._scored("left");
    } else if (this.ball.y > H) {
      // Top aşağıdan çıxıb → top (right) qol vurdu
      this._scored("right");
    }
  }

  _collidePaddle(paddle) {
    return (
      this.ball.x < paddle.x + paddle.w &&
      this.ball.x + this.ball.size > paddle.x &&
      this.ball.y < paddle.y + paddle.h &&
      this.ball.y + this.ball.size > paddle.y
    );
  }

  _scored(who) {
    if (who === "left") this.scoreLeft += 1;
    else this.scoreRight += 1;
    playScore();
    this._onScore(who, this.scoreLeft, this.scoreRight);

    if (this.options.shake) this.shake = 20;
    this.flash = 0.7;
    this.flashColor = who === "left" ? C.p1 : C.p2;
    // qol partlayışı — topun çıxdığı kənarda
    const gx = clamp(this.ball.x + this.ball.size / 2, 20, this.W - 20);
    const gy = who === "left" ? 0 : this.H;
    const color = who === "left" ? C.p1 : C.p2;
    this.rings.push(new Ring(gx, gy, color, this.W * 0.35));
    if (this.options.particles) {
      this._spark(gx, gy, color, 46, { angle: who === "left" ? Math.PI / 2 : -Math.PI / 2, spread: 2.6, min: 200, max: 760 });
    }

    // Oyun bitdi?
    if (this.scoreLeft >= this.options.winScore) {
      this.winner = "left";
      this.state = "gameover";
      this._confetti();
      this._onGameOver("left");
      return;
    }
    if (this.scoreRight >= this.options.winScore) {
      this.winner = "right";
      this.state = "gameover";
      this._confetti();
      this._onGameOver("right");
      return;
    }

    // Növbəti raund üçün topu sıfırla
    this.state = "scored";
    this.scoredTimer = 0.9;
    this.lastScorer = who;
    this.ball.reset(who === "left" ? 1 : -1);
  }

  _spark(x, y, color, count, opts) {
    for (let i = 0; i < count; i++) this.particles.push(new Particle(x, y, color, opts));
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
  }

  _impact(paddle, y) {
    const x = this.ball.x + this.ball.size / 2;
    const up = paddle.side === "left";
    paddle.hit = 1;
    this.rings.push(new Ring(x, y, paddle.color, Math.max(60, paddle.w * 0.45)));
    if (this.options.particles) {
      this._spark(x, y, paddle.color, 26, { angle: up ? -Math.PI / 2 : Math.PI / 2, spread: 2.4 });
      this._spark(x, y, "#ffffff", 8, { angle: up ? -Math.PI / 2 : Math.PI / 2, spread: 1.4, max: 380 });
    }
    if (this.options.shake) this.shake = Math.max(this.shake, 9);
    this.flash = 0.25;
    this.flashColor = paddle.color;
  }

  _confetti() {
    if (!this.options.particles) return;
    const cols = [C.p1, C.p1Hi, C.p2, C.p2Hi, "#ffffff", C.glowLine, "#3ee08f"];
    for (let i = 0; i < 160; i++) {
      const fromLeft = i % 2 === 0;
      this.particles.push(new Particle(fromLeft ? 0 : this.W, this.H * 0.9, cols[i % cols.length], {
        kind: "confetti", angle: fromLeft ? -Math.PI / 3 : -Math.PI * 2 / 3, spread: 0.9,
        min: 400, max: 1100, scale: 2.2, slow: true,
      }));
    }
  }

  /** Statik fon: masa, işıq, xətlər, su nişanı — yalnız ölçü dəyişəndə çəkilir. */
  _buildBg() {
    const W = this.W, H = this.H, dpr = this.dpr;
    const c = document.createElement("canvas");
    c.width = Math.ceil(W * dpr);
    c.height = Math.ceil(H * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);

    // masa — mərkəzdən işıqlanan buz-mavi səth
    const base = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    base.addColorStop(0, C.tableHi);
    base.addColorStop(0.55, C.tableMd);
    base.addColorStop(1, C.tableLo);
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    // incə altıbucaqlı tekstura
    const s = 26, hh = s * Math.sqrt(3) / 2;
    g.strokeStyle = "rgba(160, 200, 255, 0.045)";
    g.lineWidth = 1;
    g.beginPath();
    for (let row = 0, y = 0; y < H + hh; row++, y += hh) {
      for (let x = (row % 2) * s * 0.75; x < W + s; x += s * 1.5) {
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3;
          const px = x + Math.cos(a) * s / 2, py = y + Math.sin(a) * s / 2;
          k === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
        }
        g.closePath();
      }
    }
    g.stroke();

    // yarıların rəngli işığı — oyunçu (aşağı) qızılı, rəqib (yuxarı) qırmızı
    const warm = g.createLinearGradient(0, H, 0, H * 0.55);
    warm.addColorStop(0, hexA(C.p1, 0.16));
    warm.addColorStop(1, hexA(C.p1, 0));
    g.fillStyle = warm;
    g.fillRect(0, H * 0.55, W, H * 0.45);
    const cool = g.createLinearGradient(0, 0, 0, H * 0.45);
    cool.addColorStop(0, hexA(C.p2, 0.14));
    cool.addColorStop(1, hexA(C.p2, 0));
    g.fillStyle = cool;
    g.fillRect(0, 0, W, H * 0.45);

    // su nişanı loqo
    const fs = Math.min(W * 0.16, H * 0.2);
    g.font = `${fs}px "Racing Sans One", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "rgba(170, 210, 255, 0.045)";
    g.fillText("PONG.az", W / 2, H / 2 + fs * 0.02);

    // xətlər — işıldayan
    g.save();
    g.shadowColor = C.glowLine;
    g.shadowBlur = 12;
    g.strokeStyle = C.line;
    g.lineWidth = 2;
    const inset = 8;
    g.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    g.setLineDash([14, 12]);
    g.beginPath();
    g.moveTo(inset + 8, H / 2);
    g.lineTo(W - inset - 8, H / 2);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = C.lineDim;
    g.beginPath();
    g.moveTo(W / 2, inset);
    g.lineTo(W / 2, H - inset);
    g.stroke();
    const cr = Math.min(W, H) * 0.12;
    g.strokeStyle = C.line;
    g.beginPath();
    g.arc(W / 2, H / 2, cr, 0, TAU);
    g.stroke();
    g.fillStyle = "#cfe4ff";
    g.beginPath();
    g.arc(W / 2, H / 2, 4, 0, TAU);
    g.fill();
    g.restore();

    // parlaq örtük (şüşə/buz əksi) + vinyet
    const gloss = g.createLinearGradient(0, 0, W * 0.6, H);
    gloss.addColorStop(0, "rgba(255,255,255,0.07)");
    gloss.addColorStop(0.35, "rgba(255,255,255,0)");
    g.fillStyle = gloss;
    g.fillRect(0, 0, W, H);
    const vig = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,10,0.6)");
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);

    this._bg = c;
  }

  // ───── Render — letterbox-suz, full-screen ─────
  _draw() {
    const ctx = this.ctx;
    const W = this.W, H = this.H, t = this.time;
    if (!this._bg) this._buildBg();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    ctx.drawImage(this._bg, 0, 0, W, H);

    // hərəkət edən projektor işıqları
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 2; i++) {
      const lx = W * (0.5 + Math.sin(t * 0.23 + i * 2.6) * 0.42);
      const ly = H * (0.5 + Math.cos(t * 0.17 + i * 1.7) * 0.36);
      const lr = Math.max(W, H) * 0.42;
      const spot = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
      spot.addColorStop(0, i ? "rgba(120,170,255,0.10)" : "rgba(160,210,255,0.08)");
      spot.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);
    }
    // havada üzən toz
    for (const m of this.motes) m.draw(ctx);
    ctx.restore();

    // şok dalğaları
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const r of this.rings) r.draw(ctx);
    ctx.restore();

    // top
    if (this.state !== "gameover" && this.state !== "menu") {
      this.ball.draw(ctx, this.options.trail);
    }

    // çubuqlar
    this.left.draw(ctx, t);
    this.right.draw(ctx, t);

    // qığılcımlar
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.particles) if (p.kind !== "confetti") p.draw(ctx);
    ctx.restore();
    for (const p of this.particles) if (p.kind === "confetti") p.draw(ctx);

    // "+1"
    if (this.state === "scored" && this.lastScorer) {
      const k = clamp(this.scoredTimer / 0.9, 0, 1);
      const pop = 1 + Math.sin((1 - k) * Math.PI) * 0.25;
      const fs = Math.round(clamp(Math.min(W, H) * 0.12, 34, 96) * pop);
      const color = this.lastScorer === "left" ? C.p1 : C.p2;
      const cy = this.lastScorer === "left" ? H * 0.72 : H * 0.28;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.font = `${fs}px "Racing Sans One", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = color;
      ctx.shadowBlur = 30;
      const grad = ctx.createLinearGradient(0, cy - fs / 2, 0, cy + fs / 2);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.5, color);
      grad.addColorStop(1, this.lastScorer === "left" ? C.p1Lo : C.p2Lo);
      ctx.fillStyle = grad;
      ctx.fillText("+1", W / 2, cy);
      ctx.restore();
    }

    // rəngli işıq çaxması
    if (this.flash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = hexA(this.flashColor, this.flash * 0.16);
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.restore();

    this.shake *= SHAKE_DECAY;
    if (this.shake < 0.3) this.shake = 0;
    this.flash *= 0.88;
  }

  // ───── Loop ─────
  _loop(ts) {
    if (!this._running) return;
    let dt = (ts - this.lastTs) / 1000;
    if (dt > 0.05) dt = 0.05; // tab dayandığına qarşı qoruma
    this.lastTs = ts;

    if (this.state === "playing") {
      this._updatePaddles(dt);
      this._updateBall(dt);
    } else if (this.state === "scored") {
      this._updatePaddles(dt);
      this.scoredTimer -= dt;
      if (this.scoredTimer <= 0) this.state = "playing";
    }

    // Effektləri yenilə (həmişə — menyuda da canlı qalsın)
    this.time += dt;
    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter((p) => p.life > 0 && p.y < this.H + 60);
    for (const r of this.rings) r.update(dt);
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const m of this.motes) m.update(dt, this.W, this.H);
    if (this.state === "menu" || this.state === "gameover") this._idleDemo(dt);

    if (this.r3d && this.options.view === "3d") {
      try {
        this.r3d.render(this, dt);
      } catch (err) {
        console.error("3D render failed, falling back to 2D", err);
        this.r3d = null;
        this.onRendererLost?.();
        this._draw();
      }
    } else {
      this._draw();
    }
    requestAnimationFrame(this._loop);
  }
}
