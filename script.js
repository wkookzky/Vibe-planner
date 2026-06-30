const STORAGE_KEY = "summerStudyPlanner:v1";
const TIMER_SETTING_KEY = "summerStudyPlanner:timerSettings";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const defaultState = {
  goals: [],
  notes: [],
  snippets: [],
  images: [],
  stats: {
    focusSecondsTotal: 0,
    completedPomodoros: 0,
    daily: {}
  }
};

let state = loadState();
let selectedNoteId = null;
let selectedSnippetId = null;
let toastTimer = null;

const timer = {
  mode: "focus",
  isRunning: false,
  remainingSeconds: 25 * 60,
  totalSeconds: 25 * 60,
  endAt: null,
  intervalId: null,
  completedFocusInCycle: 0
};

const modeLabels = {
  focus: "집중",
  short: "짧은 휴식",
  long: "긴 휴식"
};

const modeStatus = {
  focus: "집중 시간",
  short: "짧은 휴식",
  long: "긴 휴식"
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return deepMerge(structuredClone(defaultState), saved || {});
  } catch (error) {
    console.warn("저장 데이터를 불러오지 못했습니다.", error);
    return structuredClone(defaultState);
  }
}

function deepMerge(target, source) {
  if (!source || typeof source !== "object") return target;
  Object.keys(source).forEach((key) => {
    if (source[key] && typeof source[key] === "object" && !Array.isArray(source[key])) {
      target[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      target[key] = source[key];
    }
  });
  return target;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error(error);
    showToast("저장공간이 부족합니다. 이미지 일부를 삭제한 뒤 다시 시도하세요.");
  }
}

function loadTimerSettings() {
  const fallback = {
    focusMinutes: 25,
    shortMinutes: 5,
    longMinutes: 15,
    longBreakInterval: 4,
    autoNext: true
  };

  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(TIMER_SETTING_KEY)) || {}) };
  } catch {
    return fallback;
  }
}

function saveTimerSettings() {
  const settings = getTimerSettings();
  localStorage.setItem(TIMER_SETTING_KEY, JSON.stringify(settings));
}

function getTimerSettings() {
  return {
    focusMinutes: clampNumber(Number($("#focusMinutes").value), 1, 120, 25),
    shortMinutes: clampNumber(Number($("#shortMinutes").value), 1, 60, 5),
    longMinutes: clampNumber(Number($("#longMinutes").value), 1, 90, 15),
    longBreakInterval: clampNumber(Number($("#longBreakInterval").value), 1, 12, 4),
    autoNext: $("#autoNextToggle").checked
  };
}

function applyTimerSettingsToInputs() {
  const settings = loadTimerSettings();
  $("#focusMinutes").value = settings.focusMinutes;
  $("#shortMinutes").value = settings.shortMinutes;
  $("#longMinutes").value = settings.longMinutes;
  $("#longBreakInterval").value = settings.longBreakInterval;
  $("#autoNextToggle").checked = settings.autoNext;
}

function clampNumber(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateTime(timestamp) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
}

function formatMinutes(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours <= 0) return `${minutes}분`;
  return `${hours}시간 ${rest}분`;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2500);
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderDashboard() {
  const todaySeconds = state.stats.daily[todayKey()] || 0;
  $("#todayFocusText").textContent = formatMinutes(todaySeconds);
  $("#totalFocusText").textContent = formatMinutes(state.stats.focusSecondsTotal);
  $("#pomodoroCountText").textContent = `${state.stats.completedPomodoros}회`;
  $("#assetCountText").textContent = `${state.notes.length + state.snippets.length + state.images.length}개`;

  const doneCount = state.goals.filter((goal) => goal.done).length;
  $("#goalSummary").textContent = `${doneCount} / ${state.goals.length} 완료`;
  renderGoals();
}

