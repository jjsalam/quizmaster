"use strict";
let settings = { ...Model.defaults },
  prefWarning = false;
try {
  const raw = localStorage.getItem("qm-prefs");
  if (raw) settings = Model.prefs(JSON.parse(raw));
} catch {
  prefWarning = true;
}
function savePrefs(p) {
  settings = Model.prefs(p);
  try {
    localStorage.setItem("qm-prefs", JSON.stringify(settings));
    prefWarning = false;
  } catch {
    prefWarning = true;
    notify(t("Preference warning"), true);
  }
}
const t = (k) => (settings.lang === "ta" ? DICT[k] || k : EN[k] || k);
let page = "Home",
  main,
  content,
  generation = 0,
  menuOpen = false,
  onlineReady = false,
  installEvent = null,
  storagePersisted = null;
const primary = [
  ["Home", "home"],
  ["Create Quiz", "plus"],
  ["My Quizzes", "book"],
  ["Play Quiz", "play"],
  ["Results", "chart"],
];
const secondary = [
  ["Backup and Restore", "backup"],
  ["Settings", "settings"],
  ["Help", "help"],
];
let edit = null,
  review = null,
  setup = null,
  live = null,
  report = null,
  importText = "",
  promptState = {},
  reviewRequired = false;
function go(next) {
  if (page === "Classroom" && next !== "Classroom" && live && !confirm(t("Leave game?"))) return;
  if (page === "Classroom" && next !== "Classroom") {
    stopClock();
    live = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  if (page === "Create Quiz") flushDraft();
  document.querySelector("#notices").textContent = "";
  page = next;
  menuOpen = false;
  render();
  window.scrollTo(0, 0);
}
function navigation(items) {
  return items.map(([name, sym]) =>
    button(t(name), () => go(name), "nav " + (page === name ? "active" : ""), sym),
  );
}
function conn() {
  if (STANDALONE) return t("Offline edition");
  if (!navigator.onLine) return t("Offline");
  return onlineReady ? t("Offline ready") : t("Online");
}
async function render() {
  const seq = ++generation;
  document.documentElement.lang = settings.lang;
  document.body.classList.toggle("presenting", page === "Classroom");
  const brand = div(
    "brand",
    el("img", { src: BRAND, alt: "", width: 42, height: 42 }),
    div("", el("strong", {}, "AI வகுப்பறை"), el("small", {}, "QUIZ MASTER")),
  );
  const side = el(
    "aside",
    { class: "sidebar " + (menuOpen ? "open" : "") },
    brand,
    el(
      "nav",
      { "aria-label": t("Navigation") },
      navigation(primary),
      el("hr"),
      navigation(secondary),
    ),
    div("side-foot", el("span", { class: "dot" }), "Quiz Master", el("small", {}, "v1.0.0")),
  );
  const bar = div(
    "topbar",
    div(
      "crumb",
      button(
        t("Menu"),
        () => {
          menuOpen = !menuOpen;
          side.classList.toggle("open", menuOpen);
        },
        "mobile",
        "menu",
      ),
      icon("layers"),
      el("b", {}, t("Teacher workspace")),
      el("span", { class: "crumb-tail" }, " /  " + t(page)),
    ),
    row(
      div("connection", el("span", { class: "dot" }), el("span", { id: "conn" }, conn())),
      !STANDALONE && !isInstalled() && button(t("Install short"), installApp, "language", "backup"),
      button(
        settings.lang === "ta" ? "English" : "தமிழ்",
        () => {
          savePrefs({ ...settings, lang: settings.lang === "ta" ? "en" : "ta" });
          render();
        },
        "language",
        "lang",
      ),
    ),
  );
  content = el("section", { id: "content" });
  main = el(
    "main",
    { id: "main", tabindex: "-1" },
    bar,
    div(
      "inner",
      !Store.persistent && notice(t("Memory warning")),
      prefWarning && notice(t("Preference warning")),
      content,
    ),
  );
  document.querySelector("#app").replaceChildren(side, main);
  const screens = {
    Home: home,
    "Create Quiz": builder,
    "My Quizzes": library,
    "Play Quiz": playList,
    Results: results,
    Review: preview,
    "Import Quiz": importPage,
    "AI Prompt": aiPage,
    Settings: settingsPage,
    Help: helpPage,
    "Backup and Restore": backupPage,
    "Team setup": setupPage,
    Classroom: playerPage,
    Report: reportPage,
  };
  try {
    const result = await screens[page]();
    if (seq === generation) {
      content.replaceChildren(result);
      main.focus({ preventScroll: true });
    }
  } catch (e) {
    if (seq === generation) content.replaceChildren(notice(errorText(e)));
  }
}
const sampleIcons = ["leaf", "math", "globe"];
function sampleCards() {
  return div(
    "cards",
    SAMPLES.map((q, i) =>
      div(
        "sample sample" + i,
        div(
          "sample-top",
          div("tile-icon", icon(sampleIcons[i])),
          el("span", { class: "pill" }, q.medium === "ta" ? "தமிழ்" : "English"),
        ),
        el("h3", {}, q.title),
        el(
          "p",
          {},
          t("Class") +
            " " +
            q.class +
            " · " +
            q.subject +
            " · " +
            q.questions.length +
            " " +
            t("questions"),
        ),
        row(
          button(t("Play"), () => startSetup(q), "link", "play"),
          button(t("Edit copy"), () => newEdit(q), "link"),
        ),
      ),
    ),
  );
}
async function home() {
  const [qs, ss] = await Promise.all([Store.all("quizzes"), Store.all("sessions")]);
  const actions = [
    ["Create Quiz", "plus", "aqua"],
    ["AI Prompt", "spark", "violet"],
    ["Import Quiz", "upload", "sky"],
    ["My Quizzes", "book", "sand"],
    ["Play sample", "play", "rose"],
    ["Backup and Restore", "backup", "mint"],
  ];
  return div(
    "",
    div(
      "hero",
      div(
        "hero-copy",
        div("hero-label", icon("book"), t("Free for teachers")),
        el("h1", {}, settings.lang === "ta" ? "வினாடி வினா அரங்கம்" : "Quiz Master Studio"),
        el("p", {}, t("Tagline")),
        row(
          button(t("Create new quiz"), () => newEdit(), "primary-light", "plus"),
          button(t("Play sample"), () => startSetup(SAMPLES[0]), "hero-link", "play"),
        ),
      ),
      el("img", { class: "hero-art", src: HERO, alt: "" }),
    ),
    div(
      "stats",
      [
        [qs.length, "Saved quizzes", "book"],
        [qs.reduce((n, q) => n + q.questions.length, 0), "Total questions", "layers"],
        [ss.length, "Completed sessions", "chart"],
      ].map(([num, label, sym]) =>
        div(
          "stat",
          div("stat-icon", icon(sym)),
          div("", el("strong", {}, String(num)), el("span", {}, t(label))),
        ),
      ),
    ),
    title2(t("Quick actions")),
    div(
      "quick",
      actions.map(([label, sym, color]) =>
        el(
          "button",
          {
            type: "button",
            class: "quick-card",
            onclick: () => (label === "Play sample" ? startSetup(SAMPLES[0]) : go(label)),
          },
          div("tile-icon " + color, icon(sym)),
          el("b", {}, t(label)),
          icon("chevron"),
        ),
      ),
    ),
    div("section-head", title2(t("Sample quizzes")), el("small", {}, t("Demo note"))),
    sampleCards(),
    div("getting", title2(t("Getting started")), el("p", {}, t("Workflow"))),
  );
}
function decorate(q) {
  return {
    title: q.title,
    meta:
      t("Class") +
      " " +
      q.class +
      " · " +
      q.subject +
      " · " +
      (q.medium === "ta" ? "தமிழ்" : "English") +
      " · " +
      q.questions.length +
      " " +
      t("questions"),
  };
}
function quizCard(q, playOnly = false) {
  const d = decorate(q);
  return div(
    "panel quiz-card",
    el("h3", {}, d.title),
    el("p", {}, d.meta),
    el("small", {}, t("Modified") + " " + formatDate(q.updatedAt)),
    row(
      button(t("Play"), () => startSetup(q), "primary", "play"),
      !playOnly && button(t("Edit"), () => newEdit(q, true)),
      !playOnly && button(t("Duplicate"), () => newEdit(q)),
      button(t("Download JSON"), () => exportQuiz(q)),
    ),
    !playOnly &&
      row(
        button(t("Question paper"), () => printQuiz(q, false), "link"),
        button(t("Answer key"), () => printQuiz(q, true), "link"),
        button(
          t("Delete"),
          async () => {
            if (confirm(t("Delete quiz?"))) {
              await Store.remove("quizzes", q.id);
              if (edit?.q.id === q.id) edit = null;
              render();
            }
          },
          "danger link",
        ),
      ),
  );
}
async function library(playOnly = false) {
  const qs = await Store.all("quizzes"),
    search = input("", "search"),
    grade = select([["", "—"], ...classes()], ""),
    med = select([["", "—"], ...media()], ""),
    subject = select([["", "—"], ...[...new Set(qs.map((q) => q.subject))].map((k) => [k, k])], ""),
    sort = select(
      [
        ["new", t("Newest")],
        ["old", t("Oldest")],
      ],
      "new",
    ),
    list = div("cards");
  function filter() {
    const filtered = qs
      .filter(
        (q) =>
          (q.title + " " + q.topic + " " + q.subject)
            .toLocaleLowerCase()
            .includes(search.value.toLocaleLowerCase()) &&
          (!grade.value || q.class === +grade.value) &&
          (!med.value || q.medium === med.value) &&
          (!subject.value || q.subject === subject.value),
      )
      .sort((a, b) => (sort.value === "new" ? -1 : 1) * a.updatedAt.localeCompare(b.updatedAt));
    list.replaceChildren(
      ...(filtered.length ? filtered.map((q) => quizCard(q, playOnly)) : [notice(t("No quizzes"))]),
    );
  }
  for (const n of [search, grade, med, subject, sort]) n.oninput = filter;
  filter();
  const drafts = playOnly ? [] : await Store.all("drafts");
  return div(
    "",
    heading(t(playOnly ? "Play Quiz" : "My Quizzes"), t("Device notice")),
    grid(
      field(t("Search"), search),
      field(t("Class"), grade),
      field(t("Subject"), subject),
      field(t("Medium"), med),
      field(t("Sort"), sort),
    ),
    list,
    !playOnly &&
      drafts.length > 0 &&
      div(
        "",
        title2(t("Drafts")),
        drafts.map((d) =>
          row(
            button(d.title || t("Untitled"), () => resumeEdit(d)),
            button(
              t("Delete"),
              async () => {
                if (confirm(t("Delete draft?"))) {
                  await Store.remove("drafts", d.id);
                  if (edit?.q.id === d.id) edit = null;
                  render();
                }
              },
              "link danger",
            ),
          ),
        ),
      ),
    title2(t("Sample quizzes")),
    notice(t("Demo note")),
    sampleCards(),
  );
}
function playList() {
  return library(true);
}
const classes = () => Array.from({ length: 12 }, (_, i) => [i + 1, i + 1]);
const media = () => [
  ["ta", "தமிழ்"],
  ["en", "English"],
];
function helpPage() {
  return div(
    "",
    heading(t("Getting started")),
    div(
      "panel",
      el(
        "ol",
        { class: "instructions" },
        ["Help build", "Help AI", "Help play", "Help export", "Help offline"].map((k) =>
          el("li", {}, t(k)),
        ),
      ),
      notice(t("Privacy")),
    ),
  );
}
async function installApp() {
  if (installEvent) {
    const e = installEvent;
    installEvent = null;
    await e.prompt();
    await e.userChoice;
    return;
  }
  notify(t(/iphone|ipad|ipod/i.test(navigator.userAgent) ? "Install iOS" : "Install other"));
}
function isInstalled() {
  return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}
function installPanel() {
  const kids = [title2(t("Install app"))];
  if (isInstalled()) kids.push(notice(t("Installed note")));
  else if (installEvent)
    kids.push(
      button(t("Install app"), installApp, "primary", "backup"),
    );
  else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) kids.push(notice(t("Install iOS")));
  else kids.push(notice(t("Install other")));
  if (storagePersisted !== null)
    kids.push(notice(t(storagePersisted ? "Storage protected" : "Storage normal")));
  return div("panel", ...kids);
}
function settingsPage() {
  const fields = {},
    p = settings;
  for (const k of ["teacherName", "schoolName", "district"]) fields[k] = input(p[k]);
  fields.lang = select(media(), p.lang);
  fields.medium = select(media(), p.medium);
  fields.marks = input(p.marks, "number", { min: 1, max: 10000 });
  fields.timeLimit = input(p.timeLimit, "number", { min: 1, max: 3600 });
  fields.sound = input("", "checkbox", { checked: p.sound });
  return div(
    "",
    heading(t("Settings"), t("Optional profile")),
    div(
      "panel",
      grid(Object.entries(fields).map(([k, n]) => field(t(k), n))),
      row(
        button(
          t("Save preferences"),
          () => {
            const x = {};
            for (const [k, n] of Object.entries(fields))
              x[k] =
                n.type === "checkbox" ? n.checked : n.type === "number" ? Number(n.value) : n.value;
            savePrefs(x);
            render();
            notify(t("Saved"));
          },
          "primary",
        ),
        button(t("Backup and Restore"), () => go("Backup and Restore")),
      ),
    ),
    STANDALONE ? null : installPanel(),
    div(
      "panel",
      title2(t("Offline edition")),
      button(t("Download offline"), downloadOffline, "", "backup"),
      button(
        t("Clear data"),
        async () => {
          if (!confirm(t("Clear confirm"))) return;
          await flushDraft();
          await Store.restore(
            {
              kind: "backup",
              schemaVersion: "1.0",
              date: Model.date(),
              quizzes: [],
              drafts: [],
              sessions: [],
              preferences: Model.defaults,
            },
            true,
          );
          edit = review = report = null;
          savePrefs(Model.defaults);
          go("Home");
        },
        "danger",
      ),
    ),
  );
}
function downloadOffline() {
  const a = el("a", {
    href: STANDALONE ? location.href : "offline/quiz-master-offline.html",
    download: "AI_Vagupparai_Quiz_Master_Offline.html",
  });
  a.click();
}
function backupPage() {
  const mode = select(
    [
      ["merge", t("Merge")],
      ["replace", t("Replace")],
    ],
    "merge",
  );
  let b = null;
  const summary = div("note", t("Choose backup"));
  const restore = button(
    t("Restore backup"),
    async () => {
      if (!b) return;
      const replace = mode.value === "replace";
      if (replace && !confirm(t("Replace confirm"))) return;
      await keepDraft();
      await Store.restore(b, replace);
      if (replace) savePrefs(b.preferences);
      edit = review = report = null;
      go("My Quizzes");
      notify(t("Restored"));
    },
    "primary",
  );
  restore.disabled = true;
  const uploader = fileInput(
    (s) => {
      b = null;
      restore.disabled = true;
      summary.textContent = t("Choose backup");
      b = Model.backup(Model.parse(s));
      summary.textContent =
        b.quizzes.length +
        " " +
        t("Saved quizzes") +
        " · " +
        b.sessions.length +
        " " +
        t("Completed sessions") +
        " · " +
        b.drafts.length +
        " " +
        t("Drafts");
      restore.disabled = false;
    },
    () => {
      b = null;
      restore.disabled = true;
      summary.textContent = t("Choose backup");
    },
  );
  return div(
    "",
    heading(t("Backup and Restore"), t("Device notice")),
    div(
      "panel",
      title2(t("Complete backup")),
      el("p", {}, t("Backup contents")),
      button(
        t("Download backup"),
        async () => {
          await keepDraft();
          const data = await Store.snapshot(settings);
          jsonFile("Backup_" + data.date.slice(0, 10), data);
          notify(t("Backup requested"));
        },
        "primary",
        "backup",
      ),
    ),
    div(
      "panel",
      title2(t("Restore backup")),
      notice(t("Merge detail")),
      grid(field(t("Backup file"), uploader), field(t("Restore mode"), mode)),
      summary,
      restore,
    ),
    div(
      "panel",
      title2(t("Offline edition")),
      button(t("Download offline"), downloadOffline, "", "backup"),
    ),
  );
}
async function boot() {
  await Store.open();
  await render();
  if (!STANDALONE && location.protocol !== "file:" && "serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
      await navigator.serviceWorker.ready;
      onlineReady = true;
    } catch {}
  }
  try {
    if (navigator.storage?.persist)
      storagePersisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {}
  if (page === "Settings") render();
  statusUpdate();
}
function statusUpdate() {
  const n = document.querySelector("#conn");
  if (n) n.textContent = conn();
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  if (page === "Settings") render();
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  render();
});
window.addEventListener("online", statusUpdate);
window.addEventListener("offline", statusUpdate);
window.addEventListener("beforeunload", (e) => {
  if (live || edit?.dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
boot();
