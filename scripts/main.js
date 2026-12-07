// Tətbiqin giriş nöqtəsi — UI bağlama, tənzimləmələr, oyun yaradılması.

import { Game } from "./game.js";
import { setSoundEnabled, playClick, playWin, playLose, resumeAudio } from "./sound.js";

// ───── Tənzimləmələr ─────
const STORAGE_KEY = "pong.az/settings/v1";

const DEFAULT_SETTINGS = {
  view: "3d",             // "3d" | "2d" — oyunçu seçir
  mode: "pvc",
  difficulty: "medium",
  winScore: 7,
  paddleLen: 0.24,        // çubuq uzunluğu (canvas eninə nisbət)
  ballSpeed: 0.45,        // top başlanğıc sürəti (canvas hündürlüyünə nisbət)
  paddleSpeed: 1.2,       // klaviatura ilə çubuq sürəti
  sensitivity: 1.0,       // toxunma həssaslığı (1.0 = barmaq = çubuq)
  sound: true,
  particles: true,
  shake: true,
  trail: true,
};

const DIFFICULTY = {
  easy:       { label: "ASAN",       tone: 1 },
  medium:     { label: "ORTA",       tone: 2 },
  hard:       { label: "ÇƏTİN",      tone: 3 },
  impossible: { label: "MÜMKÜNSÜZ",  tone: 4 },
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {}
}

// ───── DOM ─────
const $ = (id) => document.getElementById(id);
const dom = {
  canvas:       $("canvas"),
  canvas3d:     $("canvas3d"),
  viewSwitch:   document.querySelectorAll("[data-view]"),
  overlay:      $("overlay"),
  badge:        document.querySelector(".menu__badge"),
  title:        $("overlay-title"),
  sub:          $("overlay-sub"),
  result:       $("overlay-result"),
  resultLeft:   $("result-left"),
  resultRight:  $("result-right"),
  meta:         $("menu-meta"),
  controls:     $("controls"),
  btnStart:     $("btn-start"),
  startLabel:   $("start-label"),
  btnOpenSet:   $("btn-open-settings"),
  btnPause:     $("btn-pause"),
  btnSound:     $("btn-sound"),
  btnSettings:  $("btn-settings"),
  modal:        $("modal-settings"),
  scoreLeft:    $("score-left"),
  scoreRight:   $("score-right"),
  nameLeft:     $("name-left"),
  nameRight:    $("name-right"),
  target:       $("target-score"),
  toast:        $("toast"),
};

const icon = (name) => `<svg class="ico"><use href="#i-${name}"/></svg>`;

// ───── State ─────
const state = {
  settings: loadSettings(),
  game: null,
};

const names = () => state.settings.mode === "pvp"
  ? { left: "1-Cİ", right: "2-Cİ", leftLong: "1-ci oyunçu", rightLong: "2-ci oyunçu" }
  : { left: "SƏN", right: "AI", leftLong: "Sən", rightLong: "AI" };

// ───── Toast ─────
let toastTimer = null;
function showToast(message, ms = 1800) {
  dom.toast.textContent = message;
  dom.toast.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove("is-show"), ms);
}

// ───── HUD ─────
function renderHud() {
  const n = names();
  dom.nameLeft.textContent = n.left;
  dom.nameRight.textContent = n.right;
  dom.target.textContent = String(state.settings.winScore);
}

function bumpScore(who) {
  const el = who === "left" ? dom.scoreLeft : dom.scoreRight;
  el.classList.remove("is-bump");
  void el.offsetWidth; // reflow — animasiyanı yenidən başlat
  el.classList.add("is-bump");
}

// ───── Menu (overlay) ─────
function renderMeta() {
  const s = state.settings;
  const items = [];
  if (s.mode === "pvp") {
    items.push(`<li>${icon("duo")}İKİ NƏFƏR</li>`);
  } else {
    const d = DIFFICULTY[s.difficulty] || DIFFICULTY.medium;
    items.push(`<li>${icon("robot")}SƏN vs AI</li>`);
    items.push(`<li data-tone="${d.tone}">${icon("flame")}${d.label}</li>`);
  }
  items.push(`<li>${icon("trophy")}${s.winScore} XAL</li>`);
  dom.meta.innerHTML = items.join("");
}

