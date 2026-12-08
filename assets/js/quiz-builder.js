"use strict";
let draftTimer,
  draftQueue = Promise.resolve();
const timestampAfter = (old) =>
  new Date(Math.max(Date.now(), Date.parse(old || "1970-01-01") + 1)).toISOString();
function blankQuestion() {
  return {
    id: Model.id(),
    type: "mcq",
    question: "",
    options: ["", "", "", ""],
    correctAnswer: -1,
    explanation: "",
    marks: settings.marks,
    timeLimit: settings.timeLimit,
  };
}
function freshEditor(q, existing = false) {
  const now = Model.date(),
    copy = q
      ? Model.clone(q)
      : {
          schemaVersion: "1.0",
          title: "",
          subject: "",
          topic: "",
          class: 7,
          medium: settings.medium,
          teacherName: settings.teacherName,
          schoolName: settings.schoolName,
          sourceStatus: "unverified",
          questions: [blankQuestion()],
        };
  if (!existing) {
    copy.id = Model.id();
    copy.createdAt = now;
    copy.updatedAt = now;
  }
  delete copy.baseRevision;
  return {
    q: copy,
    i: 0,
    rev: existing ? q.updatedAt : null,
    draftRev: null,
    dirty: false,
    change: 0,
    defaults: { marks: settings.marks, timeLimit: settings.timeLimit },
  };
}
async function keepDraft() {
  await flushDraft();
  if (edit?.dirty) throw Error("draft pending");
}
async function newEdit(q, existing = false) {
  await keepDraft();
  edit = freshEditor(q, existing);
  if (existing) {
    const draft = (await Store.all("drafts")).find((d) => d.id === q.id);
    if (draft) {
      resumeEdit(draft);
      return;
    }
  }
  reviewRequired = false;
  go("Create Quiz");
}
async function resumeEdit(d) {
  await keepDraft();
  edit = { ...freshEditor(d, true), rev: d.baseRevision ?? null, draftRev: d.updatedAt };
  delete edit.q.baseRevision;
  reviewRequired = false;
  go("Create Quiz");
}
function dirty() {
  edit.dirty = true;
  edit.change++;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => flushDraft(), 350);
}
function flushDraft() {
  clearTimeout(draftTimer);
  const target = edit;
  if (!target) return draftQueue;
  const save = async () => {
    if (!target.dirty) return;
    const version = target.change,
      copy = Model.clone(target.q);
    copy.updatedAt = timestampAfter(target.draftRev);
    copy.baseRevision = target.rev;
    Model.saved(copy, true);
    await Store.put("drafts", copy, target.draftRev);
    target.draftRev = copy.updatedAt;
    if (target.change === version) target.dirty = false;
  };
  draftQueue = draftQueue.then(save).catch((e) => {
    notify(errorText(e), true);
  });
  return draftQueue;
}
function bind(n, fn) {
  n.addEventListener("input", () => {
    fn(n.type === "number" ? Number(n.value) : n.value);
    dirty();
  });
  return n;
}
async function builder() {
  if (!edit) {
    const ds = (await Store.all("drafts")).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (ds.length) {
      const d = ds[0];
      edit = { ...freshEditor(d, true), rev: d.baseRevision ?? null, draftRev: d.updatedAt };
      delete edit.q.baseRevision;
    } else edit = freshEditor();
  }
  const ed = edit,
    q = ed.q,
    p = q.questions[ed.i];
  const meta = (k, n) =>
    field(
      t(k),
      bind(n, (v) => {
        q[k] = k === "class" ? Number(v) : v;
      }),
    );
  function fresh() {
    return { ...blankQuestion(), ...ed.defaults };
  }
  const qInput = (k, n) =>
    field(
      t(k),
      bind(n, (v) => (p[k] = v)),
    );
  const types = select(
    [
      ["mcq", t("Multiple choice")],
      ["true_false", t("True or false")],
    ],
    p.type,
  );
  types.onchange = () => {
    p.type = types.value;
    p.options = p.type === "mcq" ? ["", "", "", ""] : ["True", "False"];
    p.correctAnswer = -1;
    dirty();
    render();
  };
  const jump = select(
    q.questions.map((_, i) => [i, t("Question") + " " + (i + 1)]),
    ed.i,
  );
  jump.onchange = () => {
    ed.i = +jump.value;
    render();
  };
  const move = (n) => {
    const i = ed.i;
    [q.questions[i], q.questions[i + n]] = [q.questions[i + n], q.questions[i]];
    ed.i += n;
    dirty();
    render();
  };
  const up = button(t("Move up"), () => move(-1)),
    down = button(t("Move down"), () => move(1));
  up.disabled = ed.i === 0;
  down.disabled = ed.i === q.questions.length - 1;
  function see() {
    Model.quiz(q);
    review = q;
    reviewRequired = true;
    go("Review");
  }
  const scoreField = (key, max) =>
    field(
      t(key),
      bind(input(ed.defaults[key], "number", { min: 1, max }), (v) => {
        ed.defaults[key] = v;
      }),
    );
  return div(
    "",
    heading(t("Create Quiz"), t("Draft note")),
    row(
      button(t("New blank quiz"), () => newEdit()),
      button(t("Import Quiz"), () => go("Import Quiz")),
      button(t("AI Prompt"), () => go("AI Prompt")),
    ),
    div(
      "panel",
      title2(t("Quiz details")),
      grid(
        meta("title", input(q.title)),
        meta("class", select(classes(), q.class)),
        meta("subject", input(q.subject)),
        meta("topic", input(q.topic)),
        meta("medium", select(media(), q.medium)),
        meta("teacherName", input(q.teacherName)),
        meta("schoolName", input(q.schoolName)),
      ),
    ),
    div(
      "panel",
      el(
        "details",
        {},
        el("summary", {}, t("New question defaults")),
        grid(scoreField("marks", 10000), scoreField("timeLimit", 3600)),
      ),
      div(
        "section-head",
        title2(t("Questions") + " · " + q.questions.length),
        field(t("Jump to"), jump),
      ),
      grid(field(t("type"), types), qInput("question", area(p.question, { rows: 2 }))),
      p.type === "mcq" && div("",
        grid(p.options.map((value, index) => {
          const label = t("Option") + " " + optionLabel(index);
          const remove = button(t("Remove option") + " " + optionLabel(index), () => {
            if (p.options.length <= 2 || (p.options[index] && !confirm(t("Remove option") + " " + optionLabel(index) + "?"))) return;
            p.options.splice(index, 1);
            if (p.correctAnswer === index) p.correctAnswer = -1;
            else if (p.correctAnswer > index) p.correctAnswer--;
            dirty();
            render();
          }, "link danger");
          remove.disabled = p.options.length <= 2;
          return div("", field(label, bind(input(value), text => (p.options[index] = text))), remove);
        })),
        button(t("Add option"), () => {
          p.options.push("");
          dirty();
          render();
        }, "", "plus")
      ),
      grid(
        field(
          t("correctAnswer"),
          bind(
            select(
              [
                [-1, t("Choose answer")],
                ...optionsText(q, p).map((s, i) => [
                  i,
                  p.type === "mcq" ? optionLabel(i) : s,
                ]),
              ],
              p.correctAnswer,
            ),
            (v) => (p.correctAnswer = +v),
          ),
        ),
        qInput("marks", input(p.marks, "number", { min: 1, max: 10000 })),
        qInput("timeLimit", input(p.timeLimit, "number", { min: 1, max: 3600 })),
        qInput("explanation", area(p.explanation || "", { rows: 2 })),
      ),
      row(
        button(
          t("Add question"),
          () => {
            q.questions.push(fresh());
            ed.i = q.questions.length - 1;
            dirty();
            render();
          },
          "",
          "plus",
        ),
        button(t("Duplicate question"), () => {
          q.questions.splice(ed.i + 1, 0, { ...Model.clone(p), id: Model.id() });
          ed.i++;
          dirty();
          render();
        }),
        up,
        down,
        button(
          t("Delete question"),
          () => {
            if (confirm(t("Delete question?"))) {
              q.questions.splice(ed.i, 1);
              if (!q.questions.length) q.questions.push(fresh());
              ed.i = Math.min(ed.i, q.questions.length - 1);
              dirty();
              render();
            }
          },
          "danger",
        ),
      ),
    ),
    row(
      button(t("Preview quiz"), see, "primary", "check"),
      button(t("Download JSON"), () => exportQuiz(q)),
    ),
  );
}
async function saveReviewed() {
  await flushDraft();
  const q = Model.clone(review);
  Model.quiz(q);
  const target = edit;
  q.updatedAt = timestampAfter(target.rev);
  await Store.publishQuiz(q, target.rev, target.draftRev);
  target.rev = q.updatedAt;
  target.q.updatedAt = q.updatedAt;
  target.draftRev = null;
  target.dirty = false;
  review = target.q;
  persistRequest();
  notify(t("Saved backup reminder"));
  render();
}
function preview() {
  const q = review;
  if (!q) return heading(t("No quizzes"));
  const approved = input("", "checkbox", { checked: !reviewRequired });
  const controls = [
    button(t("Save to library"), saveReviewed, "primary", "book"),
    button(t("Play now"), () => startSetup(q), "", "play"),
    button(t("Download JSON"), () => exportQuiz(q)),
    button(t("Question paper"), () => printQuiz(q, false)),
    button(t("Answer key"), () => printQuiz(q, true)),
  ];
  const enable = () => {
    reviewRequired = !approved.checked;
    controls.forEach((n) => (n.disabled = reviewRequired));
  };
  approved.onchange = enable;
  enable();
  return div(
    "",
    heading(q.title, decorate(q).meta),
    notice(t("Review source")),
    el("label", { class: "checkrow" }, approved, t("Reviewed")),
    row(
      controls,
      button(t("Edit"), () => go("Create Quiz")),
      button(t("Home"), () => go("Home")),
    ),
    q.questions.map((p, i) =>
      div(
        "panel",
        el("h3", {}, i + 1 + ". " + p.question),
        el(
          "ol",
          { type: "A" },
          optionsText(q, p).map((s, j) => el("li", {}, s, j === p.correctAnswer ? " ✓" : "")),
        ),
        p.explanation && el("p", {}, p.explanation),
      ),
    ),
  );
}
function importPage() {
  const box = area(importText, {
      rows: 10,
      spellcheck: "false",
      placeholder: '{"schemaVersion":"1.0", …}',
    }),
    summary = div("note", t("Review import"));
  let parsed = null;
  const accept = button(
    t("Import Quiz"),
    async () => {
      if (!parsed) return;
      await keepDraft();
      edit = freshEditor(parsed);
      review = edit.q;
      reviewRequired = true;
      importText = "";
      go("Review");
    },
    "primary",
    "upload",
  );
  accept.disabled = true;
  function validate() {
    parsed = null;
    accept.disabled = true;
    try {
      parsed = Model.parseQuizText(box.value);
    } catch (error) {
      summary.textContent = errorText(error);
      throw error;
    }
    const q = parsed;
    document.querySelector("#notices").textContent = "";
    summary.textContent = q.title + " · " + q.questions.length + " " + t("questions");
    accept.disabled = false;
  }
  box.oninput = () => {
    importText = box.value;
    parsed = null;
    accept.disabled = true;
    summary.textContent = t("Review import");
  };
  return div(
    "",
    heading(t("Import Quiz"), t("Import help")),
    div(
      "panel",
      field(
        t("Quiz file"),
        fileInput(
          (s) => {
            box.value = importText = s;
            validate();
          },
          () => {
            parsed = null;
            accept.disabled = true;
            summary.textContent = t("Review import");
          },
        ),
      ),
      field(t("Paste JSON"), box),
      row(button(t("Validate JSON"), validate), accept),
      summary,
    ),
  );
}
const bookBackRules = {
  "Multiple choice": "Copy the printed question and all its printed choices in their original order.",
  "Fill in the blanks": "Keep the printed sentence and its blank. Use the exercise’s word bank for answer choices.",
  "Matching": "Make one MCQ per left-column entry. Use the choices from the same right-hand column, including exactly one correct match.",
  "One-word answers": "Keep the printed question. Use the source-supported one-word answer and other distinct choices available in the same exercise."
};
function bookBackPrompt(v, types) {
  if (!types.length) throw Error("Select at least one exercise type");
  const schema = {
    schemaVersion: "1.0", title: v.topic, class: Number(v.class), subject: v.subject,
    topic: v.topic, medium: v.medium, teacherName: "", schoolName: "", sourceStatus: "unverified",
    questions: [{ id: "q1", type: "mcq", question: "<printed question>",
      options: ["<A>", "<B>"], correctAnswer: 0, explanation: "", marks: 10, timeLimit: 20 }]
  };
  return [
    "Extract ONLY end-of-lesson (Book Back) exercises from the provided pages or text. " +
      "Class " + v.class + ", subject: " + v.subject + ", lesson: " + v.topic +
      ", quiz language: " + (v.medium === "ta" ? "Tamil." : "English."),
    "Include all available items from ONLY these exercise types, in printed order. Preserve the textbook wording. " +
      "Do not invent questions or fill a target count. Ignore worked examples, in-text activities and other sections.",
    ...types.map(name => name + ": " + bookBackRules[name]),
    "Keep the original number and order of printed choices, including two-choice items. Each MCQ must have at least two options and one correct answer. " +
      "Never add choices just to reach a fixed count. If fewer than two source choices are available, ask the teacher how to proceed. " +
      "If a page is missing, illegible, or an answer is uncertain, request the relevant exercise page, answer key or lesson excerpt. Never guess. " +
      "If no selected exercises are present, ask for the appropriate pages.",
    v.source.trim() ? "Book Back text:\n" + v.source.trim() : "Use the exercise pages I attach in this chat. If none are attached, ask me to upload them first.",
    "When ready, return one complete Quiz Master JSON object in a single json code block. Use this schema, replace all placeholders, " +
      "assign unique IDs and set correctAnswer to the actual zero-based index (0 through options.length minus 1). Keep sourceStatus unverified for teacher review. " +
      "If file creation is available, the same JSON may also be supplied as a downloadable quiz.json.",
    JSON.stringify(schema, null, 2),
  ].join("\n\n");
}
function aiPage() {
  const bookBack = promptState.mode === "book";
  const mode = select([["new", t("Create new questions")], ["book", t("Book Back questions only")]], bookBack ? "book" : "new");
  mode.onchange = () => { promptState.mode = mode.value; promptState.output = ""; render(); };
  const types = promptState.exerciseTypes ?? Object.keys(bookBackRules);
  const fields = {
    class: select(classes(), promptState.class || 7),
    subject: input(promptState.subject),
    topic: input(promptState.topic),
    medium: select(media(), promptState.medium || settings.medium),
    count: select(
      [5, 10, 15, 20, 25, 50].map((v) => [v, v]),
      promptState.count || 10,
    ),
    difficulty: select(
      ["Easy", "Medium difficulty", "Hard", "Mixed"].map((k) => [k, t(k)]),
      promptState.difficulty || "Mixed",
    ),
    type: select(
      ["mcq", "true_false", "mixed"].map((k) => [k, t(k)]),
      promptState.type || "mixed",
    ),
    source: area((bookBack ? promptState.bookSource : promptState.source) || ""),
    objectives: area(promptState.objectives || ""),
  };
  const out = area(promptState.output || "", { rows: 9, readonly: true });
  function clearOutput() { out.value = promptState.output = ""; }
  for (const [k, n] of Object.entries(fields)) n.oninput = () => {
    promptState[k === "source" && bookBack ? "bookSource" : k] = n.value;
    clearOutput();
  };
  const choices = Object.keys(bookBackRules).map(name => {
    const box = input(name, "checkbox", { checked: types.includes(name) });
    box.onchange = () => {
      promptState.exerciseTypes = choices.filter(c => c.box.checked).map(c => c.name);
      clearOutput();
    };
    return { name, box };
  });
  function generate() {
    const v = Object.fromEntries(Object.entries(fields).map(([k, n]) => [k, n.value]));
    if (!v.subject.trim() || !v.topic.trim()) throw Error("subject / topic");
    if (bookBack) {
      out.value = promptState.output = bookBackPrompt(v, choices.filter(c => c.box.checked).map(c => c.name));
      return;
    }
    const sample = Model.clone(SAMPLES[1]);
    Object.assign(sample, {
      class: +v.class,
      title: v.topic,
      topic: v.topic,
      subject: v.subject,
      medium: v.medium,
      questions: [sample.questions[0], sample.questions[9]],
    });
    out.value = [
      "Write " +
        v.count +
        " original classroom questions for Class " +
        v.class +
        " in " +
        (v.medium === "ta" ? "Tamil" : "English") +
        ". Subject: " +
        v.subject +
        ". Topic: " +
        v.topic +
        ". Difficulty: " +
        v.difficulty +
        ". Types: " +
        v.type +
        ".",
      'Return only a JSON object matching the following example structure. Replace all example content. Use unique question IDs, two or more options for mcq (counts can vary by question), and exactly ["True","False"] for true_false. correctAnswer is a zero-based integer less than the number of options. marks must be integer 1–10000, timeLimit 1–3600 seconds. Provide a short explanation. Keep sourceStatus unverified for teacher review.',
      v.source.trim()
        ? "Use ONLY this textbook material; if insufficient, explain the shortfall instead of inventing questions.\n" +
          v.source
        : "If I attach a textbook PDF use only that text. Otherwise textbook alignment is unverified.",
      "Learning objectives: " + (v.objectives || "General understanding"),
      JSON.stringify(sample, null, 2),
    ].join("\n\n");
    promptState.output = out.value;
  }
  return div(
    "",
    heading(t("AI Prompt"), t("AI workflow")),
    div(
      "panel",
      field(t("Question source"), mode),
      grid(["class", "subject", "topic", "medium"].map(k => field(t(k), fields[k]))),
      bookBack && el("fieldset", {}, el("legend", {}, t("Exercise types")),
        choices.map(({ name, box }) => el("label", { class: "checkrow" }, box, t(name)))),
      bookBack && notice(t("Paste the exercise text below, or attach the exercise pages in ChatGPT or Gemini after copying the prompt. Keep the choices provided for each question.")),
      bookBack ? field(t("Book Back source text (optional)"), fields.source) :
        grid(["count", "difficulty", "type", "source", "objectives"].map(k => field(t(k), fields[k]))),
      button(t("Generate prompt"), generate, "primary", "spark"),
    ),
    div(
      "panel",
      field(t("Prompt"), out),
      row(
        button(t("Copy prompt"), async () => {
          if (!out.value) throw Error("Prompt");
          try {
            await navigator.clipboard.writeText(out.value);
            notify(t("Copied"));
          } catch {
            out.focus();
            out.select();
            notify(t("Copy manually"));
          }
        }),
        ...["ChatGPT", "Gemini"].map((s, i) =>
          el(
            "a",
            {
              class: "btn",
              href: i ? "https://gemini.google.com/" : "https://chatgpt.com/",
              target: "_blank",
              rel: "noopener noreferrer",
            },
            t("Open") + " " + s,
          ),
        ),
        button(t("Paste AI response"), () => go("Import Quiz")),
      ),
      notice(t("External note")),
    ),
  );
}
