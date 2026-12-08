"use strict";
const Model = (() => {
  const id = () =>
    crypto.randomUUID?.() ||
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16)).join("-");
  const clone = (x) => structuredClone(x);
  const date = () => new Date().toISOString();
  const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const activeMarkup = /<\s*(?:script|iframe|object|embed)\b|<[^>]*\s+on[a-z]+\s*=/i;
  const string = (s, required = false) =>
    typeof s === "string" && !activeMarkup.test(s) && (!required || !!s.trim());
  const key = (s) => string(s, true) && s.length <= 200;
  const stamp = (s) => string(s) && Number.isFinite(Date.parse(s));
  const requireValue = (ok, field) => {
    if (!ok) throw new Error(field);
  };
  function quiz(q, draft = false) {
    requireValue(record(q) && q.schemaVersion === "1.0", "schemaVersion");
    for (const k of ["title", "subject", "topic"]) requireValue(string(q[k], !draft), k);
    for (const k of ["teacherName", "schoolName", "sourceStatus"])
      requireValue(q[k] === undefined || string(q[k]), k);
    requireValue(int(q.class, 1, 12), "class");
    requireValue(["ta", "en"].includes(q.medium), "medium");
    requireValue(Array.isArray(q.questions) && q.questions.length > 0, "questions");
    const ids = new Set();
    for (const [i, p] of q.questions.entries()) {
      const check = (ok, k) => requireValue(ok, "Q" + (i + 1) + " · " + k);
      check(record(p) && key(p.id) && !ids.has(p.id), "id");
      ids.add(p.id);
      check(["mcq", "true_false"].includes(p.type), "type");
      check(string(p.question, !draft), "question");
      check(
        Array.isArray(p.options) &&
          (p.type === "mcq" ? p.options.length >= 2 : p.options.length === 2) &&
          p.options.every((s) => string(s, !draft)),
        "options",
      );
      if (p.type === "true_false")
        check(p.options[0] === "True" && p.options[1] === "False", "True / False");
      check(int(p.correctAnswer, draft ? -1 : 0, p.options.length - 1), "correctAnswer");
      check(p.explanation === undefined || string(p.explanation), "explanation");
      check(int(p.marks, 1, 10000) || (draft && p.marks === 0), "marks (1–10000)");
      check(int(p.timeLimit, 1, 3600) || (draft && p.timeLimit === 0), "timeLimit (1–3600)");
    }
    return q;
  }
  function parse(s) {
    requireValue(typeof s === "string" && new Blob([s]).size <= 32 * 1024 * 1024, "32 MB");
    return JSON.parse(s.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, "$1"));
  }
  function parseQuizText(text) {
    let data;
    try {
      data = parse(text);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      // Rich-text copies can serialize indentation as HTML entities and
      // Markdown hard breaks as a backslash immediately before the newline.
      const cleaned = text
        .replace(/^(?:[ \t]|&#x20;|&#32;|&nbsp;)+/gim, "")
        .replace(/\\[ \t]*(?=\r?\n|$)/g, "");
      if (cleaned === text) throw error;
      data = parse(cleaned);
    }
    return quiz(data);
  }
  function plan(q, teams) {
    return teams.map((name, i) => {
      const turns = q.questions.filter((_, k) => k % teams.length === i);
      return { name, turns: turns.length, max: turns.reduce((a, p) => a + p.marks, 0) };
    });
  }
  function summarise(s) {
    const teams = plan(s.quiz, s.teams).map((t) => ({
      ...t,
      score: 0,
      correct: 0,
      incorrect: 0,
      skipped: t.turns,
    }));
    const seen = new Set();
    for (const e of s.log) {
      requireValue(record(e) && int(e.team, 0, teams.length - 1), "team");
      const team = teams[e.team];
      if (e.kind === "adjust") {
        requireValue(int(e.delta, -10000, 10000) && e.delta !== 0, "adjustment");
        team.score += e.delta;
        continue;
      }
      requireValue(
        e.kind === "answer" &&
          int(e.index, 0, s.quiz.questions.length - 1) &&
          !seen.has(e.index) &&
          e.team === e.index % teams.length,
        "response",
      );
      seen.add(e.index);
      const p = s.quiz.questions[e.index];
      requireValue(e.answer === null || int(e.answer, 0, p.options.length - 1), "answer");
      const correct = e.answer === p.correctAnswer;
      requireValue(e.delta === (correct ? p.marks : 0), "score");
      if (e.answer !== null) {
        team.skipped--;
        team[correct ? "correct" : "incorrect"]++;
      }
      team.score += e.delta;
    }
    const best = Math.max(...teams.map((t) => t.score));
    return { teams, winners: teams.filter((t) => t.score === best).map((t) => t.name) };
  }
  function session(s) {
    requireValue(
      record(s) && s.schemaVersion === "1.0" && s.kind === "session" && key(s.id) && stamp(s.date),
      "session",
    );
    quiz(s.quiz);
    requireValue(
      Array.isArray(s.teams) &&
        int(s.teams.length, 1, 8) &&
        s.teams.every((n) => string(n, true)) &&
        new Set(s.teams).size === s.teams.length,
      "teams",
    );
    requireValue(Array.isArray(s.log), "log");
    const derived = summarise(s);
    requireValue(JSON.stringify(derived) === JSON.stringify(s.result), "result");
    return s;
  }
  function saved(q, draft = false) {
    quiz(q, draft);
    requireValue(key(q.id) && stamp(q.createdAt) && stamp(q.updatedAt), "quiz ID / date");
    if (draft && q.baseRevision != null) requireValue(stamp(q.baseRevision), "revision");
    return q;
  }
  const defaults = {
    lang: "ta",
    medium: "ta",
    teacherName: "",
    schoolName: "",
    district: "",
    marks: 10,
    timeLimit: 20,
    sound: false,
  };
  function prefs(p) {
    requireValue(
      record(p) &&
        ["ta", "en"].includes(p.lang) &&
        ["ta", "en"].includes(p.medium) &&
        typeof p.sound === "boolean" &&
        int(p.marks, 1, 10000) &&
        int(p.timeLimit, 1, 3600) &&
        ["teacherName", "schoolName", "district"].every((k) => string(p[k])),
      "settings",
    );
    return Object.fromEntries(Object.keys(defaults).map((k) => [k, p[k]]));
  }
  function backup(b) {
    requireValue(
      record(b) && b.kind === "backup" && b.schemaVersion === "1.0" && stamp(b.date),
      "backup",
    );
    prefs(b.preferences);
    for (const [k, fn] of [
      ["quizzes", (q) => saved(q)],
      ["drafts", (q) => saved(q, true)],
      ["sessions", session],
    ]) {
      requireValue(Array.isArray(b[k]), k);
      const ids = new Set();
      for (const x of b[k]) {
        fn(x);
        requireValue(!ids.has(x.id), k + " ID");
        ids.add(x.id);
      }
    }
    return b;
  }
  function csv(rows) {
    return (
      "\uFEFF" +
      rows
        .map((row) =>
          row
            .map((v) => {
              let s = String(v);
              if (typeof v === "string" && /^\s*[=+@\-\t\r]/.test(s)) s = "'" + s;
              return '"' + s.replaceAll('"', '""') + '"';
            })
            .join(","),
        )
        .join("\r\n")
    );
  }
  return {
    id,
    clone,
    date,
    quiz,
    parse,
    parseQuizText,
    plan,
    summarise,
    session,
    saved,
    defaults,
    prefs,
    backup,
    csv,
  };
})();
if (typeof module !== "undefined") module.exports = Model;
