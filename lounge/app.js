const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PREF_KEY = "jp.lounge.v1";
const SYDNEY = "Australia/Sydney";
const DEFAULT_PREFS = Object.freeze({
  cats: "peeking",
  lamp: "warm",
  lights: true,
  theme: "auto",
  sound: false,
  shortcuts: false,
  paused: false,
  stringLightsHidden: false
});

const CHAPTERS = [
  ["atlassian", "Atlassian"],
  ["rokt", "Rokt"],
  ["jcdecaux", "JCDecaux"],
  ["equilend", "EquiLend"],
  ["lehman-brothers", "Lehman Brothers"]
];

const CAT_POINTS = {
  whiteStart: [1320, 648],
  tabbyStart: [1305, 680],
  whiteSettled: [680, 558],
  tabbySettled: [315, 392]
};

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
const mobileQuery = window.matchMedia("(max-width: 820px)");

const params = new URLSearchParams(window.location.search);
const query = {
  time: params.get("time"),
  month: params.get("month"),
  cats: params.get("cats"),
  sound: params.get("sound"),
  shortcuts: params.get("shortcuts"),
  paused: params.get("paused"),
  storage: params.get("storage")
};

const dom = {
  html: document.documentElement,
  body: document.body,
  skipLink: $("#skip-link"),
  fallback: $("#fallback"),
  fallbackStatus: $("#fallback-status"),
  sceneShell: $("#scene-shell"),
  stageViewport: $("#stage-viewport"),
  stageFit: $("#stage-fit"),
  stagePan: $("#stage-pan"),
  stageWorld: $("#stage-world"),
  baseImage: $("#scene-base-image"),
  workContent: $("#work-content"),
  aboutCopy: $("#about-copy"),
  aboutCopyTarget: $("#about-copy-target"),
  workDialog: $("#work-dialog"),
  workPanelBody: $("#work-panel-body"),
  aboutDialog: $("#about-dialog"),
  homeDialog: $("#home-dialog"),
  exploreDialog: $("#explore-dialog"),
  quizDialog: $("#quiz-dialog"),
  quizContent: $("#quiz-content"),
  live: $("#live"),
  soundToggle: $("#sound-toggle"),
  workLink: $("#work-link"),
  exploreOpen: $("#explore-open"),
  catsControl: $("#cats-control"),
  scratchWhite: $("#scratch-white"),
  scratchTabby: $("#scratch-tabby"),
  doorPanel: $("#door-panel"),
  catsPeek: $("#cats-peek"),
  catWhiteWalk: $("#cat-white-walk"),
  catTabbyWalk: $("#cat-tabby-walk"),
  catWhiteSettled: $("#cat-white-settled"),
  catTabbySettled: $("#cat-tabby-settled"),
  ballLayer: $("#ball-layer"),
  ballImage: $("#ball-image"),
  racketImage: $("#racket-image"),
  globeImage: $("#globe-image"),
  globeSpin: $("#globe-spin-cover"),
  globeContinents: $(".globe-continents"),
  globeRoute: $("#globe-route"),
  routePlane: $("#route-plane"),
  jamesHead: $("#james-head"),
  jamesLayer: $("#james-layer"),
  waveArm: $("#wave-arm"),
  wavePatch: $("#wave-patch"),
  eyelids: $$(".eyelid"),
  vacuumLayer: $("#vacuum-layer"),
  printAtlassian: $("#print-atlassian"),
  scarfFringe: $(".scarf-fringe"),
  spursNote: $("#spurs-note"),
  globeNote: $("#globe-note"),
  quizLink: $("#quiz-link"),
  sceneTooltip: $("#scene-tooltip"),
  lightsSwitch: $("#lights-switch"),
  homeLast: $("#home-last"),
  homeCats: $("#home-cats"),
  homeVacuum: $("#home-vacuum"),
  vacuumStatus: $("#vacuum-status"),
  seasonBlock: $("#season-block"),
  seasonSwitch: $("#season-switch"),
  sydneyTime: $("#sydney-time"),
  pauseToggle: $("#pause-toggle"),
  explorePause: $("#explore-pause"),
  resetRoom: $("#reset-room"),
  exploreReset: $("#explore-reset"),
  exploreCats: $("#explore-cats"),
  exploreQuiz: $("#explore-quiz"),
  shortcutsToggle: $("#shortcuts-toggle"),
  lampButtons: $$("[data-lamp]"),
  themeButtons: $$("[data-theme-setting]"),
  mobileViewButtons: $$("[data-room-view]"),
  objectControls: $$(".object-control"),
  posterControls: $$(".poster-control")
};

const state = {
  ...DEFAULT_PREFS,
  effectiveTheme: "day",
  month: 1,
  seasonal: false,
  catTarget: "peeking",
  busyCat: false,
  busyPadel: false,
  busyGlobe: false,
  busyDrawing: false,
  vacuumActive: false,
  idleActive: false,
  ballInBasket: false,
  lastLit: "warm",
  lastAction: null,
  quizUnlocked: false,
  activeDialog: null,
  returnFocus: null,
  soundReady: false,
  audioError: false,
  storageAvailable: true,
  catRun: 0,
  catLoading: false,
  padelRun: 0,
  idleRun: 0,
  idleTimer: null,
  blinkTimer: null,
  clockTimer: null,
  gaitTimers: new Map(),
  noteTimer: null,
  view: "sofa",
  workView: null,
  workHistoryPushed: false,
  drag: null,
  suppressClickUntil: 0,
  pointerTimer: null,
  pointerLookTimer: null
};

const audio = {
  context: null,
  buffers: new Map(),
  active: new Map(),
  loading: null
};

function safeStorageGet() {
  try {
    return window.localStorage.getItem(PREF_KEY);
  } catch {
    state.storageAvailable = false;
    return null;
  }
}

function validatePrefs(input) {
  if (!input || typeof input !== "object" || input.v !== 1) return {};
  const out = {};

  if (["peeking", "settled"].includes(input.cats)) out.cats = input.cats;
  if (["warm", "pink", "blue", "off"].includes(input.lamp)) out.lamp = input.lamp;
  if (typeof input.lights === "boolean") out.lights = input.lights;
  if (["auto", "day", "evening"].includes(input.theme)) out.theme = input.theme;
  if (typeof input.sound === "boolean") out.sound = input.sound;
  if (typeof input.shortcuts === "boolean") out.shortcuts = input.shortcuts;
  if (typeof input.paused === "boolean") out.paused = input.paused;
  if (typeof input.stringLightsHidden === "boolean") out.stringLightsHidden = input.stringLightsHidden;

  if (out.lamp === "off") out.lights = false;
  if (out.lights === false) out.lamp = "off";
  return out;
}

function loadPreferences() {
  const raw = safeStorageGet();
  if (!raw) return {};
  try {
    return validatePrefs(JSON.parse(raw));
  } catch {
    return {};
  }
}

function savePreferences() {
  if (!state.storageAvailable) return;
  const data = {
    v: 1,
    cats: state.catStatePermanent(),
    lamp: state.lamp,
    lights: state.lights,
    theme: state.theme,
    sound: state.sound,
    shortcuts: state.shortcuts,
    paused: state.paused,
    stringLightsHidden: state.stringLightsHidden
  };
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(data));
  } catch {
    state.storageAvailable = false;
  }
}

function clearPreferences() {
  try {
    window.localStorage.removeItem(PREF_KEY);
  } catch {
    state.storageAvailable = false;
  }
}

function applyQueryPreferences(prefs) {
  const next = { ...prefs };

  if (["auto", "day", "evening"].includes(query.time)) next.theme = query.time;
  if (["peeking", "settled"].includes(query.cats)) next.cats = query.cats;
  if (query.sound === "on") next.sound = true;
  if (query.sound === "off") next.sound = false;
  if (query.shortcuts === "on") next.shortcuts = true;
  if (query.shortcuts === "off") next.shortcuts = false;
  if (query.paused === "1") next.paused = true;
  if (query.paused === "0") next.paused = false;
  return next;
}

function initialiseState() {
  const prefs = applyQueryPreferences(loadPreferences());
  Object.assign(state, prefs, {
    catTarget: prefs.cats || "peeking",
    lastLit: prefs.lamp && prefs.lamp !== "off" ? prefs.lamp : "warm",
    month: query.month ? clampMonth(Number(query.month)) : sydneyParts().month,
  });

  if (state.lamp === "off") state.lights = false;
  if (!state.lights) state.lamp = "off";
  state.seasonal = state.month === 12;
}

function clampMonth(value) {
  return Number.isFinite(value) && value >= 1 && value <= 12 ? Math.round(value) : sydneyParts().month;
}

state.catStatePermanent = function catStatePermanent() {
  if (state.busyCat) return state.catTarget;
  return state.catTarget;
};

function sydneyParts(date = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat("en-AU", {
      timeZone: SYDNEY,
      hour: "2-digit",
      minute: "2-digit",
      month: "numeric",
      hourCycle: "h23"
    });
    const parts = formatter.formatToParts(date);
    const get = (type) => parts.find((part) => part.type === type)?.value || "0";
    const hour = Number(get("hour"));
    const minute = Number(get("minute"));
    const month = Number(get("month"));
    const clock = new Intl.DateTimeFormat("en-AU", {
      timeZone: SYDNEY,
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    }).format(date).toLowerCase();
    return { hour, minute, month, clock };
  } catch {
    const local = new Date(date);
    return { hour: local.getHours(), minute: local.getMinutes(), month: local.getMonth() + 1, clock: local.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }) };
  }
}

function effectiveThemeForSetting(setting = state.theme) {
  if (setting === "day" || setting === "evening") return setting;
  const { hour } = sydneyParts();
  return hour >= 7 && hour < 19 ? "day" : "evening";
}

function reduced() {
  return reducedMotionQuery.matches;
}

function announce(message) {
  if (!message) return;
  dom.live.textContent = "";
  window.setTimeout(() => {
    dom.live.textContent = message;
  }, 30);
}

function hideNotes() {
  dom.spursNote.hidden = true;
  dom.globeNote.hidden = true;
  clearTimeout(state.noteTimer);
}

function showNote(element, duration = 0) {
  dom.spursNote.hidden = element !== dom.spursNote;
  dom.globeNote.hidden = element !== dom.globeNote;
  clearTimeout(state.noteTimer);
  if (duration > 0) {
    state.noteTimer = window.setTimeout(() => {
      element.hidden = true;
    }, duration);
  }
}

function updateSoundUI() {
  const label = state.sound ? "Sound on" : "Sound off";
  dom.soundToggle.setAttribute("aria-label", label);
  dom.soundToggle.setAttribute("title", label);
  dom.soundToggle.setAttribute("aria-pressed", String(state.sound));
  const soundAction = $('[data-action="sound"]');
  if (soundAction) soundAction.textContent = state.sound ? "Mute the room" : "Turn sound on";
}

function applyTheme(theme, { persist = true, announcement = "" } = {}) {
  state.effectiveTheme = theme;
  dom.html.classList.toggle("theme-evening", theme === "evening");
  dom.stageWorld.dataset.theme = theme;
  dom.themeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.themeSetting === state.theme));
  });
  const now = sydneyParts();
  dom.sydneyTime.textContent = state.theme === "auto"
    ? `Sydney ${now.clock} · ${theme === "day" ? "daylight" : "evening"}`
    : `Sydney ${now.clock} · ${theme} light`;
  if (persist) savePreferences();
  if (announcement) announce(announcement);
}

function refreshTheme() {
  const next = effectiveThemeForSetting();
  if (next !== state.effectiveTheme) applyTheme(next, { persist: false });
}

function applySeason() {
  state.seasonal = state.month === 12;
  dom.stageWorld.classList.toggle("seasonal", state.seasonal);
  dom.stageWorld.classList.toggle("string-lights-hidden", state.stringLightsHidden);
  dom.stageWorld.dataset.seasonal = String(state.seasonal);
  dom.seasonBlock.hidden = !state.seasonal;
  dom.seasonSwitch.setAttribute("aria-checked", String(state.seasonal && !state.stringLightsHidden));
  dom.seasonSwitch.querySelector(".switch-label").textContent = state.seasonal && !state.stringLightsHidden ? "On" : "Off";
}