function renderControls() {
  const pvp = state.settings.mode === "pvp";
  const rows = pvp
    ? [
        [`<kbd>A</kbd><kbd>D</kbd>`, `<span class="controls__who controls__who--p1">1-ci oyunçu</span> — aşağı çubuq`, "is-desktop"],
        [`<kbd>←</kbd><kbd>→</kbd>`, `<span class="controls__who controls__who--p2">2-ci oyunçu</span> — yuxarı çubuq`, "is-desktop"],
        [`<kbd>Space</kbd>`, "Başlat / dayandır", "is-desktop"],
        [icon("touch"), "Hər oyunçu öz yarısında sürükləyir", "is-touch"],
      ]
    : [
        [`<kbd>A</kbd><kbd>D</kbd><span>/</span><kbd>←</kbd><kbd>→</kbd>`, "Çubuğu hərəkət etdir", "is-desktop"],
        [icon("mouse"), "Və ya siçanla sürüklə", "is-desktop"],
        [`<kbd>Space</kbd>`, "Başlat / dayandır", "is-desktop"],
        [`<kbd>V</kbd>`, "2D / 3D görünüş", "is-desktop"],
        [icon("touch"), "Ekranda barmaqla sürüklə — çubuq barmağı izləyir", "is-touch"],
      ];
  dom.controls.innerHTML = rows
    .map(([keys, text, cls = ""]) =>
      `<li class="${cls}"><span class="controls__keys">${keys}</span><span>${text}</span></li>`)
    .join("");
}

/**
 * Overlay-in məzmunu: "menu" | "pause" | "over".
 */
function setOverlay(kind, winner = null) {
  dom.title.classList.remove("is-state", "is-p1", "is-p2");
  dom.badge.classList.remove("is-trophy", "is-lose");
  dom.badge.querySelector(".menu__trophy")?.remove();
  dom.result.hidden = true;

  if (kind === "menu") {
    dom.title.innerHTML = `PONG<span class="menu__tld">.az</span>`;
    dom.sub.textContent = "Klassik arkada · AI rəqibə və ya dosta qarşı";
    dom.startLabel.textContent = "BAŞLA";
  } else if (kind === "pause") {
    dom.title.classList.add("is-state");
    dom.title.textContent = "FASİLƏ";
    dom.sub.textContent = "Oyun dayandırıldı — hazır olanda davam et.";
    dom.startLabel.textContent = "DAVAM ET";
  } else if (kind === "over") {
    const n = names();
    const pvp = state.settings.mode === "pvp";
    const playerWon = winner === "left";
    dom.title.classList.add("is-state", winner === "left" ? "is-p1" : "is-p2");
    dom.title.textContent = pvp
      ? `${(winner === "left" ? n.leftLong : n.rightLong).toUpperCase()} QALİB!`
      : (playerWon ? "QƏLƏBƏ!" : "MƏĞLUBİYYƏT");
    dom.sub.textContent = pvp
      ? "Möhtəşəm matç idi. Revanş?"
      : (playerWon ? "AI-ni məğlub etdin. Bir pillə çətin yoxla?" : "AI bu dəfə üstün gəldi. Revanş al!");
    dom.badge.classList.add("is-trophy");
    if (!pvp && !playerWon) dom.badge.classList.add("is-lose");
    dom.badge.insertAdjacentHTML("beforeend",
      `<svg class="menu__trophy"><use href="#i-${!pvp && !playerWon ? "robot" : "trophy"}"/></svg>`);
    dom.resultLeft.textContent = String(state.game?.scoreLeft ?? 0);
    dom.resultRight.textContent = String(state.game?.scoreRight ?? 0);
    dom.result.hidden = false;
    dom.startLabel.textContent = "YENİDƏN OYNA";
  }
  renderMeta();
  renderControls();
}

function showOverlay(kind, winner) {
  setOverlay(kind, winner);
  dom.overlay.classList.remove("is-hidden");
  setPauseIcon(false);
}
function hideOverlay() {
  dom.overlay.classList.add("is-hidden");
  setPauseIcon(true);
}

