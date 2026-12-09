import { firebaseConfig } from "./firebase-config.js";
import { PRESET_ICONS, DEFAULT_ICON_KEY, renderHabitLogo } from "./icons.js?v=4";

const FIREBASE_VERSION = "11.6.0";
const DEMO_STORAGE_KEY = "habitpulse_demo_v1";

function getCurrentMonthKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getCurrentDayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMonthLabel(monthKey) {
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function formatPoints(value) {
  if (value > 0) return `+${value}`;
  return String(value);
}

function emptyMonthRecord(monthKey) {
  return {
    monthKey,
    totalScore: 0,
    positiveTotal: 0,
    negativeTotal: 0,
    tapCount: 0,
    dailyTotals: {},
    habitTotals: {}
  };
}

function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig &&
      firebaseConfig.apiKey &&
      !firebaseConfig.apiKey.startsWith("YOUR_") &&
      firebaseConfig.projectId &&
      !firebaseConfig.projectId.startsWith("YOUR_")
  );
}

/**
 * Local demo storage backend so the user can test all features before configuring Firebase.
 */
class DemoStore {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore corrupt local data and reset below.
    }
    const seed = {
      habits: [
        { id: "demo-1", name: "Workout", points: 10, presetIcon: "dumbbell", order: 0 },
        { id: "demo-2", name: "Read 20 mins", points: 5, presetIcon: "book", order: 1 },
        { id: "demo-3", name: "Junk Food", points: -10, presetIcon: "cross", order: 2 }
      ],
      months: {},
      logs: {}
    };
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }

  save() {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(this.data));
  }

  async getHabits() {
    return [...this.data.habits].sort((a, b) => a.order - b.order);
  }

  async saveHabit(habit) {
    if (habit.id) {
      const idx = this.data.habits.findIndex((h) => h.id === habit.id);
      if (idx !== -1) this.data.habits[idx] = { ...this.data.habits[idx], ...habit };
    } else {
      const maxOrder = this.data.habits.reduce((m, h) => Math.max(m, h.order ?? 0), -1);
      this.data.habits.push({
        id: `habit-${Date.now()}`,
        name: habit.name,
        points: habit.points,
        iconType: habit.iconType || "preset",
        presetIcon: habit.presetIcon,
        customIconDataUrl: habit.customIconDataUrl || null,
        order: maxOrder + 1
      });
    }
    this.save();
  }

  async deleteHabit(habitId) {
    this.data.habits = this.data.habits.filter((h) => h.id !== habitId);
    this.save();
  }

  async swapHabitOrder(idA, idB) {
    const a = this.data.habits.find((h) => h.id === idA);
    const b = this.data.habits.find((h) => h.id === idB);
    if (!a || !b) return;
    [a.order, b.order] = [b.order, a.order];
    this.save();
  }

  async getMonthData(monthKey) {
    const summary = this.data.months[monthKey] || emptyMonthRecord(monthKey);
    const logs = [...(this.data.logs[monthKey] || [])].slice(0, 25);
    return { summary, logs };
  }

  async getAllMonths() {
    return Object.values(this.data.months).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }

  async logTap(monthKey, habit) {
    const dayKey = getCurrentDayKey();
    const summary = this.data.months[monthKey] || emptyMonthRecord(monthKey);
    summary.totalScore += habit.points;
    if (habit.points > 0) summary.positiveTotal += habit.points;
    if (habit.points < 0) summary.negativeTotal += habit.points;
    summary.tapCount += 1;
    summary.dailyTotals = { ...(summary.dailyTotals || {}) };
    summary.dailyTotals[dayKey] = (summary.dailyTotals[dayKey] || 0) + habit.points;

    const prevHabit = summary.habitTotals[habit.id] || { count: 0, score: 0, name: habit.name };
    summary.habitTotals[habit.id] = {
      name: habit.name,
      count: prevHabit.count + 1,
      score: prevHabit.score + habit.points
    };
    this.data.months[monthKey] = summary;

    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      habitId: habit.id,
      habitName: habit.name,
      points: habit.points,
      dayKey,
      createdAtMs: Date.now()
    };
    const logs = this.data.logs[monthKey] || [];
    logs.unshift(entry);
    this.data.logs[monthKey] = logs;
    this.save();
    return entry;
  }

  async undoLog(monthKey, logEntry) {
    const logs = this.data.logs[monthKey] || [];
    const idx = logs.findIndex((item) => item.id === logEntry.id);
    if (idx === -1) return;

    logs.splice(idx, 1);
    const summary = this.data.months[monthKey] || emptyMonthRecord(monthKey);
    const entryDayKey = logEntry.dayKey || getCurrentDayKey(new Date(logEntry.createdAtMs));
    summary.totalScore -= logEntry.points;
    if (logEntry.points > 0) summary.positiveTotal -= logEntry.points;
    if (logEntry.points < 0) summary.negativeTotal -= logEntry.points;
    summary.tapCount = Math.max(0, summary.tapCount - 1);
    summary.dailyTotals = { ...(summary.dailyTotals || {}) };
    if (typeof summary.dailyTotals[entryDayKey] === "number") {
      summary.dailyTotals[entryDayKey] -= logEntry.points;
    }

    const prevHabit = summary.habitTotals[logEntry.habitId];
    if (prevHabit) {
      prevHabit.count = Math.max(0, prevHabit.count - 1);
      prevHabit.score -= logEntry.points;
    }

    this.data.months[monthKey] = summary;
    this.data.logs[monthKey] = logs;
    this.save();
  }
}