function applyLighting({ persist = true, announcement = "" } = {}) {
  const palette = {
    warm: ["#f5a34f", "#ffc46b"],
    pink: ["#ff7fae", "#ff9ac2"],
    blue: ["#7ab8ff", "#86c8ff"],
    off: ["#6f5e54", "#8b776c"]
  };
  const colors = palette[state.lamp] || palette.warm;
  dom.stageWorld.style.setProperty("--lamp-color", colors[0]);
  dom.stageWorld.style.setProperty("--lamp-glow", colors[1]);
  dom.stageWorld.classList.toggle("lights-off", !state.lights);
  dom.stageWorld.dataset.lamp = state.lamp;
  dom.stageWorld.dataset.lights = state.lights ? "on" : "off";

  const shade = $("#lamp-shade-overlay");
  if (shade) {
    const tinted = state.lights && state.lamp !== "warm";
    shade.style.opacity = state.lights
      ? (tinted ? "1" : "0")
      : "0.92";
    if (!state.lights) {
      shade.style.filter = "brightness(.35) saturate(.35)";
    } else if (state.lamp === "pink") {
      shade.style.filter = "hue-rotate(-55deg) saturate(1.55) brightness(1.08)";
    } else if (state.lamp === "blue") {
      shade.style.filter = "hue-rotate(190deg) saturate(1.5) brightness(1.08)";
    } else {
      shade.style.filter = "none";
    }
  }

  dom.lightsSwitch.setAttribute("aria-checked", String(state.lights));
  dom.lightsSwitch.querySelector(".switch-label").textContent = state.lights ? "On" : "Off";
  $("#switch-control").setAttribute("aria-label", state.lights ? "Turn room lights off" : "Turn room lights on");
  $("#switch-control").dataset.tooltip = state.lights ? "Turn lights off" : "Turn lights on";
  dom.lampButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.lamp === state.lamp));
  });

  if (state.lights) {
    dom.homeLast.hidden = false;
    if (!state.lastAction) state.lastAction = { text: `Lamp ${state.lamp === "off" ? "on" : state.lamp}`, time: sydneyParts().clock };
    dom.homeLast.textContent = `${state.lastAction.text} · ${state.lastAction.time}`;
  } else {
    dom.homeLast.hidden = true;
  }

  dom.seasonSwitch.setAttribute("aria-checked", String(state.seasonal && !state.stringLightsHidden));
  dom.seasonSwitch.querySelector(".switch-label").textContent = state.seasonal && !state.stringLightsHidden ? "On" : "Off";

  if (persist) savePreferences();
  if (announcement) announce(announcement);
}

function setLastAction(text) {
  state.lastAction = { text, time: sydneyParts().clock };
  if (state.lights) {
    dom.homeLast.hidden = false;
    dom.homeLast.textContent = `${state.lastAction.text} · ${state.lastAction.time}`;
  } else {
    dom.homeLast.hidden = true;
  }
}

function setLights(on, { source = "room", announcement = "" } = {}) {
  if (on) {
    if (!state.lights) {
      state.lights = true;
      state.lamp = state.lastLit || "warm";
      setLastAction("Lights restored");
    }
  } else {
    if (state.lights) {
      state.lamp = "off";
      state.lights = false;
      state.lastAction = null;
    }
  }
  if (source === "room") {
    applyLighting({ persist: true, announcement: announcement || (on ? "Room lights on." : "Room lights off.") });
  } else {
    applyLighting({ persist: true, announcement });
  }
  if (on) setLastAction(source === "restore" ? "Lights restored" : "Room lights on");
  else dom.homeLast.hidden = true;
}

function setLamp(color, { announcement = "" } = {}) {
  if (color === "off") {
    state.lamp = "off";
    state.lights = false;
    state.lastAction = null;
    dom.homeLast.hidden = true;
    applyLighting({ persist: true, announcement: announcement || "Desk lamp off." });
    return;
  }
  state.lamp = color;
  state.lights = true;
  state.lastLit = color;
  setLastAction(`Lamp ${color === "warm" ? "warm" : color}`);
  applyLighting({ persist: true, announcement: announcement || `Desk lamp ${color}.` });
  playSound("chime");
}

function cycleLamp() {
  hideNotes();
  if (!state.lights) {
    setLamp("warm", { announcement: "Desk lamp warm." });
    return;
  }
  const order = ["warm", "pink", "blue", "off"];
  const index = order.indexOf(state.lamp);
  const next = order[(index + 1) % order.length];
  setLamp(next);
  if (next !== "off") setLastAction(`Lamp ${next}`);
}

function toggleTheme() {
  const next = state.effectiveTheme === "day" ? "evening" : "day";
  state.theme = next;
  applyTheme(next, { persist: true, announcement: next === "day" ? "Daylight." : "Evening light." });
}

function setThemeSetting(setting) {
  if (!["auto", "day", "evening"].includes(setting)) return;
  state.theme = setting;
  const next = effectiveThemeForSetting(setting);
  applyTheme(next, { persist: true, announcement: setting === "auto" ? "Sydney time, auto." : `${setting === "day" ? "Day" : "Evening"} light.` });
}

function setCatsData(value) {
  dom.stageWorld.dataset.cats = value;
  dom.stageWorld.querySelector(".sr-only")?.setAttribute("data-cats", value);
}

function placeCat(group, point, rotation = 0, scale = 1) {
  group.style.transform = `translate(${point[0]}px, ${point[1]}px) rotate(${rotation}deg) scale(${scale})`;
}

function hideCursorControl() {
  dom.sceneTooltip.hidden = true;
}

function setCatButtonsForState(catState) {
  const settled = catState === "settled";
  const label = settled ? "Call the cats back" : "Let the cats out";
  dom.catsControl.setAttribute("aria-label", label);
  dom.catsControl.dataset.tooltip = label;
  dom.homeCats.textContent = label;
  dom.exploreCats.textContent = label;
  dom.scratchWhite.hidden = !settled || state.busyCat;
  dom.scratchTabby.hidden = !settled || state.busyCat;
  setCatsData(catState);
}

function applyCatStateInstantly(next, { persist = true } = {}) {
  state.catRun += 1;
  state.catTarget = next;
  state.busyCat = false;
  stopGait();
  cancelAnimations([dom.catWhiteWalk, dom.catTabbyWalk, dom.catWhiteSettled, dom.catTabbySettled, dom.doorPanel]);
  dom.doorPanel.style.transform = "scaleX(1)";
  setCatButtonsForState(next);

  if (next === "peeking") {
    dom.catsPeek.classList.remove("is-hidden");
    dom.catsPeek.style.opacity = "1";
    dom.catWhiteWalk.style.opacity = "0";
    dom.catTabbyWalk.style.opacity = "0";
    dom.catWhiteSettled.style.opacity = "0";
    dom.catTabbySettled.style.opacity = "0";
    placeCat(dom.catWhiteSettled, CAT_POINTS.whiteSettled);
    placeCat(dom.catTabbySettled, CAT_POINTS.tabbySettled);
    setCatsData("peeking");
  } else {
    dom.catsPeek.classList.add("is-hidden");
    dom.catsPeek.style.opacity = "0";
    dom.catWhiteWalk.style.opacity = "0";
    dom.catTabbyWalk.style.opacity = "0";
    placeCat(dom.catWhiteSettled, CAT_POINTS.whiteSettled);
    placeCat(dom.catTabbySettled, CAT_POINTS.tabbySettled, -3);
    dom.catWhiteSettled.style.opacity = "1";
    dom.catTabbySettled.style.opacity = "1";
    setCatsData("settled");
  }

  if (persist) savePreferences();
}

function stopGait() {
  for (const timer of state.gaitTimers.values()) clearInterval(timer);
  state.gaitTimers.clear();
  [dom.catWhiteWalk, dom.catTabbyWalk].forEach((group) => {
    const a = group.querySelector(".gait-a");
    const b = group.querySelector(".gait-b");
    if (a) a.style.opacity = "1";
    if (b) b.style.opacity = "0";
  });
}

function startGait(group) {
  const key = group.id;
  if (state.gaitTimers.has(key)) clearInterval(state.gaitTimers.get(key));
  const a = group.querySelector(".gait-a");
  const b = group.querySelector(".gait-b");
  if (!a || !b) return;
  let flip = false;
  const timer = window.setInterval(() => {
    flip = !flip;
    a.style.opacity = flip ? "0" : "1";
    b.style.opacity = flip ? "1" : "0";
  }, 115);
  state.gaitTimers.set(key, timer);
}

function cancelAnimations(elements) {
  for (const element of elements) {
    if (!element) continue;
    for (const animation of element.getAnimations?.() || []) {
      try { animation.cancel(); } catch { /* no-op */ }
    }
  }
}

function moveCat(group, frames, duration, { gait = true } = {}) {
  if (gait) startGait(group);
  const animation = group.animate(frames, {
    duration,
    easing: "linear",
    fill: "forwards"
  });
  return animation.finished.catch(() => {}).then(() => {
    if (gait && state.gaitTimers.has(group.id)) {
      clearInterval(state.gaitTimers.get(group.id));
      state.gaitTimers.delete(group.id);
    }
  });
}

function doorTo(open, duration = 650) {
  const from = getComputedStyle(dom.doorPanel).transform;
  const target = open ? "scaleX(0.57)" : "scaleX(1)";
  const animation = dom.doorPanel.animate(
    [{ transform: from === "none" ? "scaleX(1)" : from }, { transform: target }],
    { duration, easing: open ? "cubic-bezier(.2,.8,.2,1)" : "cubic-bezier(.55,0,.25,1)", fill: "forwards" }
  );
  dom.doorPanel.style.transform = target;
  return animation.finished.catch(() => {});
}

function flashRelay() {
  const flash = [
    { filter: "brightness(1)" },
    { filter: "brightness(1.55)" },
    { filter: "brightness(1)" }
  ];
  dom.globeRoute.ownerSVGElement?.querySelector("#lamp-lights")?.animate(flash, { duration: 500, easing: "ease-in-out" });
  $("#switch-state")?.animate(flash, { duration: 500, easing: "ease-in-out" });
  $("#laptop-glow")?.animate(flash, { duration: 500, easing: "ease-in-out" });
  playSound("relay");
}

function headTo(angle, { duration = 350, reset = 0 } = {}) {
  if (reduced()) return;
  dom.jamesHead.getAnimations().forEach((animation) => animation.cancel());
  dom.jamesHead.animate(
    [{ transform: "rotate(0deg)" }, { transform: `rotate(${angle}deg)` }],
    { duration, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }
  );
  clearTimeout(state.pointerLookTimer);
  if (reset) {
    state.pointerLookTimer = window.setTimeout(() => {
      if (!state.busyCat) headTo(0, { duration: 400 });
    }, reset);
  }
}

function blink() {
  if (reduced() || state.paused || document.hidden) return;
  for (const eyelid of dom.eyelids) {
    eyelid.animate([{ opacity: 0 }, { opacity: 0.95 }, { opacity: 0 }], {
      duration: 170,
      easing: "ease-in-out"
    });
  }
}

function glanceAtWatch() {
  if (reduced() || state.paused || document.hidden) return;
  headTo(5, { duration: 500, reset: 1800 });
}

function jamesPat() {
  if (reduced()) return;
  const base = getComputedStyle(dom.jamesLayer).transform;
  dom.jamesLayer.animate(
    [
      { transform: base === "none" ? "translateX(0)" : base, offset: 0 },
      { transform: "translateX(-6px) rotate(-0.35deg)", offset: 0.32 },
      { transform: "translateX(1px) rotate(0.15deg)", offset: 0.62 },
      { transform: "translateX(0)", offset: 1 }
    ],
    { duration: 1400, easing: "ease-in-out" }
  );
  headTo(2, { duration: 400, reset: 2300 });
}

function showCatsPeekAtDoor() {
  dom.catsPeek.style.opacity = "0";
  dom.catsPeek.classList.add("is-hidden");
  placeCat(dom.catWhiteWalk, CAT_POINTS.whiteStart, -4);
  placeCat(dom.catTabbyWalk, CAT_POINTS.tabbyStart, -10);
  dom.catWhiteWalk.style.opacity = "1";
  dom.catTabbyWalk.style.opacity = "1";
  dom.catWhiteSettled.style.opacity = "0";
  dom.catTabbySettled.style.opacity = "0";
}

function showWhiteSettled() {
  dom.catWhiteWalk.style.opacity = "0";
  placeCat(dom.catWhiteSettled, CAT_POINTS.whiteSettled);
  dom.catWhiteSettled.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease-out" });
  dom.catWhiteSettled.style.opacity = "1";
}

function showTabbySettled() {
  dom.catTabbyWalk.style.opacity = "0";
  placeCat(dom.catTabbySettled, CAT_POINTS.tabbySettled, -3);
  dom.catTabbySettled.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease-out" });
  dom.catTabbySettled.style.opacity = "1";
}

function cancelPadelMotion() {
  if (!state.busyPadel) return;
  state.padelRun += 1;
  cancelAnimations([dom.ballLayer, dom.racketImage, dom.printAtlassian]);
  state.busyPadel = false;
  placeBallAtBasket();
  state.ballInBasket = true;
  dom.stageWorld.dataset.ball = "basket";
}