function renderGoals() {
  const list = $("#goalList");
  list.innerHTML = "";

  if (state.goals.length === 0) {
    list.innerHTML = `<li class="empty-state">오늘의 학습 목표를 추가해 보세요.</li>`;
    return;
  }

  state.goals.forEach((goal) => {
    const li = document.createElement("li");
    li.className = `goal-item ${goal.done ? "done" : ""}`;
    li.innerHTML = `
      <input type="checkbox" ${goal.done ? "checked" : ""} aria-label="목표 완료 처리" />
      <span class="goal-text">${escapeHtml(goal.text)}</span>
      <button class="icon-button danger-button" type="button" aria-label="목표 삭제">×</button>
    `;

    li.querySelector("input").addEventListener("change", (event) => {
      goal.done = event.target.checked;
      saveState();
      renderDashboard();
    });

    li.querySelector("button").addEventListener("click", () => {
      state.goals = state.goals.filter((item) => item.id !== goal.id);
      saveState();
      renderDashboard();
      showToast("목표를 삭제했습니다.");
    });

    list.appendChild(li);
  });
}

function addGoal(text) {
  state.goals.unshift({
    id: uid("goal"),
    text,
    done: false,
    createdAt: Date.now()
  });
  saveState();
  renderDashboard();
}

function setTimerMode(mode, shouldReset = true) {
  if (!modeLabels[mode]) return;
  pauseTimer(false);
  timer.mode = mode;
  if (shouldReset) {
    timer.totalSeconds = getModeSeconds(mode);
    timer.remainingSeconds = timer.totalSeconds;
  }

  $$(".mode-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });
  renderTimer();
}

function getModeSeconds(mode) {
  const settings = getTimerSettings();
  const minutesMap = {
    focus: settings.focusMinutes,
    short: settings.shortMinutes,
    long: settings.longMinutes
  };
  return minutesMap[mode] * 60;
}

function startTimer() {
  if (timer.isRunning) {
    pauseTimer();
    return;
  }

  timer.isRunning = true;
  timer.endAt = Date.now() + timer.remainingSeconds * 1000;
  timer.intervalId = setInterval(tickTimer, 250);
  $("#startPauseButton").textContent = "일시정지";
  $("#timerStatusBadge").textContent = modeStatus[timer.mode];
  tickTimer();
}

function pauseTimer(showMessage = true) {
  if (!timer.isRunning) return;
  timer.isRunning = false;
  clearInterval(timer.intervalId);
  timer.intervalId = null;
  timer.endAt = null;
  $("#startPauseButton").textContent = "시작";
  $("#timerStatusBadge").textContent = "일시정지";
  if (showMessage) showToast("타이머를 일시정지했습니다.");
}

function resetTimer() {
  pauseTimer(false);
  timer.totalSeconds = getModeSeconds(timer.mode);
  timer.remainingSeconds = timer.totalSeconds;
  $("#timerStatusBadge").textContent = "대기 중";
  renderTimer();
}

function tickTimer() {
  if (!timer.isRunning || !timer.endAt) return;
  timer.remainingSeconds = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
  renderTimer();

  if (timer.remainingSeconds <= 0) {
    completeTimerMode();
  }
}

function completeTimerMode() {
  clearInterval(timer.intervalId);
  timer.intervalId = null;
  timer.isRunning = false;
  timer.endAt = null;

  if (timer.mode === "focus") {
    addFocusSeconds(timer.totalSeconds);
    timer.completedFocusInCycle += 1;
    state.stats.completedPomodoros += 1;
    saveState();
    renderDashboard();
  }

  notify(`${modeLabels[timer.mode]} 타이머 완료`, timer.mode === "focus" ? "수고했어요. 이제 잠깐 쉬어가세요!" : "휴식이 끝났습니다. 다시 집중해 볼까요?");

  const nextMode = getNextMode();
  timer.mode = nextMode;
  timer.totalSeconds = getModeSeconds(nextMode);
  timer.remainingSeconds = timer.totalSeconds;
  $("#startPauseButton").textContent = "시작";
  $("#timerStatusBadge").textContent = "완료";
  setTimerMode(nextMode, false);
  showToast(`${modeLabels[nextMode]} 모드로 전환했습니다.`);

  if ($("#autoNextToggle").checked) {
    startTimer();
  }
}

function addFocusSeconds(seconds) {
  const key = todayKey();
  state.stats.focusSecondsTotal += seconds;
  state.stats.daily[key] = (state.stats.daily[key] || 0) + seconds;
}

function getNextMode() {
  if (timer.mode !== "focus") return "focus";
  const interval = getTimerSettings().longBreakInterval;
  return timer.completedFocusInCycle % interval === 0 ? "long" : "short";
}

function skipTimer() {
  pauseTimer(false);
  const nextMode = getNextMode();
  setTimerMode(nextMode, true);
  $("#timerStatusBadge").textContent = "다음 모드";
  showToast(`${modeLabels[nextMode]} 모드로 이동했습니다.`);
}

function renderTimer() {
  const minutes = String(Math.floor(timer.remainingSeconds / 60)).padStart(2, "0");
  const seconds = String(timer.remainingSeconds % 60).padStart(2, "0");
  $("#timerDisplay").textContent = `${minutes}:${seconds}`;
  $("#timerModeLabel").textContent = modeLabels[timer.mode];

  const doneRatio = timer.totalSeconds === 0 ? 0 : 1 - timer.remainingSeconds / timer.totalSeconds;
  const degree = Math.round(doneRatio * 360);
  $("#timerRing").style.setProperty("--progress", `${degree}deg`);
}

function notify(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  new Notification(title, { body });
}

function requestNotificationPermission() {
  if (!("Notification" in window)) {
    showToast("이 브라우저는 알림을 지원하지 않습니다.");
    return;
  }

  Notification.requestPermission().then((permission) => {
    showToast(permission === "granted" ? "알림 권한을 허용했습니다." : "알림 권한이 허용되지 않았습니다.");
  });
}

function renderNotes() {
  const list = $("#noteList");
  list.innerHTML = "";

  if (state.notes.length === 0) {
    list.innerHTML = `<div class="empty-state">저장된 노트가 없습니다.</div>`;
  } else {
    state.notes.forEach((note) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `saved-item ${note.id === selectedNoteId ? "active" : ""}`;
      button.innerHTML = `
        <strong>${escapeHtml(note.title || "제목 없는 노트")}</strong>
        <span>${formatDateTime(note.updatedAt)}</span>
      `;
      button.addEventListener("click", () => selectNote(note.id));
      list.appendChild(button);
    });
  }

  renderDashboard();
}