/**
 * Cloud Firestore backend scoped to the signed-in user.
 */
class FirebaseStore {
  constructor(fs, db, uid) {
    this.fs = fs;
    this.db = db;
    this.uid = uid;
  }

  habitsCol() {
    return this.fs.collection(this.db, "users", this.uid, "habits");
  }

  monthsCol() {
    return this.fs.collection(this.db, "users", this.uid, "months");
  }

  monthDoc(monthKey) {
    return this.fs.doc(this.db, "users", this.uid, "months", monthKey);
  }

  logsCol(monthKey) {
    return this.fs.collection(this.db, "users", this.uid, "months", monthKey, "logs");
  }

  async getHabits() {
    const snap = await this.fs.getDocs(this.habitsCol());
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((h) => !h.archived)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  async saveHabit(habit) {
    if (habit.id) {
      const ref = this.fs.doc(this.db, "users", this.uid, "habits", habit.id);
      await this.fs.updateDoc(ref, {
        name: habit.name,
        points: habit.points,
        iconType: habit.iconType || "preset",
        presetIcon: habit.presetIcon,
        customIconDataUrl: habit.customIconDataUrl || null,
        updatedAt: this.fs.serverTimestamp()
      });
      return;
    }

    const existing = await this.getHabits();
    const maxOrder = existing.reduce((m, h) => Math.max(m, h.order ?? 0), -1);
    await this.fs.addDoc(this.habitsCol(), {
      name: habit.name,
      points: habit.points,
      iconType: habit.iconType || "preset",
      presetIcon: habit.presetIcon,
      customIconDataUrl: habit.customIconDataUrl || null,
      order: maxOrder + 1,
      archived: false,
      createdAt: this.fs.serverTimestamp()
    });
  }

  async deleteHabit(habitId) {
    const ref = this.fs.doc(this.db, "users", this.uid, "habits", habitId);
    await this.fs.deleteDoc(ref);
  }

  async swapHabitOrder(idA, idB, orderA, orderB) {
    const batch = this.fs.writeBatch(this.db);
    batch.update(this.fs.doc(this.db, "users", this.uid, "habits", idA), { order: orderB });
    batch.update(this.fs.doc(this.db, "users", this.uid, "habits", idB), { order: orderA });
    await batch.commit();
  }

  async getMonthData(monthKey) {
    const summarySnap = await this.fs.getDoc(this.monthDoc(monthKey));
    const summary = summarySnap.exists()
      ? { ...emptyMonthRecord(monthKey), ...summarySnap.data() }
      : emptyMonthRecord(monthKey);

    const q = this.fs.query(
      this.logsCol(monthKey),
      this.fs.orderBy("createdAtMs", "desc"),
      this.fs.limit(25)
    );
    const logsSnap = await this.fs.getDocs(q);
    const logs = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return { summary, logs };
  }

  async getAllMonths() {
    const snap = await this.fs.getDocs(this.monthsCol());
    return snap.docs
      .map((d) => ({ monthKey: d.id, ...d.data() }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }

  async logTap(monthKey, habit) {
    const monthRef = this.monthDoc(monthKey);
    const newLogRef = this.fs.doc(this.logsCol(monthKey));
    const dayKey = getCurrentDayKey();
    const entry = {
      id: newLogRef.id,
      habitId: habit.id,
      habitName: habit.name,
      points: habit.points,
      dayKey,
      createdAtMs: Date.now()
    };

    await this.fs.runTransaction(this.db, async (tx) => {
      const snap = await tx.get(monthRef);
      const current = snap.exists()
        ? { ...emptyMonthRecord(monthKey), ...snap.data() }
        : emptyMonthRecord(monthKey);

      const dailyTotals = { ...(current.dailyTotals || {}) };
      dailyTotals[dayKey] = (dailyTotals[dayKey] || 0) + habit.points;

      const habitTotals = { ...(current.habitTotals || {}) };
      const prev = habitTotals[habit.id] || { count: 0, score: 0, name: habit.name };
      habitTotals[habit.id] = {
        name: habit.name,
        count: prev.count + 1,
        score: prev.score + habit.points
      };

      tx.set(monthRef, {
        monthKey,
        totalScore: current.totalScore + habit.points,
        positiveTotal: current.positiveTotal + (habit.points > 0 ? habit.points : 0),
        negativeTotal: current.negativeTotal + (habit.points < 0 ? habit.points : 0),
        tapCount: current.tapCount + 1,
        dailyTotals,
        habitTotals,
        updatedAt: this.fs.serverTimestamp()
      });

      tx.set(newLogRef, {
        habitId: entry.habitId,
        habitName: entry.habitName,
        points: entry.points,
        dayKey: entry.dayKey,
        createdAtMs: entry.createdAtMs
      });
    });

    return entry;
  }

  async undoLog(monthKey, logEntry) {
    const monthRef = this.monthDoc(monthKey);
    const logRef = this.fs.doc(this.db, "users", this.uid, "months", monthKey, "logs", logEntry.id);

    await this.fs.runTransaction(this.db, async (tx) => {
      const [logSnap, monthSnap] = await Promise.all([tx.get(logRef), tx.get(monthRef)]);
      if (!logSnap.exists() || !monthSnap.exists()) return;

      const current = { ...emptyMonthRecord(monthKey), ...monthSnap.data() };
      const entryDayKey = logEntry.dayKey || getCurrentDayKey(new Date(logEntry.createdAtMs));
      const dailyTotals = { ...(current.dailyTotals || {}) };
      if (typeof dailyTotals[entryDayKey] === "number") {
        dailyTotals[entryDayKey] -= logEntry.points;
      }

      const habitTotals = { ...(current.habitTotals || {}) };
      const prev = habitTotals[logEntry.habitId];
      if (prev) {
        habitTotals[logEntry.habitId] = {
          ...prev,
          count: Math.max(0, prev.count - 1),
          score: prev.score - logEntry.points
        };
      }

      tx.update(monthRef, {
        totalScore: current.totalScore - logEntry.points,
        positiveTotal: current.positiveTotal - (logEntry.points > 0 ? logEntry.points : 0),
        negativeTotal: current.negativeTotal - (logEntry.points < 0 ? logEntry.points : 0),
        tapCount: Math.max(0, current.tapCount - 1),
        dailyTotals,
        habitTotals,
        updatedAt: this.fs.serverTimestamp()
      });
      tx.delete(logRef);
    });
  }
}

/* Application State & DOM Elements */
const state = {
  store: null,
  isDemo: false,
  selectedMonthKey: getCurrentMonthKey(),
  scoreViewMode: "day",
  habits: [],
  monthSummary: emptyMonthRecord(getCurrentMonthKey()),
  monthLogs: [],
  lastLoggedEntry: null,
  pointSign: 1,
  selectedPresetIcon: DEFAULT_ICON_KEY,
  customIconDataUrl: null,
  toastTimer: null
};

const MAX_ICON_FILE_BYTES = 8 * 1024 * 1024;
const ICON_SIZE = 128;

const els = {
  authView: document.getElementById("authView"),
  appView: document.getElementById("appView"),
  configNotice: document.getElementById("configNotice"),
  googleSignInBtn: document.getElementById("googleSignInBtn"),
  demoModeBtn: document.getElementById("demoModeBtn"),
  authError: document.getElementById("authError"),
  demoBanner: document.getElementById("demoBanner"),
  signOutBtn: document.getElementById("signOutBtn"),
  scoreBoxBtn: document.getElementById("scoreBoxBtn"),
  scoreCaption: document.getElementById("scoreCaption"),
  monthlyScoreValue: document.getElementById("monthlyScoreValue"),
  pastMonthNotice: document.getElementById("pastMonthNotice"),
  pastMonthLabel: document.getElementById("pastMonthLabel"),
  jumpCurrentMonthBtn: document.getElementById("jumpCurrentMonthBtn"),
  habitsGrid: document.getElementById("habitsGrid"),
  emptyHabitsState: document.getElementById("emptyHabitsState"),
  openSettingsBtn: document.getElementById("openSettingsBtn"),
  settingsModal: document.getElementById("settingsModal"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  habitForm: document.getElementById("habitForm"),
  formModeTitle: document.getElementById("formModeTitle"),
  cancelEditBtn: document.getElementById("cancelEditBtn"),
  editingHabitId: document.getElementById("editingHabitId"),
  habitNameInput: document.getElementById("habitNameInput"),
  signPlusBtn: document.getElementById("signPlusBtn"),
  signMinusBtn: document.getElementById("signMinusBtn"),
  habitPointsInput: document.getElementById("habitPointsInput"),
  logoPreview: document.getElementById("logoPreview"),
  presetIconGrid: document.getElementById("presetIconGrid"),
  uploadLogoBtn: document.getElementById("uploadLogoBtn"),
  clearCustomLogoBtn: document.getElementById("clearCustomLogoBtn"),
  logoFileInput: document.getElementById("logoFileInput"),
  logoUploadHint: document.getElementById("logoUploadHint"),
  saveHabitBtn: document.getElementById("saveHabitBtn"),
  manageHabitsList: document.getElementById("manageHabitsList"),
  emptyManageText: document.getElementById("emptyManageText"),
  openHistoryBtn: document.getElementById("openHistoryBtn"),
  historyModal: document.getElementById("historyModal"),
  closeHistoryBtn: document.getElementById("closeHistoryBtn"),
  historyList: document.getElementById("historyList"),
  emptyHistoryText: document.getElementById("emptyHistoryText"),
  toast: document.getElementById("toast"),
  toastText: document.getElementById("toastText"),
  toastUndoBtn: document.getElementById("toastUndoBtn")
};

let firebaseAuthModule = null;
let firebaseAuthInstance = null;
let firebaseInitPromise = null;

function showToast(message, undoEntry = null, isError = false) {
  state.lastLoggedEntry = undoEntry;
  els.toastText.textContent = message;
  els.toastUndoBtn.classList.toggle("hidden", !undoEntry);
  els.toast.classList.toggle("toast-error", isError);
  els.toast.classList.remove("hidden");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.classList.add("hidden");
    state.lastLoggedEntry = null;
  }, isError ? 5000 : 3000);
}

function showAuthError(msg) {
  if (!msg) {
    els.authError.classList.add("hidden");
    els.authError.textContent = "";
    return;
  }
  els.authError.textContent = msg;
  els.authError.classList.remove("hidden");
}

function hideSplash() {
  const splash = document.getElementById("splash");
  if (!splash) return;
  splash.classList.add("splash-hide");
  setTimeout(() => splash.remove(), 450);
}

function showView(view) {
  els.authView.classList.toggle("hidden", view !== "auth");
  els.appView.classList.toggle("hidden", view !== "app");
  hideSplash();
}

async function refreshData() {
  if (!state.store) return;
  const [habits, monthData] = await Promise.all([
    state.store.getHabits(),
    state.store.getMonthData(state.selectedMonthKey)
  ]);
  state.habits = habits;
  state.monthSummary = monthData.summary;
  state.monthLogs = monthData.logs;
  renderAll();
}

function getTodayScore() {
  const todayKey = getCurrentDayKey();
  const stored = state.monthSummary.dailyTotals?.[todayKey];
  if (typeof stored === "number") return stored;

  return state.monthLogs
    .filter((log) => (log.dayKey || getCurrentDayKey(new Date(log.createdAtMs))) === todayKey)
    .reduce((sum, log) => sum + (log.points || 0), 0);
}

function renderAll() {
  renderCounter();
  renderHabitsGrid();
  renderManageHabitsList();
}

function renderCounter(animateBump = false) {
  const activeMonthKey = getCurrentMonthKey();
  const isCurrent = state.selectedMonthKey === activeMonthKey;
  const displayScore = !isCurrent || state.scoreViewMode === "month"
    ? state.monthSummary.totalScore
    : getTodayScore();

  if (!isCurrent) {
    els.scoreCaption.textContent = `${formatMonthLabel(state.selectedMonthKey)} · Final`;
    els.pastMonthLabel.textContent = `Viewing ${formatMonthLabel(state.selectedMonthKey)}`;
    els.pastMonthNotice.classList.remove("hidden");
  } else {
    els.pastMonthNotice.classList.add("hidden");
    els.scoreCaption.textContent = state.scoreViewMode === "day"
      ? "Today"
      : formatMonthLabel(state.selectedMonthKey);
  }

  els.monthlyScoreValue.textContent = formatPoints(displayScore);
  els.monthlyScoreValue.className = `score-value${animateBump ? " bump" : ""}`;
  if (animateBump) {
    setTimeout(() => els.monthlyScoreValue.classList.remove("bump"), 180);
  }
}

function renderHabitsGrid() {
  const isCurrent = state.selectedMonthKey === getCurrentMonthKey();
  els.habitsGrid.innerHTML = "";
  els.emptyHabitsState.classList.toggle("hidden", state.habits.length > 0);

  for (const habit of state.habits) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "habit-card";
    card.disabled = !isCurrent;

    const logoBox = document.createElement("div");
    logoBox.className = "habit-logo";
    renderHabitLogo(logoBox, habit);

    const nameEl = document.createElement("div");
    nameEl.className = "habit-name";
    nameEl.textContent = habit.name;

    const badge = document.createElement("span");
    badge.className = `habit-points-badge ${habit.points >= 0 ? "positive" : "negative"}`;
    badge.textContent = formatPoints(habit.points);

    const habitStat = state.monthSummary.habitTotals?.[habit.id];
    const subscore = document.createElement("div");
    subscore.className = "habit-subscore";
    subscore.textContent = habitStat && habitStat.count > 0
      ? `${habitStat.count}× · ${formatPoints(habitStat.score)} pts`
      : "0× this month";

    card.append(logoBox, nameEl, badge, subscore);
    card.addEventListener("click", () => handleTapHabit(habit));
    els.habitsGrid.appendChild(card);
  }
}

function renderManageHabitsList() {
  els.manageHabitsList.innerHTML = "";
  els.emptyManageText.classList.toggle("hidden", state.habits.length > 0);

  state.habits.forEach((habit, index) => {
    const li = document.createElement("li");
    li.className = "manage-item";

    const left = document.createElement("div");
    left.className = "manage-item-left";

    const thumb = document.createElement("div");
    thumb.className = "manage-thumb";
    renderHabitLogo(thumb, habit);

    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = habit.name;
    const pts = document.createElement("span");
    pts.className = "muted-text";
    pts.style.marginLeft = "8px";
    pts.textContent = `${formatPoints(habit.points)} pts`;
    info.append(title, pts);

    left.append(thumb, info);

    const actions = document.createElement("div");
    actions.className = "manage-actions";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "icon-btn";
    upBtn.textContent = "↑";
    upBtn.title = "Move up";
    upBtn.disabled = index === 0;
    upBtn.addEventListener("click", () => handleReorder(index, index - 1));

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "icon-btn";
    downBtn.textContent = "↓";
    downBtn.title = "Move down";
    downBtn.disabled = index === state.habits.length - 1;
    downBtn.addEventListener("click", () => handleReorder(index, index + 1));

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-outline btn-sm";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEditHabit(habit));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-outline btn-sm";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => handleDeleteHabit(habit));

    actions.append(upBtn, downBtn, editBtn, delBtn);
    li.append(left, actions);
    els.manageHabitsList.appendChild(li);
  });
}

