"use strict";
const $ = (s) => document.getElementById(s),
  all = (s) => [...document.querySelectorAll(s)],
  invoke = (window.__TAURI__?.core || window.__TAURI_INTERNALS__).invoke,
  ctl = (cmd, value = 0) => invoke("control", { cmd, value }),
  panel = (kind) => invoke("panel", { kind }),
  show = (el, v, d = "block") => (el.style.display = v ? d : "none"),
  clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
  px = (n) => n + "px";
const paths = {
  apply: "M4 12L10 18L21 6",
  exit: "M10 4H4V20H10M9 12H21M16 7L21 12L16 17",
  src: "M3 4H21V20H3ZM3 16L9 10L14 15L17 12L21 16M16 8H16.2",
  out: "M3 4H21V20H3ZM10 8L16 12L10 16Z",
  small:
    "M12 3C6 3 2 7 2 12C2 19 8 22 13 21C18 20 11 15 16 15H19C25 15 21 3 12 3ZM7 11H7.3M11 7H11.3M16 8H16.3",
  gif: "M3 4H21V20H3ZM8 4V20M16 4V20M3 9H8M16 9H21M3 15H8M16 15H21",
  webm: "M3 6H15V18H3ZM15 10L22 6V18L15 14",
  logo: "M9 3H5Q3 3 3 5V9M15 3H19Q21 3 21 5V9M21 15V19Q21 21 19 21H15M9 21H5Q3 21 3 19V15M10 8L16 12 10 16Z",
  minus: "M5 12H19",
  close: "M6 6L18 18M18 6L6 18",
  crop: "M8 4H5Q3 4 3 6V9M16 4H19Q21 4 21 6V9M21 15V18Q21 20 19 20H16M8 20H5Q3 20 3 18V15M8 9H16V15H8Z",
  info: "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 11V16M12 7V7.5",
  feather: "M3 21L15 9M6 18V12L14 4C19 -1 25 6 20 11L17 14H13L15 16L12 19Z",
  undo: "M8 5L3 10L8 15M4 10H15C22 10 22 20 15 20H11",
  copy: "M8 8H20V21H8ZM4 16V3H16",
  save: "M4 3H16L21 8V21H4ZM8 3V10H16V4M8 21V14H17V21",
  rec: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12",
  stop: "M6 6H18V18H6Z",
  select: "M5 3L20 13L13 14L10 21Z",
  pen: "M3 21L5 15L17 3L21 7L9 19ZM14 6L18 10",
  marker: "M7 14L16 3L21 8L11 18ZM9 16L6 20H3L7 14M12 21H21",
  line: "M4 20L20 4",
  rect: "M3 5H21V19H3Z",
  arrow: "M3 19C3 -5 20 26 20 4M13 9L20 4L22 12",
  text: "M4 8V4H20V8M12 4V20M8 20H16",
  del: "M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17",
  pause: "M8 5V19M16 5V19",
  play: "M6 4L19 12L6 20Z",
};
const icon = (n) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[n] +
  '"/></svg>';
all("[data-icon]").forEach((e) =>
  e.insertAdjacentHTML("afterbegin", icon(e.dataset.icon)),
);
for (let b of all("button")) {
  const k = b.dataset.icon || b.dataset.f || b.dataset.act;
  if (!k || !paths[k] || b.closest("#formats")) continue;
  const desc = b.title || b.textContent.trim();
  b.title = desc;
  b.setAttribute("aria-label", desc);
  b.innerHTML = icon(k);
}
const tools = {
  select: "Выбрать для правки или удаления",
  pen: "Карандаш со сглаживанием",
  marker: "Маркер",
  line: "Линия",
  rect: "Прямоугольник",
  arrow: "Стрелка от руки",
  text: "Текст · кликните по кадру или начните печатать",
};
$("tools").innerHTML =
  Object.entries(tools)
    .map(
      ([k, v]) =>
        '<button title="' +
        v +
        '" data-tool="' +
        k +
        '">' +
        icon(k) +
        "</button>",
    )
    .join("") +
  '<hr><button class="palette-toggle" aria-controls="palette"></button>' +
  '<hr><button data-act="undo" title="Отменить Ctrl+Z">' +
  icon("undo") +
  '</button><button data-act="del" title="Удалить">' +
  icon("del") +
  "</button>";
const palette = $("palette"),
  paletteToggles = all(".palette-toggle"),
  colors = [
    ["#ffffff", "Белый"],
    ["#000000", "Чёрный"],
    ["#ff535b", "Красный"],
    ["#ffd45b", "Жёлтый"],
    ["#51d988", "Зелёный"],
    ["#56a6ff", "Синий"],
  ];
for (const [color, label] of colors) {
  const swatch = document.createElement("button");
  swatch.dataset.ink = color;
  swatch.style.setProperty("--swatch", color);
  swatch.title = label;
  $("swatches").append(swatch);
}
for (const size of [2, 4, 7, 11, 16])
  $("width").add(new Option(size + " px", size));
$("width").value = "4";
for (const button of paletteToggles) {
  button.title = "Цвет и размер кисти";
  button.setAttribute("aria-expanded", "false");
}
let paletteAnchor = null,
  paletteScreen = [0, 0, 0, 0],
  inkColor = $("color").value;
