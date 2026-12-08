"use strict";
const Store = (() => {
  const names = ["quizzes", "drafts", "sessions"];
  const memory = Object.fromEntries(names.map((k) => [k, new Map()]));
  let db = null;
  async function open() {
    try {
      db = await new Promise((resolve, reject) => {
        const req = indexedDB.open("ai-vagupparai-quiz-master", 1);
        req.onupgradeneeded = () =>
          names.forEach((k) => req.result.createObjectStore(k, { keyPath: "id" }));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error("storage"));
      });
      db.onversionchange = () => {
        db.close();
        location.reload();
      };
    } catch {
      db = null;
    }
  }
  function tx(keys, mode, work) {
    if (!db) return Promise.resolve().then(() => work(null));
    return new Promise((resolve, reject) => {
      const tr = db.transaction(keys, mode);
      let value, reason;
      const fail = (e) => {
        reason = e;
        tr.abort();
      };
      tr.oncomplete = () => resolve(value);
      tr.onabort = () => reject(reason || tr.error || new Error("storage"));
      try {
        work(
          tr,
          (v) => {
            value = v;
          },
          fail,
        );
      } catch (e) {
        fail(e);
      }
    });
  }
  function all(k) {
    return tx([k], "readonly", (tr, set) => {
      if (!tr) return Model.clone([...memory[k].values()]);
      const r = tr.objectStore(k).getAll();
      r.onsuccess = () => set(r.result);
    });
  }
  function put(k, row, expected = null) {
    const check = (old) => {
      if ((old?.updatedAt ?? (old ? "exists" : null)) !== expected) throw Error("conflict");
    };
    return tx([k], "readwrite", (tr, _, fail) => {
      if (!tr) {
        check(memory[k].get(row.id));
        memory[k].set(row.id, Model.clone(row));
        return;
      }
      const store = tr.objectStore(k),
        r = store.get(row.id);
      r.onsuccess = () => {
        try {
          check(r.result);
          store.put(row);
        } catch (e) {
          fail(e);
        }
      };
    });
  }
  function publishQuiz(q, previous, draftRevision) {
    const check = (saved, draft) => {
      if ((saved?.updatedAt ?? null) !== previous || (draft?.updatedAt ?? null) !== draftRevision)
        throw Error("conflict");
    };
    return tx(["quizzes", "drafts"], "readwrite", (tr, _, fail) => {
      if (!tr) {
        check(memory.quizzes.get(q.id), memory.drafts.get(q.id));
        memory.quizzes.set(q.id, Model.clone(q));
        memory.drafts.delete(q.id);
        return;
      }
      const quizzes = tr.objectStore("quizzes"),
        drafts = tr.objectStore("drafts");
      const saved = quizzes.get(q.id),
        draft = drafts.get(q.id);
      draft.onsuccess = () => {
        try {
          check(saved.result, draft.result);
          quizzes.put(q);
          drafts.delete(q.id);
        } catch (e) {
          fail(e);
        }
      };
    });
  }
  function remove(k, id) {
    return tx([k], "readwrite", (tr) => {
      if (tr) tr.objectStore(k).delete(id);
      else memory[k].delete(id);
    });
  }
  function restore(b, replace) {
    Model.backup(b);
    function merged(old, row) {
      if (!old || replace) return true;
      if (JSON.stringify(old) !== JSON.stringify(row)) throw Error("conflict");
      return false;
    }
    return tx(names, "readwrite", (tr, _, fail) => {
      if (!tr) {
        for (const k of names) for (const row of b[k]) merged(memory[k].get(row.id), row);
        for (const k of names) {
          if (replace) memory[k].clear();
          for (const row of b[k]) memory[k].set(row.id, Model.clone(row));
        }
        return;
      }
      for (const k of names) {
        const store = tr.objectStore(k);
        if (replace) store.clear();
        for (const row of b[k]) {
          if (replace) {
            store.put(row);
            continue;
          }
          const r = store.get(row.id);
          r.onsuccess = () => {
            try {
              if (merged(r.result, row)) store.add(row);
            } catch (e) {
              fail(e);
            }
          };
        }
      }
    });
  }
  function snapshot(preferences) {
    return tx(names, "readonly", (tr, set) => {
      const b = {
        schemaVersion: "1.0",
        kind: "backup",
        date: Model.date(),
        preferences: { ...preferences },
      };
      for (const k of names) {
        if (!tr) b[k] = Model.clone([...memory[k].values()]);
        else {
          const r = tr.objectStore(k).getAll();
          r.onsuccess = () => {
            b[k] = r.result;
          };
        }
      }
      if (!tr) return b;
      set(b);
    });
  }
  return {
    open,
    all,
    put,
    publishQuiz,
    remove,
    restore,
    snapshot,
    get persistent() {
      return !!db;
    },
  };
})();