function renderPresetGrid() {
  els.presetIconGrid.innerHTML = "";
  for (const [key, icon] of Object.entries(PRESET_ICONS)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-option";
    if (state.selectedPresetIcon === key) {
      btn.classList.add("selected");
    }
    btn.title = icon.label;
    btn.innerHTML = icon.svg;
    btn.addEventListener("click", () => {
      state.selectedPresetIcon = key;
      state.customIconDataUrl = null;
      updateLogoPreview();
      renderPresetGrid();
    });
    els.presetIconGrid.appendChild(btn);
  }
}

function updateLogoPreview() {
  const isCustom = Boolean(state.customIconDataUrl);
  renderHabitLogo(els.logoPreview, {
    iconType: isCustom ? "custom" : "preset",
    customIconDataUrl: state.customIconDataUrl,
    presetIcon: state.selectedPresetIcon,
    name: "Preview"
  });
  els.clearCustomLogoBtn.classList.toggle("hidden", !isCustom);
  els.logoUploadHint.classList.toggle("hidden", !isCustom);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That file is not a supported image."));
    img.src = src;
  });
}

/**
 * Reads a user-selected image and downsizes it to a 128x128 transparent PNG
 * data URL, small enough to store directly on the habit document.
 */
async function createResizedIconDataUrl(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file.");
  }
  if (file.size > MAX_ICON_FILE_BYTES) {
    throw new Error("That image is too large (max 8 MB).");
  }

  const img = await loadImage(await readFileAsDataUrl(file));
  if (!img.width || !img.height) {
    throw new Error("That image could not be read.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext("2d");
  const scale = Math.min(ICON_SIZE / img.width, ICON_SIZE / img.height);
  const drawW = Math.max(1, Math.round(img.width * scale));
  const drawH = Math.max(1, Math.round(img.height * scale));
  const dx = Math.round((ICON_SIZE - drawW) / 2);
  const dy = Math.round((ICON_SIZE - drawH) / 2);

  ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, dx, dy, drawW, drawH);

  return canvas.toDataURL("image/png");
}