function updatePalette() {
  all("[data-ink]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.ink === inkColor)),
  );
  for (const button of paletteToggles)
    button.style.setProperty("--swatch", inkColor);
}
updatePalette();
function placePalette() {
  if (!paletteAnchor) return;
  if (mode === "rec") {
    const r = $("timer").getBoundingClientRect();
    palette.style.left = px(r.left + (r.width - palette.offsetWidth) / 2);
    palette.style.top = px(r.top + (r.height - palette.offsetHeight) / 2);
    return;
  }
  const [left, top, right, bottom] = paletteScreen,
    r = $("tools").getBoundingClientRect(),
    anchor = paletteAnchor.getBoundingClientRect(),
    w = palette.offsetWidth,
    h = palette.offsetHeight,
    x = r.right + 6 + w <= right ? r.right + 6 : r.left - w - 6;
  palette.style.left = px(clamp(x, left + 4, right - w - 4));
  palette.style.top = px(clamp(anchor.top, top + 4, bottom - h - 4));
}
function closePalette(restoreFocus = false) {
  if (!paletteAnchor) return;
  palette.hidden = true;
  paletteAnchor.setAttribute("aria-expanded", "false");
  if (restoreFocus) paletteAnchor.focus();
  paletteAnchor = null;
}
for (const button of paletteToggles) {
  button.onclick = () => {
    const open = paletteAnchor !== button;
    closePalette();
    if (!open) return;
    paletteAnchor = button;
    palette.hidden = false;
    button.setAttribute("aria-expanded", "true");
    placePalette();
    (palette.querySelector('[aria-pressed="true"]') || $("color")).focus();
  };
}
$("closePalette").onclick = () => closePalette(true);
function applyStyle(color) {
  const m = marks[sel];
  if (mode === "rec" || tool !== "select" || !m) return;
  snapshot();
  if (color) m.c = inkColor;
  else m.t = brushSize(m.k);
  changed();
}
function brushSize(k) {
  const size = +$("width").value;
  return k === "text" ? Math.min(box[3] / 1.3, Math.max(22, size * 9.5)) : size;
}
function chooseInk(color) {
  if (color === inkColor) return;
  inkColor = color;
  updatePalette();
  applyStyle(true);
}

$("fps").innerHTML = [1, 4, 6, 8, 10, 12, 15, 20, 24, 30]
  .map((n) => '<option value="' + n + '">' + n + " FPS</option>")
  .join("");
let mode = "idle",
  opts = {},
  tool = "select",
  marks = [],
  historyList = [],
  sel = -1,
  drag = null,
  box = [0, 0, 0, 0],
  sw = 0,
  sh = 0,
  ratio = 1,
  rect,
  gen = 0,
  delay,
  ready = false,
  copyAfterEncode = false,
  format = "gif",
  fps = 12,
  rate = 12,
  total = 0,
  start = 0,
  end = 0,
  pos = 0,
  playing = false,
  result = true,
  options = false,
  stamp = 0,
  busy = false,
  toastTimer,
  recClock,
  typing = false,
  fetching = false,
  seq = 0;
const ctx = $("ink").getContext("2d", { willReadFrequently: true }),
  guide = $("guide").getContext("2d"),
  now = () => performance.now(),
  len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  region = () => box.map(Math.round);
function toast(t) {
  clearTimeout(toastTimer);
  $("toast").textContent = tr(String(t)).slice(0, 250);
  show($("toast"), true);
  toastTimer = setTimeout(() => show($("toast"), false), 3200);
}
window.onunhandledrejection = (e) => toast(e.reason);
function switchMode(m) {
  closePalette();
  mode = document.body.dataset.mode = m;
  copyAfterEncode = false;
  playing = false;
  drag = null;
  seq++;
  for (let id of ["box", "bar", "guide", "tools", "toast", "type"])
    show($(id), false);
  typing = false;
  clearTimeout(delay);
  clearInterval(recClock);
}
function status(o) {
  opts = o;
  setOld(o.old ?? 0, o.oldName || "Num Lock");
  $("combo").value = o.key || 44;
  $("apply").disabled = !o.ready;
  summary(o);
}
function summary(o) {
  $("summary").textContent = o.active
    ? tr("Назначения включены. Проверьте клавиши или измените сочетание.")
    : tr("Нажмите клавиши для проверки или сразу включите назначения.");
  detail();
}
let screens = [],
  oldKey = 0;
