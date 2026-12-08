"use strict";
const teamNames = ["சிங்கம்", "புலி", "மயில்", "யானை", "கழுகு", "குதிரை", "மான்", "முயல்"];
let timerHandle,
  audioContext,
  navigateAt = 0;
function tone(freq) {
  if (!settings.sound) return;
  try {
    audioContext ||= new AudioContext();
    audioContext.resume().catch(() => {});
    const osc = audioContext.createOscillator(),
      gain = audioContext.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.045, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.13);
    osc.connect(gain);
    gain.connect(audioContext.destination);
    osc.start();
    osc.stop(audioContext.currentTime + 0.14);
  } catch {}
}
function startSetup(q) {
  Model.quiz(q);
  setup = { quiz: Model.clone(q), mode: "class", count: 2, names: [...teamNames] };
  go("Team setup");
}
function setupPage() {
  const s = setup,
    q = s.quiz,
    mode = select(
      [
        ["class", t("Whole class")],
        ["teams", t("Team competition")],
      ],
      s.mode,
    ),
    count = select(
      [2, 3, 4, 5, 6, 7, 8].map((v) => [v, v]),
      s.count,
    );
  mode.onchange = () => {
    s.mode = mode.value;
    render();
  };
  count.onchange = () => {
    s.count = +count.value;
    render();
  };
  const group = s.mode === "teams",
    names = () => (group ? s.names.slice(0, s.count).map((n) => n.trim()) : [t("Whole class")]),
    planBox = div("");
  function update() {
    const plan = Model.plan(q, names());
    planBox.replaceChildren(
      table(
        [t("Team"), t("Turns"), t("Available marks")],
        plan.map((x) => [x.name, x.turns, x.max]),
      ),
    );
    if (plan.some((x) => x.turns !== plan[0].turns || x.max !== plan[0].max))
      planBox.append(notice(t("Unequal warning")));
    if (q.questions.length < names().length) planBox.append(notice(t("Few questions")));
  }
  update();
  return div(
    "",
    heading(t("Team setup"), q.title + " · " + q.questions.length + " " + t("questions")),
    div(
      "panel",
      grid(field(t("Play mode"), mode), group && field(t("Team count"), count)),
      group &&
        grid(
          s.names.slice(0, s.count).map((name, i) => {
            const n = input(name);
            n.oninput = () => {
              s.names[i] = n.value;
              update();
            };
            return field(t("Team") + " " + (i + 1), n);
          }),
        ),
      title2(t("Planned turns")),
      planBox,
      button(
        t("Start quiz"),
        () => {
          const teams = names();
          if (teams.some((n) => !n) || new Set(teams).size !== teams.length) throw Error("teams");
          live = {
            session: {
              id: Model.id(),
              kind: "session",
              schemaVersion: "1.0",
              date: Model.date(),
              quiz: Model.clone(q),
              teams,
              log: [],
            },
            index: 0,
            revealed: new Set(),
            explained: false,
          };
          resetClock();
          go("Classroom");
        },
        "primary",
        "play",
      ),
    ),
  );
}
function stopClock() {
  clearInterval(timerHandle);
}
function clockValue() {
  return live
    ? Math.max(0, Math.ceil((live.running ? live.deadline - Date.now() : live.remaining) / 1000))
    : 0;
}
function updateClock() {
  if (!live) return;
  const n = document.getElementById("countdown"),
    v = clockValue();
  if (n) n.textContent = v + " " + t("sec");
  if (live.lastTick !== v && v > 0 && v <= 3) tone(440);
  live.lastTick = v;
  if (v === 0 && live.running) {
    live.remaining = 0;
    live.running = false;
    stopClock();
    const ctl = document.querySelector("#pause");
    if (ctl) ctl.disabled = true;
  }
}
function resetClock() {
  stopClock();
  live.remaining = live.session.quiz.questions[live.index].timeLimit * 1000;
  live.deadline = Date.now() + live.remaining;
  live.running = true;
  live.lastTick = null;
  timerHandle = setInterval(updateClock, 150);
}
function pauseClock() {
  if (!live || clockValue() === 0) return;
  if (live.running) {
    live.remaining = Math.max(0, live.deadline - Date.now());
    live.running = false;
    stopClock();
  } else {
    live.deadline = Date.now() + live.remaining;
    live.running = true;
    timerHandle = setInterval(updateClock, 150);
  }
  render();
}
function stepQuestion(by) {
  const next = live.index + by;
  if (
    performance.now() - navigateAt < 220 ||
    next < 0 ||
    next >= live.session.quiz.questions.length
  )
    return;
  navigateAt = performance.now();
  live.index = next;
  live.explained = false;
  resetClock();
  render();
}
function answer(choice) {
  const s = live.session,
    i = live.index,
    p = s.quiz.questions[i];
  if (s.log.some((e) => e.kind === "answer" && e.index === i)) return;
  s.log.push({
    kind: "answer",
    team: i % s.teams.length,
    index: i,
    answer: choice,
    delta: choice === p.correctAnswer ? p.marks : 0,
  });
  if (choice !== null) tone(choice === p.correctAnswer ? 740 : 230);
  render();
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify(t("Fullscreen unavailable"), true);
  }
}
document.addEventListener("fullscreenchange", () => {
  if (page === "Classroom") render();
});
async function finishGame() {
  if (!live || live.finishing || !confirm(t("End confirm"))) return;
  live.finishing = true;
  try {
    const s = Model.clone(live.session);
    s.result = Model.summarise(s);
    Model.session(s);
    try {
      await Store.put("sessions", s);
    } catch (e) {
      notify(errorText(e) + " · " + t("Export session now"), true);
      report = s;
      stopClock();
      live = null;
      go("Report");
      return;
    }
    report = s;
    stopClock();
    live = null;
    tone(880);
    go("Report");
    notify(t("Session reminder"));
  } finally {
    if (live) live.finishing = false;
  }
}
function playerPage() {
  const g = live,
    s = g.session,
    q = s.quiz,
    i = g.index,
    p = q.questions[i],
    team = i % s.teams.length,
    entry = s.log.find((e) => e.kind === "answer" && e.index === i),
    revealed = g.revealed.has(i);
  const pause = button(t(g.running ? "Pause" : "Resume"), pauseClock);
  pause.id = "pause";
  pause.disabled = clockValue() === 0;
  const prev = button(t("Previous"), () => stepQuestion(-1)),
    next = button(t("Next"), () => stepQuestion(1), "primary", "arrow");
  prev.disabled = i === 0;
  next.disabled = i === q.questions.length - 1;
  const skip = button(t("Skip"), () => answer(null));
  skip.disabled = !!entry;
  const undo = button(t("Undo last action"), () => {
    const last = s.log.pop();
    if (last?.kind === "answer") g.revealed.delete(last.index);
    render();
  });
  undo.disabled = !s.log.length;
  const adjustTeam = select(
      s.teams.map((n, k) => [k, n]),
      team,
    ),
    delta = input(1, "number", { min: -10000, max: 10000 });
  const expl = button(t("Explanation"), () => {
    g.explained = !g.explained;
    render();
  });
  expl.disabled = !revealed || !p.explanation;
  const result = Model.summarise(s);
  return div(
    "classroom",
    div(
      "section-head",
      el("h2", {}, q.title),
      button(
        t(document.fullscreenElement ? "Exit fullscreen" : "Fullscreen"),
        fullscreen,
        "",
        "monitor",
      ),
    ),
    div(
      "stage",
      div(
        "section-head",
        el("b", {}, t("Question") + " " + (i + 1) + " / " + q.questions.length),
        el("strong", { id: "countdown" }, clockValue() + " " + t("sec")),
      ),
      el("progress", { max: q.questions.length, value: i + 1 }),
      el("p", { class: "stage-team" }, t("Current turn") + " · " + s.teams[team]),
      el("h1", {}, p.question),
      div(
        "answers",
        optionsText(q, p).map((v, k) => {
          const b = el(
            "button",
            {
              class:
                "answer a" +
                (k % 4) +
                (entry?.answer === k ? " selected" : "") +
                (revealed && p.correctAnswer === k ? " correct" : ""),
              disabled: !!entry,
              onclick: () => answer(k),
            },
            el("b", {}, optionLabel(k)),
            el("span", {}, v),
            revealed && p.correctAnswer === k && icon("check"),
          );
          return b;
        }),
      ),
      entry &&
        el(
          "p",
          {},
          t("Recorded") +
            " · " +
            (entry.answer === null ? t("Skipped") : optionLabel(entry.answer)),
        ),
      revealed && notice(t("Correct answer") + " · " + optionsText(q, p)[p.correctAnswer]),
      g.explained && revealed && el("p", {}, p.explanation),
    ),
    row(
      prev,
      next,
      pause,
      button(t("Restart timer"), () => {
        resetClock();
        render();
      }),
      button(t("Reveal answer"), () => {
        g.revealed.add(i);
        render();
      }),
      expl,
      skip,
      button(t("End quiz"), finishGame, "danger"),
    ),
    div(
      "panel",
      title2(t("Leaderboard")),
      table(
        [t("Team"), t("Score"), t("Available marks")],
        [...result.teams].sort((a, b) => b.score - a.score).map((x) => [x.name, x.score, x.max]),
      ),
      row(
        field(t("Team"), adjustTeam),
        field(t("Adjustment"), delta),
        button(t("Apply adjustment"), () => {
          const n = +delta.value;
          if (!Number.isInteger(n) || !n || Math.abs(n) > 10000) throw Error("adjustment");
          s.log.push({ kind: "adjust", team: +adjustTeam.value, delta: n });
          render();
        }),
        undo,
      ),
    ),
  );
}
document.addEventListener("keydown", (e) => {
  if (
    page !== "Classroom" ||
    !live ||
    e.repeat ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.closest("input,textarea,select,[contenteditable]")
  )
    return;
  const k = e.key.toLowerCase();
  if (k === " " && e.target.closest("button,a")) return;
  const fn = {
    " ": pauseClock,
    arrowright: () => stepQuestion(1),
    arrowleft: () => stepQuestion(-1),
    r: () => {
      live.revealed.add(live.index);
      render();
    },
    f: fullscreen,
  }[k];
  if (fn) {
    e.preventDefault();
    fn();
  }
});