function setPointSign(sign) {
  state.pointSign = sign;
  els.signPlusBtn.classList.toggle("active-sign", sign > 0);
  els.signMinusBtn.classList.toggle("active-sign", sign < 0);
}

function resetHabitForm() {
  els.editingHabitId.value = "";
  els.habitNameInput.value = "";
  els.habitPointsInput.value = "10";
  setPointSign(1);
  state.selectedPresetIcon = DEFAULT_ICON_KEY;
  state.customIconDataUrl = null;
  els.formModeTitle.textContent = "Create Custom Button";
  els.saveHabitBtn.textContent = "Add Button";
  els.cancelEditBtn.classList.add("hidden");
  updateLogoPreview();
  renderPresetGrid();
}

function startEditHabit(habit) {
  els.editingHabitId.value = habit.id;
  els.habitNameInput.value = habit.name;
  setPointSign(habit.points < 0 ? -1 : 1);
  els.habitPointsInput.value = String(Math.abs(habit.points));
  state.selectedPresetIcon = PRESET_ICONS[habit.presetIcon] ? habit.presetIcon : DEFAULT_ICON_KEY;
  state.customIconDataUrl = habit.iconType === "custom" && habit.customIconDataUrl
    ? habit.customIconDataUrl
    : null;
  els.formModeTitle.textContent = `Edit "${habit.name}"`;
  els.saveHabitBtn.textContent = "Save Changes";
  els.cancelEditBtn.classList.remove("hidden");
  updateLogoPreview();
  renderPresetGrid();
  els.habitNameInput.focus();
}

