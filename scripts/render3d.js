// ════════════════════════════════════════════════════════════
//  3D görüntüləmə (Three.js) — fizika game.js-də qalır.
//  Məntiqi koordinatlar (piksel, W×H) → dünya: masa TL vahid uzunluqda,
//  x sağa, z oyunçuya doğru, y yuxarı.
// ════════════════════════════════════════════════════════════

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const TL = 20;              // masanın uzunluğu (dünya vahidi)
const PADDLE_HEIGHT = 0.8;  // çubuğun hündürlüyü
const MAX_SPARKS = 900;
const MAX_CONFETTI = 400;
const TRAIL = 26;

const COL = {
  p1: 0xffc43b, p2: 0xff3b6b, ice: 0x6fb6ff, white: 0xffffff,
};

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,0.65)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textTexture(text, color, dark) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d");
  g.font = `200px "Racing Sans One", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = 40;
  const grad = g.createLinearGradient(0, 40, 0, 220);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.5, color);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.fillText(text, 256, 130);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Masanın üz teksturası — buz-mavi səth, altıbucaqlar, xətlər, loqo. */
function tableTexture(TW, maxAniso) {
  const px = 2048;
  const w = px, h = Math.round(Math.min(4096, px * TL / TW));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const u = w / TW; // piksel / dünya vahidi

  const base = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  base.addColorStop(0, "#1d4c9a");
  base.addColorStop(0.55, "#11316d");
  base.addColorStop(1, "#081638");
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  const s = u * 0.9, hh = s * Math.sqrt(3) / 2;
  g.strokeStyle = "rgba(160, 200, 255, 0.06)";
  g.lineWidth = 2;
  g.beginPath();
  for (let row = 0, y = 0; y < h + hh; row++, y += hh) {
    for (let x = (row % 2) * s * 0.75; x < w + s; x += s * 1.5) {
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3;
        const px2 = x + Math.cos(a) * s / 2, py2 = y + Math.sin(a) * s / 2;
        k === 0 ? g.moveTo(px2, py2) : g.lineTo(px2, py2);
      }
      g.closePath();
    }
  }
  g.stroke();

  const warm = g.createLinearGradient(0, h, 0, h * 0.55);
  warm.addColorStop(0, "rgba(255,196,59,0.20)");
  warm.addColorStop(1, "rgba(255,196,59,0)");
  g.fillStyle = warm;
  g.fillRect(0, h * 0.55, w, h * 0.45);
  const cool = g.createLinearGradient(0, 0, 0, h * 0.45);
  cool.addColorStop(0, "rgba(255,59,107,0.18)");
  cool.addColorStop(1, "rgba(255,59,107,0)");
  g.fillStyle = cool;
  g.fillRect(0, 0, w, h * 0.45);

  const fs = Math.min(w * 0.17, h * 0.2);
  g.font = `${fs}px "Racing Sans One", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "rgba(170, 210, 255, 0.07)";
  g.fillText("PONG.az", w / 2, h / 2);

  g.save();
  g.shadowColor = "#7fbaff";
  g.shadowBlur = u * 0.35;
  g.strokeStyle = "rgba(200, 225, 255, 0.85)";
  g.lineWidth = u * 0.07;
  const ins = u * 0.3;
  g.strokeRect(ins, ins, w - ins * 2, h - ins * 2);
  g.setLineDash([u * 0.55, u * 0.45]);
  g.beginPath();
  g.moveTo(ins, h / 2);
  g.lineTo(w - ins, h / 2);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = "rgba(200, 225, 255, 0.25)";
  g.beginPath();
  g.moveTo(w / 2, ins);
  g.lineTo(w / 2, h - ins);
  g.stroke();
  g.strokeStyle = "rgba(200, 225, 255, 0.75)";
  g.beginPath();
  g.arc(w / 2, h / 2, Math.min(w, h) * 0.12, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#d8e8ff";
  g.beginPath();
  g.arc(w / 2, h / 2, u * 0.12, 0, Math.PI * 2);
  g.fill();
  g.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050d);
    this.scene.fog = new THREE.Fog(0x03050d, 40, 110);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);

    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.55, 0.7);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.ray = new THREE.Raycaster();
    this.glow = glowTexture();
    this.W = this.H = 0;
    this.cssW = this.cssH = 0;
    this.time = 0;

    this._buildArena();
    this._buildActors();
  }

  // ───── Statik arena ─────
  _buildArena() {
    const s = this.scene;

    s.add(new THREE.HemisphereLight(0x8fb6ff, 0x05070f, 0.55));

    const key = this.key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(8, 34, 14);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -30; key.shadow.camera.right = 30;
    key.shadow.camera.top = 30;   key.shadow.camera.bottom = -30;
    key.shadow.camera.near = 1;   key.shadow.camera.far = 90;
    key.shadow.bias = -0.0004;
    key.shadow.radius = 4;
    s.add(key);

    this.spots = [0x6fb6ff, 0xb070ff].map((c, i) => {
      const sp = new THREE.SpotLight(c, 420, 90, 0.32, 0.7, 1.6);
      sp.position.set(i ? 18 : -18, 26, i ? -10 : 10);
      s.add(sp);
      s.add(sp.target);
      return sp;
    });

    // döşəmə + işıqlı tor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshStandardMaterial({ color: 0x060a1a, roughness: 0.55, metalness: 0.5 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.4;
    floor.receiveShadow = true;
    s.add(floor);
    const grid = new THREE.GridHelper(500, 125, 0x1d3f86, 0x0c1a3c);
    grid.position.y = -2.39;
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
    s.add(grid);

    this.pillars = [];

    // arxa fonda arena işıqları (uzaq divar)
    const wc = document.createElement("canvas");
    wc.width = 1024; wc.height = 256;
    const wg = wc.getContext("2d");
    const blobs = [["255,196,59", 0.18], ["111,182,255", 0.35], ["255,59,107", 0.5], ["111,182,255", 0.65], ["255,196,59", 0.82]];
    for (const [rgb, x] of blobs) {
      const gr = wg.createRadialGradient(x * 1024, 150, 0, x * 1024, 150, 220);
      gr.addColorStop(0, `rgba(${rgb},0.55)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      wg.fillStyle = gr;
      wg.fillRect(0, 0, 1024, 256);
    }
    for (let i = 0; i < 160; i++) { // uzaq tamaşaçı işıqları
      wg.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`;
      wg.fillRect(Math.random() * 1024, 120 + Math.random() * 120, 2, 2);
    }
    const wt = new THREE.CanvasTexture(wc);
    wt.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 55),
      new THREE.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false, fog: false }),
    );
    wall.position.set(0, 14, -70);
    s.add(wall);

    // havada üzən toz
    const n = 420;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 80;
      pos[i * 3 + 1] = Math.random() * 24 - 2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({
      color: 0xa9cdff, size: 0.18, map: this.glow, transparent: true, opacity: 0.55,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.add(this.dust);

    this.table = new THREE.Group();
    s.add(this.table);
  }

  /** Masa ekran nisbətindən asılıdır — ölçü dəyişəndə yenidən qurulur. */
  _buildTable(TW) {
    const g = this.table;
    for (const ch of [...g.children]) {
      g.remove(ch);
      ch.geometry?.dispose();
      [].concat(ch.material || []).forEach((m) => { m.map?.dispose(); m.dispose(); });
    }
    const tex = tableTexture(TW, this.renderer.capabilities.getMaxAnisotropy());
    const top = new THREE.MeshPhysicalMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.28,
      roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.18,
    });
    const frame = new THREE.MeshStandardMaterial({ color: 0x0b1330, roughness: 0.35, metalness: 0.8 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.5, TL), [frame, frame, top, frame, frame, frame]);
    slab.position.y = -0.25;
    slab.receiveShadow = true;
    g.add(slab);

    // işıldayan yan relslər (top bunlardan sıçrayır)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x0d2a66, emissive: 0x3d8bff, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4,
    });
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.55, TL + 0.4, 3, 0.15), railMat);
      rail.position.set(sx * (TW / 2 + 0.2), 0.12, 0);
      rail.castShadow = true;
      g.add(rail);
    }
    // qol xətləri — oyunçu tərəfi qızılı, rəqib tərəfi qırmızı
    for (const [z, c] of [[TL / 2, COL.p1], [-TL / 2, COL.p2]]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(TW + 0.8, 0.08, 0.14),
        new THREE.MeshBasicMaterial({ color: c }),
      );
      strip.position.set(0, -0.02, z);
      g.add(strip);
    }
    // postament
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(TW * 0.86, 1.9, TL * 0.86),
      new THREE.MeshStandardMaterial({ color: 0x070c20, roughness: 0.4, metalness: 0.85 }),
    );
    base.position.y = -1.45;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const under = new THREE.Mesh(
      new THREE.BoxGeometry(TW * 0.87, 0.06, TL * 0.87),
      new THREE.MeshBasicMaterial({ color: 0x3d8bff }),
    );
    under.position.y = -0.55;
    g.add(under);
  }

  // ───── Hərəkət edən obyektlər ─────
  _buildActors() {
    const s = this.scene;
    const paddle = (color) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color, emissive: color, emissiveIntensity: 0.35,
        roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      mesh.castShadow = true;
      mesh.userData.key = "";
      const light = new THREE.PointLight(color, 7, 12, 1.4);
      s.add(mesh, light);
      return { mesh, light, mat };
    };
    this.pl = paddle(COL.p1);
    this.pr = paddle(COL.p2);

    const ballMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9,
      roughness: 0.12, clearcoat: 1,
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), ballMat);
    this.ball.castShadow = true;
    this.ballLight = new THREE.PointLight(COL.ice, 16, 9, 1.6);
    this.ballHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: COL.ice, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.add(this.ball, this.ballLight, this.ballHalo);

    this.trail = Array.from({ length: TRAIL }, () => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      sp.visible = false;
      s.add(sp);
      return sp;
    });

    const mkPoints = (max, additive, size) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(max * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(max * 3), 3));
      geo.setDrawRange(0, 0);
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        size, vertexColors: true, transparent: true, depthWrite: false,
        map: additive ? this.glow : null,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      pts.frustumCulled = false;
      s.add(pts);
      return pts;
    };
    this.sparks = mkPoints(MAX_SPARKS, true, 0.32);
    this.confetti = mkPoints(MAX_CONFETTI, false, 0.3);

    this.rings = Array.from({ length: 12 }, () => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1, 72),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      s.add(m);
      return m;
    });

    this.plus = {
      left: textTexture("+1", "#ffc43b", "#c97a00"),
      right: textTexture("+1", "#ff3b6b", "#a30e3a"),
    };
    this.plusSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.plusSprite.visible = false;
    s.add(this.plusSprite);
    this._tmpColor = new THREE.Color();
  }

  // ───── Koordinatlar ─────
  wx(lx) { return (lx - this.W / 2) * this.S; }
  wz(ly) { return (ly - this.H / 2) * this.S; }

  _resize(g) {
    this.W = g.W; this.H = g.H;
    this.S = TL / g.H;
    this.TW = g.W * this.S;
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, rect.width);
    this.cssH = Math.max(1, rect.height);
    this.renderer.setSize(this.cssW, this.cssH, false);
    this.composer.setSize(this.cssW, this.cssH);
    this.bloom.resolution.set(this.cssW, this.cssH);
    this._buildTable(this.TW);
    this._fitCamera();
  }

  /** Kamera oyunçunun arxasından masaya baxır; bütün masa ekrana sığana qədər geri çəkilir. */
  _fitCamera() {
    const cam = this.camera;
    const aspect = this.cssW / this.cssH;
    cam.aspect = aspect;
    cam.fov = aspect < 0.8 ? 52 : 40;
    cam.updateProjectionMatrix();
    const elev = THREE.MathUtils.degToRad(aspect < 0.8 ? 58 : 46);
    const target = new THREE.Vector3(0, 0, TL * 0.05);
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const hx = this.TW / 2 + 0.5, hz = TL / 2 + 0.3;
    const pts = [];
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const y of [0, PADDLE_HEIGHT]) pts.push(new THREE.Vector3(x, y, z));
    const v = new THREE.Vector3();
    let d = 8;
    for (; d < 220; d += 0.25) {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      if (pts.every((p) => { v.copy(p).project(cam); return Math.abs(v.x) < 0.96 && v.y > -0.97 && v.y < 0.93; })) break;
    }
    this.camBase = cam.position.clone();
    this.camTarget = target;
  }

  /** Ekran nöqtəsini (siçan/barmaq) masa üzərində məntiqi X-ə çevirir. */
  pointerToX(clientX, clientY) {
    if (!this.S) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PADDLE_HEIGHT / 2);
    if (!this.ray.ray.intersectPlane(plane, hit)) return null;
    return hit.x / this.S + this.W / 2;
  }

  // ───── Kadr ─────
  render(g, dt) {
    if (g.W !== this.W || g.H !== this.H) this._resize(g);
    const rect = this.canvas.getBoundingClientRect();
    if (Math.abs(rect.width - this.cssW) > 1 || Math.abs(rect.height - this.cssH) > 1) this._resize(g);
    this.time += dt;
    const t = this.time, S = this.S;

    // projektorlar və arena
    this.spots.forEach((sp, i) => {
      sp.target.position.set(
        Math.sin(t * 0.33 + i * 2.6) * this.TW * 0.4, 0,
        Math.cos(t * 0.27 + i * 1.7) * TL * 0.35,
      );
    });
    this.pillars.forEach((p, i) => { p.scale.y = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 0.7)); p.position.y = -2.4 + 9 * p.scale.y; });
    const dp = this.dust.geometry.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      let y = dp.getY(i) + dt * 0.35;
      if (y > 22) y = -2;
      dp.setY(i, y);
    }
    dp.needsUpdate = true;
    this.dust.rotation.y += dt * 0.01;

    // çubuqlar
    for (const [p, a] of [[g.left, this.pl], [g.right, this.pr]]) {
      const w = p.w * S, d = Math.max(0.6, p.h * S * 1.4);
      const k = `${w.toFixed(3)}|${d.toFixed(3)}`;
      if (a.mesh.userData.key !== k) {
        a.mesh.geometry.dispose();
        a.mesh.geometry = new RoundedBoxGeometry(w, PADDLE_HEIGHT, d, 5, Math.min(d, PADDLE_HEIGHT) * 0.48);
        a.mesh.userData.key = k;
      }
      const x = this.wx(p.x + p.w / 2), z = this.wz(p.y + p.h / 2);
      const lift = p.hit * 0.25;
      a.mesh.position.set(x, PADDLE_HEIGHT / 2 + lift, z);
      a.mesh.rotation.z = -(p.vx || 0) / (g.W * 4) * 0.12;
      a.mat.emissiveIntensity = 0.35 + p.hit * 2.6;
      a.light.position.set(x, 3.2, z + (p.side === "left" ? -0.8 : 0.8));
      a.light.intensity = 7 + p.hit * 30;
      p.hit *= Math.pow(0.88, dt * 60);
    }

    // top
    const b = g.ball;
    const showBall = g.state !== "menu" && g.state !== "gameover";
    const br = Math.max(0.22, b.size / 2 * S * 1.15);
    const bx = this.wx(b.x + b.size / 2), bz = this.wz(b.y + b.size / 2);
    const tint = b.lastHit === "left" ? COL.p1 : b.lastHit === "right" ? COL.p2 : COL.ice;
    const bob = Math.abs(Math.sin(t * 9)) * 0.08;
    this.ball.visible = this.ballHalo.visible = showBall;
    this.ballLight.visible = showBall;
    this.ball.position.set(bx, br + bob, bz);
    this.ball.scale.setScalar(br);
    this.ball.material.emissive.setHex(tint).lerp(this._tmpColor.setHex(0xffffff), 0.55);
    this.ballLight.color.setHex(tint);
    this.ballLight.position.set(bx, br + 0.9, bz);
    this.ballHalo.material.color.setHex(tint);
    this.ballHalo.position.copy(this.ball.position);
    this.ballHalo.scale.setScalar(br * 5.5);
    this.ballHalo.material.opacity = 0.75;

    const n = b.trail.length;
    const fast = Math.min(1, Math.max(0, (b.speed / g.H - 0.4) / 1.2));
    this.trail.forEach((sp, i) => {
      const p = b.trail[n - 1 - i];
      if (!showBall || !g.options.trail || !p || i === 0) { sp.visible = false; return; }
      const k = 1 - i / TRAIL;
      sp.visible = true;
      sp.position.set(this.wx(p.x + b.size / 2), br, this.wz(p.y + b.size / 2));
      sp.scale.setScalar(br * (1.2 + 2.6 * k) * (0.8 + fast * 0.5));
      sp.material.color.setHex(tint);
      sp.material.opacity = k * (0.35 + fast * 0.35);
    });

    // qığılcımlar və konfeti
    const fill = (pts, list, max) => {
      const pos = pts.geometry.attributes.position.array;
      const col = pts.geometry.attributes.color.array;
      let i = 0;
      for (const q of list) {
        if (i >= max) break;
        const a = Math.max(0, Math.min(1, q.life));
        pos[i * 3] = this.wx(q.x);
        pos[i * 3 + 1] = 0.12 + (q.z || 0) * S;
        pos[i * 3 + 2] = this.wz(q.y);
        this._tmpColor.set(q.color);
        const m = pts === this.sparks ? a : 1;
        col[i * 3] = this._tmpColor.r * m;
        col[i * 3 + 1] = this._tmpColor.g * m;
        col[i * 3 + 2] = this._tmpColor.b * m;
        i++;
      }
      pts.geometry.setDrawRange(0, i);
      pts.geometry.attributes.position.needsUpdate = true;
      pts.geometry.attributes.color.needsUpdate = true;
    };
    fill(this.sparks, g.particles.filter((q) => q.kind !== "confetti"), MAX_SPARKS);
    fill(this.confetti, g.particles.filter((q) => q.kind === "confetti"), MAX_CONFETTI);

    // şok dalğaları
    this.rings.forEach((m, i) => {
      const r = g.rings[i];
      if (!r) { m.visible = false; return; }
      m.visible = true;
      m.position.set(this.wx(r.x), 0.03, this.wz(r.y));
      m.scale.setScalar(Math.max(0.01, r.r * S));
      m.material.color.set(r.color);
      m.material.opacity = Math.max(0, r.life);
    });

    // "+1"
    if (g.state === "scored" && g.lastScorer) {
      const k = Math.max(0, Math.min(1, g.scoredTimer / 0.9));
      const sp = this.plusSprite;
      sp.visible = true;
      sp.material.map = this.plus[g.lastScorer];
      sp.material.opacity = Math.min(1, k * 1.6);
      sp.material.needsUpdate = true;
      const z = g.lastScorer === "left" ? TL * 0.22 : -TL * 0.22;
      sp.position.set(0, 1.5 + (1 - k) * 2.2, z);
      const sc = 4.2 * (1 + Math.sin((1 - k) * Math.PI) * 0.25);
      sp.scale.set(sc, sc / 2, 1);
    } else {
      this.plusSprite.visible = false;
    }

    // kamera: yüngül yellənmə, topu izləmə, sarsıntı
    const cam = this.camera;
    const follow = showBall ? this.wx(b.x) * 0.04 : 0;
    cam.position.copy(this.camBase);
    cam.position.x += Math.sin(t * 0.25) * 0.35 + follow;
    if (g.shake > 0) {
      const k = g.shake * 0.012;
      cam.position.x += (Math.random() - 0.5) * k;
      cam.position.y += (Math.random() - 0.5) * k;
    }
    cam.lookAt(this.camTarget.x + follow * 0.5, this.camTarget.y, this.camTarget.z);

    this.renderer.toneMappingExposure = 1.05 + g.flash * 0.45;
    this.bloom.strength = 0.8 + g.flash * 0.9;

    this.composer.render(dt);

    g.shake *= 0.86;
    if (g.shake < 0.3) g.shake = 0;
    g.flash *= 0.88;
  }

  dispose() {
    this.renderer.dispose();
  }
}