function setPauseIcon(playing) {
  dom.btnPause.innerHTML = icon(playing ? "pause" : "play");
  dom.btnPause.setAttribute("aria-label", playing ? "Dayandır" : "Oyna");
  dom.btnPause.title = playing ? "Dayandır (Space / P)" : "Oyna (Space)";
}

// ───── Oyun ─────
function createGame() {
  return new Game(dom.canvas, {
    ...state.settings,
    onScore: (who, l, r) => {
      bumpScore(who);
      dom.scoreLeft.textContent = l;
      dom.scoreRight.textContent = r;
    },
    onGameOver: (winner) => {
      const playerWon = winner === "left" || state.settings.mode === "pvp";
      if (playerWon) playWin(); else playLose();
      showOverlay("over", winner);
    },
  });
}

function startGame() {
  resumeAudio();
  if (!state.game) state.game = createGame();
  Object.entries(state.settings).forEach(([k, v]) => state.game.setOption(k, v));
  state.game.start();
  dom.scoreLeft.textContent = "0";
  dom.scoreRight.textContent = "0";
  renderHud();
  hideOverlay();
}

function pauseGame() {
  if (state.game?.state === "playing" || state.game?.state === "scored") {
    state.game.pause();
    showOverlay("pause");
  }
}

function resumeGame() {
  if (state.game?.state === "paused") {
    state.game.resume();
    hideOverlay();
  }
}

/** Space / pause düyməsi / start düyməsi üçün ümumi məntiq. */
function primaryAction() {
  const s = state.game?.state;
  if (!state.game || s === "menu" || s === "gameover") startGame();
  else if (s === "paused") resumeGame();
  else pauseGame();
}

// ───── Klaviatura ─────
function bindKeyboard() {
  // A/D (və W/S) → aşağı çubuq. Oxlar → PvC-də də aşağı çubuq,
  // PvP-də isə yuxarı çubuq (2-ci oyunçu). Game._updatePaddles bunu ayırır.
  const keymap = {
    a: "leftUp", A: "leftUp", w: "leftUp", W: "leftUp",
    d: "leftDown", D: "leftDown", s: "leftDown", S: "leftDown",
    ArrowLeft: "up", ArrowUp: "up",
    ArrowRight: "down", ArrowDown: "down",
  };
  document.addEventListener("keydown", (e) => {
    if (dom.modal.open) return;
    if (keymap[e.key]) {
      e.preventDefault();
      state.game?.setInput(keymap[e.key], true);
      return;
    }
    if (e.code === "Space" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      primaryAction();
    } else if (e.key === "Escape") {
      pauseGame();
    } else if (e.key === "m" || e.key === "M") {
      toggleSound();
    } else if (e.key === "v" || e.key === "V") {
      setView(state.settings.view === "3d" ? "2d" : "3d");
    }
  });
  document.addEventListener("keyup", (e) => {
    if (keymap[e.key]) state.game?.setInput(keymap[e.key], false);
  });
  window.addEventListener("blur", () => {
    Object.values(keymap).forEach((k) => state.game?.setInput(k, false));
    pauseGame();
  });
}