async function handleTapHabit(habit) {
  if (state.selectedMonthKey !== getCurrentMonthKey()) return;
  try {
    const logged = await state.store.logTap(state.selectedMonthKey, habit);
    await refreshData();
    renderCounter(true);
    showToast(`${habit.name}: ${formatPoints(habit.points)}`, logged);
  } catch (err) {
    showToast(err?.message || "Could not save that tap. Please try again.", null, true);
  }
}

async function handleUndoLog(logEntry) {
  if (!logEntry) return;
  try {
    await state.store.undoLog(state.selectedMonthKey, logEntry);
    await refreshData();
    renderCounter(true);
    showToast(`Undid ${logEntry.habitName} (${formatPoints(logEntry.points)})`);
  } catch (err) {
    showToast(err?.message || "Could not undo that tap. Please try again.", null, true);
  }
}

async function handleDeleteHabit(habit) {
  if (!confirm(`Delete "${habit.name}" button? Past monthly scores will still be kept.`)) return;
  try {
    await state.store.deleteHabit(habit.id);
    if (els.editingHabitId.value === habit.id) resetHabitForm();
    await refreshData();
    showToast(`Deleted "${habit.name}"`);
  } catch (err) {
    showToast(err?.message || "Could not delete that button. Please try again.", null, true);
  }
}

