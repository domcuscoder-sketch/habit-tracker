import { firebaseConfig } from "./firebase-config.js";
import { PRESET_ICONS, DEFAULT_ICON_KEY, renderHabitLogo } from "./icons.js";

const FIREBASE_VERSION = "11.6.0";
const DEMO_STORAGE_KEY = "habitpulse_demo_v1";

function getCurrentMonthKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function shiftMonthKey(monthKey, delta) {
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthKey) {
  const [yearStr, monthStr] = monthKey.split("-");
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function getDaysRemainingLabel(monthKey) {
  const currentKey = getCurrentMonthKey();
  if (monthKey !== currentKey) return "Final monthly record";
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const remaining = lastDay - now.getDate();
  if (remaining === 0) return "Final day of this month";
  return `${remaining} day${remaining === 1 ? "" : "s"} left in month`;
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
 * Resizes an uploaded image into a 128x128 transparent PNG data URL
 * so custom logos stay lightweight inside Firestore without needing paid Storage.
 */
function resizeLogoToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, size, size);

        const scale = Math.min(size / img.width, size / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offsetX = (size - drawW) / 2;
        const offsetY = (size - drawH) / 2;
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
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
        { id: "demo-1", name: "Workout", points: 10, presetIcon: "dumbbell", imageDataUrl: "", order: 0 },
        { id: "demo-2", name: "Read 20 mins", points: 5, presetIcon: "book", imageDataUrl: "", order: 1 },
        { id: "demo-3", name: "Junk Food", points: -10, presetIcon: "burger", imageDataUrl: "", order: 2 }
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
        presetIcon: habit.presetIcon,
        imageDataUrl: habit.imageDataUrl || "",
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
    const summary = this.data.months[monthKey] || emptyMonthRecord(monthKey);
    summary.totalScore += habit.points;
    if (habit.points > 0) summary.positiveTotal += habit.points;
    if (habit.points < 0) summary.negativeTotal += habit.points;
    summary.tapCount += 1;

    const prevHabit = summary.habitTotals[habit.id] || { count: 0, score: 0, name: habit.name };
    summary.habitTotals[habit.id] = {
      name: habit.name,
      count: prevHabit.count + 1,
      score: prevHabit.score + habit.points
    };
    this.data.months[monthKey] = summary;

    const logs = this.data.logs[monthKey] || [];
    logs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      habitId: habit.id,
      habitName: habit.name,
      points: habit.points,
      createdAtMs: Date.now()
    });
    this.data.logs[monthKey] = logs;
    this.save();
  }

  async undoLog(monthKey, logEntry) {
    const logs = this.data.logs[monthKey] || [];
    const idx = logs.findIndex((item) => item.id === logEntry.id);
    if (idx === -1) return;

    logs.splice(idx, 1);
    const summary = this.data.months[monthKey] || emptyMonthRecord(monthKey);
    summary.totalScore -= logEntry.points;
    if (logEntry.points > 0) summary.positiveTotal -= logEntry.points;
    if (logEntry.points < 0) summary.negativeTotal -= logEntry.points;
    summary.tapCount = Math.max(0, summary.tapCount - 1);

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
        presetIcon: habit.presetIcon,
        imageDataUrl: habit.imageDataUrl || "",
        updatedAt: this.fs.serverTimestamp()
      });
      return;
    }

    const existing = await this.getHabits();
    const maxOrder = existing.reduce((m, h) => Math.max(m, h.order ?? 0), -1);
    await this.fs.addDoc(this.habitsCol(), {
      name: habit.name,
      points: habit.points,
      presetIcon: habit.presetIcon,
      imageDataUrl: habit.imageDataUrl || "",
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

    await this.fs.runTransaction(this.db, async (tx) => {
      const snap = await tx.get(monthRef);
      const current = snap.exists()
        ? { ...emptyMonthRecord(monthKey), ...snap.data() }
        : emptyMonthRecord(monthKey);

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
        habitTotals,
        updatedAt: this.fs.serverTimestamp()
      });

      tx.set(newLogRef, {
        habitId: habit.id,
        habitName: habit.name,
        points: habit.points,
        createdAtMs: Date.now()
      });
    });
  }

  async undoLog(monthKey, logEntry) {
    const monthRef = this.monthDoc(monthKey);
    const logRef = this.fs.doc(this.db, "users", this.uid, "months", monthKey, "logs", logEntry.id);

    await this.fs.runTransaction(this.db, async (tx) => {
      const [logSnap, monthSnap] = await Promise.all([tx.get(logRef), tx.get(monthRef)]);
      if (!logSnap.exists() || !monthSnap.exists()) return;

      const current = { ...emptyMonthRecord(monthKey), ...monthSnap.data() };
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
  habits: [],
  monthSummary: emptyMonthRecord(getCurrentMonthKey()),
  monthLogs: [],
  pointSign: 1,
  selectedPresetIcon: DEFAULT_ICON_KEY,
  uploadedImageDataUrl: "",
  toastTimer: null
};

const els = {
  authView: document.getElementById("authView"),
  appView: document.getElementById("appView"),
  configNotice: document.getElementById("configNotice"),
  googleSignInBtn: document.getElementById("googleSignInBtn"),
  demoModeBtn: document.getElementById("demoModeBtn"),
  authError: document.getElementById("authError"),
  demoBanner: document.getElementById("demoBanner"),
  userAvatar: document.getElementById("userAvatar"),
  userLabel: document.getElementById("userLabel"),
  signOutBtn: document.getElementById("signOutBtn"),
  prevMonthBtn: document.getElementById("prevMonthBtn"),
  nextMonthBtn: document.getElementById("nextMonthBtn"),
  currentMonthLabel: document.getElementById("currentMonthLabel"),
  monthStatusBadge: document.getElementById("monthStatusBadge"),
  monthCountdown: document.getElementById("monthCountdown"),
  scoreCaption: document.getElementById("scoreCaption"),
  monthlyScoreValue: document.getElementById("monthlyScoreValue"),
  positiveTotal: document.getElementById("positiveTotal"),
  negativeTotal: document.getElementById("negativeTotal"),
  tapCount: document.getElementById("tapCount"),
  pastMonthNotice: document.getElementById("pastMonthNotice"),
  jumpCurrentMonthBtn: document.getElementById("jumpCurrentMonthBtn"),
  habitsGrid: document.getElementById("habitsGrid"),
  emptyHabitsState: document.getElementById("emptyHabitsState"),
  undoLastBtn: document.getElementById("undoLastBtn"),
  activityList: document.getElementById("activityList"),
  emptyActivityText: document.getElementById("emptyActivityText"),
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
  clearUploadBtn: document.getElementById("clearUploadBtn"),
  logoFileInput: document.getElementById("logoFileInput"),
  presetIconGrid: document.getElementById("presetIconGrid"),
  saveHabitBtn: document.getElementById("saveHabitBtn"),
  manageHabitsList: document.getElementById("manageHabitsList"),
  emptyManageText: document.getElementById("emptyManageText"),
  openHistoryBtn: document.getElementById("openHistoryBtn"),
  historyModal: document.getElementById("historyModal"),
  closeHistoryBtn: document.getElementById("closeHistoryBtn"),
  historyList: document.getElementById("historyList"),
  emptyHistoryText: document.getElementById("emptyHistoryText"),
  toast: document.getElementById("toast")
};

let firebaseAuthModule = null;
let firebaseAuthInstance = null;

function showToast(message, variant = "neutral") {
  els.toast.textContent = message;
  els.toast.className = `toast ${variant}`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2100);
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

function showView(view) {
  els.authView.classList.toggle("hidden", view !== "auth");
  els.appView.classList.toggle("hidden", view !== "app");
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

function renderAll() {
  renderCounter();
  renderHabitsGrid();
  renderActivityList();
  renderManageHabitsList();
}

function renderCounter(animateBump = false) {
  const activeMonthKey = getCurrentMonthKey();
  const isCurrent = state.selectedMonthKey === activeMonthKey;
  const { totalScore, positiveTotal, negativeTotal, tapCount } = state.monthSummary;

  els.currentMonthLabel.textContent = formatMonthLabel(state.selectedMonthKey);
  els.monthStatusBadge.textContent = isCurrent ? "Current Month" : "Closed";
  els.monthStatusBadge.className = `status-badge ${isCurrent ? "active" : "closed"}`;
  els.monthCountdown.textContent = getDaysRemainingLabel(state.selectedMonthKey);
  els.scoreCaption.textContent = isCurrent ? "Current Monthly Score" : "Final Monthly Score";
  els.nextMonthBtn.disabled = isCurrent;
  els.pastMonthNotice.classList.toggle("hidden", isCurrent);

  els.monthlyScoreValue.textContent = formatPoints(totalScore);
  const scoreClass = totalScore > 0 ? "positive" : totalScore < 0 ? "negative" : "neutral";
  els.monthlyScoreValue.className = `score-value ${scoreClass}${animateBump ? " bump" : ""}`;
  if (animateBump) {
    setTimeout(() => els.monthlyScoreValue.classList.remove("bump"), 180);
  }

  els.positiveTotal.textContent = `+${positiveTotal}`;
  els.negativeTotal.textContent = String(negativeTotal);
  els.tapCount.textContent = String(tapCount);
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
    renderHabitLogo(logoBox, habit, habit.name);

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

function renderActivityList() {
  const isCurrent = state.selectedMonthKey === getCurrentMonthKey();
  els.activityList.innerHTML = "";
  els.emptyActivityText.classList.toggle("hidden", state.monthLogs.length > 0);
  els.undoLastBtn.classList.toggle("hidden", !isCurrent || state.monthLogs.length === 0);

  for (const log of state.monthLogs) {
    const li = document.createElement("li");
    li.className = "activity-item";

    const left = document.createElement("div");
    left.className = "activity-left";

    const name = document.createElement("span");
    name.className = "activity-name";
    name.textContent = log.habitName;

    const time = document.createElement("span");
    time.className = "activity-time";
    time.textContent = new Date(log.createdAtMs).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });

    left.append(name, time);

    const right = document.createElement("div");
    right.className = "activity-right";

    const pts = document.createElement("span");
    pts.className = `activity-pts ${log.points >= 0 ? "positive" : "negative"}`;
    pts.textContent = formatPoints(log.points);

    right.appendChild(pts);

    if (isCurrent) {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "btn-link";
      undoBtn.textContent = "Undo";
      undoBtn.addEventListener("click", () => handleUndoLog(log));
      right.appendChild(undoBtn);
    }

    li.append(left, right);
    els.activityList.appendChild(li);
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
    renderHabitLogo(thumb, habit, habit.name);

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
    editBtn.className = "btn btn-surface btn-sm";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEditHabit(habit));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-surface btn-sm btn-danger-text";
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
    if (!state.uploadedImageDataUrl && state.selectedPresetIcon === key) {
      btn.classList.add("selected");
    }
    btn.title = icon.label;
    btn.innerHTML = icon.svg;
    btn.addEventListener("click", () => {
      state.selectedPresetIcon = key;
      state.uploadedImageDataUrl = "";
      els.logoFileInput.value = "";
      updateLogoPreview();
      renderPresetGrid();
    });
    els.presetIconGrid.appendChild(btn);
  }
}

function updateLogoPreview() {
  renderHabitLogo(els.logoPreview, {
    imageDataUrl: state.uploadedImageDataUrl,
    presetIcon: state.selectedPresetIcon
  });
  els.clearUploadBtn.classList.toggle("hidden", !state.uploadedImageDataUrl);
}

function setPointSign(sign) {
  state.pointSign = sign;
  els.signPlusBtn.classList.toggle("active-plus", sign > 0);
  els.signMinusBtn.classList.toggle("active-minus", sign < 0);
}

function resetHabitForm() {
  els.editingHabitId.value = "";
  els.habitNameInput.value = "";
  els.habitPointsInput.value = "10";
  setPointSign(1);
  state.selectedPresetIcon = DEFAULT_ICON_KEY;
  state.uploadedImageDataUrl = "";
  els.logoFileInput.value = "";
  els.formModeTitle.textContent = "Create Custom Habit Button";
  els.saveHabitBtn.textContent = "Add Habit Button";
  els.cancelEditBtn.classList.add("hidden");
  updateLogoPreview();
  renderPresetGrid();
}

function startEditHabit(habit) {
  els.editingHabitId.value = habit.id;
  els.habitNameInput.value = habit.name;
  setPointSign(habit.points < 0 ? -1 : 1);
  els.habitPointsInput.value = String(Math.abs(habit.points));
  state.selectedPresetIcon = habit.presetIcon || DEFAULT_ICON_KEY;
  state.uploadedImageDataUrl = habit.imageDataUrl || "";
  els.formModeTitle.textContent = `Edit "${habit.name}"`;
  els.saveHabitBtn.textContent = "Save Changes";
  els.cancelEditBtn.classList.remove("hidden");
  updateLogoPreview();
  renderPresetGrid();
  els.habitNameInput.focus();
}

async function handleTapHabit(habit) {
  if (state.selectedMonthKey !== getCurrentMonthKey()) return;
  await state.store.logTap(state.selectedMonthKey, habit);
  await refreshData();
  renderCounter(true);
  showToast(
    `${habit.name}: ${formatPoints(habit.points)} pts`,
    habit.points >= 0 ? "positive" : "negative"
  );
}

async function handleUndoLog(logEntry) {
  if (!logEntry) return;
  await state.store.undoLog(state.selectedMonthKey, logEntry);
  await refreshData();
  renderCounter(true);
  showToast(`Undid ${logEntry.habitName} (${formatPoints(logEntry.points)})`);
}

async function handleDeleteHabit(habit) {
  if (!confirm(`Delete "${habit.name}" button? Past monthly scores will still be kept.`)) return;
  await state.store.deleteHabit(habit.id);
  if (els.editingHabitId.value === habit.id) resetHabitForm();
  await refreshData();
  showToast(`Deleted "${habit.name}"`);
}

async function handleReorder(indexA, indexB) {
  const a = state.habits[indexA];
  const b = state.habits[indexB];
  if (!a || !b) return;
  await state.store.swapHabitOrder(a.id, b.id, a.order, b.order);
  await refreshData();
}

async function openHistoryModal() {
  els.historyModal.classList.remove("hidden");
  els.historyList.innerHTML = "";
  const months = await state.store.getAllMonths();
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
  els.demoBanner.classList.remove("hidden");
  els.userAvatar.classList.add("hidden");
  els.userLabel.textContent = "Demo Mode";
  els.signOutBtn.textContent = "Exit Demo";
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
    els.demoBanner.classList.add("hidden");
    els.userLabel.textContent = user.displayName || user.email || "Signed In";
    els.signOutBtn.textContent = "Sign out";

    if (user.photoURL) {
      els.userAvatar.src = user.photoURL;
      els.userAvatar.classList.remove("hidden");
    } else {
      els.userAvatar.classList.add("hidden");
    }

    showView("app");
    await refreshData();
  });
}