function cancelGlobeMotion() {
  if (!state.busyGlobe) return;
  state.busyGlobe = false;
  cancelAnimations([dom.globeSpin, dom.globeContinents, dom.routePlane, dom.globeRoute.querySelector("path")]);
  dom.globeSpin.style.opacity = "0";
  dom.globeImage.style.opacity = "1";
  dom.globeRoute.style.opacity = "0";
  state.quizUnlocked = true;
  updateQuizAvailability();
  showNote(dom.globeNote);
}

function cancelDrawingMotion() {
  if (!state.busyDrawing) return;
  state.busyDrawing = false;
  cancelAnimations($$(".drawing-figure .wave-arm, .drawing-sun, .sun-rays, .doodle-cat"));
  $(".doodle-cats").style.opacity = "0";
}

async function catsAction() {
  if (state.busyCat) {
    announce("The cats are already on the move.");
    return;
  }
  if (state.catLoading) return;
  if (!$$('image[data-deferred="cats"]').every((image) => image.getAttribute("href"))) {
    state.catLoading = true;
    try {
      await ensureDeferred("cats");
    } catch {
      announce("The cats could not load. You can still read James’s story and work.");
      state.catLoading = false;
      return;
    }
    state.catLoading = false;
  }
  hideNotes();
  cancelIdleMotion();
  cancelVacuum();
  cancelPadelMotion();
  cancelGlobeMotion();
  cancelDrawingMotion();
  hideCursorControl();

  const currentlySettled = state.catTarget === "settled";
  if (state.paused || reduced()) {
    const next = currentlySettled ? "peeking" : "settled";
    state.busyCat = false;
    applyCatStateInstantly(next);
    setCatButtonsForState(next);
    if (next === "settled") {
      announce("The cats are out. The white cat is on the cushion and the tabby is by the window.");
    } else {
      announce("The cats are back behind the laundry door.");
    }
    return;
  }

  state.catRun += 1;
  const run = state.catRun;
  state.busyCat = true;
  setCatButtonsForState(currentlySettled ? "settled" : "opening");
  setCatsData(currentlySettled ? "returning" : "opening");
  dom.scratchWhite.hidden = true;
  dom.scratchTabby.hidden = true;

  const alive = () => run === state.catRun;

  try {
    flashRelay();
    const opening = doorTo(true, 620);
    await wait(320);
    if (!alive()) return;

    if (!currentlySettled) {
      setCatsData("leaving");
      showCatsPeekAtDoor();
      if (!alive()) return;

      const white = moveCat(dom.catWhiteWalk, [
        { transform: "translate(1320px, 648px) rotate(-4deg) scale(1)", offset: 0 },
        { transform: "translate(1255px, 708px) rotate(-1deg) scale(1)", offset: 0.16 },
        { transform: "translate(1110px, 775px) rotate(1deg) scale(1)", offset: 0.38 },
        { transform: "translate(915px, 792px) rotate(-1deg) scale(1)", offset: 0.63 },
        { transform: "translate(780px, 722px) rotate(0deg) scale(1)", offset: 0.78 },
        { transform: "translate(738px, 604px) rotate(-4deg) scale(1.03)", offset: 0.9 },
        { transform: "translate(680px, 558px) rotate(0deg) scale(1)", offset: 1 }
      ], 2250);

      await wait(420);
      if (!alive()) return;
      const tabby = moveCat(dom.catTabbyWalk, [
        { transform: "translate(1305px, 680px) rotate(-10deg) scale(1)", offset: 0 },
        { transform: "translate(1250px, 735px) rotate(-2deg) scale(1)", offset: 0.18 },
        { transform: "translate(1070px, 792px) rotate(1deg) scale(1)", offset: 0.41 },
        { transform: "translate(850px, 790px) rotate(-1deg) scale(1)", offset: 0.6 },
        { transform: "translate(672px, 748px) rotate(0deg) scale(1)", offset: 0.72 },
        { transform: "translate(575px, 665px) rotate(-3deg) scale(1)", offset: 0.8 },
        { transform: "translate(540px, 560px) rotate(-5deg) scale(1.02)", offset: 0.88 },
        { transform: "translate(357px, 456px) rotate(-2deg) scale(1)", offset: 0.95 },
        { transform: "translate(315px, 392px) rotate(-3deg) scale(1)", offset: 1 }
      ], 2900);

      window.setTimeout(() => { if (alive()) jamesPat(); }, 1450);
      await wait(530);
      if (!alive()) return;
      doorTo(false, 690);

      await white;
      if (!alive()) return;
      showWhiteSettled();
      await tabby;
      if (!alive()) return;
      showTabbySettled();
      await wait(260);
      if (!alive()) return;
    } else {
      setCatsData("returning");
      dom.catWhiteSettled.style.opacity = "0";
      dom.catTabbySettled.style.opacity = "0";
      placeCat(dom.catWhiteWalk, CAT_POINTS.whiteSettled);
      placeCat(dom.catTabbyWalk, CAT_POINTS.tabbySettled, -3);
      dom.catWhiteWalk.style.opacity = "1";
      dom.catTabbyWalk.style.opacity = "1";

      const white = moveCat(dom.catWhiteWalk, [
        { transform: "translate(680px, 558px) rotate(0deg) scale(1)", offset: 0 },
        { transform: "translate(738px, 604px) rotate(-4deg) scale(1)", offset: 0.1 },
        { transform: "translate(780px, 722px) rotate(0deg) scale(1)", offset: 0.22 },
        { transform: "translate(915px, 792px) rotate(1deg) scale(1)", offset: 0.44 },
        { transform: "translate(1120px, 780px) rotate(-1deg) scale(1)", offset: 0.69 },
        { transform: "translate(1270px, 710px) rotate(-2deg) scale(1)", offset: 0.9 },
        { transform: "translate(1320px, 648px) rotate(-4deg) scale(1)", offset: 1 }
      ], 1950);

      const tabby = moveCat(dom.catTabbyWalk, [
        { transform: "translate(315px, 392px) rotate(-3deg) scale(1)", offset: 0 },
        { transform: "translate(357px, 456px) rotate(-2deg) scale(1)", offset: 0.08 },
        { transform: "translate(540px, 560px) rotate(-5deg) scale(1)", offset: 0.16 },
        { transform: "translate(575px, 665px) rotate(-3deg) scale(1)", offset: 0.25 },
        { transform: "translate(672px, 748px) rotate(0deg) scale(1)", offset: 0.34 },
        { transform: "translate(850px, 790px) rotate(1deg) scale(1)", offset: 0.53 },
        { transform: "translate(1070px, 792px) rotate(-1deg) scale(1)", offset: 0.74 },
        { transform: "translate(1250px, 740px) rotate(-2deg) scale(1)", offset: 0.92 },
        { transform: "translate(1305px, 680px) rotate(-10deg) scale(1)", offset: 1 }
      ], 2450);

      await wait(250);
      if (!alive()) return;
      doorTo(false, 690);
      await Promise.all([white, tabby]);
      if (!alive()) return;
      dom.catWhiteWalk.style.opacity = "0";
      dom.catTabbyWalk.style.opacity = "0";
      dom.catsPeek.style.opacity = "1";
      dom.catsPeek.classList.remove("is-hidden");
      state.catTarget = "peeking";
      state.catState = "peeking";
      state.busyCat = false;
      setCatButtonsForState("peeking");
      savePreferences();
      announce("The cats are back behind the laundry door.");
      scheduleIdle();
      return;
    }

    state.catTarget = "settled";
    state.catState = "settled";
    state.busyCat = false;
    setCatButtonsForState("settled");
    savePreferences();
    announce("The cats are out. The white cat is on the cushion and the tabby is by the window.");
    scheduleIdle();
  } finally {
    if (alive() && state.busyCat) {
      state.busyCat = false;
      setCatButtonsForState(state.catTarget);
    }
  }
}

function finishCatMotion() {
  if (!state.busyCat) return;
  state.catRun += 1;
  stopGait();
  cancelAnimations([dom.catWhiteWalk, dom.catTabbyWalk, dom.catWhiteSettled, dom.catTabbySettled, dom.doorPanel]);
  state.busyCat = false;
  applyCatStateInstantly(state.catTarget);
}

function scratchCat(which) {
  if (state.busyCat || state.paused) return;
  if (state.catTarget !== "settled") return;
  hideNotes();
  const group = which === "white" ? dom.catWhiteSettled : dom.catTabbySettled;
  const point = which === "white" ? CAT_POINTS.whiteSettled : CAT_POINTS.tabbySettled;
  if (!reduced()) {
    group.animate([
      { transform: `translate(${point[0]}px, ${point[1]}px) rotate(0deg) scale(1)`, offset: 0 },
      { transform: `translate(${point[0]}px, ${point[1]}px) rotate(-4deg) scale(1.035)`, offset: 0.3 },
      { transform: `translate(${point[0]}px, ${point[1]}px) rotate(2deg) scale(1.01)`, offset: 0.65 },
      { transform: `translate(${point[0]}px, ${point[1]}px) rotate(0deg) scale(1)`, offset: 1 }
    ], { duration: 780, easing: "ease-in-out" });
    const sparkles = $("#scratch-sparkles");
    sparkles.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease-in-out" });
  }
  playSound("purr");
  announce(which === "white" ? "The white cat purrs." : "The tabby cat purrs.");
}

function flashNote(element) {
  if (!element) return;
  element.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.015)" }, { transform: "scale(1)" }],
    { duration: 450, easing: "ease-out" }
  );
}

function cheerSpurs() {
  hideNotes();
  dom.scarfFringe.classList.add("is-cheering");
  dom.stageWorld.classList.add("is-cheering");
  window.setTimeout(() => {
    dom.scarfFringe.classList.remove("is-cheering");
    dom.stageWorld.classList.remove("is-cheering");
  }, 1800);
  showNote(dom.spursNote, 5500);
  playSound("cheer");
  announce("Come on you Spurs.");
}

async function padelAction() {
  if (state.busyPadel) return;
  if (state.busyCat) {
    announce("Let the cats settle first, then have a hit.");
    return;
  }
  hideNotes();
  cancelIdleMotion();
  cancelVacuum();
  if (state.paused || reduced()) {
    state.ballInBasket = true;
    placeBallAtBasket();
    dom.stageWorld.dataset.ball = "basket";
    announce("The ball is back in the basket.");
    return;
  }
  state.busyPadel = true;
  const run = ++state.padelRun;
  const alive = () => run === state.padelRun;
  try {
    if (state.ballInBasket) {
      cancelAnimations([dom.ballLayer]);
      dom.ballLayer.style.opacity = "1";
      dom.ballLayer.style.transform = "translate(75px, -22px)";
      await dom.ballLayer.animate(
        [{ transform: "translate(75px, -22px) rotate(0deg)" }, { transform: "translate(0px, 0px) rotate(-40deg)" }],
        { duration: 430, easing: "ease-out" }
      ).finished.catch(() => {});
      if (!alive()) return;
      cancelAnimations([dom.ballLayer]);
      dom.ballLayer.style.transform = "translate(0px, 0px)";
      dom.ballLayer.style.opacity = "1";
    } else {
      dom.ballLayer.style.opacity = "1";
      dom.ballLayer.style.transform = "translate(0px, 0px)";
    }
    state.ballInBasket = false;
    dom.stageWorld.dataset.ball = "floor";

    if (state.catTarget === "settled") {
      const whitePoint = CAT_POINTS.whiteSettled;
      const tabbyPoint = CAT_POINTS.tabbySettled;
      dom.catWhiteSettled.animate([
        { transform: `translate(${whitePoint[0]}px, ${whitePoint[1]}px) rotate(0deg)` },
        { transform: `translate(${whitePoint[0]}px, ${whitePoint[1]}px) rotate(-4deg)` },
        { transform: `translate(${whitePoint[0]}px, ${whitePoint[1]}px) rotate(0deg)` }
      ], { duration: 900, easing: "ease-in-out" });
      dom.catTabbySettled.animate([
        { transform: `translate(${tabbyPoint[0]}px, ${tabbyPoint[1]}px) rotate(-3deg)` },
        { transform: `translate(${tabbyPoint[0]}px, ${tabbyPoint[1]}px) rotate(2deg)` },
        { transform: `translate(${tabbyPoint[0]}px, ${tabbyPoint[1]}px) rotate(-3deg)` }
      ], { duration: 900, easing: "ease-in-out" });
    }

    const swing = dom.racketImage.animate([
      { transform: "rotate(0deg)", offset: 0 },
      { transform: "rotate(10deg)", offset: 0.22 },
      { transform: "rotate(-25deg)", offset: 0.54 },
      { transform: "rotate(5deg)", offset: 0.78 },
      { transform: "rotate(0deg)", offset: 1 }
    ], { duration: 800, easing: "cubic-bezier(.2,.7,.2,1)" });

    await wait(280);
    if (!alive()) return;
    playSound("padel");
    dom.printAtlassian.style.transformOrigin = "center";
    window.setTimeout(() => {
      if (!alive()) return;
      dom.printAtlassian.animate([
        { transform: "rotate(0deg)" },
        { transform: "rotate(2.7deg) translate(1px, 1px)" },
        { transform: "rotate(0.8deg)" },
        { transform: "rotate(0deg)" }
      ], { duration: 1500, easing: "cubic-bezier(.2,.9,.3,1)" });
    }, 960);

    const flight = dom.ballLayer.animate([
      { transform: "translate(0px, 0px) rotate(0deg)", offset: 0 },
      { transform: "translate(-58px, -80px) rotate(-30deg)", offset: 0.14 },
      { transform: "translate(-180px, -220px) rotate(-100deg)", offset: 0.32 },
      { transform: "translate(-320px, -360px) rotate(-180deg)", offset: 0.5 },
      { transform: "translate(-370px, -392px) rotate(-260deg)", offset: 0.62 },
      { transform: "translate(-520px, -460px) rotate(-330deg)", offset: 0.72 },
      { transform: "translate(-700px, -450px) rotate(-420deg)", offset: 0.84 },
      { transform: "translate(-800px, -300px) rotate(-510deg)", offset: 0.93 },
      { transform: "translate(-870px, 55px) rotate(-560deg)", offset: 1 }
    ], { duration: 1600, easing: "linear", fill: "forwards" });

    await flight.finished.catch(() => {});
    if (!alive()) return;
    cancelAnimations([dom.ballLayer]);
    dom.ballLayer.style.transform = "translate(-870px, 55px)";
    dom.ballLayer.style.opacity = "0";
    dom.stageWorld.dataset.ball = "under-sofa";

    await swing.finished.catch(() => {});
    await wait(240);
    if (!alive()) return;
    placeBallAtBasket();
    state.ballInBasket = true;
    dom.stageWorld.dataset.ball = "basket";
    announce("The ball hit the print and rolled under the sofa. It is back in the basket.");
  } finally {
    if (alive()) state.busyPadel = false;
  }
}

