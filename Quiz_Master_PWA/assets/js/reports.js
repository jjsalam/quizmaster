"use strict";
function table(headers, rows) {
  return div(
    "table-wrap",
    el(
      "table",
      {},
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          headers.map((x) => el("th", { scope: "col" }, x)),
        ),
      ),
      el(
        "tbody",
        {},
        rows.map((r) =>
          el(
            "tr",
            {},
            r.map((x) => el("td", {}, String(x))),
          ),
        ),
      ),
    ),
  );
}
function printDoc(title, parts) {
  const frame = document.getElementById("print"),
    old = document.title;
  frame.replaceChildren(div("print-brand", "AI வகுப்பறை  /  QUIZ MASTER"), ...parts);
  document.title = "AI_Vagupparai_" + safeName(title);
  const restore = () => {
    document.title = old;
  };
  window.addEventListener("afterprint", restore, { once: true });
  window.print();
}
function paperContent(q, key) {
  return [
    el("h1", {}, q.title),
    el("h2", {}, t(key ? "Answer key" : "Question paper")),
    el(
      "p",
      {},
      [q.schoolName, q.teacherName, decorate(q).meta, q.topic].filter(Boolean).join(" · "),
    ),
    el("p", {}, t("Total marks") + " · " + q.questions.reduce((a, p) => a + p.marks, 0)),
    ...q.questions.map((p, i) =>
      div(
        "print-question",
        el("h3", {}, i + 1 + ". " + p.question + " (" + p.marks + ")"),
        key
          ? el(
              "p",
              {},
              optionLabel(p.correctAnswer) + ". " + optionsText(q, p)[p.correctAnswer],
            )
          : el(
              "ol",
              { type: "A" },
              optionsText(q, p).map((v) => el("li", {}, v)),
            ),
        key && p.explanation && el("p", {}, p.explanation),
      ),
    ),
  ];
}
function printQuiz(q, key) {
  printDoc(
    "Class" + q.class + "_" + (key ? "Answer_Key" : "Question_Paper") + "_" + q.title,
    paperContent(q, key),
  );
}
async function results() {
  const sessions = (await Store.all("sessions")).sort((a, b) => b.date.localeCompare(a.date));
  return div(
    "",
    heading(t("Results"), t("History help")),
    div(
      "panel",
      field(
        t("Import session"),
        fileInput(async (raw) => {
          const s = Model.session(Model.parse(raw));
          const existing = (await Store.all("sessions")).find((v) => v.id === s.id);
          if (existing && JSON.stringify(existing) !== JSON.stringify(s)) throw Error("conflict");
          if (!existing) await Store.put("sessions", s);
          report = s;
          go("Report");
        }),
      ),
    ),
    sessions.length
      ? div(
          "cards",
          sessions.map((s) =>
            div(
              "panel",
              el("h3", {}, s.quiz.title),
              el("p", {}, formatDate(s.date) + " · " + s.teams.join(", ")),
              row(
                button(
                  t("View report"),
                  () => {
                    report = s;
                    go("Report");
                  },
                  "primary",
                ),
                button(
                  t("Delete"),
                  async () => {
                    if (confirm(t("Delete report?"))) {
                      await Store.remove("sessions", s.id);
                      render();
                    }
                  },
                  "danger",
                ),
              ),
            ),
          ),
        )
      : notice(t("No reports")),
  );
}
function reportParts(s) {
  const r = s.result,
    q = s.quiz,
    teams = r.teams,
    correct = teams.reduce((a, x) => a + x.correct, 0),
    incorrect = teams.reduce((a, x) => a + x.incorrect, 0);
  const top = Math.max(1, ...teams.map((x) => Math.max(x.score, x.max)));
  return [
    heading(
      q.title,
      [formatDate(s.date), t("Class") + " " + q.class, q.subject, q.teacherName, q.schoolName]
        .filter(Boolean)
        .join(" · "),
    ),
    div(
      "winner",
      el(
        "small",
        {},
        t(
          teams.length === 1
            ? "Session complete"
            : r.winners.length > 1
              ? "Tied winners"
              : "Winner",
        ),
      ),
      el("h2", {}, r.winners.join(" · ")),
    ),
    div(
      "stats report-stats",
      [
        [q.questions.length, "Questions"],
        [correct + incorrect, "Attempted"],
        [correct, "Correct"],
        [incorrect, "Incorrect"],
        [q.questions.length - correct - incorrect, "Skipped"],
      ].map(([v, k]) => div("stat", div("", el("strong", {}, v), el("span", {}, t(k))))),
    ),
    div(
      "panel",
      title2(t("Team scores")),
      table(
        ["Team", "Score", "Available marks", "Correct", "Incorrect", "Skipped"].map(t),
        teams.map((x) => [x.name, x.score, x.max, x.correct, x.incorrect, x.skipped]),
      ),
      teams.map((x) =>
        div(
          "score-row",
          el("span", {}, x.name),
          el("progress", { max: top, value: Math.max(0, x.score) }),
          el("b", {}, x.score),
        ),
      ),
    ),
    div(
      "panel",
      title2(t("Responses")),
      table(
        ["Question", "Team", "Recorded", "Correct answer"].map(t),
        q.questions.map((p, i) => {
          const e = s.log.find((e) => e.index === i && e.kind === "answer"),
            options = optionsText(q, p);
          return [
            i + 1 + ". " + p.question,
            s.teams[i % s.teams.length],
            e?.answer != null ? options[e.answer] : t("Skipped"),
            options[p.correctAnswer],
          ];
        }),
      ),
    ),
  ];
}
function reportPage() {
  const s = report;
  if (!s) return notice(t("No reports"));
  return div(
    "",
    ...reportParts(s),
    row(
      button(t("Print / Save as PDF"), () => printDoc("Result_" + s.quiz.title, reportParts(s))),
      button(t("Download CSV"), () => {
        const rows = [
          ["Quiz", "Date", "Team", "Available marks", "Score", "Correct", "Incorrect", "Skipped"],
          ...s.result.teams.map((x) => [
            s.quiz.title,
            s.date,
            x.name,
            x.max,
            x.score,
            x.correct,
            x.incorrect,
            x.skipped,
          ]),
        ];
        download(
          "AI_Vagupparai_" + safeName(s.quiz.title) + "_Team_Results.csv",
          Model.csv(rows),
          "text/csv;charset=utf-8",
        );
      }),
      button(t("Download session"), () =>
        jsonFile("Quiz_Session_" + s.date.slice(0, 10) + "_" + s.quiz.title, s),
      ),
      button(t("Play again"), () => startSetup(s.quiz), "primary"),
      button(t("Home"), () => go("Home")),
    ),
  );
}