$("old").onfocus = () => ctl("listen", 1);
$("old").onblur = () => ctl("listen", 0);
function setOld(k, label) {
  oldKey = k;
  $("old").value = k ? label : "";
  $("ev2").textContent = k
    ? tr("Нажмите поле и задайте клавишу")
    : tr("Переназначение отключено");
}
$("clearOld").onclick = () => setOld(0, "");
$("old").onkeydown = (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (e.key === "Escape") return e.target.blur();
  if (["Control", "Meta", "Alt", "Shift"].includes(e.key) || e.repeat) return;

  let mod = +e.altKey + 2 * e.ctrlKey + 4 * e.shiftKey + 8 * e.metaKey;
  if (e.keyCode > 0 && e.keyCode < 256)
    setOld(
      mod * 256 + e.keyCode,
      [
        e.ctrlKey && "Ctrl",
        e.altKey && "Alt",
        e.shiftKey && "Shift",
        e.metaKey && "Win",
        e.code.replace(/^Key|^Digit/, ""),
      ]
        .filter(Boolean)
        .join(" + "),
    );
};
function detail() {
  let key = +$("combo").value;
  $("detail").textContent = !opts.ready
    ? tr("Перезапустите FrameLoop для подключения клавиатуры.")
    : key === 44 && opts.snip
      ? tr("При включении отключим привязку Print Screen к «Ножницам».")
      : (key === 1881 && !opts.snip
          ? tr("Также работает Print Screen. ")
          : "") + tr("Крестик отключает вызов другой программы.");
}
$("combo").onchange = detail;
async function settings() {
  switchMode("settings");
  $("ev1").textContent = "FrameLoop";
  $("ev2").textContent = tr("Цифровой блок останется включён");
  status(await panel("settings"));
}
async function hide() {
  switchMode("idle");
  await ctl("hide");
  marks = [];
  historyList = [];
  sel = -1;
  for (const id of ["background", "movie", "ink", "guide"]) $(id).width = 1;
}
async function shot() {
  switchMode("shot");
  $("shade").style.clipPath = "none";
  rect = null;
  box = [0, 0, 0, 0];
  sel = -1;
  marks = [];
  historyList = [];
  pick("select");
  show($("hint"), true);
  [sw, sh, screens = []] = await panel("shot");
  const first = screens[0] || [0, 0, sw, sh];
  $("hint").style.left = ((first[0] + first[2] / 2) * 100) / sw + "%";
  $("hint").style.top = ((first[1] + first[3] * 0.05) * 100) / sh + "%";
  await frame($("background"), sw, sh, 0, false);
  await panel("show");
}
async function frame(el, w, h, i, decoded) {
  let ticket = ++seq;
  let bytes = await invoke("pixels", { index: i, decoded });
  if (ticket !== seq) return;
  let data = new Uint8ClampedArray(bytes);
  if (data.length !== w * h * 4) return;
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
  el.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
}
function position(el, x, y, w, h) {
  Object.assign(el.style, {
    left: px(x),
    top: px(y),
    width: px(w),
    height: px(h),
  });
}
function layout() {
  if (!["edit", "shot"].includes(mode)) return;
  let [x, y, w, h] = box,
    edit = mode === "edit",
    W = innerWidth,
    H = innerHeight;
  if (!edit) ratio = W / sw;
  show($("hint"), !edit && !w);
  let visible = w > 0 && h > 0;
  for (let id of ["box", "guide", "tools"])
    show($(id), visible, id === "tools" ? "flex" : "block");
  show($("bar"), !edit && visible, "flex");
  if (!visible) {
    closePalette();
    $("shade").style.clipPath = "none";
    return;
  }
  if (edit) {
    let r = $("stage").getBoundingClientRect();
    ratio = Math.min(r.width / w, r.height / h, 1 / devicePixelRatio);
    x = r.left + (r.width - w * ratio) / 2;
    y = r.top + (r.height - h * ratio) / 2;
    position($("movie"), x - r.left, y - r.top, w * ratio, h * ratio);
  } else {
    x *= ratio;
    y *= ratio;
  }
  let a = w * ratio,
    b = h * ratio;
  rect = { x, y, a, b };
  if (!edit) {
    // Cut the live selection out of the dimming layer without changing image pixels.
    $("shade").style.clipPath =
      `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${x}px ${y}px,${x + a}px ${y}px,${x + a}px ${y + b}px,${x}px ${y + b}px,${x}px ${y}px)`;
  }
  position($("box"), x, y, a, b);
  if ($("ink").width !== w || $("ink").height !== h) {
    $("ink").width = w;
    $("ink").height = h;
  }
  $("badge").textContent = w + " × " + h + " px";
  $("badge").style.top = px(y > 36 ? -34 : 5);
  $("badge").style.left = px(Math.min(0, W - x - 140));
  let t = $("tools"),
    bar = $("bar");
  const [sx, sy, mw, mh] = (!edit &&
    screens
      .find(
        ([l, t, w, h]) =>
          x + a > l * ratio &&
          x + a <= (l + w) * ratio &&
          y + b > t * ratio &&
          y + b <= (t + h) * ratio,
      )
      ?.map((n) => n * ratio)) || [0, 0, W, H];
  if (!edit) {
    W = sx + mw;
    H = sy + mh;
  }
  const tw = t.offsetWidth,
    th = t.offsetHeight,
    tx = edit ? W - tw - 19 : clamp(x + a + 6, sx + 4, W - tw - 4),
    bottom = edit ? $("stage").getBoundingClientRect().bottom : H - 5,
    ty = clamp(y + b - th, edit ? 62 : sy + 5, bottom - th);
  Object.assign(t.style, { left: px(tx), top: px(ty) });
  paletteScreen = [sx, sy, W, H];
  placePalette();
  if (!edit) {
    const bw = bar.offsetWidth,
      bh = bar.offsetHeight,
      gap = 6;
    let by = y + b + bh + gap + 4 <= H
      ? y + b + gap
      : Math.max(sy + 4, y > sy + bh + gap + 4 ? y - bh - gap : H - bh - 4);
    let bx = clamp(x + a - bw, sx + 4, W - bw - 4);
    if (
      by < ty + t.offsetHeight &&
      by + bh > ty &&
      bx + bw > tx &&
      bx < tx + tw
    )
      bx = clamp(
        tx > sx + mw / 2 ? tx - gap - bw : tx + tw + gap,
        sx + 4,
        W - bw - 4,
      );
    bar.style.top = px(by);
    bar.style.left = px(bx);
  }
  W = innerWidth;
  H = innerHeight;
  let d = devicePixelRatio;
  $("guide").width = Math.round(W * d);
  $("guide").height = Math.round(H * d);
  $("guide").style.width = px(W);
  $("guide").style.height = px(H);
  guide.setTransform(d, 0, 0, d, 0, 0);
  if (typing) fitText();
  draw();
}