function placeBallAtBasket() {
  cancelAnimations([dom.ballLayer]);
  dom.ballLayer.style.transform = "translate(75px, -22px)";
  dom.ballLayer.style.opacity = "0";
  dom.ballLayer.animate(
    [{ opacity: 0 }, { opacity: 1 }],
    { duration: 300, easing: "ease-out" }
  ).finished.catch(() => {});
  dom.ballLayer.style.opacity = "1";
}

async function globeAction() {
  if (state.busyGlobe) return;
  if (state.busyCat) {
    announce("Let the cats settle first, then spin the globe.");
    return;
  }
  hideNotes();
  cancelIdleMotion();
  cancelVacuum();
  state.quizUnlocked = true;
  updateQuizAvailability();
  if (state.paused || reduced()) {
    showNote(dom.globeNote);
    announce("Made in Essex. Now based in Sydney.");
    return;
  }
  state.busyGlobe = true;
  try {
    dom.globeSpin.style.opacity = "1";
    dom.globeImage.style.opacity = "0";
    dom.globeContinents.animate([
      { transform: "rotate(0deg)" },
      { transform: "rotate(-145deg)" },
      { transform: "rotate(-320deg)" }
    ], { duration: 2100, easing: "cubic-bezier(.3,.1,.2,1)", fill: "forwards" });

    dom.globeRoute.style.opacity = "1";
    const routePath = dom.globeRoute.querySelector("path");
    const length = routePath.getTotalLength();
    routePath.style.strokeDasharray = `${length}`;
    routePath.style.strokeDashoffset = `${length}`;
    routePath.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: 1900, easing: "ease-in-out", fill: "forwards" });
    dom.routePlane.animate([
      { transform: "translate(338px, 477px) rotate(0deg)", offset: 0 },
      { transform: "translate(376px, 430px) rotate(22deg)", offset: 0.25 },
      { transform: "translate(447px, 421px) rotate(70deg)", offset: 0.5 },
      { transform: "translate(499px, 462px) rotate(45deg)", offset: 0.74 },
      { transform: "translate(530px, 508px) rotate(12deg)", offset: 1 }
    ], { duration: 1950, easing: "ease-in-out" });

    await wait(2150);
    dom.routePlane.style.opacity = "0";
    dom.globeRoute.style.opacity = "0";
    dom.globeSpin.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease-out" }).finished.catch(() => {});
    dom.globeSpin.style.opacity = "0";
    dom.globeImage.style.opacity = "1";
    showNote(dom.globeNote);
    announce("Made in Essex. Now based in Sydney. The flag quiz is ready by the globe.");
  } finally {
    state.busyGlobe = false;
  }
}

function animateDrawing() {
  if (state.busyDrawing) return;
  hideNotes();
  if (state.paused || reduced()) {
    announce("The drawing is still pinned right where it belongs.");
    return;
  }
  state.busyDrawing = true;
  const arms = $$(".drawing-figure .wave-arm");
  const sun = $(".drawing-sun");
  const rays = $(".sun-rays");
  const doodleGroup = $(".doodle-cats");
  const doodleOne = $(".doodle-one");
  const doodleTwo = $(".doodle-two");

  arms.forEach((arm, index) => {
    arm.animate([
      { transform: "rotate(0deg)" },
      { transform: `rotate(${index % 2 ? -16 : 16}deg)` },
      { transform: "rotate(0deg)" }
    ], { duration: 560, delay: index * 35, iterations: 2, easing: "ease-in-out" });
  });
  sun?.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(70deg)" }], { duration: 1500, easing: "ease-in-out" });
  rays?.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(80deg)" }], { duration: 1500, easing: "ease-in-out" });
  doodleGroup.style.opacity = "1";
  doodleOne?.animate([
    { transform: "translate(-30px, 14px)", opacity: 0, offset: 0 },
    { transform: "translate(20px, 0px)", opacity: 1, offset: 0.2 },
    { transform: "translate(90px, -8px)", opacity: 1, offset: 0.55 },
    { transform: "translate(162px, 5px)", opacity: 1, offset: 0.85 },
    { transform: "translate(180px, 8px)", opacity: 0, offset: 1 }
  ], { duration: 1700, easing: "linear" });
  doodleTwo?.animate([
    { transform: "translate(-12px, 20px)", opacity: 0, offset: 0 },
    { transform: "translate(30px, 8px)", opacity: 1, offset: 0.26 },
    { transform: "translate(105px, 12px)", opacity: 1, offset: 0.62 },
    { transform: "translate(174px, 10px)", opacity: 1, offset: 0.9 },
    { transform: "translate(190px, 12px)", opacity: 0, offset: 1 }
  ], { duration: 1900, easing: "linear" });
  announce("The family drawing waves back.");
  window.setTimeout(() => {
    doodleGroup.style.opacity = "0";
    state.busyDrawing = false;
  }, 2000);
}

function scheduleBlink() {
  clearTimeout(state.blinkTimer);
  if (state.paused || reduced() || document.hidden) return;
  const delay = 6500 + Math.random() * 5500;
  state.blinkTimer = window.setTimeout(() => {
    blink();
    if (Math.random() > 0.68) glanceAtWatch();
    scheduleBlink();
  }, delay);
}

function setPauseAppearance() {
  const label = state.paused ? "Resume motion" : "Pause motion";
  dom.pauseToggle.textContent = label;
  dom.pauseToggle.setAttribute("aria-pressed", String(state.paused));
  dom.explorePause.textContent = label;
  dom.explorePause.setAttribute("aria-pressed", String(state.paused));
  dom.stageWorld.dataset.paused = String(state.paused);
}

function scheduleIdle(delay = 24000 + Math.random() * 12000) {
  clearTimeout(state.idleTimer);
  state.idleTimer = null;
  if (state.paused || reduced() || document.hidden) return;
  state.idleTimer = window.setTimeout(idleBeat, delay);
}

function idleBlocked() {
  return state.paused || reduced() || document.hidden || state.activeDialog || state.busyCat || state.busyPadel || state.busyGlobe || state.busyDrawing || state.vacuumActive || state.idleActive;
}

async function idleBeat() {
  state.idleTimer = null;
  if (idleBlocked()) {
    scheduleIdle(18000);
    return;
  }
  const options = ["glance", "blink"];
  if (state.catTarget === "settled") options.push("cat-pose");
  if (state.ballInBasket) options.push("investigate");
  const choice = options[Math.floor(Math.random() * options.length)];

  if (choice === "glance") {
    glanceAtWatch();
    headTo(-1.5, { duration: 600, reset: 1600 });
    announce("James glances at his watch.");
  } else if (choice === "cat-pose") {
    idleCatPose();
    announce("One of the cats settles into a different pose.");
  } else if (choice === "investigate") {
    announce("The white cat goes to investigate where the ball went.");
    await investigateBall();
  } else {
    blink();
  }
  scheduleIdle(26000 + Math.random() * 14000);
}

function idleCatPose() {
  if (state.paused || reduced() || state.catTarget !== "settled") return;
  const group = Math.random() > 0.45 ? dom.catWhiteSettled : dom.catTabbySettled;
  const point = group === dom.catWhiteSettled ? CAT_POINTS.whiteSettled : CAT_POINTS.tabbySettled;
  group.animate([
    { transform: `translate(${point[0]}px, ${point[1]}px) rotate(0deg) scale(1)` },
    { transform: `translate(${point[0] + 4}px, ${point[1] - 2}px) rotate(-3deg) scale(1.03, 1.04)` },
    { transform: `translate(${point[0]}px, ${point[1]}px) rotate(0deg) scale(1)` }
  ], { duration: 1600, easing: "ease-in-out" });
}

async function investigateBall() {
  if (state.catTarget !== "settled" || state.paused || reduced() || state.busyCat) return;
  const run = ++state.idleRun;
  state.idleActive = true;
  const alive = () => run === state.idleRun;
  dom.scratchWhite.hidden = true;
  dom.catWhiteSettled.style.opacity = "0";
  placeCat(dom.catWhiteWalk, CAT_POINTS.whiteSettled);
  dom.catWhiteWalk.style.opacity = "1";
  try {
    await moveCat(dom.catWhiteWalk, [
      { transform: "translate(680px, 558px) rotate(0deg)", offset: 0 },
      { transform: "translate(720px, 640px) rotate(-2deg)", offset: 0.2 },
      { transform: "translate(820px, 762px) rotate(1deg)", offset: 0.46 },
      { transform: "translate(920px, 770px) rotate(-2deg)", offset: 0.54 },
      { transform: "translate(930px, 768px) rotate(0deg)", offset: 0.68 },
      { transform: "translate(810px, 760px) rotate(1deg)", offset: 0.82 },
      { transform: "translate(680px, 558px) rotate(0deg)", offset: 1 }
    ], 2600);
    if (!alive()) return;
    dom.catWhiteWalk.style.opacity = "0";
    placeCat(dom.catWhiteSettled, CAT_POINTS.whiteSettled);
    dom.catWhiteSettled.style.opacity = "1";
    state.ballInBasket = false;
    dom.stageWorld.dataset.ball = "investigated";
    announce("The white cat had a good look under the sofa and came back.");
  } finally {
    if (alive()) {
      state.idleActive = false;
      if (state.catTarget === "settled") dom.scratchWhite.hidden = false;
      scheduleIdle(30000 + Math.random() * 12000);
    }
  }
}

function cancelIdleMotion() {
  state.idleRun += 1;
  if (state.idleActive) {
    stopGait();
    cancelAnimations([dom.catWhiteWalk]);
    state.idleActive = false;
    if (state.catTarget === "settled") {
      dom.catWhiteWalk.style.opacity = "0";
      placeCat(dom.catWhiteSettled, CAT_POINTS.whiteSettled);
      dom.catWhiteSettled.style.opacity = "1";
      dom.scratchWhite.hidden = false;
    }
  }
  clearTimeout(state.idleTimer);
  state.idleTimer = null;
}

