(function () {
  const STORAGE_KEY = "ib_exam_trainer_v1";
  const BLOCKS = window.IB_BLOCKS || [];
  const ALL_TOPICS = BLOCKS.flatMap((b) => b.topics.map((t) => ({ ...t, blockId: b.id, blockTitle: b.title })));
  const ALL_QUESTIONS = ALL_TOPICS.flatMap((t) =>
    t.questions.map((q) => ({ ...q, topicId: t.id, topicNum: t.num, topicTitle: t.title, blockId: t.blockId }))
  );

  const $app = document.getElementById("app");
  const $mistakesCount = document.getElementById("mistakesCount");

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      topicScores: {},   // topicId -> best percent (0..100)
      topicRead: {},     // topicId -> true
      blockScores: {},   // blockId -> { best: %, attempts: n }
      fullExamBest: null,
      mistakes: []       // array of question ids
    };
  }

  let state = loadState();
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
    updateTopbar();
  }

  function updateTopbar() {
    $mistakesCount.textContent = state.mistakes.length;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function prepareQuestions(questions) {
    return shuffle(questions).map((q) => {
      const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.answer }));
      const mixed = shuffle(indexed);
      return {
        ...q,
        mixedOptions: mixed.map((o) => o.text),
        correctIndex: mixed.findIndex((o) => o.isCorrect),
        userAnswer: null
      };
    });
  }

  function getBlock(blockId) {
    return BLOCKS.find((b) => b.id === blockId);
  }

  function getTopic(topicId) {
    return ALL_TOPICS.find((t) => t.id === topicId);
  }

  // ---- VIEWS ----
  let activeQuiz = null;

  function renderHome() {
    activeQuiz = null;
    const passedTopics = ALL_TOPICS.filter((t) => (state.topicScores[t.id] || 0) >= 75).length;
    const totalTopics = ALL_TOPICS.length;
    const overallPct = Math.round((passedTopics / totalTopics) * 100);

    $app.innerHTML = `
      <section class="hero">
        <div>
          <h1>Подготовка к комиссии за 4 дня</h1>
          <p>Выбирай блок → читай конспект → закрепляй тестом (как в Дром ПДД) → разбирай ошибки. Проходи тесты по блокам сколько угодно раз: вопросы и варианты каждый раз перемешиваются.</p>
        </div>
        <div class="hero-stats">
          <div class="stat-box">
            <div class="stat-val">${passedTopics}/${totalTopics}</div>
            <div class="stat-lbl">Тем сдано</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${overallPct}%</div>
            <div class="stat-lbl">Готовность</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${state.fullExamBest !== null ? state.fullExamBest + "%" : "—"}</div>
            <div class="stat-lbl">Общий тест</div>
          </div>
        </div>
      </section>

      <section class="blocks-grid">
        ${BLOCKS.map((b) => {
          const doneCount = b.topics.filter((t) => (state.topicScores[t.id] || 0) >= 75).length;
          const pct = Math.round((doneCount / b.topics.length) * 100);
          const blockBest = state.blockScores[b.id];
          return `
            <div class="card block-card">
              <div class="block-header">
                <div>
                  <div class="block-day">${b.day}</div>
                  <div class="block-title">${b.title}</div>
                </div>
                <span class="pill ${pct === 100 ? "pill-green" : "pill-blue"}">${b.topics.length} тем</span>
              </div>
              <p class="block-desc">${b.desc}</p>
              <div class="progress-wrap">
                <div class="progress-meta">
                  <span>Пройдено тем: <strong>${doneCount}/${b.topics.length}</strong></span>
                  <span>Тест блока: <strong>${blockBest ? blockBest.best + "% (" + blockBest.attempts + "x)" : "не сдан"}</strong></span>
                </div>
                <div class="progress-bar">
                  <div class="progress-fill" style="width:${pct}%"></div>
                </div>
              </div>
              <div class="block-actions">
                <button class="btn btn-ghost" data-open-block="${b.id}">Открыть темы</button>
                <button class="btn btn-primary" data-test-block="${b.id}">Тест по блоку</button>
              </div>
            </div>
          `;
        }).join("")}
      </section>

      <section class="quick-panel">
        <div class="card quick-card">
          <h3>🎯 Общий экзамен по всем 4 блокам</h3>
          <p>22 случайных вопроса (по одному из каждой темы) или полный марафон по всем ${ALL_QUESTIONS.length} вопросам. В конце — полный разбор ошибок.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
            <button class="btn btn-primary" id="startExam22">22 вопроса (как экзамен)</button>
            <button class="btn btn-ghost" id="startExamAll">Все ${ALL_QUESTIONS.length} вопросов</button>
          </div>
        </div>
        <div class="card quick-card">
          <h3>🎲 Симулятор комиссии (тянуть билет)</h3>
          <p>Вытягивает 2 случайных вопроса из 22 (как на реальной комиссии). Сначала пробуешь рассказать вслух, потом открываешь эталонный ответ и каверзный доп. вопрос.</p>
          <button class="btn btn-green" id="startTicketCard" style="margin-top:6px;">Вытянуть случайный билет</button>
        </div>
        <div class="card quick-card">
          <h3>🔁 Работа над ошибками</h3>
          <p>Все вопросы, на которых ты ошибался в любых тестах, попадают сюда. Как только ответишь правильно — вопрос исчезнет из списка ошибок.</p>
          <button class="btn ${state.mistakes.length ? "btn-danger-ghost" : "btn-ghost"}" id="startMistakesCard" ${state.mistakes.length ? "" : "disabled"} style="margin-top:6px;">
            ${state.mistakes.length ? `Разобрать ошибки (${state.mistakes.length})` : "Ошибок пока нет!"}
          </button>
        </div>
      </section>
    `;

    $app.querySelectorAll("[data-open-block]").forEach((btn) =>
      btn.addEventListener("click", () => renderBlock(btn.dataset.openBlock))
    );
    $app.querySelectorAll("[data-test-block]").forEach((btn) =>
      btn.addEventListener("click", () => startBlockQuiz(btn.dataset.testBlock))
    );
    document.getElementById("startExam22").addEventListener("click", () => startFullExam(false));
    document.getElementById("startExamAll").addEventListener("click", () => startFullExam(true));
    document.getElementById("startTicketCard").addEventListener("click", renderTicketSimulator);
    document.getElementById("startMistakesCard").addEventListener("click", startMistakesQuiz);
  }

  function renderBlock(blockId) {
    activeQuiz = null;
    const b = getBlock(blockId);
    if (!b) return renderHome();
    const blockBest = state.blockScores[b.id];

    $app.innerHTML = `
      <div class="nav-row">
        <button class="btn btn-ghost btn-sm" id="backHome">← Все блоки</button>
        <button class="btn btn-primary" id="runBlockTest">Пройти тест по всему блоку (${b.topics.reduce((s, t) => s + t.questions.length, 0)} вопросов)</button>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div class="block-day">${b.day}</div>
        <h1 style="margin:4px 0 6px;font-size:22px;">${b.title}</h1>
        <p style="margin:0;color:var(--muted);font-size:14.5px;">${b.desc}</p>
        ${
          blockBest
            ? `<div style="margin-top:10px;"><span class="pill pill-green">Лучший тест по блоку: ${blockBest.best}%</span> <span class="pill pill-gray">Попыток: ${blockBest.attempts}</span></div>`
            : ""
        }
      </div>

      <div class="topic-list">
        ${b.topics
          .map((t) => {
            const score = state.topicScores[t.id];
            const isDone = score !== undefined && score >= 75;
            const isRead = !!state.topicRead[t.id];
            return `
              <div class="topic-item" data-open-topic="${t.id}">
                <div class="topic-left">
                  <div class="topic-num ${isDone ? "done" : ""}">${isDone ? "✓" : t.num}</div>
                  <div>
                    <div class="topic-name">${t.title}</div>
                    <div class="topic-sub">${t.short}</div>
                  </div>
                </div>
                <div class="topic-right">
                  ${
                    score !== undefined
                      ? `<span class="pill ${score >= 75 ? "pill-green" : "pill-amber"}">Тест: ${score}%</span>`
                      : isRead
                      ? `<span class="pill pill-blue">Прочитано</span>`
                      : `<span class="pill pill-gray">${t.questions.length} вопр.</span>`
                  }
                  <button class="btn btn-ghost btn-sm" data-quick-test="${t.id}">Тест</button>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;

    document.getElementById("backHome").addEventListener("click", renderHome);
    document.getElementById("runBlockTest").addEventListener("click", () => startBlockQuiz(blockId));
    $app.querySelectorAll("[data-open-topic]").forEach((el) =>
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-quick-test]")) return;
        renderTopic(el.dataset.openTopic);
      })
    );
    $app.querySelectorAll("[data-quick-test]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        startTopicQuiz(btn.dataset.quickTest);
      })
    );
  }

  function renderTopic(topicId) {
    activeQuiz = null;
    const t = getTopic(topicId);
    if (!t) return renderHome();
    state.topicRead[t.id] = true;
    saveState();

    const block = getBlock(t.blockId);
    const idxInBlock = block.topics.findIndex((x) => x.id === t.id);
    const nextTopic = block.topics[idxInBlock + 1];
    const score = state.topicScores[t.id];

    $app.innerHTML = `
      <div class="nav-row">
        <button class="btn btn-ghost btn-sm" id="backBlock">← ${block.day}: ${block.title}</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${score !== undefined ? `<span class="pill ${score >= 75 ? "pill-green" : "pill-amber"}">Лучший тест: ${score}%</span>` : ""}
          <button class="btn btn-primary btn-sm" id="topTestBtn">Пройти тест по теме (${t.questions.length} вопр.)</button>
        </div>
      </div>

      <article class="card theory-card">
        <div class="block-day">Вопрос №${t.num} · ${block.day}</div>
        <h1>${t.title}</h1>

        ${t.sections
          .map(
            (s) => `
          <div class="theory-section">
            <h3>${s.heading}</h3>
            ${s.body ? `<p>${s.body}</p>` : ""}
            ${s.list ? `<ul>${s.list.map((li) => `<li>${li}</li>`).join("")}</ul>` : ""}
          </div>
        `
          )
          .join("")}

        <div class="callout callout-green">
          <div class="callout-title">🎤 Что сказать на комиссии за 30 секунд (готовый ответ)</div>
          <div>${t.pitch}</div>
        </div>

        <div class="callout callout-amber">
          <div class="callout-title">⚡ Каверзный доп. вопрос от препода</div>
          <div style="margin-bottom:6px;"><strong>Вопрос:</strong> ${t.trickQ}</div>
          <div><strong>Ответ:</strong> ${t.trickA}</div>
        </div>

        <div class="quiz-footer" style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border);">
          <button class="btn btn-primary btn-lg" id="bottomTestBtn">Пройти тест по этой теме →</button>
          ${
            nextTopic
              ? `<button class="btn btn-ghost" id="nextTopicBtn">Следующая тема: №${nextTopic.num} →</button>`
              : `<button class="btn btn-green" id="finishBlockBtn">Тест по всему блоку →</button>`
          }
        </div>
      </article>
    `;

    document.getElementById("backBlock").addEventListener("click", () => renderBlock(block.id));
    document.getElementById("topTestBtn").addEventListener("click", () => startTopicQuiz(t.id));
    document.getElementById("bottomTestBtn").addEventListener("click", () => startTopicQuiz(t.id));
    if (nextTopic) {
      document.getElementById("nextTopicBtn").addEventListener("click", () => renderTopic(nextTopic.id));
    } else {
      document.getElementById("finishBlockBtn").addEventListener("click", () => startBlockQuiz(block.id));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---- QUIZ ENGINE (Drom PDD style) ----
  function startTopicQuiz(topicId) {
    const t = getTopic(topicId);
    if (!t) return;
    const qs = ALL_QUESTIONS.filter((q) => q.topicId === topicId);
    launchQuiz({
      mode: "topic",
      refId: topicId,
      blockId: t.blockId,
      title: `Тест по теме №${t.num}: ${t.title}`,
      questions: prepareQuestions(qs)
    });
  }

  function startBlockQuiz(blockId) {
    const b = getBlock(blockId);
    if (!b) return;
    const qs = ALL_QUESTIONS.filter((q) => q.blockId === blockId);
    launchQuiz({
      mode: "block",
      refId: blockId,
      blockId: blockId,
      title: `Тест по блоку: ${b.title}`,
      questions: prepareQuestions(qs)
    });
  }

  function startFullExam(allQuestions) {
    let qs;
    if (allQuestions) {
      qs = ALL_QUESTIONS;
    } else {
      // 1 random question from each of the 22 topics
      qs = ALL_TOPICS.map((t) => {
        const tqs = ALL_QUESTIONS.filter((q) => q.topicId === t.id);
        return tqs[Math.floor(Math.random() * tqs.length)];
      });
    }
    launchQuiz({
      mode: "exam",
      refId: allQuestions ? "all" : "22",
      blockId: null,
      title: allQuestions ? `Полный марафон (${qs.length} вопросов)` : "Общий экзамен по всем 4 блокам (22 вопроса)",
      questions: prepareQuestions(qs)
    });
  }

  function startMistakesQuiz() {
    if (!state.mistakes.length) return;
    const qs = ALL_QUESTIONS.filter((q) => state.mistakes.includes(q.id));
    if (!qs.length) {
      state.mistakes = [];
      saveState();
      return renderHome();
    }
    launchQuiz({
      mode: "mistakes",
      refId: "mistakes",
      blockId: null,
      title: `Работа над ошибками (${qs.length} вопр.)`,
      questions: prepareQuestions(qs)
    });
  }

  function launchQuiz(config) {
    activeQuiz = {
      ...config,
      index: 0,
      finished: false
    };
    renderQuiz();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderQuiz() {
    if (!activeQuiz) return;
    if (activeQuiz.finished) return renderQuizResults();

    const qs = activeQuiz.questions;
    const cur = qs[activeQuiz.index];
    const answeredCount = qs.filter((q) => q.userAnswer !== null).length;
    const letters = ["А", "Б", "В", "Г", "Д"];
    const isAnswered = cur.userAnswer !== null;
    const isCorrect = cur.userAnswer === cur.correctIndex;

    $app.innerHTML = `
      <div class="nav-row">
        <button class="btn btn-ghost btn-sm" id="exitQuiz">← Выйти</button>
        <span class="pill pill-blue">${activeQuiz.title}</span>
      </div>

      <div class="card">
        <div class="quiz-header">
          <strong>Вопрос ${activeQuiz.index + 1} из ${qs.length}</strong>
          <span style="font-size:13px;color:var(--muted);">Отвечено: ${answeredCount}/${qs.length}</span>
        </div>

        <div class="quiz-grid">
          ${qs
            .map((q, i) => {
              let cls = "q-cell";
              if (i === activeQuiz.index) cls += " active";
              if (q.userAnswer !== null) {
                cls += q.userAnswer === q.correctIndex ? " correct" : " wrong";
              }
              return `<button class="${cls}" data-jump="${i}">${i + 1}</button>`;
            })
            .join("")}
        </div>

        <div class="question-topic-tag">Тема №${cur.topicNum}: ${cur.topicTitle}</div>
        <h2 class="question-text">${cur.q}</h2>

        <div class="options-list">
          ${cur.mixedOptions
            .map((opt, idx) => {
              let cls = "option-btn";
              if (isAnswered) {
                if (idx === cur.correctIndex) cls += " opt-correct";
                else if (idx === cur.userAnswer) cls += " opt-wrong";
              }
              return `
                <button class="${cls}" data-opt="${idx}" ${isAnswered ? "disabled" : ""}>
                  <span class="option-letter">${letters[idx]}</span>
                  <span>${opt}</span>
                </button>
              `;
            })
            .join("")}
        </div>

        ${
          isAnswered
            ? `
          <div class="explain-box ${isCorrect ? "ok" : "bad"}">
            <div style="font-weight:700;margin-bottom:4px;">${isCorrect ? "✅ Верно!" : "❌ Ошибка"}</div>
            <div>${cur.explain}</div>
          </div>
        `
            : ""
        }

        <div class="quiz-footer">
          <button class="btn btn-ghost" id="prevQ" ${activeQuiz.index === 0 ? "disabled" : ""}>← Назад</button>
          <div style="display:flex;gap:8px;">
            ${
              answeredCount === qs.length
                ? `<button class="btn btn-green" id="finishQuizBtn">Показать результаты и разбор ошибок</button>`
                : activeQuiz.index < qs.length - 1
                ? `<button class="btn btn-primary" id="nextQ">${isAnswered ? "Следующий вопрос →" : "Пропустить →"}</button>`
                : `<button class="btn btn-primary" id="jumpUnanswered">К неотвеченному →</button>`
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById("exitQuiz").addEventListener("click", () => {
      if (activeQuiz.mode === "topic") renderTopic(activeQuiz.refId);
      else if (activeQuiz.mode === "block") renderBlock(activeQuiz.blockId);
      else renderHome();
    });

    $app.querySelectorAll("[data-jump]").forEach((btn) =>
      btn.addEventListener("click", () => {
        activeQuiz.index = Number(btn.dataset.jump);
        renderQuiz();
      })
    );

    $app.querySelectorAll("[data-opt]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const chosen = Number(btn.dataset.opt);
        cur.userAnswer = chosen;
        if (chosen === cur.correctIndex) {
          state.mistakes = state.mistakes.filter((id) => id !== cur.id);
        } else if (!state.mistakes.includes(cur.id)) {
          state.mistakes.push(cur.id);
        }
        saveState();
        renderQuiz();
      })
    );

    const prevBtn = document.getElementById("prevQ");
    if (prevBtn) prevBtn.addEventListener("click", () => { activeQuiz.index--; renderQuiz(); });

    const nextBtn = document.getElementById("nextQ");
    if (nextBtn) nextBtn.addEventListener("click", () => { activeQuiz.index++; renderQuiz(); });

    const jumpUn = document.getElementById("jumpUnanswered");
    if (jumpUn) {
      jumpUn.addEventListener("click", () => {
        const u = qs.findIndex((q) => q.userAnswer === null);
        if (u !== -1) {
          activeQuiz.index = u;
          renderQuiz();
        }
      });
    }

    const finBtn = document.getElementById("finishQuizBtn");
    if (finBtn) {
      finBtn.addEventListener("click", () => {
        activeQuiz.finished = true;
        saveQuizStats();
        renderQuizResults();
      });
    }
  }

  function saveQuizStats() {
    const qs = activeQuiz.questions;
    const correct = qs.filter((q) => q.userAnswer === q.correctIndex).length;
    const pct = Math.round((correct / qs.length) * 100);

    if (activeQuiz.mode === "topic") {
      state.topicScores[activeQuiz.refId] = Math.max(state.topicScores[activeQuiz.refId] || 0, pct);
    } else if (activeQuiz.mode === "block") {
      const prev = state.blockScores[activeQuiz.refId] || { best: 0, attempts: 0 };
      state.blockScores[activeQuiz.refId] = {
        best: Math.max(prev.best, pct),
        attempts: prev.attempts + 1
      };
    } else if (activeQuiz.mode === "exam") {
      state.fullExamBest = state.fullExamBest === null ? pct : Math.max(state.fullExamBest, pct);
    }
    saveState();
  }

  function renderQuizResults() {
    const qs = activeQuiz.questions;
    const correct = qs.filter((q) => q.userAnswer === q.correctIndex).length;
    const pct = Math.round((correct / qs.length) * 100);
    const passed = pct >= 80;
    const wrongList = qs.filter((q) => q.userAnswer !== q.correctIndex);

    $app.innerHTML = `
      <div class="result-banner ${passed ? "pass" : "fail"}">
        <div class="result-score">${correct} / ${qs.length} (${pct}%)</div>
        <h2 style="margin:8px 0 6px;">${passed ? "🎉 Зачёт! Отличный результат" : "📚 Пока не зачёт — давай разберём ошибки"}</h2>
        <p style="margin:0;color:var(--muted);font-size:14.5px;">
          ${activeQuiz.title} · Порог уверенного зачёта: 80%
        </p>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:16px;">
          <button class="btn btn-primary" id="retrySame">Пройти ещё раз (новый порядок)</button>
          ${wrongList.length ? `<button class="btn btn-danger-ghost" id="retryWrong">Перепройти только ошибки (${wrongList.length})</button>` : ""}
          ${
            activeQuiz.blockId
              ? `<button class="btn btn-ghost" id="backToBlockRes">К темам блока</button>`
              : `<button class="btn btn-ghost" id="backHomeRes">На главную</button>`
          }
        </div>
      </div>

      ${
        wrongList.length
          ? `
        <h3 style="margin:0 0 12px;">Разбор ошибок (${wrongList.length})</h3>
        ${wrongList
          .map(
            (q) => `
          <div class="card mistake-card">
            <div class="question-topic-tag">Тема №${q.topicNum}: ${q.topicTitle}</div>
            <div class="mistake-q">${q.q}</div>
            <div class="mistake-row mistake-your">✖ Твой ответ: ${q.mixedOptions[q.userAnswer]}</div>
            <div class="mistake-row mistake-right">✔ Правильный ответ: ${q.mixedOptions[q.correctIndex]}</div>
            <div class="mistake-exp"><strong>Пояснение:</strong> ${q.explain}</div>
            <div style="margin-top:10px;">
              <button class="btn btn-ghost btn-sm" data-goto-topic="${q.topicId}">Открыть конспект темы №${q.topicNum}</button>
            </div>
          </div>
        `
          )
          .join("")}
      `
          : `
        <div class="card" style="text-align:center;">
          <h3 style="margin:0 0 6px;">Ни одной ошибки! 🔥</h3>
          <p style="margin:0;color:var(--muted);">Эта часть материала закреплена на 100%. Можешь переходить к следующему блоку или вытянуть случайный билет.</p>
        </div>
      `
      }
    `;

    document.getElementById("retrySame").addEventListener("click", () => {
      if (activeQuiz.mode === "topic") startTopicQuiz(activeQuiz.refId);
      else if (activeQuiz.mode === "block") startBlockQuiz(activeQuiz.refId);
      else if (activeQuiz.mode === "exam") startFullExam(activeQuiz.refId === "all");
      else startMistakesQuiz();
    });

    const rw = document.getElementById("retryWrong");
    if (rw) {
      rw.addEventListener("click", () => {
        const wrongIds = wrongList.map((w) => w.id);
        const orig = ALL_QUESTIONS.filter((q) => wrongIds.includes(q.id));
        launchQuiz({
          mode: "mistakes",
          refId: "retry-wrong",
          blockId: activeQuiz.blockId,
          title: `Повтор ошибок (${orig.length} вопр.)`,
          questions: prepareQuestions(orig)
        });
      });
    }

    const btb = document.getElementById("backToBlockRes");
    if (btb) btb.addEventListener("click", () => renderBlock(activeQuiz.blockId));

    const bhr = document.getElementById("backHomeRes");
    if (bhr) bhr.addEventListener("click", renderHome);

    $app.querySelectorAll("[data-goto-topic]").forEach((btn) =>
      btn.addEventListener("click", () => renderTopic(btn.dataset.gotoTopic))
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---- COMMISSION TICKET SIMULATOR ----
  function renderTicketSimulator() {
    activeQuiz = null;
    const pair = shuffle(ALL_TOPICS).slice(0, 2);
    const ticketNum = Math.floor(Math.random() * 25) + 1;

    $app.innerHTML = `
      <div class="nav-row">
        <button class="btn btn-ghost btn-sm" id="backHomeTicket">← На главную</button>
        <button class="btn btn-primary btn-sm" id="redrawTicket">🎲 Вытянуть другой билет</button>
      </div>

      <div class="ticket-box">
        <div class="block-day">Симулятор комиссии · Билет №${ticketNum}</div>
        <h1 style="margin:4px 0 8px;font-size:22px;">Пробуй ответить вслух, потом сверься!</h1>
        <p style="margin:0 0 16px;color:var(--muted);font-size:14px;">
          На комиссии обычно тянут 1–2 вопроса и задают 1 каверзный доп. вопрос. Расскажи каждый пункт своими словами за 30–60 секунд, затем раскрой эталонный ответ.
        </p>

        ${pair
          .map(
            (t, i) => `
          <div class="ticket-q-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <div class="block-day">Вопрос ${i + 1} (Тема №${t.num})</div>
                <div style="font-size:17px;font-weight:700;margin-top:2px;">${t.title}</div>
              </div>
              <button class="btn btn-ghost btn-sm" data-toggle-ans="ans_${i}">Показать ответ</button>
            </div>
            <div id="ans_${i}" class="hidden" style="margin-top:14px;">
              <div class="callout callout-green" style="margin-top:0;">
                <div class="callout-title">🎤 Эталонный ответ за 30 секунд</div>
                <div>${t.pitch}</div>
              </div>
              <div class="callout callout-amber">
                <div class="callout-title">⚡ Доп. вопрос комиссии</div>
                <div style="margin-bottom:4px;"><strong>В:</strong> ${t.trickQ}</div>
                <div><strong>О:</strong> ${t.trickA}</div>
              </div>
              <div style="margin-top:10px;">
                <button class="btn btn-ghost btn-sm" data-open-full="${t.id}">Открыть полный конспект темы</button>
              </div>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;

    document.getElementById("backHomeTicket").addEventListener("click", renderHome);
    document.getElementById("redrawTicket").addEventListener("click", renderTicketSimulator);
    $app.querySelectorAll("[data-toggle-ans]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const el = document.getElementById(btn.dataset.toggleAns);
        const hidden = el.classList.toggle("hidden");
        btn.textContent = hidden ? "Показать ответ" : "Скрыть ответ";
      })
    );
    $app.querySelectorAll("[data-open-full]").forEach((btn) =>
      btn.addEventListener("click", () => renderTopic(btn.dataset.openFull))
    );
  }

  // ---- KEYBOARD SHORTCUTS IN QUIZ ----
  document.addEventListener("keydown", (e) => {
    if (!activeQuiz || activeQuiz.finished) return;
    const cur = activeQuiz.questions[activeQuiz.index];
    if (cur.userAnswer === null && ["1", "2", "3", "4"].includes(e.key)) {
      const idx = Number(e.key) - 1;
      const btn = $app.querySelector(`[data-opt="${idx}"]`);
      if (btn) btn.click();
    } else if (e.key === "Enter" && cur.userAnswer !== null) {
      const next = document.getElementById("nextQ") || document.getElementById("finishQuizBtn") || document.getElementById("jumpUnanswered");
      if (next) next.click();
    }
  });

  // ---- TOPBAR EVENTS ----
  document.getElementById("homeBtn").addEventListener("click", renderHome);
  document.getElementById("mistakesBtn").addEventListener("click", () => {
    if (state.mistakes.length) startMistakesQuiz();
    else alert("Ошибок пока нет — молодец! Пройди любой тест, и если будут ошибки, они появятся здесь.");
  });
  document.getElementById("ticketSimBtn").addEventListener("click", renderTicketSimulator);
  document.getElementById("fullExamBtn").addEventListener("click", () => startFullExam(false));
  document.getElementById("exportProgressBtn").addEventListener("click", () => {
    const code = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(
        () => alert("Код прогресса скопирован! Отправь его себе (например, в Избранное Telegram) и вставь на другом устройстве через «Загрузить код»."),
        () => prompt("Скопируй этот код прогресса:", code)
      );
    } else {
      prompt("Скопируй этот код прогресса:", code);
    }
  });
  document.getElementById("importProgressBtn").addEventListener("click", () => {
    const code = prompt("Вставь код прогресса с другого устройства:");
    if (!code) return;
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
      if (parsed && typeof parsed === "object" && parsed.topicScores) {
        state = {
          topicScores: parsed.topicScores || {},
          topicRead: parsed.topicRead || {},
          blockScores: parsed.blockScores || {},
          fullExamBest: parsed.fullExamBest ?? null,
          mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : []
        };
        saveState();
        renderHome();
        alert("Прогресс успешно загружен!");
      } else {
        alert("Неверный формат кода.");
      }
    } catch (_) {
      alert("Не удалось прочитать код — проверь, что скопировал его целиком.");
    }
  });
  document.getElementById("resetProgressBtn").addEventListener("click", () => {
    if (confirm("Сбросить весь сохранённый прогресс и список ошибок?")) {
      state = { topicScores: {}, topicRead: {}, blockScores: {}, fullExamBest: null, mistakes: [] };
      saveState();
      renderHome();
    }
  });

  updateTopbar();
  renderHome();
})();