async function handleReorder(indexA, indexB) {
  const a = state.habits[indexA];
  const b = state.habits[indexB];
  if (!a || !b) return;
  try {
    await state.store.swapHabitOrder(a.id, b.id, a.order, b.order);
    await refreshData();
  } catch (err) {
    showToast(err?.message || "Could not reorder buttons. Please try again.", null, true);
  }
}

async function openHistoryModal() {
  els.historyModal.classList.remove("hidden");
  els.historyList.innerHTML = "";
  let months;
  try {
    months = await state.store.getAllMonths();
  } catch (err) {
    showToast(err?.message || "Could not load history.", null, true);
    return;
  }
  const currentKey = getCurrentMonthKey();

  // Ensure current month appears even before the first tap.
  if (!months.some((m) => m.monthKey === currentKey)) {
    months.unshift(emptyMonthRecord(currentKey));
  }

  els.emptyHistoryText.classList.toggle("hidden", months.length > 0);
  for (const month of months) {
    const li = document.createElement("li");
    li.className = "history-item";

    const left = document.createElement("div");
    const title = document.createElement("div");
    title.className = "history-month-name";
    title.textContent = formatMonthLabel(month.monthKey) +
      (month.monthKey === currentKey ? " (Current)" : "");

    const meta = document.createElement("div");
    meta.className = "history-meta";
    meta.textContent = `${month.tapCount} taps · +${month.positiveTotal} earned · ${month.negativeTotal} penalties`;
    left.append(title, meta);

    const score = document.createElement("div");
    const cls = month.totalScore > 0 ? "positive" : month.totalScore < 0 ? "negative" : "";
    score.className = `history-score ${cls}`;
    score.textContent = formatPoints(month.totalScore);

    li.append(left, score);
    li.addEventListener("click", async () => {
      state.selectedMonthKey = month.monthKey;
      els.historyModal.classList.add("hidden");
      await refreshData();
    });
    els.historyList.appendChild(li);
  }
}

