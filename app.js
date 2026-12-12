// =========================================================
// FIREBASE YAPILANDIRMASI
// =========================================================
const firebaseConfig = {
  apiKey: "AIzaSyBBc0DdRaQ34_5Gu3Fr9_4-n2psmin0xBM",
  authDomain: "takvim-63ad9.firebaseapp.com",
  projectId: "takvim-63ad9",
  storageBucket: "takvim-63ad9.firebasestorage.app",
  messagingSenderId: "612432810158",
  appId: "1:612432810158:web:a43ad839ceddf9cc3b9d3f",
  measurementId: "G-W05BHKF3T2"
};

// =========================================================
// YEREL DEPOLAMA & SABİTLER
// =========================================================
const STORAGE_KEYS = {
  NAME: "journal_user_name",
  COLOR: "journal_user_color",
  LOCAL_EVENTS: "journal_local_events_v2",
  LOCAL_STROKES: "journal_local_strokes_v2"
};

const VALID_COLORS = new Set(["sky", "sage", "peach", "rose", "lavender"]);

const MONTHS_TR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
];

const WEEKDAYS_SHORT_TR = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const WEEKDAYS_MIN_TR = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

const state = {
  userName: localStorage.getItem(STORAGE_KEYS.NAME) || "",
  userColor: VALID_COLORS.has(localStorage.getItem(STORAGE_KEYS.COLOR))
    ? localStorage.getItem(STORAGE_KEYS.COLOR)
    : "sky",
  viewMode: "month", // 'month' | 'week'
  currentDate: new Date(),
  miniDate: new Date(),
  selectedDateStr: toDateStr(new Date()),
  activeFilter: "all", // 'all' | color
  events: loadLocalJson(STORAGE_KEYS.LOCAL_EVENTS, []),
  strokes: loadLocalJson(STORAGE_KEYS.LOCAL_STROKES, []),
  editingEventId: null,
  modalColor: "sky",
  firestoreReady: false
};

// Firebase çalışma zamanı referansları (dinamik yüklenir, UI'ı asla kilitlemez)
let fb = {
  db: null,
  doc: null,
  addDoc: null,
  updateDoc: null,
  deleteDoc: null,
  getDocs: null,
  writeBatch: null,
  serverTimestamp: null,
  eventsCol: null,
  drawingsCol: null,
  reactionsCol: null
};

// =========================================================
// YARDIMCI FONKSİYONLAR
// =========================================================
function loadLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function saveLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Kota aşımında sessizce devam et
  }
}

function toDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateStr(str) {
  const [y, m, d] = (str || "").split("-").map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function getMondayOfWeek(dateObj) {
  const copy = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const day = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - day);
  return copy;
}

function getAuthorName(customVal) {
  const val = typeof customVal === "string" ? customVal : state.userName;
  const trimmed = val.trim();
  return trimmed || "Misafir";
}

function createId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// =========================================================
// DOM REFERANSLARI
// =========================================================
const snowCanvas = document.getElementById("snowCanvas");
const reactionStage = document.getElementById("reactionStage");
const syncPill = document.getElementById("syncPill");
const syncText = document.getElementById("syncText");

const sendHeartBurstBtn = document.getElementById("sendHeartBurstBtn");
const emojiBtns = document.querySelectorAll(".emoji-btn");
const userNameInput = document.getElementById("userNameInput");
const scrollToDrawBtn = document.getElementById("scrollToDrawBtn");

const newEventBtn = document.getElementById("newEventBtn");
const todayBtn = document.getElementById("todayBtn");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const calendarTitleEl = document.getElementById("calendarTitle");
const viewMonthBtn = document.getElementById("viewMonthBtn");
const viewWeekBtn = document.getElementById("viewWeekBtn");

const miniCalTitleEl = document.getElementById("miniCalTitle");
const miniPrevBtn = document.getElementById("miniPrevBtn");
const miniNextBtn = document.getElementById("miniNextBtn");
const miniCalDaysEl = document.getElementById("miniCalDays");
const categoryFilterBtns = document.querySelectorAll(".category-item");
const calendarGridHost = document.getElementById("calendarGridHost");

const drawingSection = document.getElementById("drawingSection");
const canvasStage = document.getElementById("canvasStage");
const drawingCanvas = document.getElementById("drawingCanvas");
const toolBtns = document.querySelectorAll(".tool-btn");
const inkDots = document.querySelectorAll(".ink-dot");
const sizeBtns = document.querySelectorAll(".size-btn");
const undoStrokeBtn = document.getElementById("undoStrokeBtn");
const clearCanvasBtn = document.getElementById("clearCanvasBtn");
const clearCanvasLabel = document.getElementById("clearCanvasLabel");