all("button[title]").forEach((b) => b.setAttribute("aria-label", b.title));
function pick(k) {
  sel = -1;
  tool = k;
  all("[data-tool]").forEach((e) =>
    e.classList.toggle("on", e.dataset.tool === k),
  );
  document.body.dataset.tool = k;
  if (k === "text") toast(tr("Кликните по кадру или начните печатать"));
  else show($("toast"), false);
  if (rect) draw();
}
function path(m) {
  return brushGeometry(m).center;
}
function bounds(m) {
  let xs = m.p.map((p) => p[0]),
    ys = m.p.map((p) => p[1]);
  if (m.k === "text") {
    let [x, y] = m.p[0];
    ctx.font = m.t + "px Lapkoi,Segoe UI";
    let lines = m.s.split("\n");
    return [
      x,
      y,
      x + Math.max(12, ...lines.map((l) => ctx.measureText(l).width)),
      y + lines.length * m.t * 1.24,
    ];
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
function rotatePoint([x, y], [a, b], r) {
  return [
    a + (x - a) * Math.cos(r) - (y - b) * Math.sin(r),
    b + (x - a) * Math.sin(r) + (y - b) * Math.cos(r),
  ];
}
function textFrame(m) {
  let [x, y, u, v] = bounds(m),
    center = [(x + u) / 2, (y + v) / 2];
  const pts = [
    [x, y],
    [u, y],
    [u, v],
    [x, v],
    [center[0], y - 25 / ratio],
  ].map((p) => rotatePoint(p, center, m.angle || 0));
  return { center, pts };
}
function paint(m) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.fillStyle = ctx.strokeStyle = m.c;
  ctx.lineWidth = m.t;
  if (m.k === "text") {
    ctx.font = m.t + "px Lapkoi,Segoe UI";
    const [cx, cy] = textFrame(m).center;
    ctx.translate(cx, cy);
    ctx.rotate(m.angle || 0);
    ctx.translate(-cx, -cy);
    ctx.textBaseline = "top";
    let [x, y] = m.p[0];
    m.s.split("\n").forEach((l, i) => ctx.fillText(l, x, y + i * m.t * 1.24));
  } else {
    const g = brushGeometry(m);
    if (m.k === "marker") ctx.globalAlpha = 0.45;
    ctx.fill(g.ink);
  }
  ctx.restore();
}
const handles = () => {
  let { x, y, a, b } = rect;
  return [
    [x, y],
    [x + a / 2, y],
    [x + a, y],
    [x + a, y + b / 2],
    [x + a, y + b],
    [x + a / 2, y + b],
    [x, y + b],
    [x, y + b / 2],
  ];
};
const project = (p) => [rect.x + p[0] * ratio, rect.y + p[1] * ratio],
  local = (p) => [(p[0] - rect.x) / ratio, (p[1] - rect.y) / ratio];
function dot([x, y]) {
  guide.fillStyle = "white";
  guide.strokeStyle = "#29292b";
  guide.beginPath();
  guide.arc(x, y, 4, 0, Math.PI * 2);
  guide.fill();
  guide.stroke();
}
function draw() {
  if (!rect) return;
  ctx.clearRect(0, 0, box[2], box[3]);
  marks.forEach(paint);
  $("ink").style.opacity = mode === "edit" && ready && result ? 0 : 1;
  guide.clearRect(0, 0, innerWidth, innerHeight);
  if (mode === "shot") handles().forEach(dot);
  let m = marks[sel];
  if (!m || typing || drag?.k === "draw" || tool !== "select") return;
  guide.strokeStyle = "#fff";
  guide.shadowColor = "#111";
  guide.shadowBlur = 2;
  if (m.k === "text") {
    let pts = textFrame(m).pts.map(project);
    guide.beginPath();
    guide.moveTo(...pts[0]);
    for (const p of pts.slice(1, 4)) guide.lineTo(...p);
    guide.closePath();
    guide.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
    guide.lineTo(...pts[4]);
    guide.stroke();
    pts.forEach(dot);
  } else {
    let [x, y, u, v] = bounds(m),
      [a, b] = project([x, y]);
    guide.setLineDash([4, 3]);
    guide.strokeRect(a, b, (u - x) * ratio, (v - y) * ratio);
    guide.setLineDash([]);
  }
  guide.shadowBlur = 0;
}
function hit(p) {
  return marks.findLastIndex((m) => {
    if (m.k === "text") {
      let [a, b, c, d] = bounds(m);
      const [x, y] = rotatePoint(p, textFrame(m).center, -(m.angle || 0));
      return x >= a && x <= c && y >= b && y <= d;
    }
    ctx.lineWidth = Math.max(14 / ratio, m.t * 2);
    return (
      ctx.isPointInPath(brushGeometry(m).ink, ...p) ||
      ctx.isPointInStroke(path(m), ...p)
    );
  });
}
function snapshot() {
  historyList.push(structuredClone(marks));
  if (historyList.length > 70) historyList.shift();
}
let draft;
function openText(q, initial = "") {
  const i = hit(q);
  if (!initial && marks[i]?.k === "text") {
    editText(i);
    return;
  }
  const size = brushSize("text");
  const x = clamp(q[0], 0, box[2] - Math.min(110, size * 2.6)),
    y = clamp(q[1], 0, box[3] - size * 1.28);
  marks.push({ k: "text", p: [[x, y]], s: initial, t: size, c: inkColor });
  editText(marks.length - 1, true);
}
function editText(i, fresh = false) {
  const m = marks[i],
    t = $("type");
  show($("toast"), false);
  if (mode === "edit") invalidate();
  typing = true;
  sel = i;
  draft = { fresh, original: structuredClone(m), anchor: [...m.p[0]] };
  t.value = m.s;
  m.s = "";
  show(t, true);
  fitText();
  draw();
  t.focus({ preventScroll: true });
  t.setSelectionRange(t.value.length, t.value.length);
}
function fitText() {
  if (!typing) return;
  const m = marks[sel],
    t = $("type");
  const [ax, ay] = draft.anchor;
  const [, , right, bottom] = bounds({
    ...m,
    p: [[0, 0]],
    s: t.value || tr("Текст"),
  });
  const w = Math.min(box[2], right + 8),
    h = Math.min(box[3], bottom + 5);
  m.p[0] = [
    Math.max(0, Math.min(ax, box[2] - w)),
    Math.max(0, Math.min(ay, box[3] - h)),
  ];
  const [x, y] = project(m.p[0]);
  const font = Math.max(m.t * ratio, 17);
  Object.assign(t.style, {
    left: px(x - 5),
    top: px(y - 4),
    font: font + "px/1.24 Lapkoi, Segoe UI",
    color: m.c,
    background:
      m.c === "#000000" ? "rgba(255,255,255,.94)" : "rgba(20,20,23,.91)",
    width: px(Math.min(innerWidth - x + 3, Math.max(154, w * ratio + 25))),
    height: px(
      Math.min(
        innerHeight - y + 3,
        Math.max(38, t.value.split("\n").length * font * 1.24 + 14),
      ),
    ),
  });
}
function finishText(cancel = false) {
  if (!typing) return;
  typing = false;
  const s = $("type").value,
    i = sel,
    text = marks[i],
    before = draft.original;
  if (draft.fresh) marks.splice(i, 1);
  else marks[i] = before;
  if (!cancel && (draft.fresh ? s.trim() : s !== before.s)) {
    snapshot();
    text.s = s;
    if (!s.trim()) marks.splice(i, 1);
    else if (draft.fresh) marks.push(text);
    else marks[i] = text;
  }
  sel = -1;
  if (!cancel && s.trim()) {
    pick("select");
    sel = i;
    toast(tr("Углы меняют размер, верхняя ручка поворачивает текст"));
  }
  draft = null;
  show($("type"), false);
  stamp = now();
  changed();
}
$("type").oninput = fitText;
$("type").onblur = () => finishText();
const point = (e) => [e.clientX, e.clientY];
function begin(e) {
  if (
    e.button ||
    e.target.closest(
      "button,select,input,textarea,aside,#bar,#track,#exports,#transport,header,footer",
    )
  )
    return;
  if (!["shot", "edit"].includes(mode)) return;
  if (typing) $("type").blur();
  let p = point(e),
    q = rect ? local(p) : [0, 0],
    m = marks[sel],
    start = { p, q, box: [...box] };
  if (m?.k === "text" && tool === "select") {
    const { pts, center } = textFrame(m);
    const i = pts.findIndex((v) => len(project(v), p) < 10);
    if (i >= 0) {
      snapshot();
      drag = {
        ...start,
        k: i === 4 ? "rotate" : "scale",
        center,
        t: m.t,
        angle: m.angle || 0,
      };
      return;
    }
  }
  if (mode === "shot" && box[2]) {
    const i = handles().findIndex((a) => len(p, a) < 9);
    if (i >= 0) {
      drag = { ...start, k: "size", i };
      return;
    }
  }
  let inside =
    box[2] && q[0] >= 0 && q[1] >= 0 && q[0] <= box[2] && q[1] <= box[3];
  sel = -1;
  if (!inside) {
    if (mode === "shot") {
      drag = { ...start, k: "create" };
      ratio = innerWidth / sw;
    }
    return;
  }
  if (tool === "text") {
    e.preventDefault();
    openText(q);
    return;
  }
  if (tool === "select") {
    sel = hit(q);
    if (sel < 0 && mode === "edit") action("play");
    if (marks[sel]?.k === "text") {
      snapshot();
      drag = { ...start, k: "moveText", origin: [...marks[sel].p[0]] };
    }
    if (sel < 0 && mode === "shot") drag = { ...start, k: "pan" };
    draw();
    return;
  }
  snapshot();
  marks.push({
    k: tool,
    p: [q, q, q, q],
    c: inkColor,
    t: brushSize(tool),
    s: "",
  });
  sel = marks.length - 1;
  drag = { ...start, k: "draw", raw: [q] };
  if (mode === "edit") invalidate();
  draw();
}
document.onpointerdown = (e) => {
  if (paletteAnchor && !e.target.closest("#palette,.palette-toggle"))
    closePalette();
  if (e.target.closest("header") && !e.target.closest("button")) {
    ctl("drag");
    return;
  }
  begin(e);
};
document.ondblclick = (e) => {
  if (
    tool === "select" &&
    rect &&
    ["shot", "edit"].includes(mode) &&
    !e.target.closest("button,textarea")
  ) {
    let i = hit(local(point(e)));
    if (marks[i]?.k === "text") {
      drag = null;
      editText(i);
    }
  }
};
document.onpointermove = (e) => {
  if (!drag) return;
  let p = point(e),
    d = drag;
  if (d.k === "track") {
    scrub(p[0]);
    return;
  }
  let q = rect ? local(p) : [0, 0],
    dx = (p[0] - d.p[0]) / ratio,
    dy = (p[1] - d.p[1]) / ratio,
    [x, y, w, h] = d.box,
    m = marks[sel];
  if (["size", "create", "pan"].includes(d.k)) {
    let a = x + w,
      b = y + h,
      i = d.i;
    if (d.k === "create") {
      x = d.p[0] / ratio;
      y = d.p[1] / ratio;
      a = p[0] / ratio;
      b = p[1] / ratio;
    } else if (d.k === "pan") {
      x = clamp(x + dx, 0, sw - w);
      y = clamp(y + dy, 0, sh - h);
      a = x + w;
      b = y + h;
    } else {
      if ([0, 6, 7].includes(i)) x += dx;
      if ([2, 3, 4].includes(i)) a += dx;
      if (i < 3) y += dy;
      if ([4, 5, 6].includes(i)) b += dy;
    }
    let [l, r] = [x, a]
        .map((v) => clamp(Math.round(v), 0, sw))
        .sort((a, b) => a - b),
      [t, u] = [y, b]
        .map((v) => clamp(Math.round(v), 0, sh))
        .sort((a, b) => a - b);
    box = [l, t, r - l, u - t];
    layout();
    return;
  }
  if (d.k === "moveText") m.p[0] = [d.origin[0] + dx, d.origin[1] + dy];
  if (d.k === "rotate" || d.k === "scale") {
    const [a, b] = d.center;
    if (d.k === "rotate")
      m.angle =
        d.angle +
        Math.atan2(q[1] - b, q[0] - a) -
        Math.atan2(d.q[1] - b, d.q[0] - a);
    else {
      m.t = clamp(
        (d.t * len(q, d.center)) / Math.max(1, len(d.q, d.center)),
        6,
        2048,
      );
      const [x, y, u, v] = bounds(m);
      m.p[0] = [a - (u - x) / 2, b - (v - y) / 2];
    }
  }
  if (d.k === "draw") {
    if (["pen", "marker", "arrow"].includes(m.k)) {
      for (let ev of [...(e.getCoalescedEvents?.() || []), e]) {
        let v = local(point(ev));
        if (len(d.raw.at(-1), v) > 0.6) d.raw.push(v);
      }
      m.p = smoothStroke(d.raw, m.t);
    } else
      m.p = [0, 1, 2, 3].map((i) => [
        d.q[0] + (dx * i) / 3,
        d.q[1] + (dy * i) / 3,
      ]);
  }
  if (mode === "edit" && ready) invalidate();
  draw();
};
document.onpointerup = (e) => {
  if (!drag) return;
  let k = drag.k,
    lastSide = drag.side;
  if (k === "draw" && e && ["pen", "marker", "arrow"].includes(marks[sel]?.k)) {
    let p = local(point(e));
    if (len(drag.raw.at(-1), p) > 0.01) drag.raw.push(p);
    marks[sel].p = smoothStroke(drag.raw, marks[sel].t);
  }
  drag = null;
  stamp = now();
  if (k === "draw") sel = -1;
  if (k === "track" && !["left", "right"].includes(lastSide)) {
    refresh();
    return;
  }
  if (
    k === "track" ||
    ["draw", "rotate", "scale", "moveText"].includes(k)
  )
    changed();
  else layout();
};
document.onpointercancel = document.onpointerup;
$("color").onchange = () => chooseInk($("color").value);
$("width").onchange = () => applyStyle(false);
async function layer() {
  let data = marks.length
    ? new Uint8Array(ctx.getImageData(0, 0, box[2], box[3]).data.buffer)
    : new Uint8Array(4);
  await invoke("overlay", data);
}
function buttons() {
  let ok = ready;
  all("#exports [data-act]").forEach((b) => (b.disabled = !ok));
  $("out").disabled = !ready;
  $("src").classList.toggle("on", !ready || !result);
  $("out").classList.toggle("on", ready && result);
  for (const b of all("#formats [data-f]")) {
    const active = b.dataset.f === (format === "webm" ? "webm" : "gif");
    b.classList.toggle("on", active);
    b.setAttribute("aria-pressed", String(active));
  }
  show($("simplify"), format !== "webm", "inline-flex");
  $("simplify").classList.toggle("on", format === "small");
  $("simplify").setAttribute("aria-pressed", String(format === "small"));
  $("simplify").title =
    format === "small"
      ? tr("Вернуть полную палитру")
      : tr("Упростить палитру GIF до 64 цветов");
  $("weight").textContent = ready
    ? (weight / 1e6)
        .toFixed(3)
        .replace(".", document.documentElement.lang === "en" ? "." : ",") +
      tr(" МБ")
    : tr("Считаю вес…");
  $("weight").style.color = ready && weight > 30000000 ? "#ff5059" : "";
}
let weight = 0;
function job() {
  return { start, end, fps, format, generation: gen };
}
function invalidate() {
  copyAfterEncode = false;
  ready = false;
  gen++;
  buttons();
  clearTimeout(delay);
  invoke("encode", { ...job(), end: 0 });
  refresh();
}
function changed() {
  if (mode === "edit") {
    invalidate();
    let g = gen;
    delay = setTimeout(async () => {
      if (g !== gen || mode !== "edit") return;
      await layer();
      if (g === gen && mode === "edit") await invoke("encode", job());
    }, 260);
  }
  draw();
}
function timeline() {
  $("play").title = playing ? tr("Пауза") : tr("Воспроизвести");
  let per = (n) => (100 * n) / total + "%";
  $("fill").style.left = $("left").style.left = per(start);
  $("right").style.left = per(end);
  $("fill").style.width = per(end - start);
  $("cursor").style.left = per(pos);
  $("duration").textContent =
    ((pos - start) / rate).toFixed(2) +
    " / " +
    ((end - start) / rate).toFixed(2) +
    tr(" с");
  const b = $("play"),
    key = playing ? "pause" : "play";
  if (b.dataset.state !== key) {
    b.dataset.state = key;
    b.innerHTML = icon(key);
    b.setAttribute("aria-label", b.title);
  }
}
function refresh() {
  if (mode !== "edit") return;
  let dec = ready && result;
  timeline();
  draw();
  fetching = true;
  frame(
    $("movie"),
    box[2],
    box[3],
    dec ? Math.floor(((pos - start) * fps) / rate) : pos,
    dec,
  )
    .catch(() => {})
    .finally(() => (fetching = false));
}
function scrub(x) {
  let r = $("track").getBoundingClientRect(),
    i = Math.round(((x - r.x) / r.width) * total);
  if (drag.side === "left") {
    start = clamp(i, 0, end - 1);
    pos = start;
  } else if (drag.side === "right") {
    end = clamp(i, start + 1, total);
    pos = end - 1;
  } else pos = clamp(i, start, end - 1);
  refresh();
}
$("track").onpointerdown = (e) => {
  drag = { k: "track", side: e.target.id };
  if (["left", "right"].includes(drag.side)) invalidate();
  scrub(e.clientX);
};
$("fps").onchange = () => {
  fps = +$("fps").value;
  ctl("fps", fps);
  changed();
};
function tick(t) {
  if (playing && !drag && !typing && !fetching && mode === "edit") {
    let n = Math.floor(((t - stamp) * rate) / 1000);
    if (n > 0) {
      stamp += (n * 1000) / rate;
      pos = start + ((pos - start + n) % (end - start));
      refresh();
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
const live = $("live"),
  lctx = live.getContext("2d", { willReadFrequently: true });
let drawing = false,
  stroke = null,
  dirty = false,
  sending = false;
async function pushInk() {
  dirty = true;
  if (sending) return;
  sending = true;
  try {
    while (dirty && mode === "rec") {
      dirty = false;
      await invoke(
        "live_layer",
        new Uint8Array(
          lctx.getImageData(0, 0, live.width, live.height).data.buffer,
        ),
      );
    }
  } finally {
    sending = false;
  }
}
function resetLive() {
  closePalette();
  drawing = false;
  stroke = null;
  show(live, false);
  $("timer").removeAttribute("style");
  $("pencil").classList.remove("on");
}
$("pencil").onclick = async () => {
  const enabled = !drawing;
  const geometry = await invoke("live_mode", { enabled });
  resetLive();
  if (!enabled) {
    $("eraseLive").onclick();
    return;
  }
  liveGeometry = geometry;
  drawing = true;
  placeLive();
};
let liveGeometry;
window.onresize = () => {
  layout();
  if (drawing) placeLive();
  else if (mode === "rec") placePalette();
};
function placeLive() {
  const [width, x, y, a, b, w, h] = liveGeometry,
    r = innerWidth / width;
  position(live, x * r, y * r, live.width * r, live.height * r);
  position($("timer"), a * r + 3, b * r + 3, w * r - 6, h * r - 6);
  placePalette();
  show(live, true);
  drawing = true;
  $("pencil").classList.add("on");
}
$("eraseLive").onclick = () => {
  lctx.clearRect(0, 0, live.width, live.height);
  pushInk();
};
function livePoint(e) {
  const r = live.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * live.width) / r.width,
    ((e.clientY - r.top) * live.height) / r.height,
  ];
}
live.onpointerdown = (e) => {
  if (e.button) return;
  live.setPointerCapture(e.pointerId);
  stroke = livePoint(e);
  lctx.strokeStyle = inkColor;
  lctx.lineWidth = +$("width").value;
  lctx.lineCap = "round";
  live.onpointermove(e);
};
live.onpointermove = (e) => {
  if (!stroke) return;
  lctx.beginPath();
  lctx.moveTo(...stroke);
  stroke = livePoint(e);
  lctx.lineTo(...stroke);
  lctx.stroke();
  if (!dirty) {
    dirty = true;
    requestAnimationFrame(() => {
      if (dirty) pushInk();
    });
  }
};
live.onpointerup = live.onpointercancel = () => {
  stroke = null;
  pushInk();
};
async function record() {
  resetLive();
  live.width = box[2];
  live.height = box[3];
  switchMode("rec");
  $("time").textContent = "00:00";
  try {
    await invoke("record_area", { region: region(), fps });
  } catch (e) {
    switchMode("shot");
    layout();
    throw e;
  }
  let t = now();
  recClock = setInterval(() => {
    let s = Math.floor((now() - t) / 1000);
    $("time").textContent = [Math.floor(s / 60), s % 60]
      .map((n) => ("0" + n).slice(-2))
      .join(":");
  }, 200);
}
async function stop() {
  resetLive();
  let data;
  try {
    data = await invoke("stop_record");
  } catch (e) {
    await settings();
    throw e;
  }
  switchMode("edit");
  let [w, h, r, n] = data;
  box = [0, 0, w, h];
  start = pos = 0;
  total = end = n;
  rate = r;
  ready = options = false;
  result = true;
  format = "gif";
  historyList = [];
  pick("select");
  $("fps").value = fps;
  $("dims").textContent = w + " × " + h + " px";
  await panel("edit");
  layout();
  stamp = now();
  playing = true;
  changed();
}
async function action(a) {
  if (busy) return;
  busy = true;
  try {
    if (typing) $("type").blur();
    if (a === "bug" || a === "idea") {
      await ctl(a);
      if (mode === "settings") await hide();
      return;
    }
    if (a === "hot" || a === "shot") {
      if (mode === "rec") await stop();
      else if (["settings", "idle"].includes(mode)) {
        try {
          await shot();
        } catch (e) {
          await settings();
          throw e;
        }
      }
      return;
    }
    if (a === "settings") {
      if (mode === "idle") await settings();
      else if (mode === "settings") await ctl("focus");
      return;
    }
    if (a === "hide" || a === "close") {
      if (mode === "rec") await stop();
      else await hide();
      return;
    }
    if (a === "apply") {
      let v = +$("combo").value;
      status(await ctl("apply", v + oldKey * 4096));
      await hide();
      return;
    }
    if (a === "reset") {
      status(await ctl("reset"));
      toast(tr("Назначения восстановлены"));
      return;
    }
    if (a === "exit") {
      await ctl("exit");
      return;
    }
    if (a === "record") {
      await record();
      return;
    }
    if (a === "stop") {
      await stop();
      return;
    }
    if (!["edit", "shot"].includes(mode) || !box[2]) return;
    if (a === "copy" || a === "copyAndHide" || a === "save") {
      if (mode === "edit" && !ready) {
        if (a === "copyAndHide") copyAfterEncode = true;
        return;
      }
      if (mode === "shot") await layer();
      let ok = await invoke("export", {
        copy: a !== "save",
        region: region(),
        generation: gen,
      });
      if (ok) {
        if (mode === "shot" || a === "copyAndHide") await hide();
        else toast(a === "copy" ? tr("Файл скопирован") : tr("Файл сохранён"));
      }
    }
    if (a === "undo" && historyList.length) {
      marks = historyList.pop();
      sel = -1;
      changed();
    }
    if (a === "del" && sel >= 0) {
      snapshot();
      marks.splice(sel, 1);
      sel = -1;
      changed();
    }
    if (a === "play") {
      playing = !playing;
      stamp = now();
      timeline();
    }
    if (a === "src" || a === "out") {
      result = a === "out";
      buttons();
      refresh();
    }
  } finally {
    busy = false;
  }
}
document.onclick = (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.lang) {
    const lang = b.dataset.lang;
    setLanguage(lang);
    ctl("language", lang === "en" ? 1 : 0);
    return;
  }
  if (b.dataset.act) action(b.dataset.act);
  if (b.dataset.ink) chooseInk(b.dataset.ink);
  if (b.dataset.tool) pick(b.dataset.tool);
  if (b.dataset.f) {
    if (b.dataset.f === "small") format = format === "small" ? "gif" : "small";
    else if (b.dataset.f === (format === "webm" ? "webm" : "gif")) return;
    else format = b.dataset.f;

    result = true;
    changed();
  }
};
document.oncontextmenu = (e) => e.preventDefault();
document.onkeydown = (e) => {
  if (
    e.ctrlKey &&
    !e.altKey &&
    !e.shiftKey &&
    !e.metaKey &&
    e.code === "KeyC" &&
    ["shot", "edit"].includes(mode) &&
    box[2] &&
    !drag
  ) {
    e.preventDefault();
    if (!e.repeat) action("copyAndHide");
    return;
  }
  if (typing) {
    if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
      e.preventDefault();
      finishText(e.key === "Escape");
    }
    return;
  }
  if (paletteAnchor) {
    if (e.key === "Escape") {
      e.preventDefault();
      closePalette(true);
    }
    return;
  }
  if (e.key === " " && e.target.closest(".palette-toggle")) return;
  if (
    tool === "text" &&
    rect &&
    box[2] &&
    ["shot", "edit"].includes(mode) &&
    !drag &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    e.key.length === 1
  ) {
    e.preventDefault();
    openText([box[2] * 0.12, box[3] * 0.4], e.key);
    return;
  }
  if (e.key === "Escape") action("hide");
  if (drag) return;
  if (e.ctrlKey && ["KeyZ", "KeyS"].includes(e.code)) {
    e.preventDefault();
    action(e.code === "KeyZ" ? "undo" : "save");
  }
  if (e.key === "Delete") action("del");
  if (mode === "edit" && e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) action("play");
  }
  if (mode === "edit" && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
    playing = false;
    pos = clamp(pos + (e.key === "ArrowLeft" ? -1 : 1), start, end - 1);
    refresh();
  }
};
window.receive = (name, e) => {
  if (name === "error") toast(e);
  if (name === "action") action(e);
  if (name === "key" && mode === "settings") {
    if (document.activeElement === $("old")) {
      if (e.key === 27) $("old").blur();
      else setOld(e.key, e.name);
      return;
    }
    let num = e.key % 256 === 144;
    $(num ? "ev2" : "ev1").textContent =
      "✓ " +
      e.name +
      "  ·  VK " +
      (e.key % 256).toString(16).toUpperCase() +
      "  ·  SC " +
      e.sc.toString(16).toUpperCase() +
      (e.up ? tr("  ·  отпускание") : "") +
      (e.injected ? tr("  ·  ПО") : "");
    if (!num) {
      $("combo").value = [1881, 3155].includes(e.key) ? e.key : 44;
      detail();
    }
  }
  if (name === "encoded" && mode === "edit" && e.generation === gen) {
    const copy = copyAfterEncode;
    copyAfterEncode = false;
    if (e.error) {
      $("weight").textContent = tr("Ошибка");
      toast(e.error);
      return;
    }
    ready = true;
    weight = e.bytes;
    options ||= weight > 30000000;
    buttons();
    refresh();
    if (copy) action("copyAndHide");
  }
};
document.addEventListener("keyup", (e) => {
  if (
    mode === "settings" &&
    e.key === "PrintScreen" &&
    !$("ev1").textContent.includes("✓")
  )
    window.receive("key", { key: 44, name: "Print Screen", sc: 55, up: true });
});
async function verifyBridge(o) {
  status(o);
  switchMode("settings");
  const inkTest = new Uint8Array(320 * 180 * 4);
  inkTest.set([0, 255, 0, 255]);
  await invoke("live_layer", inkTest);
  await ctl("fixture");
  const sample = new Uint8Array(
    await invoke("pixels", { index: 2, decoded: false }),
  );
  if (sample[1] !== 255 || sample[0] !== 0) throw Error("Live layer");
  switchMode("edit");
  box = [0, 0, 320, 180];
  end = total = 6;
  pos = start = 0;
  fps = rate = 12;
  layout();
  const paletteToggle = $("tools").querySelector(".palette-toggle");
  paletteToggle.click();
  if (palette.hidden || paletteToggle.getAttribute("aria-expanded") !== "true")
    throw Error("Brush palette did not open");
  palette.querySelector('[data-ink="#56a6ff"]').click();
  $("width").value = "7";
  if (inkColor !== "#56a6ff" || brushSize("pen") !== 7)
    throw Error("Brush palette did not update the brush");
  $("closePalette").click();
  if (!palette.hidden) throw Error("Brush palette did not close");
  $("play").click();
  if (!playing) throw Error("Play");
  begin({
    button: 0,
    target: $("movie"),
    clientX: rect.x + 4,
    clientY: rect.y + 4,
  });
  if (playing) throw Error("Pause");
  const p = Array.from({ length: 51 }, (_, i) => [
    20 + i * 5,
    80 + Math.sin(i / 7) * 45 + (i % 2 ? 4 : -4),
  ]);
  marks = [
    { k: "arrow", p: smoothStroke(p, 5), c: "#ff0000", t: 5 },
    { k: "text", p: [[80, 124]], s: tr("Проверка"), c: "#ffffff", t: 38 },
  ];
  draw();
  await layer();
  const original = window.receive;
  window.receive = async (name, e) => {
    if (name !== "encoded") return original(name, e);
    if (e.error) {
      document.title = e.error;
      return;
    }
    let bytes = new Uint8Array(
      await invoke("pixels", { index: 3, decoded: true }),
    );
    let painted = 0,
      caption = 0;
    for (let i = 0; i < bytes.length; i += 4)
      if (bytes[i] > 180 && bytes[i + 1] < 110) painted++;
      else if (i > 320 * 124 * 4 && bytes[i] > 170 && bytes[i + 1] > 170)
        caption++;
    if (caption < 40 || painted < 300 || bytes.length !== 320 * 180 * 4) {
      document.title = "Layer or decode failed " + painted;
      return;
    }
    await ctl("verified", painted);
  };
  await invoke("encode", job());
}

async function init() {
  const o = await ctl("status");
  setLanguage(o.english ? "en" : "ru");
  fps = o.fps;
  await document.fonts.load("32px Lapkoi").catch(() => {});
  if (o.smoke) {
    await verifyBridge(o);
    return;
  }
  if (!o.startup) await settings();
}
function setLanguage(lang) {
  localize(lang);
  if (mode === "settings") {
    summary(opts);
    setOld(oldKey, $("old").value);
    $("ev1").textContent = "FrameLoop";
  }
}
init();