// ───── Toxunma və siçan ─────
//  • PvC: istənilən nöqtə → aşağı çubuq (sən)
//  • PvP: ekranın aşağı yarısı → aşağı çubuq, yuxarı yarısı → yuxarı çubuq
function bindPointer() {
  const ignore = "button, a, .menu, dialog, .hud, input, label";
  const activeTouches = new Map(); // identifier → "left" | "right"

  const sideForY = (clientY) => {
    if (state.settings.mode !== "pvp") return "left";
    const rect = dom.canvas.getBoundingClientRect();
    return clientY > rect.top + rect.height / 2 ? "left" : "right";
  };
  const updatePaddle = (side, clientX, clientY) => {
    const rect = dom.canvas.getBoundingClientRect();
    const x = state.game?.pointerToX(clientX, clientY);
    state.game?.setTouchX(side, x ?? clientX - rect.left);
  };

  const onTouchStart = (e) => {
    if (e.target.closest(ignore)) return;
    e.preventDefault();
    resumeAudio();
    const s = state.game?.state;
    if (!state.game || s === "menu" || s === "gameover") startGame();
    for (const t of e.changedTouches) {
      const side = sideForY(t.clientY);
      activeTouches.set(t.identifier, side);
      updatePaddle(side, t.clientX, t.clientY);
    }
  };
  const onTouchMove = (e) => {
    if (activeTouches.size === 0) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const side = activeTouches.get(t.identifier);
      if (side) updatePaddle(side, t.clientX, t.clientY);
    }
  };
  const onTouchEnd = (e) => {
    for (const t of e.changedTouches) {
      const side = activeTouches.get(t.identifier);
      if (!side) continue;
      activeTouches.delete(t.identifier);
      if (![...activeTouches.values()].includes(side)) state.game?.clearTouch(side);
    }
  };

  document.body.addEventListener("touchstart", onTouchStart, { passive: false });
  document.body.addEventListener("touchmove", onTouchMove, { passive: false });
  document.body.addEventListener("touchend", onTouchEnd, { passive: false });
  document.body.addEventListener("touchcancel", onTouchEnd, { passive: false });

  let mouseSide = null;
  document.body.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest(ignore)) return;
    mouseSide = sideForY(e.clientY);
    updatePaddle(mouseSide, e.clientX, e.clientY);
  });
  window.addEventListener("mousemove", (e) => {
    if (mouseSide) updatePaddle(mouseSide, e.clientX, e.clientY);
  });
  window.addEventListener("mouseup", () => {
    if (mouseSide) state.game?.clearTouch(mouseSide);
    mouseSide = null;
  });
}

// ───── Tənzimləmələr modalı ─────
const form = dom.modal.querySelector("form");

function syncModeFields() {
  form.querySelectorAll("[data-only]").forEach((el) => {
    el.hidden = el.dataset.only !== form.elements.mode.value;
  });
}

function fillForm() {
  const s = state.settings;
  form.elements.view.value = s.view;
  form.elements.mode.value = s.mode;
  form.elements.difficulty.value = s.difficulty;
  form.elements.winScore.value = String(s.winScore);
  form.elements.paddleLen.value = String(s.paddleLen);
  form.elements.ballSpeed.value = s.ballSpeed.toFixed(2);
  form.elements.paddleSpeed.value = String(s.paddleSpeed);
  form.elements.sensitivity.value = s.sensitivity.toFixed(1);
  form.elements.sound.checked = s.sound;
  form.elements.particles.checked = s.particles;
  form.elements.shake.checked = s.shake;
  form.elements.trail.checked = s.trail;
  syncModeFields();
}

function readForm() {
  const f = form.elements;
  const prevMode = state.settings.mode;
  state.settings = {
    view: f.view.value,
    mode: f.mode.value,
    difficulty: f.difficulty.value,
    winScore: Number(f.winScore.value),
    paddleLen: Number(f.paddleLen.value),
    ballSpeed: Number(f.ballSpeed.value),
    paddleSpeed: Number(f.paddleSpeed.value),
    sensitivity: Number(f.sensitivity.value),
    sound: f.sound.checked,
    particles: f.particles.checked,
    shake: f.shake.checked,
    trail: f.trail.checked,
  };
  saveSettings(state.settings);
  setSoundEnabled(state.settings.sound);
  if (state.game) {
    Object.entries(state.settings).forEach(([k, v]) => state.game.setOption(k, v));
  }
  syncModeFields();
  updateSoundIcon();
  applyView();
  // Rejim dəyişibsə köhnə hesab yanlış adlara aid olardı — yeni oyun lazımdır.
  if (prevMode !== state.settings.mode && state.game && state.game.state !== "menu") {
    state.game.state = "gameover";
    setOverlay("menu");
  }
  renderHud();
  renderMeta();
  renderControls();
}