function sendVacuum() {
  if (state.vacuumActive) return;
  if (state.busyCat || dom.stageWorld.dataset.cats === "opening" || dom.stageWorld.dataset.cats === "leaving" || dom.stageWorld.dataset.cats === "returning") {
    announce("The cat door has priority. Try the vacuum once the cats have settled.");
    return;
  }
  hideNotes();
  cancelIdleMotion();
  if (state.paused || reduced()) {
    dom.vacuumLayer.style.opacity = "0";
    dom.vacuumStatus.textContent = "Docked.";
    announce("The vacuum is docked.");
    return;
  }
  state.vacuumActive = true;
  dom.homeVacuum.textContent = "Vacuum returning…";
  dom.homeVacuum.disabled = true;
  dom.vacuumStatus.textContent = "Cleaning the clear floor.";
  dom.stageWorld.dataset.vacuum = "out";
  announce("Vacuum dispatched. It will avoid the cats and the blocks.");
  dom.vacuumLayer.style.opacity = "1";
  dom.vacuumLayer.style.transform = "translate(930px, 760px)";
  playSound("vacuum");
  dom.vacuumLayer.animate([
    { transform: "translate(930px, 760px) rotate(0deg)", offset: 0 },
    { transform: "translate(880px, 812px) rotate(-8deg)", offset: 0.18 },
    { transform: "translate(760px, 842px) rotate(8deg)", offset: 0.36 },
    { transform: "translate(585px, 824px) rotate(-8deg)", offset: 0.58 },
    { transform: "translate(475px, 792px) rotate(8deg)", offset: 0.78 },
    { transform: "translate(565px, 810px) rotate(-5deg)", offset: 0.9 },
    { transform: "translate(760px, 812px) rotate(5deg)", offset: 0.96 },
    { transform: "translate(930px, 760px) rotate(0deg)", offset: 1 }
  ], { duration: 3600, easing: "linear" }).finished.catch(() => {}).then(() => {
    if (!state.vacuumActive) return;
    dom.vacuumLayer.style.opacity = "0";
    dom.vacuumLayer.style.transform = "translate(930px, 760px)";
    state.vacuumActive = false;
    dom.homeVacuum.textContent = "Send the vacuum";
    dom.homeVacuum.disabled = false;
    dom.vacuumStatus.textContent = "Docked.";
    dom.stageWorld.dataset.vacuum = "docked";
    announce("The vacuum is back in its dock.");
    scheduleIdle();
  });
}

function cancelVacuum() {
  if (!state.vacuumActive) return;
  state.vacuumActive = false;
  cancelAnimations([dom.vacuumLayer]);
  dom.vacuumLayer.style.opacity = "0";
  dom.vacuumLayer.style.transform = "translate(930px, 760px)";
  dom.homeVacuum.textContent = "Send the vacuum";
  dom.homeVacuum.disabled = false;
  dom.vacuumStatus.textContent = "Docked.";
  dom.stageWorld.dataset.vacuum = "docked";
}

async function setSound(on) {
  state.sound = on;
  if (!on) {
    stopAllAudio();
    savePreferences();
    updateSoundUI();
    announce("Sound off.");
    return;
  }
  updateSoundUI();
  savePreferences();
  const ready = await ensureAudio();
  if (ready) playSound("chime");
  announce("Sound on.");
}

function stopAllAudio() {
  if (!audio.context) return;
  for (const record of audio.active.values()) {
    try { record.source.stop(); } catch { /* no-op */ }
  }
  audio.active.clear();
  if (audio.context.state === "running") {
    audio.context.suspend().catch(() => {});
  }
}

async function ensureAudio() {
  if (!state.sound || state.audioError) return false;
  try {
    if (!audio.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error("No AudioContext");
      audio.context = new Context();
    }
    if (audio.context.state === "suspended") await audio.context.resume();
    if (!audio.loading) {
      audio.loading = Promise.all([
        ["relay", "lounge/audio/relay.mp3"],
        ["chime", "lounge/audio/chime.mp3"],
        ["padel", "lounge/audio/padel.mp3"],
        ["purr", "lounge/audio/purr.mp3"],
        ["cheer", "lounge/audio/cheer.mp3"],
        ["vacuum", "lounge/audio/vacuum.mp3"]
      ].map(async ([name, url]) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Audio ${name} unavailable`);
        const buffer = await response.arrayBuffer();
        const decoded = await audio.context.decodeAudioData(buffer);
        audio.buffers.set(name, decoded);
      })).catch((error) => {
        state.audioError = true;
        throw error;
      });
    }
    await audio.loading;
    state.soundReady = true;
    return true;
  } catch {
    state.audioError = true;
    state.soundReady = false;
    return false;
  }
}

async function playSound(name) {
  if (!state.sound) return;
  if (!(await ensureAudio())) return;
  if (!audio.context || !audio.buffers.has(name)) return;
  const existing = audio.active.get(name);
  if (existing) {
    try { existing.source.stop(); } catch { /* no-op */ }
    audio.active.delete(name);
  }
  while (audio.active.size >= 3) {
    const [oldName, oldRecord] = audio.active.entries().next().value;
    try { oldRecord.source.stop(); } catch { /* no-op */ }
    audio.active.delete(oldName);
  }
  const source = audio.context.createBufferSource();
  const gain = audio.context.createGain();
  const buffer = audio.buffers.get(name);
  source.buffer = buffer;
  const volume = name === "purr" ? 0.24 : name === "relay" ? 0.38 : name === "cheer" ? 0.44 : name === "vacuum" ? 0.2 : 0.36;
  gain.gain.value = volume;
  source.connect(gain).connect(audio.context.destination);
  source.addEventListener("ended", () => {
    if (audio.active.get(name)?.source === source) audio.active.delete(name);
  });
  audio.active.set(name, { source, gain });
  try {
    source.start();
  } catch {
    audio.active.delete(name);
  }
}

function buildWorkNavigation() {
  CHAPTERS.forEach(([id, title], index) => {
    const chapter = document.getElementById(id);
    if (!chapter || chapter.querySelector(".chapter-nav")) return;
    const nav = document.createElement("div");
    nav.className = "chapter-nav";
    const prev = index === 0 ? null : CHAPTERS[index - 1];
    const next = index === CHAPTERS.length - 1 ? null : CHAPTERS[index + 1];
    if (prev) {
      const link = document.createElement("a");
      link.href = `#${prev[0]}`;
      link.dataset.workChapter = prev[0];
      link.innerHTML = `<span>Previous</span>${prev[1]}`;
      nav.append(link);
    } else {
      const blank = document.createElement("span");
      blank.setAttribute("aria-hidden", "true");
      nav.append(blank);
    }
    if (next) {
      const link = document.createElement("a");
      link.href = `#${next[0]}`;
      link.dataset.workChapter = next[0];
      link.innerHTML = `<span>Next</span>${next[1]}`;
      nav.append(link);
    } else {
      const link = document.createElement("a");
      link.href = "#work";
      link.dataset.workOverview = "";
      link.innerHTML = "<span>Return</span>All work";
      nav.append(link);
    }
    chapter.append(nav);
  });
}

function prepareWorkContent() {
  dom.workPanelBody.append(dom.workContent);
  dom.aboutCopyTarget.append(dom.aboutCopy);
  buildWorkNavigation();
  $$(".work-chapter", dom.workContent).forEach((chapter) => { chapter.hidden = true; });
  const overview = $("#work", dom.workContent);
  if (overview) overview.hidden = false;
  dom.workContent.classList.add("is-enhanced");
}

function renderWorkView(view, { focus = false, push = false } = {}) {
  const validChapter = CHAPTERS.some(([id]) => id === view);
  const overview = $("#work", dom.workContent);
  if (!overview) return;
  const showOverview = !validChapter;
  overview.hidden = !showOverview;
  $$(".work-chapter", dom.workContent).forEach((chapter) => {
    chapter.hidden = showOverview || chapter.id !== view;
  });
  state.workView = showOverview ? "work" : view;
  dom.workPanelBody.scrollTop = 0;

  if (focus) {
    const heading = showOverview ? overview.querySelector("h2") : document.querySelector(`#${view} h2`);
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  if (push) {
    const hash = showOverview ? "#work" : `#${view}`;
    history.replaceState({ lounge: "work", view: state.workView }, "", hash);
  }
}

function openWork(view = "work", trigger = null, { push = true } = {}) {
  if (!dom.workContent.isConnected) return;
  if (!dom.workDialog.open) openPanel(dom.workDialog, trigger || state.returnFocus || dom.workLink);
  renderWorkView(view, { focus: true });
  if (push && location.hash !== `#${view}`) {
    history.pushState({ lounge: "work", view }, "", `#${view}`);
    state.workHistoryPushed = true;
  }
  state.workView = view;
  scheduleIdle();
}

function openPanel(dialog, trigger = document.activeElement, { returnTo = null } = {}) {
  if (!dialog) return;
  const previous = state.activeDialog;
  state.activeDialog = dialog;
  const safeTrigger = trigger?.closest?.("dialog") ? dom.exploreOpen : trigger;
  state.returnFocus = returnTo || safeTrigger || dom.exploreOpen;
  if (previous && previous !== dialog && previous.open) {
    previous.close();
  }
  if (!dialog.open) {
    try { dialog.showModal(); } catch { dialog.setAttribute("open", ""); }
  }
  dom.html.classList.add("dialog-open");
  hideNotes();
  hideCursorControl();
  clearTimeout(state.idleTimer);
  state.idleTimer = null;
}

function clearWorkHash() {
  if (location.hash) {
    history.replaceState(null, "", `${location.pathname}${location.search}`);
  }
  state.workView = null;
  state.workHistoryPushed = false;
}

function closePanel(dialog) {
  if (!dialog?.open) return;
  if (dialog === dom.workDialog) clearWorkHash();
  dialog.close();
}

function handleDialogClose(dialog) {
  if (state.activeDialog === dialog) {
    state.activeDialog = null;
    const target = state.returnFocus;
    state.returnFocus = null;
    if (!$$("dialog[open]").length) dom.html.classList.remove("dialog-open");
    if (target && target.isConnected && !target.closest("[hidden]")) {
      window.setTimeout(() => {
        if ($$("dialog[open]").length) return;
        target.focus({ preventScroll: true });
      }, 0);
    }
    scheduleIdle(18000);
  }

  if (dialog === dom.workDialog) {
    clearWorkHash();
  }
}

function openExplore(trigger = dom.exploreOpen) {
  openPanel(dom.exploreDialog, trigger, { returnTo: trigger });
}

function openAbout(trigger = $("#james-control")) {
  openPanel(dom.aboutDialog, trigger, { returnTo: trigger });
}

function openHome(trigger = $("#laptop-control")) {
  openPanel(dom.homeDialog, trigger, { returnTo: trigger });
}

function updateQuizAvailability() {
  const visible = state.quizUnlocked;
  dom.quizLink.hidden = !visible;
  dom.exploreQuiz.hidden = !visible;
}

function openQuiz(trigger = dom.exploreQuiz) {
  updateQuizAvailability();
  renderQuiz();
  openPanel(dom.quizDialog, trigger, { returnTo: trigger });
  scheduleIdle();
}

/* Flag illustrations are drawn locally, with no external assets. */
function flagSvg(name) {
  const stars = (points, fill = "#fff") => points.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join("");
  const unionJack = `
    <rect width="30" height="18" fill="#173f87"/>
    <path d="M0 0 L30 18 M30 0 L0 18" stroke="#fff" stroke-width="4"/>
    <path d="M0 0 L30 18 M30 0 L0 18" stroke="#c7273b" stroke-width="1.7"/>
    <path d="M15 0 V18 M0 9 H30" stroke="#fff" stroke-width="6"/>
    <path d="M15 0 V18 M0 9 H30" stroke="#c7273b" stroke-width="3"/>
  `;
  switch (name) {
    case "australia":
      return `<svg viewBox="0 0 60 36" role="img" aria-hidden="true"><rect width="60" height="36" fill="#173f87"/><g>${unionJack}</g><path d="M15 20 l1.7 4.2 4.4 .3 -3.4 2.8 1.1 4.3 -3.8 -2.3 -3.8 2.3 1.1 -4.3 -3.4 -2.8 4.4 -.3 z" fill="#fff"/><g>${stars([[47,10,1.4],[51,17,1.6],[44,20,1.2],[49,25,1.1],[53,24,1.5]], "#fff")}</g></svg>`;
    case "japan":
      return `<svg viewBox="0 0 60 36" role="img" aria-hidden="true"><rect width="60" height="36" fill="#f8f7f2"/><circle cx="30" cy="18" r="10" fill="#be2b3b"/></svg>`;
    case "brazil":
      return `<svg viewBox="0 0 60 36" role="img" aria-hidden="true"><rect width="60" height="36" fill="#1c7c48"/><path d="M30 4 L56 18 L30 32 L4 18 Z" fill="#f2c53c"/><circle cx="30" cy="18" r="8" fill="#214d8f"/><path d="M23 16 C28 13 34 13 38 16" fill="none" stroke="#f6f6f1" stroke-width="2"/></svg>`;
    case "united-kingdom":
      return `<svg viewBox="0 0 60 36" role="img" aria-hidden="true"><g transform="scale(2)">${unionJack}</g></svg>`;
    default:
      return `<svg viewBox="0 0 60 36" role="img" aria-hidden="true"><rect width="60" height="36" fill="#ccc"/></svg>`;
  }
}

const QUIZ_QUESTIONS = [
  {
    prompt: "Which flag belongs to Australia?",
    options: [
      { flag: "australia", label: "Blue flag with the Union Jack and white stars" },
      { flag: "brazil", label: "Green flag with a yellow diamond and blue circle" },
      { flag: "japan", label: "White flag with a red circle" }
    ],
    answer: 0,
    fact: "That’s Australia."
  },
  {
    prompt: "Which flag belongs to Japan?",
    options: [
      { flag: "united-kingdom", label: "Blue flag with the Union Jack" },
      { flag: "japan", label: "White flag with a red circle" },
      { flag: "australia", label: "Blue flag with white stars" }
    ],
    answer: 1,
    fact: "That’s Japan."
  },
  {
    prompt: "Which flag belongs to Brazil?",
    options: [
      { flag: "australia", label: "Blue flag with the Union Jack" },
      { flag: "united-kingdom", label: "Red, white and blue Union Jack" },
      { flag: "brazil", label: "Green flag with a yellow diamond" }
    ],
    answer: 2,
    fact: "That’s Brazil."
  }
];

let quizState = { index: 0, answered: false, correct: 0, wrong: 0, done: false };

function renderQuiz() {
  const question = QUIZ_QUESTIONS[quizState.index];
  if (quizState.done) {
    dom.quizContent.innerHTML = `
      <p class="quiz-question">You finished.</p>
      <p class="quiz-feedback">${quizState.correct} of ${QUIZ_QUESTIONS.length} correct. ${quizState.wrong ? "A few flags got away — that's what replays are for." : "A clean sweep."}</p>
      <div class="quiz-controls">
        <button class="panel-button" type="button" data-quiz-replay>Play again</button>
        <a class="button" href="https://apps.apple.com/us/app/flagbreaker/id1659617282">Open Flagbreaker <span aria-hidden="true">↗</span></a>
      </div>
    `;
    dom.quizContent.querySelector("[data-quiz-replay]")?.addEventListener("click", () => {
      quizState = { index: 0, answered: false, correct: 0, wrong: 0, done: false };
      renderQuiz();
    });
    return;
  }

  dom.quizContent.innerHTML = `
    <p class="quiz-question">${quizState.index + 1} / ${QUIZ_QUESTIONS.length} · ${question.prompt}</p>
    <div class="flag-options" role="group" aria-label="${question.prompt}">
      ${question.options.map((option, index) => `<button class="flag-option" type="button" data-quiz-option="${index}" aria-label="Option ${index + 1}: ${option.label}">${flagSvg(option.flag)}<span aria-hidden="true">Option ${index + 1}</span></button>`).join("")}
    </div>
    <p class="quiz-feedback" id="quiz-feedback" aria-live="polite"></p>
    <div class="quiz-controls"><button class="panel-button" type="button" data-quiz-next hidden>Next flag</button></div>
  `;

  $$("[data-quiz-option]", dom.quizContent).forEach((button) => {
    button.addEventListener("click", () => {
      if (quizState.answered) return;
      const index = Number(button.dataset.quizOption);
      const correct = index === question.answer;
      quizState.answered = true;
      if (correct) quizState.correct += 1;
      else quizState.wrong += 1;
      button.classList.add(correct ? "is-correct" : "is-wrong");
      if (!correct) {
        const answerButton = $(`[data-quiz-option="${question.answer}"]`, dom.quizContent);
        answerButton?.classList.add("is-correct");
      }
      const feedback = $("#quiz-feedback", dom.quizContent);
      feedback.textContent = correct ? `Yes — ${question.fact}` : `Not quite. It’s ${question.options[question.answer].label.toLowerCase()}.`;
      const next = $("[data-quiz-next]", dom.quizContent);
      next.hidden = false;
      $$("[data-quiz-option]", dom.quizContent).forEach((optionButton) => { optionButton.disabled = true; });
      next.focus({ preventScroll: true });
    });
  });

  $("[data-quiz-next]", dom.quizContent)?.addEventListener("click", () => {
    if (quizState.index === QUIZ_QUESTIONS.length - 1) {
      quizState.done = true;
    } else {
      quizState.index += 1;
      quizState.answered = false;
    }
    renderQuiz();
  });
}

function openDirectRoute() {
  const hash = location.hash.replace("#", "");
  if (hash === "work" || CHAPTERS.some(([id]) => id === hash)) {
    openWork(hash === "work" ? "work" : hash, dom.workLink, { push: false });
  }
}

function playPosterAnimation(id) {
  const group = document.getElementById(`print-${id}`);
  const anim = group?.querySelector(".poster-anim");
  if (!anim) return false;
  if (state.paused || reduced()) return false;
  anim.classList.remove("is-playing");
  // Restart the CSS animation when the same print is used again.
  void anim.getBoundingClientRect();
  anim.classList.add("is-playing");
  if (id === "lehman") {
    $$("rect", anim).forEach((rect, index) => {
      rect.animate([
        { opacity: 0, fill: "#ffe7a0" },
        { opacity: 1, fill: "#fff2b7" },
        { opacity: 0.38, fill: "#ffe7a0" }
      ], { duration: 900, delay: index * 70, easing: "ease-in-out", fill: "forwards" });
    });
  }
  window.setTimeout(() => anim.classList.remove("is-playing"), 1900);
  return true;
}

function trapDialogFocus(event) {
  if (event.key !== "Tab") return;
  const dialog = state.activeDialog;
  if (!dialog?.open) return;
  const focusable = $$(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
    dialog
  ).filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
  if (!focusable.length) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  event.preventDefault();
  const active = document.activeElement;
  const index = focusable.indexOf(active);
  const nextIndex = index === -1
    ? (event.shiftKey ? focusable.length - 1 : 0)
    : (index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
  focusable[nextIndex].focus();
}

function setupModalEvents() {
  document.addEventListener("keydown", trapDialogFocus);
  $$("dialog").forEach((dialog) => {
    dialog.addEventListener("close", () => handleDialogClose(dialog));
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closePanel(dialog);
    });
  });
  $$("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => closePanel(button.closest("dialog")));
  });

  dom.workPanelBody.addEventListener("click", (event) => {
    const chapter = event.target.closest("[data-work-chapter]");
    if (chapter) {
      event.preventDefault();
      openWork(chapter.dataset.workChapter, null, { push: true });
      return;
    }
    const overview = event.target.closest("[data-work-overview]");
    if (overview) {
      event.preventDefault();
      openWork("work", null, { push: true });
    }
  });

  dom.workDialog.addEventListener("cancel", () => {
    clearWorkHash();
  });

  dom.aboutDialog.addEventListener("click", (event) => {
    if (event.target === dom.aboutDialog) closePanel(dom.aboutDialog);
  });
}