function selectNote(id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note) return;

  selectedNoteId = note.id;
  $("#noteTitle").value = note.title;
  $("#markdownInput").value = note.content;
  renderMarkdownPreview();
  renderNotes();
}

function newNote() {
  selectedNoteId = null;
  $("#noteTitle").value = "";
  $("#markdownInput").value = "";
  renderMarkdownPreview();
  renderNotes();
  $("#noteTitle").focus();
}

function saveNote() {
  const title = $("#noteTitle").value.trim() || "제목 없는 노트";
  const content = $("#markdownInput").value;
  const now = Date.now();

  if (selectedNoteId) {
    const note = state.notes.find((item) => item.id === selectedNoteId);
    if (note) {
      note.title = title;
      note.content = content;
      note.updatedAt = now;
    }
  } else {
    const note = { id: uid("note"), title, content, createdAt: now, updatedAt: now };
    state.notes.unshift(note);
    selectedNoteId = note.id;
  }

  saveState();
  renderNotes();
  renderMarkdownPreview();
  showToast("노트를 저장했습니다.");
}

function deleteNote() {
  if (!selectedNoteId) {
    showToast("삭제할 노트를 선택하세요.");
    return;
  }

  state.notes = state.notes.filter((item) => item.id !== selectedNoteId);
  saveState();
  newNote();
  showToast("노트를 삭제했습니다.");
}