async function startDemoMode() {
  state.isDemo = true;
  state.store = new DemoStore();
  state.selectedMonthKey = getCurrentMonthKey();
  state.scoreViewMode = "day";
  els.demoBanner.classList.remove("hidden");
  els.signOutBtn.textContent = "Exit demo";
  showView("app");
  await refreshData();
}

async function initFirebase() {
  if (!isFirebaseConfigured()) {
    els.configNotice.classList.remove("hidden");
    els.googleSignInBtn.disabled = true;
    els.googleSignInBtn.style.opacity = "0.55";
    showView("auth");
    return;
  }

  const [{ initializeApp }, authMod, fsMod] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`)
  ]);

  const app = initializeApp(firebaseConfig);
  firebaseAuthModule = authMod;
  firebaseAuthInstance = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);

  authMod.onAuthStateChanged(firebaseAuthInstance, async (user) => {
    if (!user) {
      state.store = null;
      showView("auth");
      return;
    }

    state.isDemo = false;
    state.store = new FirebaseStore(fsMod, db, user.uid);
    state.selectedMonthKey = getCurrentMonthKey();
    state.scoreViewMode = "day";
    els.demoBanner.classList.add("hidden");
    els.signOutBtn.textContent = "Sign out";

    showView("app");
    await refreshData();
  });
}

function bindEvents() {
  els.googleSignInBtn.addEventListener("click", async () => {
    showAuthError("");
    els.googleSignInBtn.disabled = true;
    els.googleSignInBtn.textContent = "Opening Google Sign-In...";
    try {
      if (firebaseInitPromise) await firebaseInitPromise;
      if (!firebaseAuthInstance || !firebaseAuthModule) {
        showAuthError("Firebase is not ready yet. Please refresh the page and check firebase-config.js.");
        return;
      }
      const provider = new firebaseAuthModule.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await firebaseAuthModule.signInWithPopup(firebaseAuthInstance, provider);
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/popup-blocked") {
        showAuthError(
          "The sign-in popup was blocked. Please allow popups for this site or open it in Chrome/Edge and click Continue with Google again."
        );
      } else if (code === "auth/popup-closed-by-user") {
        showAuthError("Sign-in window was closed before completing login.");
      } else if (code === "auth/unauthorized-domain") {
        showAuthError(
          `Add "${window.location.hostname}" under Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === "auth/operation-not-allowed") {
        showAuthError("Enable the Google provider under Firebase Console → Authentication → Sign-in method.");
      } else {
        showAuthError(err?.message || "Google Sign-In failed.");
      }
    } finally {
      els.googleSignInBtn.disabled = false;
      els.googleSignInBtn.textContent = "Continue with Google";
    }
  });

  els.demoModeBtn.addEventListener("click", startDemoMode);

  els.signOutBtn.addEventListener("click", async () => {
    if (state.isDemo) {
      state.isDemo = false;
      state.store = null;
      showView("auth");
      return;
    }
    if (firebaseAuthInstance && firebaseAuthModule) {
      await firebaseAuthModule.signOut(firebaseAuthInstance);
    }
  });

  els.scoreBoxBtn.addEventListener("click", () => {
    if (state.selectedMonthKey !== getCurrentMonthKey()) return;
    state.scoreViewMode = state.scoreViewMode === "day" ? "month" : "day";
    renderCounter(true);
  });

  els.jumpCurrentMonthBtn.addEventListener("click", async () => {
    state.selectedMonthKey = getCurrentMonthKey();
    state.scoreViewMode = "day";
    await refreshData();
  });

  els.toastUndoBtn.addEventListener("click", async () => {
    const entry = state.lastLoggedEntry;
    if (!entry) return;
    els.toast.classList.add("hidden");
    state.lastLoggedEntry = null;
    await handleUndoLog(entry);
  });

  els.openSettingsBtn.addEventListener("click", () => {
    resetHabitForm();
    els.settingsModal.classList.remove("hidden");
  });

  els.closeSettingsBtn.addEventListener("click", () => {
    els.settingsModal.classList.add("hidden");
  });

  els.settingsModal.addEventListener("click", (e) => {
    if (e.target === els.settingsModal) els.settingsModal.classList.add("hidden");
  });

  els.openHistoryBtn.addEventListener("click", openHistoryModal);
  els.closeHistoryBtn.addEventListener("click", () => els.historyModal.classList.add("hidden"));
  els.historyModal.addEventListener("click", (e) => {
    if (e.target === els.historyModal) els.historyModal.classList.add("hidden");
  });

  els.signPlusBtn.addEventListener("click", () => setPointSign(1));
  els.signMinusBtn.addEventListener("click", () => setPointSign(-1));
  els.cancelEditBtn.addEventListener("click", resetHabitForm);

  els.uploadLogoBtn.addEventListener("click", () => els.logoFileInput.click());

  els.logoFileInput.addEventListener("change", async () => {
    const file = els.logoFileInput.files?.[0];
    // Reset so choosing the same file again still fires "change".
    els.logoFileInput.value = "";
    if (!file) return;

    els.uploadLogoBtn.disabled = true;
    els.uploadLogoBtn.textContent = "Processing...";
    try {
      state.customIconDataUrl = await createResizedIconDataUrl(file);
      updateLogoPreview();
    } catch (err) {
      showToast(err?.message || "Could not process that image.", null, true);
    } finally {
      els.uploadLogoBtn.disabled = false;
      els.uploadLogoBtn.textContent = "Upload image";
    }
  });

  els.clearCustomLogoBtn.addEventListener("click", () => {
    state.customIconDataUrl = null;
    updateLogoPreview();
    renderPresetGrid();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    els.settingsModal.classList.add("hidden");
    els.historyModal.classList.add("hidden");
  });

  els.habitForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.store) return;

    const name = els.habitNameInput.value.trim();
    const rawMagnitude = Math.abs(parseInt(els.habitPointsInput.value, 10));
    if (!name || !rawMagnitude) return;

    const points = state.pointSign * rawMagnitude;
    const habitId = els.editingHabitId.value || null;
    const customIconDataUrl = state.customIconDataUrl;
    const iconType = customIconDataUrl ? "custom" : "preset";

    els.saveHabitBtn.disabled = true;
    try {
      await state.store.saveHabit({
        id: habitId,
        name,
        points,
        iconType,
        presetIcon: state.selectedPresetIcon,
        customIconDataUrl
      });

      resetHabitForm();
      await refreshData();
      showToast(habitId ? `Updated "${name}"` : `Added "${name}"`);
    } catch (err) {
      showToast(err?.message || "Could not save that button. Please try again.", null, true);
    } finally {
      els.saveHabitBtn.disabled = false;
    }
  });
}

bindEvents();
resetHabitForm();
firebaseInitPromise = initFirebase().catch((err) => {
  showAuthError(err?.message || "Could not connect to Firebase. Please refresh and try again.");
  showView("auth");
});
// Safety net in case initialization hangs.
setTimeout(hideSplash, 6000);