function setupHeaderEvents() {
  dom.soundToggle.addEventListener("click", () => setSound(!state.sound));

  $$("[data-open-work]").forEach((control) => {
    control.addEventListener("click", (event) => {
      event.preventDefault();
      openWork("work", control);
    });
  });

  dom.exploreOpen.addEventListener("click", () => openExplore(dom.exploreOpen));
}

function setupObjectEvents() {
  const actions = {
    cats: () => catsAction(),
    about: () => openAbout($("#james-control")),
    home: () => openHome($("#laptop-control")),
    lamp: () => cycleLamp(),
    spurs: () => cheerSpurs(),
    padel: () => padelAction(),
    globe: () => globeAction(),
    time: () => toggleTheme(),
    sound: () => setSound(!state.sound),
    quiz: () => openQuiz(dom.exploreQuiz)
  };

  $("#james-control").addEventListener("click", () => {
    hideNotes();
    if (state.paused || reduced()) {
      openAbout($("#james-control"));
      return;
    }
    waveAtViewer();
    window.setTimeout(() => openAbout($("#james-control")), 760);
  });

  $("#laptop-control").addEventListener("click", () => openHome($("#laptop-control")));
  $("#lamp-control").addEventListener("click", cycleLamp);
  $("#switch-control").addEventListener("click", () => {
    const turningOn = !state.lights;
    setLights(turningOn, { source: "switch" });
    playSound("relay");
    announce(turningOn ? "Room lights on." : "Room lights off.");
  });
  $("#globe-control").addEventListener("click", globeAction);
  $("#scarf-control").addEventListener("click", cheerSpurs);
  $("#padel-control").addEventListener("click", padelAction);
  $("#drawing-control").addEventListener("click", animateDrawing);
  dom.catsControl.addEventListener("click", catsAction);
  dom.catsControl.addEventListener("pointerenter", warmCats, { once: true });
  dom.catsControl.addEventListener("focus", warmCats, { once: true });
  dom.scratchWhite.addEventListener("click", () => scratchCat("white"));
  dom.scratchTabby.addEventListener("click", () => scratchCat("tabby"));

  $$("[data-action]").forEach((button) => {
    if (button.dataset.action === "quiz") return;
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      const returnTo = dom.exploreOpen;
      if (dom.exploreDialog.open) closePanel(dom.exploreDialog);
      if (action === "about") return openAbout(returnTo);
      if (action === "home") return openHome(returnTo);
      if (action === "quiz") return openQuiz(returnTo);
      actions[action]?.();
    });
  });

  $$(".poster-control").forEach((button) => {
    const posterId = button.dataset.poster;
    const chapterId = posterId === "lehman" ? "lehman-brothers" : posterId;
    button.addEventListener("click", () => {
      const poster = document.getElementById(`print-${posterId}`);
      const animation = playPosterAnimation(posterId);
      if (state.paused || reduced()) {
        openWork(chapterId, button);
        return;
      }
      window.setTimeout(() => openWork(chapterId, button), animation ? 460 : 0);
    });
  });

  $$("#globe-note .note-close, #spurs-note .note-close").forEach((button) => {
    button.addEventListener("click", hideNotes);
  });
  dom.quizLink.addEventListener("click", () => openQuiz(dom.quizLink));

  setupAnticipation();
}

function waveAtViewer() {
  if (reduced()) return;
  dom.wavePatch.style.opacity = "1";
  dom.waveArm.style.opacity = "1";
  dom.waveArm.animate([
    { transform: "rotate(0deg)", opacity: 1, offset: 0 },
    { transform: "rotate(142deg)", offset: 0.34 },
    { transform: "rotate(132deg)", offset: 0.48 },
    { transform: "rotate(152deg)", offset: 0.62 },
    { transform: "rotate(136deg)", offset: 0.76 },
    { transform: "rotate(144deg)", offset: 0.88 },
    { transform: "rotate(0deg)", opacity: 1, offset: 1 }
  ], { duration: 1250, easing: "cubic-bezier(.3,.8,.3,1)" });
  window.setTimeout(() => {
    dom.waveArm.style.opacity = "0";
    dom.wavePatch.style.opacity = "0";
  }, 1250);
  headTo(2, { duration: 300, reset: 900 });
  playSound("chime");
}

function setupAnticipation() {
  dom.posterControls.forEach((button) => {
    const poster = document.getElementById(`print-${button.dataset.poster}`);
    const enter = () => poster?.classList.add("is-anticipated");
    const leave = () => poster?.classList.remove("is-anticipated");
    button.addEventListener("pointerenter", enter);
    button.addEventListener("pointerleave", leave);
    button.addEventListener("focus", enter);
    button.addEventListener("blur", leave);
  });

  const racketButton = $("#padel-control");
  racketButton.addEventListener("focus", () => {
    if (reduced() || state.busyPadel || state.paused) return;
    if (state.ballInBasket) return;
    dom.racketImage.animate([
      { transform: "rotate(0deg)" },
      { transform: "rotate(9deg)" },
      { transform: "rotate(0deg)" }
    ], { duration: 520, easing: "ease-in-out" });
  });

  const scarf = $("#scarf-control");
  scarf.addEventListener("pointerenter", () => dom.scarfFringe.classList.add("is-hovered"));
  scarf.addEventListener("pointerleave", () => dom.scarfFringe.classList.remove("is-hovered"));

  $("#lamp-control").addEventListener("pointerenter", () => {
    $("#lamp-lights")?.animate([{ filter: "brightness(1)" }, { filter: "brightness(1.18)" }, { filter: "brightness(1)" }], { duration: 650, easing: "ease-in-out" });
  });
  $("#laptop-control").addEventListener("pointerenter", () => {
    $("#screen-bulbs")?.animate([{ opacity: 0.8 }, { opacity: 1 }, { opacity: 0.85 }], { duration: 600, easing: "ease-in-out" });
  });
  $("#globe-control").addEventListener("pointerenter", () => {
    if (state.busyGlobe) return;
    dom.globeImage.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(-5deg)" }, { transform: "rotate(0deg)" }], { duration: 520, easing: "ease-in-out" });
  });
  $("#switch-control").addEventListener("pointerenter", () => {
    $("#switch-state")?.animate([{ opacity: 0.6 }, { opacity: 1 }, { opacity: 0.8 }], { duration: 500, easing: "ease-in-out" });
  });
}