function bindEvents() {
  els.googleSignInBtn.addEventListener("click", async () => {
    showAuthError("");
    if (!firebaseAuthInstance || !firebaseAuthModule) return;
    const provider = new firebaseAuthModule.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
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

  els.prevMonthBtn.addEventListener("click", async () => {
    state.selectedMonthKey = shiftMonthKey(state.selectedMonthKey, -1);
    await refreshData();
  });

  els.nextMonthBtn.addEventListener("click", async () => {
    const current = getCurrentMonthKey();
    if (state.selectedMonthKey >= current) return;
    state.selectedMonthKey = shiftMonthKey(state.selectedMonthKey, 1);
    await refreshData();
  });

  els.jumpCurrentMonthBtn.addEventListener("click", async () => {
    state.selectedMonthKey = getCurrentMonthKey();
    await refreshData();
  });

  els.undoLastBtn.addEventListener("click", () => {
    if (state.monthLogs.length > 0) handleUndoLog(state.monthLogs[0]);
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

  els.logoFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.uploadedImageDataUrl = await resizeLogoToDataUrl(file);
      updateLogoPreview();
      renderPresetGrid();
    } catch (err) {
      showToast(err.message || "Could not load image.", "negative");
    }
  });

  els.clearUploadBtn.addEventListener("click", () => {
    state.uploadedImageDataUrl = "";
    els.logoFileInput.value = "";
    updateLogoPreview();
    renderPresetGrid();
  });

  els.habitForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = els.habitNameInput.value.trim();
    const rawMagnitude = Math.abs(parseInt(els.habitPointsInput.value, 10));
    if (!name || !rawMagnitude) return;

    const points = state.pointSign * rawMagnitude;
    const habitId = els.editingHabitId.value || null;

    await state.store.saveHabit({
      id: habitId,
      name,
      points,
      presetIcon: state.selectedPresetIcon,
      imageDataUrl: state.uploadedImageDataUrl
    });

    resetHabitForm();
    await refreshData();
    showToast(habitId ? `Updated "${name}"` : `Added "${name}"`, "positive");
  });
}

bindEvents();
resetHabitForm();
initFirebase();