const modalBackdrop = document.getElementById("eventModalBackdrop");
const modalHeading = document.getElementById("modalHeading");
const eventForm = document.getElementById("eventForm");
const eventTitleInput = document.getElementById("eventTitleInput");
const eventDateInput = document.getElementById("eventDateInput");
const eventAllDayInput = document.getElementById("eventAllDayInput");
const timeFieldsRow = document.getElementById("timeFieldsRow");
const eventStartTimeInput = document.getElementById("eventStartTimeInput");
const eventEndTimeInput = document.getElementById("eventEndTimeInput");
const eventNoteInput = document.getElementById("eventNoteInput");
const eventAuthorInput = document.getElementById("eventAuthorInput");
const modalPaletteBtns = document.querySelectorAll("#modalPalette .palette-dot");
const deleteEventBtn = document.getElementById("deleteEventBtn");
const cancelModalBtn = document.getElementById("cancelModalBtn");
const closeModalBtn = document.getElementById("closeModalBtn");

function setSyncStatus(mode, label) {
  syncPill.classList.remove("is-online", "is-local");
  if (mode) syncPill.classList.add(mode);
  syncText.textContent = label;
}

// =========================================================
// 1. ARKA PLAN KAR YAĞIŞI ANİMASYONU
// =========================================================
function initSnowfall() {
  if (!snowCanvas) return;
  const ctx = snowCanvas.getContext("2d");
  if (!ctx) return;

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let flakes = [];

  function createFlake(startTop = false) {
    return {
      x: Math.random() * width,
      y: startTop ? -10 - Math.random() * 40 : Math.random() * height,
      r: 1.3 + Math.random() * 2.8,
      speedY: 0.45 + Math.random() * 0.95,
      driftPhase: Math.random() * Math.PI * 2,
      driftAmp: 0.25 + Math.random() * 0.55,
      alpha: 0.42 + Math.random() * 0.48,
      tint: Math.random() > 0.35 ? "255,255,255" : "215,230,248"
    };
  }

  function resizeSnow() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    snowCanvas.width = Math.round(width * dpr);
    snowCanvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.min(85, Math.max(36, Math.floor((width * height) / 18000)));
    if (flakes.length === 0) {
      flakes = Array.from({ length: targetCount }, () => createFlake(false));
    } else if (flakes.length < targetCount) {
      while (flakes.length < targetCount) flakes.push(createFlake(false));
    } else if (flakes.length > targetCount) {
      flakes.length = targetCount;
    }
  }

  resizeSnow();
  window.addEventListener("resize", resizeSnow);

  function tick() {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      if (!prefersReduced) {
        f.driftPhase += 0.014;
        f.y += f.speedY;
        f.x += Math.sin(f.driftPhase) * f.driftAmp;
        if (f.y > height + 12) {
          flakes[i] = createFlake(true);
        }
        if (f.x > width + 10) f.x = -10;
        if (f.x < -10) f.x = width + 10;
      }

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${f.tint}, ${f.alpha})`;
      ctx.fill();
    }
    if (!prefersReduced) {
      requestAnimationFrame(tick);
    }
  }

  requestAnimationFrame(tick);
}

// =========================================================
// 2. EŞ ZAMANLI KALP & EMOJİ UÇUŞU
// =========================================================
const HEART_MIX = ["💖", "🤍", "❄️", "✨", "🩷", "🩵"];
const localReactionNonces = new Set();
const seenReactionIds = new Set();
let reactionsInitialLoaded = false;

function spawnReactionBurst(emoji, count = 12) {
  const pool = emoji === "BURST" ? HEART_MIX : [emoji, emoji, "✨", emoji];

  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const el = document.createElement("span");
      el.className = "floating-reaction";
      el.textContent = pool[i % pool.length];

      const leftPct = 6 + Math.random() * 88;
      const sizePx = 20 + Math.random() * 20;
      const durSec = 3.2 + Math.random() * 1.8;
      const swayPx = (Math.random() - 0.5) * 90;
      const rotDeg = (Math.random() - 0.5) * 34;

      el.style.left = `${leftPct}%`;
      el.style.fontSize = `${sizePx}px`;
      el.style.setProperty("--dur", `${durSec}s`);
      el.style.setProperty("--sway", `${swayPx}px`);
      el.style.setProperty("--rot", `${rotDeg}deg`);

      reactionStage.appendChild(el);
      setTimeout(() => el.remove(), durSec * 1000 + 120);
    }, i * 55);
  }
}

async function triggerSharedReaction(emojiKey) {
  spawnReactionBurst(emojiKey, emojiKey === "BURST" ? 14 : 10);

  if (!fb.reactionsCol || !fb.addDoc) return;

  const nonce = createId("rx");
  localReactionNonces.add(nonce);
  setTimeout(() => localReactionNonces.delete(nonce), 15000);

  try {
    await fb.addDoc(fb.reactionsCol, {
      emoji: emojiKey,
      sender: getAuthorName(),
      nonce,
      clientTime: Date.now(),
      createdAt: fb.serverTimestamp()
    });
  } catch (err) {
    console.error("Efekt gönderilemedi:", err);
  }
}

sendHeartBurstBtn.addEventListener("click", () => triggerSharedReaction("BURST"));
emojiBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const emoji = btn.dataset.emoji || "❤️";
    triggerSharedReaction(emoji);
  });
});

// =========================================================
// 3. ÜST KULLANICI & KAYDIRMA KONTROLLERİ
// =========================================================
userNameInput.value = state.userName;
userNameInput.addEventListener("input", (e) => {
  state.userName = e.target.value;
  localStorage.setItem(STORAGE_KEYS.NAME, state.userName);
});

scrollToDrawBtn.addEventListener("click", () => {
  drawingSection.scrollIntoView({ behavior: "smooth", block: "start" });
});

// =========================================================
// 4. OUTLOOK TARZI TAKVİM (AYLIK & HAFTALIK + MİNİ TAKVİM)
// =========================================================
function getFilteredEvents() {
  if (state.activeFilter === "all") return state.events;
  return state.events.filter((ev) => (ev.color || "sky") === state.activeFilter);
}

function getEventsForDate(dateStr) {
  return getFilteredEvents()
    .filter((ev) => (ev.start || "").slice(0, 10) === dateStr)
    .sort((a, b) => {
      if (a.allDay && !b.allDay) return -1;
      if (!a.allDay && b.allDay) return 1;
      return (a.start || "").localeCompare(b.start || "");
    });
}

function renderMiniCalendar() {
  const year = state.miniDate.getFullYear();
  const month = state.miniDate.getMonth();
  miniCalTitleEl.textContent = `${MONTHS_TR[month]} ${year}`;

  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);
  const todayStr = toDateStr(new Date());

  const eventDates = new Set(getFilteredEvents().map((ev) => (ev.start || "").slice(0, 10)));

  miniCalDaysEl.innerHTML = "";
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateStr = toDateStr(cellDate);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mini-day-btn";
    btn.textContent = String(cellDate.getDate());

    if (cellDate.getMonth() !== month) btn.classList.add("is-other");
    if (dateStr === todayStr) btn.classList.add("is-today");
    if (dateStr === state.selectedDateStr) btn.classList.add("is-selected");
    if (eventDates.has(dateStr)) btn.classList.add("has-events");

    btn.addEventListener("click", () => {
      state.selectedDateStr = dateStr;
      state.currentDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());
      state.miniDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), 1);
      renderCalendar();
    });

    miniCalDaysEl.appendChild(btn);
  }
}

function createEventTagButton(ev) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "outlook-event-tag";
  btn.dataset.color = VALID_COLORS.has(ev.color) ? ev.color : "sky";

  if (!ev.allDay && ev.start && ev.start.includes("T")) {
    const timeSpan = document.createElement("span");
    timeSpan.className = "tag-time";
    timeSpan.textContent = ev.start.slice(11, 16);
    btn.appendChild(timeSpan);
  }

  const titleSpan = document.createElement("span");
  titleSpan.className = "tag-title";
  titleSpan.textContent = ev.title || "Etkinlik";
  btn.appendChild(titleSpan);

  const authorSpan = document.createElement("span");
  authorSpan.className = "tag-author";
  authorSpan.textContent = ev.author || "Misafir";
  btn.appendChild(authorSpan);

  btn.title = ev.note
    ? `${ev.title} (${ev.author || "Misafir"})\n${ev.note}`
    : `${ev.title} (${ev.author || "Misafir"})`;

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    openEditModal(ev);
  });

  return btn;
}

function renderMonthView() {
  const year = state.currentDate.getFullYear();
  const month = state.currentDate.getMonth();
  calendarTitleEl.textContent = `${MONTHS_TR[month]} ${year}`;

  const weekdaysRow = document.createElement("div");
  weekdaysRow.className = "month-weekdays";
  WEEKDAYS_SHORT_TR.forEach((dayName) => {
    const cell = document.createElement("div");
    cell.className = "month-weekday";
    cell.textContent = dayName;
    weekdaysRow.appendChild(cell);
  });

  const grid = document.createElement("div");
  grid.className = "month-grid";

  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);
  const todayStr = toDateStr(new Date());

  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateStr = toDateStr(cellDate);

    const cell = document.createElement("div");
    cell.className = "day-cell";
    if (cellDate.getMonth() !== month) cell.classList.add("is-other-month");
    if (dateStr === todayStr) cell.classList.add("is-today");

    const top = document.createElement("div");
    top.className = "day-cell-top";

    const num = document.createElement("span");
    num.className = "day-num";
    num.textContent = cellDate.getDate() === 1
      ? `1 ${MONTHS_TR[cellDate.getMonth()].slice(0, 3)}`
      : String(cellDate.getDate());
    top.appendChild(num);

    const addHint = document.createElement("span");
    addHint.className = "day-add-hint";
    addHint.textContent = "+";
    top.appendChild(addHint);

    cell.appendChild(top);

    const list = document.createElement("div");
    list.className = "day-events-list";
    const dayEvents = getEventsForDate(dateStr);
    dayEvents.forEach((ev) => list.appendChild(createEventTagButton(ev)));
    cell.appendChild(list);

    cell.addEventListener("click", () => {
      state.selectedDateStr = dateStr;
      openCreateModal({ date: dateStr, allDay: false, startTime: "10:00" });
    });

    grid.appendChild(cell);
  }

  calendarGridHost.innerHTML = "";
  calendarGridHost.appendChild(weekdaysRow);
  calendarGridHost.appendChild(grid);
}

function renderWeekView() {
  const monday = getMondayOfWeek(state.currentDate);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  if (monday.getMonth() === sunday.getMonth()) {
    calendarTitleEl.textContent = `${monday.getDate()}–${sunday.getDate()} ${MONTHS_TR[monday.getMonth()]} ${monday.getFullYear()}`;
  } else {
    calendarTitleEl.textContent = `${monday.getDate()} ${MONTHS_TR[monday.getMonth()].slice(0, 3)} – ${sunday.getDate()} ${MONTHS_TR[sunday.getMonth()].slice(0, 3)} ${sunday.getFullYear()}`;
  }

  const wrap = document.createElement("div");
  wrap.className = "week-view-wrap";

  const todayStr = toDateStr(new Date());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return { dateObj: d, dateStr: toDateStr(d), label: `${WEEKDAYS_MIN_TR[i]} ${d.getDate()}` };
  });

  const headerRow = document.createElement("div");
  headerRow.className = "week-header-row";
  const gutterHead = document.createElement("div");
  gutterHead.className = "week-time-gutter-head";
  headerRow.appendChild(gutterHead);

  weekDays.forEach((wd) => {
    const head = document.createElement("div");
    head.className = "week-day-head";
    if (wd.dateStr === todayStr) head.classList.add("is-today");
    head.textContent = wd.label;
    headerRow.appendChild(head);
  });
  wrap.appendChild(headerRow);

  const allDayRow = document.createElement("div");
  allDayRow.className = "week-allday-row";
  const allDayLabel = document.createElement("div");
  allDayLabel.className = "week-allday-label";
  allDayLabel.textContent = "Tüm gün";
  allDayRow.appendChild(allDayLabel);

  weekDays.forEach((wd) => {
    const cell = document.createElement("div");
    cell.className = "week-allday-cell";
    const evs = getEventsForDate(wd.dateStr).filter((ev) => ev.allDay);
    evs.forEach((ev) => cell.appendChild(createEventTagButton(ev)));
    cell.addEventListener("click", () => {
      openCreateModal({ date: wd.dateStr, allDay: true, startTime: "10:00" });
    });
    allDayRow.appendChild(cell);
  });
  wrap.appendChild(allDayRow);

  const slotsScroll = document.createElement("div");
  slotsScroll.className = "week-slots-scroll";

  for (let hour = 8; hour <= 22; hour++) {
    const hourStr = `${String(hour).padStart(2, "0")}:00`;
    const row = document.createElement("div");
    row.className = "week-hour-row";

    const label = document.createElement("div");
    label.className = "week-hour-label";
    label.textContent = hourStr;
    row.appendChild(label);

    weekDays.forEach((wd) => {
      const cell = document.createElement("div");
      cell.className = "week-hour-cell";

      const hourEvents = getEventsForDate(wd.dateStr).filter((ev) => {
        if (ev.allDay || !ev.start || !ev.start.includes("T")) return false;
        const evHour = parseInt(ev.start.slice(11, 13), 10);
        return evHour === hour;
      });
      hourEvents.forEach((ev) => cell.appendChild(createEventTagButton(ev)));

      cell.addEventListener("click", () => {
        openCreateModal({ date: wd.dateStr, allDay: false, startTime: hourStr });
      });

      row.appendChild(cell);
    });

    slotsScroll.appendChild(row);
  }

  wrap.appendChild(slotsScroll);
  calendarGridHost.innerHTML = "";
  calendarGridHost.appendChild(wrap);
}

function renderCalendar() {
  viewMonthBtn.classList.toggle("is-active", state.viewMode === "month");
  viewWeekBtn.classList.toggle("is-active", state.viewMode === "week");

  renderMiniCalendar();
  if (state.viewMode === "week") {
    renderWeekView();
  } else {
    renderMonthView();
  }
}

newEventBtn.addEventListener("click", () => {
  openCreateModal({
    date: state.selectedDateStr || toDateStr(new Date()),
    allDay: false,
    startTime: "10:00"
  });
});

todayBtn.addEventListener("click", () => {
  const now = new Date();
  state.currentDate = now;
  state.miniDate = new Date(now.getFullYear(), now.getMonth(), 1);
  state.selectedDateStr = toDateStr(now);
  renderCalendar();
});

prevBtn.addEventListener("click", () => {
  if (state.viewMode === "week") {
    state.currentDate = new Date(
      state.currentDate.getFullYear(),
      state.currentDate.getMonth(),
      state.currentDate.getDate() - 7
    );
  } else {
    state.currentDate = new Date(
      state.currentDate.getFullYear(),
      state.currentDate.getMonth() - 1,
      1
    );
  }
  state.miniDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth(), 1);
  renderCalendar();
});

nextBtn.addEventListener("click", () => {
  if (state.viewMode === "week") {
    state.currentDate = new Date(
      state.currentDate.getFullYear(),
      state.currentDate.getMonth(),
      state.currentDate.getDate() + 7
    );
  } else {
    state.currentDate = new Date(
      state.currentDate.getFullYear(),
      state.currentDate.getMonth() + 1,
      1
    );
  }
  state.miniDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth(), 1);
  renderCalendar();
});

viewMonthBtn.addEventListener("click", () => {
  state.viewMode = "month";
  renderCalendar();
});

viewWeekBtn.addEventListener("click", () => {
  state.viewMode = "week";
  renderCalendar();
});

miniPrevBtn.addEventListener("click", () => {
  state.miniDate = new Date(state.miniDate.getFullYear(), state.miniDate.getMonth() - 1, 1);
  renderMiniCalendar();
});

miniNextBtn.addEventListener("click", () => {
  state.miniDate = new Date(state.miniDate.getFullYear(), state.miniDate.getMonth() + 1, 1);
  renderMiniCalendar();
});

categoryFilterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.activeFilter = btn.dataset.filter || "all";
    categoryFilterBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
    renderCalendar();
  });
});

// =========================================================
// 5. ETKİNLİK MODALI (EKLE / DÜZENLE / SİL)
// =========================================================
function syncModalPalette(selectedColor) {
  modalPaletteBtns.forEach((btn) => {
    const isActive = btn.dataset.color === selectedColor;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-checked", String(isActive));
  });
}

function toggleTimeFields(isAllDay) {
  timeFieldsRow.style.display = isAllDay ? "none" : "grid";
}

eventAllDayInput.addEventListener("change", () => {
  toggleTimeFields(eventAllDayInput.checked);
});

modalPaletteBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.modalColor = btn.dataset.color;
    state.userColor = state.modalColor;
    localStorage.setItem(STORAGE_KEYS.COLOR, state.userColor);
    syncModalPalette(state.modalColor);
  });
});

function openCreateModal({ date, allDay, startTime }) {
  state.editingEventId = null;
  modalHeading.textContent = "Yeni Etkinlik";
  eventTitleInput.value = "";
  eventDateInput.value = date || toDateStr(new Date());
  eventAllDayInput.checked = Boolean(allDay);
  eventStartTimeInput.value = startTime || "10:00";
  eventEndTimeInput.value = "";
  eventNoteInput.value = "";
  eventAuthorInput.value = state.userName;

  state.modalColor = state.userColor;
  syncModalPalette(state.modalColor);
  toggleTimeFields(eventAllDayInput.checked);
  deleteEventBtn.hidden = true;

  modalBackdrop.hidden = false;
  requestAnimationFrame(() => eventTitleInput.focus());
}

function openEditModal(ev) {
  state.editingEventId = ev.id;
  modalHeading.textContent = "Etkinliği Düzenle";
  eventTitleInput.value = ev.title || "";
  eventDateInput.value = (ev.start || "").slice(0, 10) || toDateStr(new Date());
  eventAllDayInput.checked = Boolean(ev.allDay);
  eventStartTimeInput.value =
    !ev.allDay && ev.start && ev.start.includes("T") ? ev.start.slice(11, 16) : "10:00";
  eventEndTimeInput.value =
    !ev.allDay && ev.end && ev.end.includes("T") ? ev.end.slice(11, 16) : "";
  eventNoteInput.value = ev.note || "";
  eventAuthorInput.value = ev.author || state.userName;

  state.modalColor = VALID_COLORS.has(ev.color) ? ev.color : "sky";
  syncModalPalette(state.modalColor);
  toggleTimeFields(eventAllDayInput.checked);
  deleteEventBtn.hidden = false;

  modalBackdrop.hidden = false;
  requestAnimationFrame(() => eventTitleInput.focus());
}

function closeModal() {
  modalBackdrop.hidden = true;
  state.editingEventId = null;
}

closeModalBtn.addEventListener("click", closeModal);
cancelModalBtn.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (e) => {
  if (e.target === modalBackdrop) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modalBackdrop.hidden) closeModal();
});

eventForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = eventTitleInput.value.trim();
  const dateStr = eventDateInput.value;
  if (!title || !dateStr) return;

  const authorRaw = eventAuthorInput.value.trim();
  if (authorRaw) {
    state.userName = authorRaw;
    userNameInput.value = authorRaw;
    localStorage.setItem(STORAGE_KEYS.NAME, authorRaw);
  }

  const isAllDay = eventAllDayInput.checked;
  const startTime = eventStartTimeInput.value || "10:00";
  const endTime = eventEndTimeInput.value;

  const startIso = isAllDay ? dateStr : `${dateStr}T${startTime}:00`;
  const endIso = !isAllDay && endTime && endTime > startTime ? `${dateStr}T${endTime}:00` : null;

  const payload = {
    title,
    note: eventNoteInput.value.trim(),
    start: startIso,
    end: endIso,
    allDay: isAllDay,
    color: state.modalColor,
    author: getAuthorName(authorRaw)
  };

  const editingId = state.editingEventId;
  closeModal();

  if (editingId) {
    const idx = state.events.findIndex((item) => item.id === editingId);
    if (idx !== -1) {
      state.events[idx] = { ...state.events[idx], ...payload };
    }
  } else {
    state.events.push({ id: createId("local_ev"), ...payload });
  }
  saveLocalJson(STORAGE_KEYS.LOCAL_EVENTS, state.events);
  renderCalendar();

  if (fb.db && fb.eventsCol) {
    try {
      if (editingId && !editingId.startsWith("local_ev")) {
        await fb.updateDoc(fb.doc(fb.db, "events", editingId), {
          ...payload,
          updatedAt: fb.serverTimestamp()
        });
      } else {
        await fb.addDoc(fb.eventsCol, {
          ...payload,
          createdAt: fb.serverTimestamp(),
          updatedAt: fb.serverTimestamp()
        });
      }
    } catch (err) {
      console.error("Firestore etkinlik kaydı hatası:", err);
    }
  }
});

deleteEventBtn.addEventListener("click", async () => {
  const targetId = state.editingEventId;
  if (!targetId) return;
  closeModal();

  state.events = state.events.filter((ev) => ev.id !== targetId);
  saveLocalJson(STORAGE_KEYS.LOCAL_EVENTS, state.events);
  renderCalendar();

  if (fb.db && fb.deleteDoc && !targetId.startsWith("local_ev")) {
    try {
      await fb.deleteDoc(fb.doc(fb.db, "events", targetId));
    } catch (err) {
      console.error("Firestore etkinlik silme hatası:", err);
    }
  }
});

// =========================================================
// 6. ORTAK ÇİZİM TAHTASI (HTML5 CANVAS + GERÇEK ZAMANLI)
// =========================================================
const drawState = {
  tool: "pen",
  ink: "#2F2A26",
  baseSize: 2,
  isDrawing: false,
  activeStroke: null
};

let canvasCssWidth = 0;
let canvasCssHeight = 0;
let canvasDpr = window.devicePixelRatio || 1;

const committedCanvas = document.createElement("canvas");
const committedCtx = committedCanvas.getContext("2d");
const visibleCtx = drawingCanvas.getContext("2d");

toolBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    drawState.tool = btn.dataset.tool;
    toolBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
  });
});

inkDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    drawState.ink = dot.dataset.ink;
    inkDots.forEach((d) => {
      const active = d === dot;
      d.classList.toggle("is-active", active);
      d.setAttribute("aria-checked", String(active));
    });
    if (drawState.tool === "eraser") {
      drawState.tool = "pen";
      toolBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.tool === "pen"));
    }
  });
});

sizeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    drawState.baseSize = parseFloat(btn.dataset.size);
    sizeBtns.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-checked", String(active));
    });
  });
});

function resizeCanvas() {
  const rect = canvasStage.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  canvasCssWidth = rect.width;
  canvasCssHeight = rect.height;
  canvasDpr = Math.min(window.devicePixelRatio || 1, 2.5);

  const pixelW = Math.round(canvasCssWidth * canvasDpr);
  const pixelH = Math.round(canvasCssHeight * canvasDpr);

  drawingCanvas.width = pixelW;
  drawingCanvas.height = pixelH;
  committedCanvas.width = pixelW;
  committedCanvas.height = pixelH;

  committedCtx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
  visibleCtx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);

  rebuildCommittedLayer();
  renderVisibleCanvas();
}

const canvasResizeObserver = new ResizeObserver(() => resizeCanvas());
canvasResizeObserver.observe(canvasStage);

function drawStrokeOnContext(ctx, stroke) {
  const pts = stroke.points;
  if (!pts || pts.length === 0 || canvasCssWidth === 0 || canvasCssHeight === 0) return;

  const scaleFactor = Math.max(0.7, canvasCssWidth / 760);
  const baseWidth = (stroke.width || 2) * scaleFactor;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (stroke.tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(0,0,0,1)";
    ctx.fillStyle = "rgba(0,0,0,1)";
    ctx.lineWidth = baseWidth * 3.4;
  } else if (stroke.tool === "highlighter") {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = stroke.color || "#E09472";
    ctx.fillStyle = stroke.color || "#E09472";
    ctx.lineWidth = baseWidth * 3.8;
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.strokeStyle = stroke.color || "#2F2A26";
    ctx.fillStyle = stroke.color || "#2F2A26";
    ctx.lineWidth = baseWidth;
  }

  if (pts.length === 1) {
    const x = pts[0].x * canvasCssWidth;
    const y = pts[0].y * canvasCssHeight;
    ctx.beginPath();
    ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x * canvasCssWidth, pts[0].y * canvasCssHeight);

  for (let i = 1; i < pts.length - 1; i++) {
    const currX = pts[i].x * canvasCssWidth;
    const currY = pts[i].y * canvasCssHeight;
    const nextX = pts[i + 1].x * canvasCssWidth;
    const nextY = pts[i + 1].y * canvasCssHeight;
    ctx.quadraticCurveTo(currX, currY, (currX + nextX) / 2, (currY + nextY) / 2);
  }

  const last = pts[pts.length - 1];
  ctx.lineTo(last.x * canvasCssWidth, last.y * canvasCssHeight);
  ctx.stroke();
  ctx.restore();
}

function rebuildCommittedLayer() {
  committedCtx.clearRect(0, 0, canvasCssWidth, canvasCssHeight);
  for (const stroke of state.strokes) {
    drawStrokeOnContext(committedCtx, stroke);
  }
}

function renderVisibleCanvas() {
  visibleCtx.clearRect(0, 0, canvasCssWidth, canvasCssHeight);
  if (committedCanvas.width > 0 && committedCanvas.height > 0) {
    visibleCtx.save();
    visibleCtx.setTransform(1, 0, 0, 1, 0, 0);
    visibleCtx.drawImage(committedCanvas, 0, 0);
    visibleCtx.restore();
  }
  if (drawState.activeStroke) {
    drawStrokeOnContext(visibleCtx, drawState.activeStroke);
  }
}

function getNormalizedPoint(clientX, clientY) {
  const rect = drawingCanvas.getBoundingClientRect();
  const x = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
  const y = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);
  return {
    x: Math.round(x * 10000) / 10000,
    y: Math.round(y * 10000) / 10000
  };
}

function isFarEnough(p1, p2) {
  const dx = (p1.x - p2.x) * canvasCssWidth;
  const dy = (p1.y - p2.y) * canvasCssHeight;
  return dx * dx + dy * dy >= 4;
}

let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    renderVisibleCanvas();
  });
}

async function persistStroke(stroke) {
  if (!stroke || !stroke.points || stroke.points.length === 0) return;

  if (fb.drawingsCol && fb.addDoc) {
    try {
      await fb.addDoc(fb.drawingsCol, {
        tool: stroke.tool,
        color: stroke.color,
        width: stroke.width,
        points: stroke.points,
        author: getAuthorName(),
        clientTime: stroke.clientTime,
        createdAt: fb.serverTimestamp()
      });
    } catch (err) {
      console.error("Çizim Firestore'a kaydedilemedi:", err);
    }
  }
}

drawingCanvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  drawingCanvas.setPointerCapture(e.pointerId);

  const pt = getNormalizedPoint(e.clientX, e.clientY);
  drawState.isDrawing = true;
  drawState.activeStroke = {
    id: createId("local_st"),
    tool: drawState.tool,
    color: drawState.ink,
    width: drawState.baseSize,
    points: [pt],
    clientTime: Date.now()
  };

  renderVisibleCanvas();
});

drawingCanvas.addEventListener("pointermove", (e) => {
  if (!drawState.isDrawing || !drawState.activeStroke) return;

  const pt = getNormalizedPoint(e.clientX, e.clientY);
  const pts = drawState.activeStroke.points;
  const lastPt = pts[pts.length - 1];

  if (isFarEnough(lastPt, pt)) {
    pts.push(pt);
    scheduleRender();

    if (pts.length >= 320) {
      const completed = { ...drawState.activeStroke, points: [...pts] };
      state.strokes.push(completed);
      saveLocalJson(STORAGE_KEYS.LOCAL_STROKES, state.strokes);
      drawStrokeOnContext(committedCtx, completed);

      drawState.activeStroke = {
        id: createId("local_st"),
        tool: drawState.tool,
        color: drawState.ink,
        width: drawState.baseSize,
        points: [pt],
        clientTime: Date.now()
      };
      persistStroke(completed);
    }
  }
});

function finishStroke(e) {
  if (!drawState.isDrawing || !drawState.activeStroke) return;
  if (e && drawingCanvas.hasPointerCapture(e.pointerId)) {
    drawingCanvas.releasePointerCapture(e.pointerId);
  }

  const finished = drawState.activeStroke;
  drawState.isDrawing = false;
  drawState.activeStroke = null;

  state.strokes.push(finished);
  saveLocalJson(STORAGE_KEYS.LOCAL_STROKES, state.strokes);

  drawStrokeOnContext(committedCtx, finished);
  renderVisibleCanvas();
  persistStroke(finished);
}

drawingCanvas.addEventListener("pointerup", finishStroke);
drawingCanvas.addEventListener("pointercancel", finishStroke);

undoStrokeBtn.addEventListener("click", async () => {
  if (state.strokes.length === 0) return;
  const removed = state.strokes.pop();
  saveLocalJson(STORAGE_KEYS.LOCAL_STROKES, state.strokes);
  rebuildCommittedLayer();
  renderVisibleCanvas();

  if (fb.db && fb.deleteDoc && removed && removed.id && !removed.id.startsWith("local_st")) {
    try {
      await fb.deleteDoc(fb.doc(fb.db, "drawings", removed.id));
    } catch (err) {
      console.error("Çizgi geri alınamadı:", err);
    }
  }
});

let clearConfirmTimer = null;
let isConfirmingClear = false;

function resetClearButton() {
  isConfirmingClear = false;
  clearCanvasBtn.classList.remove("is-confirming");
  clearCanvasLabel.textContent = "Temizle";
  if (clearConfirmTimer) {
    clearTimeout(clearConfirmTimer);
    clearConfirmTimer = null;
  }
}

clearCanvasBtn.addEventListener("click", async () => {
  if (!isConfirmingClear) {
    isConfirmingClear = true;
    clearCanvasBtn.classList.add("is-confirming");
    clearCanvasLabel.textContent = "Emin misin?";
    clearConfirmTimer = setTimeout(resetClearButton, 3000);
    return;
  }

  resetClearButton();
  state.strokes = [];
  saveLocalJson(STORAGE_KEYS.LOCAL_STROKES, []);
  rebuildCommittedLayer();
  renderVisibleCanvas();

  if (fb.db && fb.drawingsCol && fb.getDocs && fb.writeBatch) {
    try {
      const snap = await fb.getDocs(fb.drawingsCol);
      if (snap.empty) return;

      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 450) {
        const batch = fb.writeBatch(fb.db);
        docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      console.error("Çizim tahtası temizlenemedi:", err);
    }
  }
});

// =========================================================
// 7. FİREBASE GERÇEK ZAMANLI BAĞLANTI (ASENKRON)
// =========================================================
async function connectFirebase() {
  try {
    const [appMod, fsMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
    ]);

    const app = appMod.initializeApp(firebaseConfig);
    const db = fsMod.getFirestore(app);

    fb = {
      db,
      doc: fsMod.doc,
      addDoc: fsMod.addDoc,
      updateDoc: fsMod.updateDoc,
      deleteDoc: fsMod.deleteDoc,
      getDocs: fsMod.getDocs,
      writeBatch: fsMod.writeBatch,
      serverTimestamp: fsMod.serverTimestamp,
      eventsCol: fsMod.collection(db, "events"),
      drawingsCol: fsMod.collection(db, "drawings"),
      reactionsCol: fsMod.collection(db, "reactions")
    };

    const readyFlags = { events: false, drawings: false };
    const markOnline = (part) => {
      readyFlags[part] = true;
      if (readyFlags.events && readyFlags.drawings) {
        state.firestoreReady = true;
        setSyncStatus("is-online", "Canlı");
      }
    };

    fsMod.onSnapshot(
      fb.eventsCol,
      (snapshot) => {
        const remoteEvents = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          remoteEvents.push({
            id: docSnap.id,
            title: data.title || "Etkinlik",
            note: data.note || "",
            start: data.start || "",
            end: data.end || null,
            allDay: Boolean(data.allDay),
            color: VALID_COLORS.has(data.color) ? data.color : "sky",
            author: data.author || "Misafir"
          });
        });

        state.events = remoteEvents;
        saveLocalJson(STORAGE_KEYS.LOCAL_EVENTS, remoteEvents);
        renderCalendar();
        markOnline("events");
      },
      (err) => {
        console.error("Events dinleme hatası:", err);
        setSyncStatus("is-local", "Yerel mod");
      }
    );

    const drawingsQuery = fsMod.query(fb.drawingsCol, fsMod.orderBy("clientTime", "asc"));
    fsMod.onSnapshot(
      drawingsQuery,
      (snapshot) => {
        const remoteStrokes = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (Array.isArray(data.points) && data.points.length > 0) {
            remoteStrokes.push({
              id: docSnap.id,
              tool: data.tool || "pen",
              color: data.color || "#2F2A26",
              width: data.width || 2,
              points: data.points,
              clientTime: data.clientTime || 0
            });
          }
        });

        state.strokes = remoteStrokes;
        saveLocalJson(STORAGE_KEYS.LOCAL_STROKES, remoteStrokes);
        rebuildCommittedLayer();
        renderVisibleCanvas();
        markOnline("drawings");
      },
      (err) => {
        console.error("Drawings dinleme hatası:", err);
        setSyncStatus("is-local", "Yerel mod");
      }
    );

    const reactionsQuery = fsMod.query(fb.reactionsCol, fsMod.orderBy("clientTime", "asc"));
    fsMod.onSnapshot(
      reactionsQuery,
      (snapshot) => {
        if (!reactionsInitialLoaded) {
          snapshot.forEach((docSnap) => seenReactionIds.add(docSnap.id));
          reactionsInitialLoaded = true;
          return;
        }

        snapshot.docChanges().forEach((change) => {
          if (change.type !== "added") return;
          const docId = change.doc.id;
          if (seenReactionIds.has(docId)) return;
          seenReactionIds.add(docId);

          const data = change.doc.data();
          if (data.nonce && localReactionNonces.has(data.nonce)) return;

          const emoji = data.emoji || "BURST";
          spawnReactionBurst(emoji, emoji === "BURST" ? 14 : 10);
        });
      },
      (err) => {
        console.error("Reactions dinleme hatası:", err);
      }
    );
  } catch (err) {
    console.warn("Firebase yüklenemedi, yerel modda çalışılıyor:", err);
    setSyncStatus("is-local", "Yerel mod");
  }
}

// =========================================================
// BAŞLATMA
// =========================================================
initSnowfall();
renderCalendar();
resizeCanvas();
connectFirebase();