function renderMarkdownPreview() {
  const value = $("#markdownInput").value.trim();
  $("#markdownPreview").innerHTML = value ? markdownToHtml(value) : `<p class="empty-state">왼쪽에 마크다운을 작성하면 미리보기가 표시됩니다.</p>`;
}

function markdownToHtml(markdown) {
  const codeBlocks = [];
  const textWithTokens = markdown.replace(/```([\w-]+)?\n?([\s\S]*?)```/g, (_, language = "text", code = "") => {
    const index = codeBlocks.length;
    codeBlocks.push(`<pre><code class="language-${escapeHtml(language)}">${escapeHtml(code)}</code></pre>`);
    return `\n@@CODEBLOCK_${index}@@\n`;
  });

  const lines = escapeHtml(textWithTokens).split(/\r?\n/);
  let html = "";
  let inList = false;

  const closeList = () => {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  };

  lines.forEach((line) => {
    const trimmed = line.trim();

    if (/^@@CODEBLOCK_\d+@@$/.test(trimmed)) {
      closeList();
      const index = Number(trimmed.match(/\d+/)[0]);
      html += codeBlocks[index] || "";
      return;
    }

    if (!trimmed) {
      closeList();
      return;
    }

    if (/^###\s+/.test(trimmed)) {
      closeList();
      html += `<h3>${inlineMarkdown(trimmed.replace(/^###\s+/, ""))}</h3>`;
      return;
    }

    if (/^##\s+/.test(trimmed)) {
      closeList();
      html += `<h2>${inlineMarkdown(trimmed.replace(/^##\s+/, ""))}</h2>`;
      return;
    }

    if (/^#\s+/.test(trimmed)) {
      closeList();
      html += `<h1>${inlineMarkdown(trimmed.replace(/^#\s+/, ""))}</h1>`;
      return;
    }

    if (/^&gt;\s+/.test(trimmed)) {
      closeList();
      html += `<blockquote>${inlineMarkdown(trimmed.replace(/^&gt;\s+/, ""))}</blockquote>`;
      return;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${inlineMarkdown(trimmed.replace(/^[-*]\s+/, ""))}</li>`;
      return;
    }

    closeList();
    html += `<p>${inlineMarkdown(trimmed)}</p>`;
  });

  closeList();
  return html;
}

function inlineMarkdown(text) {
  const inlineCode = [];
  let result = text.replace(/`([^`]+)`/g, (_, code) => {
    const index = inlineCode.length;
    inlineCode.push(`<code>${code}</code>`);
    return `@@INLINE_CODE_${index}@@`;
  });

  result = result
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  inlineCode.forEach((code, index) => {
    result = result.replace(`@@INLINE_CODE_${index}@@`, code);
  });
  return result;
}

function renderSnippets() {
  const list = $("#snippetList");
  list.innerHTML = "";

  if (state.snippets.length === 0) {
    list.innerHTML = `<div class="empty-state">저장된 코드가 없습니다.</div>`;
  } else {
    state.snippets.forEach((snippet) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `saved-item ${snippet.id === selectedSnippetId ? "active" : ""}`;
      button.innerHTML = `
        <strong>${escapeHtml(snippet.title || "제목 없는 코드")}</strong>
        <span>${escapeHtml(snippet.language)} · ${formatDateTime(snippet.updatedAt)}</span>
      `;
      button.addEventListener("click", () => selectSnippet(snippet.id));
      list.appendChild(button);
    });
  }

  renderDashboard();
}

function selectSnippet(id) {
  const snippet = state.snippets.find((item) => item.id === id);
  if (!snippet) return;

  selectedSnippetId = snippet.id;
  $("#snippetTitle").value = snippet.title;
  $("#snippetLanguage").value = snippet.language;
  $("#codeInput").value = snippet.code;
  renderCodePreview();
  renderSnippets();
}

function newSnippet() {
  selectedSnippetId = null;
  $("#snippetTitle").value = "";
  $("#snippetLanguage").value = "javascript";
  $("#codeInput").value = "";
  renderCodePreview();
  renderSnippets();
  $("#snippetTitle").focus();
}

function saveSnippet() {
  const title = $("#snippetTitle").value.trim() || "제목 없는 코드";
  const language = $("#snippetLanguage").value;
  const code = $("#codeInput").value;
  const now = Date.now();

  if (selectedSnippetId) {
    const snippet = state.snippets.find((item) => item.id === selectedSnippetId);
    if (snippet) {
      snippet.title = title;
      snippet.language = language;
      snippet.code = code;
      snippet.updatedAt = now;
    }
  } else {
    const snippet = { id: uid("snippet"), title, language, code, createdAt: now, updatedAt: now };
    state.snippets.unshift(snippet);
    selectedSnippetId = snippet.id;
  }

  saveState();
  renderSnippets();
  renderCodePreview();
  showToast("코드를 저장했습니다.");
}

function deleteSnippet() {
  if (!selectedSnippetId) {
    showToast("삭제할 코드를 선택하세요.");
    return;
  }

  state.snippets = state.snippets.filter((item) => item.id !== selectedSnippetId);
  saveState();
  newSnippet();
  showToast("코드를 삭제했습니다.");
}

function renderCodePreview() {
  const language = $("#snippetLanguage").value;
  $("#codeLanguageBadge").textContent = language;
  $("#codePreview").textContent = $("#codeInput").value || "// 코드 미리보기가 여기에 표시됩니다.";
}

async function copySnippet() {
  const code = $("#codeInput").value;
  if (!code.trim()) {
    showToast("복사할 코드가 없습니다.");
    return;
  }

  try {
    await navigator.clipboard.writeText(code);
    showToast("코드를 클립보드에 복사했습니다.");
  } catch {
    showToast("브라우저 보안 정책으로 복사하지 못했습니다.");
  }
}

function renderGallery() {
  const grid = $("#galleryGrid");
  grid.innerHTML = "";

  if (state.images.length === 0) {
    grid.innerHTML = `<div class="empty-state">이미지를 추가하면 갤러리에 표시됩니다.</div>`;
    renderDashboard();
    return;
  }

  state.images.forEach((image) => {
    const item = document.createElement("article");
    item.className = "gallery-item";
    item.innerHTML = `
      <img src="${image.dataUrl}" alt="${escapeHtml(image.caption || image.name)}" loading="lazy" />
      <div class="gallery-body">
        <input type="text" value="${escapeHtml(image.caption || "")}" maxlength="70" placeholder="이미지 설명 입력" aria-label="이미지 설명" />
        <span class="gallery-meta">${escapeHtml(image.name)} · ${formatDateTime(image.createdAt)}</span>
        <div class="gallery-actions">
          <a class="button ghost" href="${image.dataUrl}" download="${escapeHtml(image.name)}">저장</a>
          <button class="danger-button" type="button">삭제</button>
        </div>
      </div>
    `;

    item.querySelector("input").addEventListener("input", (event) => {
      image.caption = event.target.value;
      saveState();
    });

    item.querySelector("button").addEventListener("click", () => {
      state.images = state.images.filter((item) => item.id !== image.id);
      saveState();
      renderGallery();
      showToast("이미지를 삭제했습니다.");
    });

    grid.appendChild(item);
  });

  renderDashboard();
}

async function handleImageUpload(event) {
  const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"));
  if (files.length === 0) return;

  for (const file of files) {
    try {
      const dataUrl = await resizeImage(file, 1280, 0.78);
      state.images.unshift({
        id: uid("image"),
        name: file.name,
        caption: "",
        dataUrl,
        createdAt: Date.now()
      });
      saveState();
    } catch (error) {
      console.error(error);
      showToast(`${file.name} 이미지를 저장하지 못했습니다.`);
    }
  }

  event.target.value = "";
  renderGallery();
  showToast("이미지를 갤러리에 추가했습니다.");
}

function resizeImage(file, maxSize = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function resetAllData() {
  const ok = confirm("저장된 목표, 통계, 노트, 코드, 이미지가 모두 삭제됩니다. 계속할까요?");
  if (!ok) return;

  state = structuredClone(defaultState);
  selectedNoteId = null;
  selectedSnippetId = null;
  localStorage.removeItem(STORAGE_KEY);
  renderAll();
  showToast("전체 데이터를 초기화했습니다.");
}

function bindEvents() {
  $("#goalForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#goalInput");
    const text = input.value.trim();
    if (!text) return;
    addGoal(text);
    input.value = "";
    showToast("목표를 추가했습니다.");
  });

  $("#startPauseButton").addEventListener("click", startTimer);
  $("#resetTimerButton").addEventListener("click", resetTimer);
  $("#skipTimerButton").addEventListener("click", skipTimer);
  $("#notifyButton").addEventListener("click", requestNotificationPermission);

  $$(".mode-button").forEach((button) => {
    button.addEventListener("click", () => setTimerMode(button.dataset.mode));
  });

  ["#focusMinutes", "#shortMinutes", "#longMinutes", "#longBreakInterval"].forEach((selector) => {
    $(selector).addEventListener("change", () => {
      saveTimerSettings();
      resetTimer();
    });
  });
  $("#autoNextToggle").addEventListener("change", saveTimerSettings);

  $("#newNoteButton").addEventListener("click", newNote);
  $("#saveNoteButton").addEventListener("click", saveNote);
  $("#deleteNoteButton").addEventListener("click", deleteNote);
  $("#markdownInput").addEventListener("input", renderMarkdownPreview);
  $("#noteTitle").addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") saveNote();
  });

  $("#newSnippetButton").addEventListener("click", newSnippet);
  $("#saveSnippetButton").addEventListener("click", saveSnippet);
  $("#deleteSnippetButton").addEventListener("click", deleteSnippet);
  $("#copySnippetButton").addEventListener("click", copySnippet);
  $("#codeInput").addEventListener("input", renderCodePreview);
  $("#snippetLanguage").addEventListener("change", renderCodePreview);

  $("#imageInput").addEventListener("change", handleImageUpload);
  $("#resetAllButton").addEventListener("click", resetAllData);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timer.isRunning) tickTimer();
  });
}