function bindSettings() {
  fillForm();
  const open = () => {
    playClick();
    if (state.game?.state === "playing" || state.game?.state === "scored") pauseGame();
    fillForm();
    dom.modal.showModal();
  };
  dom.btnSettings.addEventListener("click", open);
  dom.btnOpenSet.addEventListener("click", open);

  form.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", (e) => { e.preventDefault(); dom.modal.close(); });
  });

  // Hər dəyişiklik dərhal tətbiq olunur (canlı önizləmə).
  form.addEventListener("change", readForm);

  form.addEventListener("submit", (e) => {
    if (e.submitter?.value !== "confirm") return;
    e.preventDefault();
    readForm();
    dom.modal.close();
    if (state.game?.state === "paused") resumeGame();
    else startGame();
  });

  form.querySelector("[type=reset]").addEventListener("click", (e) => {
    e.preventDefault();
    state.settings = { ...DEFAULT_SETTINGS };
    fillForm();
    readForm();
    showToast("Standart dəyərlər qaytarıldı");
  });
}

// ───── Görünüş: 2D / 3D ─────
let r3dLoading = null;

function applyView() {
  let view = state.settings.view;
  if (view === "3d" && state.game && !state.game.r3d) {
    load3d();
    view = "2d"; // 3D yüklənənə qədər 2D göstər
  }
  if (state.game) state.game.options.view = view;
  dom.canvas3d.hidden = view !== "3d";
  dom.canvas.classList.toggle("is-off", view === "3d");
  dom.viewSwitch.forEach((b) => {
    const on = b.dataset.view === state.settings.view;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", String(on));
  });
}

function load3d() {
  if (r3dLoading) return r3dLoading;
  r3dLoading = import("./render3d.js")
    .then(({ Renderer3D }) => {
      state.game.r3d = new Renderer3D(dom.canvas3d);
      state.game.onRendererLost = () => {
        state.settings.view = "2d";
        applyView();
        showToast("3D bu cihazda işləmədi — 2D-yə keçildi", 3000);
      };
      applyView();
    })
    .catch((err) => {
      console.warn("3D unavailable", err);
      state.settings.view = "2d";
      saveSettings(state.settings);
      applyView();
      showToast("3D bu cihazda dəstəklənmir — 2D açıldı", 3000);
    });
  return r3dLoading;
}

function setView(view) {
  if (state.settings.view === view) return;
  playClick();
  state.settings.view = view;
  saveSettings(state.settings);
  if (dom.modal.open) fillForm();
  applyView();
  showToast(view === "3d" ? "3D görünüş" : "2D görünüş");
}

// ───── Səs ─────
function updateSoundIcon() {
  dom.btnSound.innerHTML = icon(state.settings.sound ? "sound" : "mute");
  dom.btnSound.setAttribute("aria-pressed", String(!state.settings.sound));
}

function toggleSound() {
  state.settings.sound = !state.settings.sound;
  setSoundEnabled(state.settings.sound);
  saveSettings(state.settings);
  updateSoundIcon();
  showToast(state.settings.sound ? "Səs açıqdır" : "Səs bağlıdır");
}

// ───── Başlanğıc ─────
function init() {
  setSoundEnabled(state.settings.sound);
  updateSoundIcon();
  renderHud();
  setOverlay("menu");
  setPauseIcon(false);

  bindKeyboard();
  bindPointer();
  bindSettings();

  dom.btnStart.addEventListener("click", () => { playClick(); primaryAction(); });
  dom.btnPause.addEventListener("click", () => { playClick(); primaryAction(); });
  dom.btnSound.addEventListener("click", toggleSound);

  // Menyu arxasında boş court göstərilsin
  state.game = createGame();
  state.game.options.view = "2d";
  state.game.idle();
  dom.viewSwitch.forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  applyView();

  // Demo URL parametrləri (README ekran görüntüləri üçün)
  const demo = new URLSearchParams(location.search).get("demo");
  if (demo === "settings") {
    setTimeout(() => { fillForm(); dom.modal.showModal(); }, 250);
  } else if (demo === "play") {
    setTimeout(startGame, 250);
  } else if (demo === "win") {
    setTimeout(() => {
      startGame();
      setTimeout(() => {
        state.game.scoreLeft = state.settings.winScore - 1;
        state.game.scoreRight = 3;
        state.game._scored("left");
      }, 400);
    }, 250);
  }
}

init();
