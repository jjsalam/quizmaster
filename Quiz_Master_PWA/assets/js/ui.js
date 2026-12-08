"use strict";
const paths = {
  home: "M3 10 12 3l9 7v10h-6v-6H9v6H3z",
  plus: "M12 5v14M5 12h14",
  book: "M3 5q5-2 9 2 4-4 9-2v14q-5-2-9 1-4-3-9-1z M12 7v13",
  play: "m8 4 12 8-12 8z",
  chart: "M4 20V5m0 15h17M8 16v-4m5 4V7m5 9v-6",
  settings: "M3 7h7m4 0h7M3 17h11m4 0h3 M10 4v6m6 4v6",
  help: "M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4m0 3v.1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  backup: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  spark: "m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z",
  upload: "M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  layers: "m2 8 10-5 10 5-10 5z M3 13l9 5 9-5M3 17l9 5 9-5",
  clock: "M12 6v6l4 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  check: "m3 12 6 6L21 5",
  menu: "M3 6h18M3 12h18M3 18h18",
  lang: "M2 5h13M8 2v3M4 8q3 7 9 9M12 6q-1 7-9 12m11 2 4-11 4 11m-7-3h6",
  monitor: "M2 4h20v13H2z M12 17v4m-5 0h10",
  leaf: "M4 20q0-15 17-16-1 17-16 14m0 0L16 9",
  math: "M4 7h7M7.5 3.5v7M14 7h7M4 16l6 6m0-6-6 6m10-5h7m-7 4h7",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  chevron: "m9 5 7 7-7 7",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1",
};
function icon(name) {
  const ns = "http://www.w3.org/2000/svg",
    v = document.createElementNS(ns, "svg"),
    p = document.createElementNS(ns, "path");
  for (const [k, val] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.7",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  }))
    v.setAttribute(k, val);
  p.setAttribute("d", paths[name] || paths.book);
  v.append(p);
  return v;
}
function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [key, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (key === "class") n.className = v;
    else if (key.startsWith("on")) n.addEventListener(key.slice(2), v);
    else if (key === "checked" || key === "disabled") n[key] = v;
    else n.setAttribute(key, v);
  }
  for (const c of children.flat(Infinity))
    if (c !== undefined && c !== null && c !== false) n.append(c);
  return n;
}
const div = (cls, ...kids) => el("div", { class: cls }, ...kids);
const heading = (s, sub) => div("page-title", el("h1", {}, s), sub && el("p", {}, sub));
function button(label, fn, cls = "", symbol) {
  return el(
    "button",
    {
      type: "button",
      class: "btn " + cls,
      onclick: async (e) => {
        const b = e.currentTarget;
        if (b.dataset.busy) return;
        b.dataset.busy = "1";
        try {
          await fn(e);
        } catch (err) {
          notify(errorText(err), true);
        } finally {
          delete b.dataset.busy;
        }
      },
    },
    symbol && icon(symbol),
    label,
  );
}
function field(label, input) {
  input.setAttribute("aria-label", label);
  return el("label", { class: "field" }, el("span", {}, label), input);
}
function input(v = "", type = "text", attrs = {}) {
  const n = el("input", { type, ...attrs });
  n.value = v;
  return n;
}
function select(options, value) {
  const s = el("select");
  for (const [v, label] of options) s.append(el("option", { value: v }, label));
  s.value = String(value);
  return s;
}
function area(v = "", attrs = {}) {
  const n = el("textarea", attrs);
  n.value = v;
  return n;
}
function notice(s) {
  return div("note", s);
}
let toastTimer;
document.addEventListener("input", () => {
  const n = document.querySelector("#notices.error");
  if (n) n.textContent = "";
});
function notify(s, bad = false) {
  const n = document.querySelector("#notices");
  n.textContent = s;
  n.className = bad ? "error" : "success";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (n.textContent = ""), 6500);
}
function errorText(e) {
  const msg = e?.message || String(e);
  if (msg === "conflict") return t("Conflict");
  if (e?.name === "QuotaExceededError") return t("Quota");
  if (e instanceof SyntaxError) return t("Invalid JSON");
  return (
    t("Check data") +
    " · " +
    msg
      .split(" · ")
      .map((v) => t(v))
      .join(" · ")
  );
}
function optionLabel(index) {
  let label = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  }
  return label;
}
function optionsText(q, p) {
  return p.type === "true_false"
    ? q.medium === "ta"
      ? ["சரி", "தவறு"]
      : ["True", "False"]
    : p.options;
}
function download(name, data, type) {
  const link = el("a", {
    download: name,
    href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })),
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function safeName(s) {
  return String(s)
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "_")
    .slice(0, 90);
}
function jsonFile(name, obj) {
  download(
    "AI_Vagupparai_" + safeName(name) + ".json",
    JSON.stringify(obj, null, 2),
    "application/json",
  );
}
function exportQuiz(q) {
  Model.quiz(q);
  jsonFile("Class" + q.class + "_" + q.subject + "_" + q.title, q);
}
async function fileText(file) {
  if (!file || file.size > 32 * 1024 * 1024) throw Error("32 MB");
  return file.text();
}
function fileInput(fn, onSelect = () => {}) {
  const n = input("", "file", { accept: ".json,application/json" });
  let selection = 0;
  n.onchange = async () => {
    const file = n.files[0],
      version = ++selection;
    onSelect();
    if (!file) return;
    try {
      const raw = await fileText(file);
      if (version === selection) await fn(raw);
    } catch (e) {
      if (version === selection) notify(errorText(e), true);
    } finally {
      if (version === selection) n.value = "";
    }
  };
  return n;
}
function persistRequest() {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {}
}
const row = (...kids) => div("actions", ...kids);
const grid = (...kids) => div("formgrid", ...kids);
const title2 = (s) => el("h2", {}, s);
function formatDate(s) {
  return new Date(s).toLocaleDateString(settings.lang === "ta" ? "ta-IN" : "en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