function setupTooltips() {
  let tooltipTimer = null;
  const hide = () => {
    clearTimeout(tooltipTimer);
    dom.sceneTooltip.hidden = true;
  };
  dom.objectControls.forEach((control) => {
    const show = (event) => {
      if (state.activeDialog) return;
      if (event?.type === "pointerenter" && !finePointerQuery.matches) return;
      const text = control.dataset.tooltip;
      if (!text) return;
      clearTimeout(tooltipTimer);
      tooltipTimer = window.setTimeout(() => {
        dom.sceneTooltip.textContent = text;
        dom.sceneTooltip.hidden = false;
        const worldRect = dom.stageWorld.getBoundingClientRect();
        const rect = control.getBoundingClientRect();
        const tooltipRect = dom.sceneTooltip.getBoundingClientRect();
        let x = rect.left - worldRect.left + rect.width / 2;
        let y = rect.top - worldRect.top - 7;
        x = Math.max(tooltipRect.width / 2 + 8, Math.min(worldRect.width - tooltipRect.width / 2 - 8, x));
        if (y < tooltipRect.height + 8) {
          y = rect.top - worldRect.top + rect.height + tooltipRect.height + 7;
        }
        dom.sceneTooltip.style.left = `${x}px`;
        dom.sceneTooltip.style.top = `${y}px`;
        dom.sceneTooltip.style.transform = "translate(-50%, -100%)";
      }, 120);
    };
    control.addEventListener("pointerenter", show);
    control.addEventListener("pointerleave", hide);
    control.addEventListener("focus", show);
    control.addEventListener("blur", hide);
    control.addEventListener("click", hide);
  });
  dom.stagePan.addEventListener("scroll", hide, { passive: true });

  dom.objectControls.forEach((control) => {
    control.addEventListener("focus", () => {
      if (!mobileQuery.matches) return;
      const controlRect = control.getBoundingClientRect();
      const viewportRect = dom.stagePan.getBoundingClientRect();
      // Only bring a control into view when it is genuinely off-screen. Moving
      // the pan on focus for a partly-visible control can move the target
      // between pointerdown and click and swallow the tap.
      if (controlRect.right < viewportRect.left + 44 || controlRect.left > viewportRect.right - 44) {
        const delta = controlRect.left - viewportRect.left - 28;
        dom.stagePan.scrollTo({ left: Math.max(0, dom.stagePan.scrollLeft + delta), behavior: "auto" });
      }
    });
  });
}

function setupPointerLook() {
  if (!finePointerQuery.matches) return;
  let ticking = false;
  const onMove = (event) => {
    if (state.activeDialog || state.busyCat || state.paused || reduced()) return;
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const rect = dom.stageWorld.getBoundingClientRect();
      if (!rect.width) return;
      const x = ((event.clientX - rect.left) / rect.width) * 1672;
      const y = ((event.clientY - rect.top) / rect.height) * 941;
      if (y < 240 || x < 640) {
        headTo(0, { duration: 300, reset: 900 });
        return;
      }
      const delta = Math.max(-2.4, Math.min(2.4, (x - 1040) / 170));
      headTo(delta, { duration: 250, reset: 1000 });
    });
  };
  dom.stageWorld.addEventListener("pointermove", onMove, { passive: true });
  dom.stageWorld.addEventListener("pointerleave", () => {
    if (!state.busyCat) headTo(0, { duration: 350 });
  });
}

function updateViewButtons() {
  dom.mobileViewButtons.forEach((button) => {
    button.setAttribute("aria-current", button.dataset.roomView === state.view ? "true" : "false");
  });
}

function viewScrollLeft(view) {
  const worldWidth = dom.stageWorld.getBoundingClientRect().width;
  const max = Math.max(0, dom.stagePan.scrollWidth - dom.stagePan.clientWidth);
  const cropRoom = worldWidth ? (dom.stagePan.clientWidth / worldWidth) * 1672 : 760;
  let roomX = 20;
  if (view === "sofa") {
    // Keep James, the cats and as much of the door as possible in view.
    roomX = Math.max(520, 1440 - cropRoom);
  } else if (view === "door") {
    roomX = Math.max(0, 1672 - cropRoom - 12);
  }
  return Math.max(0, Math.min(max, (roomX / 1672) * worldWidth));
}

function setRoomView(view, { smooth = true } = {}) {
  if (!mobileQuery.matches) return;
  state.view = view;
  updateViewButtons();
  const left = viewScrollLeft(view);
  dom.stagePan.scrollTo({ left, behavior: smooth && !reduced() ? "smooth" : "auto" });
}

function setupMobileViews() {
  if (!mobileQuery.matches) return;
  setRoomView("sofa", { smooth: false });
  updateViewButtons();
}

function updateCurrentView() {
  if (!mobileQuery.matches) return;
  const positions = ["desk", "sofa", "door"].map((view) => ({ view, left: viewScrollLeft(view) }));
  const current = dom.stagePan.scrollLeft;
  const nearest = positions.reduce((closest, item) => Math.abs(item.left - current) < Math.abs(closest.left - current) ? item : closest, positions[0]);
  if (nearest.view !== state.view) {
    state.view = nearest.view;
    updateViewButtons();
  }
}

function setupMobilePanning() {
  dom.mobileViewButtons.forEach((button) => {
    button.addEventListener("click", () => setRoomView(button.dataset.roomView));
  });

  dom.stagePan.addEventListener("scroll", () => {
    updateCurrentView();
    if (state.snapTimer) clearTimeout(state.snapTimer);
    state.snapTimer = window.setTimeout(() => {
      const positions = ["desk", "sofa", "door"].map((view) => viewScrollLeft(view));
      const current = dom.stagePan.scrollLeft;
      const nearest = positions.reduce((best, value) => Math.abs(value - current) < Math.abs(best - current) ? value : best, positions[0]);
      if (Math.abs(nearest - current) > 2) dom.stagePan.scrollTo({ left: nearest, behavior: reduced() ? "auto" : "smooth" });
    }, 150);
  }, { passive: true });

  const start = (event) => {
    const touch = event.touches?.[0] || event;
    state.drag = { x: touch.clientX, y: touch.clientY, scroll: dom.stagePan.scrollLeft, moved: false };
  };
  const move = (event) => {
    if (!state.drag) return;
    const touch = event.touches?.[0] || event;
    if (Math.abs(touch.clientX - state.drag.x) > 8 || Math.abs(touch.clientY - state.drag.y) > 8) state.drag.moved = true;
  };
  const end = () => {
    if (state.drag?.moved) state.suppressClickUntil = performance.now() + 450;
    state.drag = null;
  };
  dom.stagePan.addEventListener("touchstart", start, { passive: true });
  dom.stagePan.addEventListener("touchmove", move, { passive: true });
  dom.stagePan.addEventListener("touchend", end, { passive: true });
  dom.stagePan.addEventListener("pointerdown", start, { passive: true });
  dom.stagePan.addEventListener("pointermove", move, { passive: true });
  dom.stagePan.addEventListener("pointerup", end, { passive: true });

  dom.stageFit.addEventListener("click", (event) => {
    if (performance.now() < state.suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
}

function setupResponsiveEvents() {
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      cancelIdleMotion();
      if (mobileQuery.matches) {
        const current = state.view || "sofa";
        dom.stagePan.scrollTo({ left: viewScrollLeft(current), behavior: "auto" });
      }
      scheduleIdle();
    }, 180);
  });

  mobileQuery.addEventListener?.("change", () => {
    if (mobileQuery.matches) {
      requestAnimationFrame(() => setupMobileViews());
    }
    scheduleIdle();
  });

  reducedMotionQuery.addEventListener?.("change", (event) => {
    if (event.matches) {
      clearTimeout(state.idleTimer);
      clearTimeout(state.blinkTimer);
      state.idleTimer = null;
      cancelIdleMotion();
      cancelVacuum();
      if (state.busyCat) finishCatMotion();
      if (state.busyPadel) {
        state.padelRun += 1;
        cancelAnimations([dom.ballLayer, dom.racketImage, dom.printAtlassian]);
        state.busyPadel = false;
        placeBallAtBasket();
        state.ballInBasket = true;
        dom.stageWorld.dataset.ball = "basket";
      }
      cancelGlobeMotion();
      cancelDrawingMotion();
    } else {
      scheduleBlink();
      scheduleIdle(18000);
    }
  });
}

function setupKeyboard() {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.sceneTooltip && !dom.sceneTooltip.hidden) {
      dom.sceneTooltip.hidden = true;
    }
    if (!state.shortcuts || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if ($$("dialog[open]").length) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;

    const key = event.key.toLowerCase();
    const actions = {
      c: () => catsAction(),
      l: () => openHome(dom.exploreOpen),
      p: () => padelAction(),
      s: () => cheerSpurs(),
      g: () => globeAction(),
      w: () => openWork("work", dom.workLink),
      n: () => toggleTheme()
    };
    if (!actions[key]) return;
    event.preventDefault();
    actions[key]();
  });
}

function setupVisibility() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearTimeout(state.idleTimer);
      clearTimeout(state.blinkTimer);
      clearInterval(state.clockTimer);
      state.idleTimer = null;
      state.clockTimer = null;
      stopAllAudio();
    } else {
      startClock();
      scheduleIdle(16000);
      scheduleBlink();
    }
  });
}

function startClock() {
  clearInterval(state.clockTimer);
  state.clockTimer = window.setInterval(() => {
    if (document.hidden) return;
    refreshTheme();
    applyTheme(state.effectiveTheme, { persist: false });
    if (!query.month) {
      const month = sydneyParts().month;
      if (month !== state.month) {
        state.month = month;
        applySeason();
      }
    }
    if (state.lights && state.lastAction) {
      dom.homeLast.textContent = `${state.lastAction.text} · ${sydneyParts().clock}`;
    }
  }, 60000);
}

function setupControls() {
  dom.lightsSwitch.addEventListener("click", () => {
    const turningOn = !state.lights;
    setLights(turningOn, { source: "switch" });
    playSound("relay");
    announce(turningOn ? "Room lights on." : "Room lights off.");
  });
  $("#all-lights-off").addEventListener("click", () => {
    setLights(false, { source: "all" });
    playSound("relay");
    announce("All room lights off.");
  });
  dom.lampButtons.forEach((button) => {
    button.addEventListener("click", () => setLamp(button.dataset.lamp));
  });

  dom.themeButtons.forEach((button) => {
    button.addEventListener("click", () => setThemeSetting(button.dataset.themeSetting));
  });

  dom.homeCats.addEventListener("click", () => {
    closePanel(dom.homeDialog);
    catsAction();
  });
  dom.homeVacuum.addEventListener("click", () => {
    closePanel(dom.homeDialog);
    sendVacuum();
  });

  dom.seasonSwitch.addEventListener("click", () => {
    state.stringLightsHidden = !state.stringLightsHidden;
    applySeason();
    savePreferences();
    announce(state.stringLightsHidden ? "December window lights hidden." : "December window lights on.");
  });

  dom.pauseToggle.addEventListener("click", () => setPaused(!state.paused));
  dom.explorePause.addEventListener("click", () => setPaused(!state.paused));
  dom.resetRoom.addEventListener("click", resetRoom);
  dom.exploreReset.addEventListener("click", resetRoom);

  dom.shortcutsToggle.checked = state.shortcuts;
  dom.shortcutsToggle.addEventListener("change", () => {
    state.shortcuts = dom.shortcutsToggle.checked;
    savePreferences();
    updateShortcutUI();
    announce(state.shortcuts ? "Single-key shortcuts on." : "Single-key shortcuts off.");
  });

  $("#explore-quiz").addEventListener("click", () => {
    if (dom.exploreDialog.open) closePanel(dom.exploreDialog);
    openQuiz(dom.exploreOpen);
  });
}

function updateShortcutUI() {
  dom.shortcutsToggle.checked = state.shortcuts;
}