function renderAll() {
  renderDashboard();
  renderTimer();
  renderNotes();
  renderMarkdownPreview();
  renderSnippets();
  renderCodePreview();
  renderGallery();
}

function initSampleWhenEmpty() {
  if (state.notes.length || state.snippets.length || state.goals.length) return;

  state.goals = [
    { id: uid("goal"), text: "포모도로 2회 집중하기", done: false, createdAt: Date.now() },
    { id: uid("goal"), text: "오늘 배운 개념을 마크다운으로 정리하기", done: false, createdAt: Date.now() }
  ];

  state.notes = [
    {
      id: uid("note"),
      title: "샘플 노트: 자바스크립트 복습",
      content: "# 자바스크립트 복습\n- `const`와 `let` 차이 정리\n- 이벤트 리스너 사용법 확인\n- localStorage 저장 구조 이해\n\n> 오늘의 핵심: 작은 기능부터 저장하고 화면에 렌더링한다.",
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
  ];

  state.snippets = [
    {
      id: uid("snippet"),
      title: "샘플 코드: localStorage 저장",
      language: "javascript",
      code: "const data = { title: 'study' };\nlocalStorage.setItem('memo', JSON.stringify(data));\nconst saved = JSON.parse(localStorage.getItem('memo'));\nconsole.log(saved);",
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
  ];

  selectedNoteId = state.notes[0].id;
  selectedSnippetId = state.snippets[0].id;
  saveState();
}

function boot() {
  applyTimerSettingsToInputs();
  timer.totalSeconds = getModeSeconds(timer.mode);
  timer.remainingSeconds = timer.totalSeconds;
  bindEvents();
  initSampleWhenEmpty();
  renderAll();

  if (selectedNoteId) selectNote(selectedNoteId);
  if (selectedSnippetId) selectSnippet(selectedSnippetId);
}

boot();