function setPaused(paused, { announcement = "" } = {}) {
  state.paused = paused;
  dom.html.classList.toggle("motion-paused", paused);
  if (paused) {
    clearTimeout(state.idleTimer);
    clearTimeout(state.blinkTimer);
    cancelIdleMotion();
    cancelVacuum();
    if (state.busyCat) {
      finishCatMotion();
    }
    if (state.busyPadel) {
      state.padelRun += 1;
      cancelAnimations([dom.ballLayer, dom.racketImage, dom.printAtlassian]);
      state.busyPadel = false;
      placeBallAtBasket();
      state.ballInBasket = true;
      dom.stageWorld.dataset.ball = "basket";
    }
    if (state.busyGlobe) {
      state.busyGlobe = false;
      dom.globeSpin.style.opacity = "0";
      dom.globeImage.style.opacity = "1";
      showNote(dom.globeNote);
    }
    if (state.busyDrawing) {
      state.busyDrawing = false;
      cancelAnimations($$(".drawing-figure .wave-arm, .drawing-sun, .sun-rays, .doodle-cat"));
      $(".doodle-cats").style.opacity = "0";
    }
  }
  setPauseAppearance();
  savePreferences();
  updateDashboard();
  if (paused) announce(announcement || "Motion paused. The room is holding still.");
  else {
    announce(announcement || "Motion on.");
    scheduleIdle(16000);
    scheduleBlink();
  }
}

function resetRoom() {
  closeAllDialogs();
  cancelIdleMotion();
  cancelVacuum();
  state.catRun += 1;
  state.padelRun = (state.padelRun || 0) + 1;
  stopGait();
  cancelAnimations([dom.catWhiteWalk, dom.catTabbyWalk, dom.catWhiteSettled, dom.catTabbySettled, dom.doorPanel, dom.ballLayer, dom.racketImage, dom.printAtlassian, dom.vacuumLayer, dom.globeImage, dom.routePlane, ...$$(".drawing-figure .wave-arm, .drawing-sun, .sun-rays, .doodle-cat")]);
  dom.jamesHead.getAnimations().forEach((animation) => animation.cancel());
  dom.jamesHead.style.transform = "rotate(0deg)";
  dom.waveArm.style.opacity = "0";
  dom.wavePatch.style.opacity = "0";
  $(".doodle-cats").style.opacity = "0";
  hideNotes();
  state.busyCat = false;
  state.busyPadel = false;
  state.busyGlobe = false;
  state.busyDrawing = false;
  state.vacuumActive = false;
  state.ballInBasket = false;
  state.quizUnlocked = false;
  state.lastAction = null;
  state.returnFocus = dom.exploreOpen;

  clearPreferences();

  state.cats = "peeking";
  state.catTarget = "peeking";
  state.lamp = "warm";
  state.lights = true;
  state.theme = "auto";
  state.sound = false;
  state.shortcuts = false;
  state.paused = false;
  state.stringLightsHidden = false;
  state.lastLit = "warm";
  state.month = query.month ? clampMonth(Number(query.month)) : sydneyParts().month;
  state.seasonal = state.month === 12;

  stopAllAudio();
  applyCatStateInstantly("peeking", { persist: false });
  dom.catWhiteSettled.style.opacity = "0";
  dom.catTabbySettled.style.opacity = "0";
  dom.ballLayer.style.opacity = "1";
  dom.ballLayer.style.transform = "translate(0px, 0px)";
  dom.stageWorld.dataset.ball = "floor";
  dom.vacuumLayer.style.opacity = "0";
  dom.globeImage.getAnimations().forEach((animation) => animation.cancel());
  dom.globeRoute.style.opacity = "0";
  dom.globeSpin.style.opacity = "0";
  dom.globeImage.style.opacity = "1";
  dom.scratchWhite.hidden = true;
  dom.scratchTabby.hidden = true;
  dom.pauseToggle.setAttribute("aria-pressed", "false");
  dom.explorePause.setAttribute("aria-pressed", "false");
  dom.html.classList.remove("motion-paused");
  setPauseAppearance();
  applyTheme(effectiveThemeForSetting("auto"), { persist: false });
  applyLighting({ persist: false });
  applySeason();
  dom.shortcutsToggle.checked = false;
  updateQuizAvailability();
  updateSoundUI();
  updateDashboard();
  updateShortcutUI();
  history.replaceState(null, "", `${location.pathname}${location.search}`);
  setCatButtonsForState("peeking");
  announce("Room reset. The cats are peeking and the lamp is warm.");
  scheduleIdle(16000);
  dom.exploreOpen.focus({ preventScroll: true });
}

function closeAllDialogs() {
  $$("dialog[open]").forEach((dialog) => {
    state.activeDialog = null;
    dialog.close();
  });
  dom.html.classList.remove("dialog-open");
  state.activeDialog = null;
  state.returnFocus = null;
}

function updateDashboard() {
  dom.homeCats.textContent = state.catTarget === "settled" ? "Call the cats back" : "Let the cats out";
  dom.exploreCats.textContent = dom.homeCats.textContent;
  dom.lightsSwitch.setAttribute("aria-checked", String(state.lights));
  dom.lightsSwitch.querySelector(".switch-label").textContent = state.lights ? "On" : "Off";
  dom.homeVacuum.textContent = state.vacuumActive ? "Vacuum returning…" : "Send the vacuum";
  dom.homeVacuum.disabled = state.vacuumActive;
  dom.vacuumStatus.textContent = state.vacuumActive ? "Cleaning the clear floor." : "Docked.";
  dom.pauseToggle.setAttribute("aria-pressed", String(state.paused));
  dom.explorePause.setAttribute("aria-pressed", String(state.paused));
  dom.seasonSwitch.setAttribute("aria-checked", String(state.seasonal && !state.stringLightsHidden));
  dom.seasonSwitch.querySelector(".switch-label").textContent = state.seasonal && !state.stringLightsHidden ? "On" : "Off";
  dom.shortcutsToggle.checked = state.shortcuts;
  updateSoundUI();
  updateQuizAvailability();
  dom.stageWorld.dataset.paused = String(state.paused);
  dom.stageWorld.dataset.month = String(state.month);
}

function setupGlobalEvents() {
  window.addEventListener("popstate", () => {
    const hash = location.hash.replace("#", "");
    if (hash === "work" || CHAPTERS.some(([id]) => id === hash)) {
      openWork(hash, dom.workLink, { push: false });
    } else if (dom.workDialog.open) {
      closePanel(dom.workDialog);
    }
  });

  document.addEventListener("click", (event) => {
    if (performance.now() < state.suppressClickUntil) return;
    const workLink = event.target.closest("[data-open-work]");
    if (workLink && !event.defaultPrevented) {
      event.preventDefault();
      openWork("work", workLink);
      return;
    }
    if (event.target.closest(".poster-control")) return;
  });
}

function exposeDebugApi() {
  window.lounge = Object.freeze({
    get enhanced() { return dom.html.classList.contains("is-enhanced"); },
    get state() {
      return {
        enhanced: dom.html.classList.contains("is-enhanced"),
        cats: state.catTarget,
        catSurface: dom.stageWorld.dataset.cats,
        lamp: state.lamp,
        lights: state.lights,
        theme: state.effectiveTheme,
        themeSetting: state.theme,
        month: state.month,
        seasonal: state.seasonal,
        sound: state.sound,
        soundReady: state.soundReady,
        audioError: state.audioError,
        audioActive: audio.active.size,
        shortcuts: state.shortcuts,
        paused: state.paused,
        vacuum: state.vacuumActive,
        ball: dom.stageWorld.dataset.ball || "floor",
        quizUnlocked: state.quizUnlocked,
        dialog: state.activeDialog?.id || null,
        workView: state.workView
      };
    },
    actions: {
      cats: catsAction,
      padel: padelAction,
      globe: globeAction,
      spurs: cheerSpurs,
      drawing: animateDrawing,
      reset: resetRoom,
      pause: (on) => setPaused(Boolean(on)),
      theme: (value) => setThemeSetting(value),
      sound: (on) => setSound(Boolean(on))
    },
    openWork,
    openHome,
    openExplore,
    openQuiz
  });
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(url);
    image.onerror = () => reject(new Error(`Could not load ${url}`));
    image.src = url;
  });
}

const deferredLoads = new Map();

async function ensureDeferred(group) {
  if (deferredLoads.has(group)) return deferredLoads.get(group);
  const images = $$(`image[data-deferred="${group}"]`);
  const job = Promise.all(images.map(async (image) => {
    const source = image.dataset.src;
    if (!source || image.getAttribute("href")) return;
    try {
      await loadImage(source);
      image.setAttribute("href", source);
    } catch {
      const fallback = source.replace(/\.webp$/, ".png");
      await loadImage(fallback);
      image.setAttribute("href", fallback);
    }
  }));
  deferredLoads.set(group, job);
  return job;
}

function warmCats() {
  ensureDeferred("cats").catch(() => {});
}

function hydrateDeferredArtwork() {
  window.setTimeout(() => warmCats(), 650);
}

async function preloadArtwork() {
  const overlayImages = $$(".scene-overlay image");
  const baseReady = dom.baseImage.decode ? dom.baseImage.decode() : Promise.resolve();
  const loadOverlay = async (image) => {
    const href = image.getAttribute("href");
    if (!href) return;
    try {
      await loadImage(href);
    } catch {
      if (!href.endsWith(".webp")) throw new Error(`Could not load ${href}`);
      const fallback = href.replace(/\.webp$/, ".png");
      await loadImage(fallback);
      image.setAttribute("href", fallback);
    }
  };
  await Promise.all([baseReady, ...overlayImages.map(loadOverlay)]);
}

function prepareInitialUI() {
  prepareWorkContent();
  setupModalEvents();
  setupHeaderEvents();
  setupObjectEvents();
  setupTooltips();
  setupPointerLook();
  setupMobileViews();
  setupMobilePanning();
  setupResponsiveEvents();
  setupKeyboard();
  setupVisibility();
  setupControls();
  setupGlobalEvents();

  applyTheme(effectiveThemeForSetting(state.theme), { persist: false });
  applyLighting({ persist: false });
  applySeason();
  applyCatStateInstantly(state.catTarget, { persist: false });
  state.catTarget = state.cats || "peeking";
  setCatButtonsForState(state.catTarget);
  placeCat(dom.catWhiteSettled, CAT_POINTS.whiteSettled);
  placeCat(dom.catTabbySettled, CAT_POINTS.tabbySettled, -3);
  updateSoundUI();
  updateShortcutUI();
  updateQuizAvailability();
  updateDashboard();
  setPauseAppearance();
  dom.scratchWhite.hidden = state.catTarget !== "settled";
  dom.scratchTabby.hidden = state.catTarget !== "settled";
  dom.ballLayer.style.opacity = "1";
  dom.ballLayer.style.transform = "translate(0px, 0px)";
  dom.stageWorld.dataset.ball = "floor";
  dom.vacuumLayer.style.opacity = "0";
  dom.globeSpin.style.opacity = "0";
  dom.globeImage.style.opacity = "1";

  if (!state.sound) stopAllAudio();
}

async function boot() {
  try {
    initialiseState();
    await preloadArtwork();
    if (state.catTarget === "settled") await ensureDeferred("cats");
    prepareInitialUI();
    dom.html.classList.add("is-enhanced");
    dom.sceneShell.removeAttribute("inert");
    dom.sceneShell.removeAttribute("aria-hidden");
    if (dom.skipLink) dom.skipLink.href = "#main";
    if (state.paused) {
      dom.html.classList.add("motion-paused");
    }
    state.effectiveTheme = effectiveThemeForSetting(state.theme);
    applyTheme(state.effectiveTheme, { persist: false });
    placeCat(dom.catWhiteWalk, CAT_POINTS.whiteStart);
    placeCat(dom.catTabbyWalk, CAT_POINTS.tabbyStart);
    requestAnimationFrame(() => {
      if (mobileQuery.matches) setupMobileViews();
    });
    hydrateDeferredArtwork();
    startClock();
    scheduleBlink();
    scheduleIdle(12000);
    window.setTimeout(() => {
      if (mobileQuery.matches) {
        setRoomView("sofa", { smooth: false });
        updateCurrentView();
      }
    }, 220);
    openDirectRoute();
    exposeDebugApi();
    if (new URLSearchParams(location.search).get("debug") === "1") {
      dom.html.dataset.debug = "true";
    }
  } catch (error) {
    dom.fallbackStatus.hidden = false;
    dom.fallbackStatus.textContent = "The interactive room could not load its artwork. You can still read about James, his work and his projects below.";
    dom.html.classList.remove("is-enhanced");
    exposeDebugApi();
  }
}

boot();
