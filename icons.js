export const PRESET_ICONS = {
  alarm: {
    label: "Alarm",
    svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="6.8" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M4.5 8.9A3.2 3.2 0 0 1 8.9 4.5Z" fill="currentColor"/><path d="M15.1 4.5A3.2 3.2 0 0 1 19.5 8.9Z" fill="currentColor"/><path d="M7.2 18.2l-1.9 2.3M16.8 18.2l1.9 2.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M12 8.8V13l2.9-2.1" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  },
  cross: {
    label: "Cross",
    svg: `<svg viewBox="0 0 24 24"><path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round"/></svg>`
  },
  check: {
    label: "Check",
    svg: `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.8 4.8L19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  },
  dumbbell: {
    label: "Workout",
    svg: `<svg viewBox="0 0 24 24"><rect x="5" y="10.8" width="14" height="2.4" rx="1" fill="currentColor"/><rect x="1.8" y="6" width="3.1" height="12" rx="1.5" fill="currentColor"/><rect x="5.5" y="6" width="3.1" height="12" rx="1.5" fill="currentColor"/><rect x="15.4" y="6" width="3.1" height="12" rx="1.5" fill="currentColor"/><rect x="19.1" y="6" width="3.1" height="12" rx="1.5" fill="currentColor"/></svg>`
  },
  book: {
    label: "Notebook",
    svg: `<svg viewBox="0 0 24 24"><path d="M7.2 4.3h8.8a2 2 0 0 1 2 2v11.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><path fill="currentColor" fill-rule="evenodd" d="M7 5.3h8.4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Zm1.4 8.2a.7.7 0 0 0-.7.7v3.2c0 .4.3.7.7.7h5.6a.7.7 0 0 0 .7-.7v-3.2a.7.7 0 0 0-.7-.7H8.4Z"/><rect x="8.9" y="14.8" width="4.6" height="0.9" rx="0.45" fill="currentColor"/><rect x="8.9" y="16.4" width="4.6" height="0.9" rx="0.45" fill="currentColor"/></svg>`
  },
  person: {
    label: "Person",
    svg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="7.4" r="3.6" fill="currentColor"/><path d="M4.8 20v-2.6a4.8 4.8 0 0 1 4.8-4.8h4.8a4.8 4.8 0 0 1 4.8 4.8V20H4.8Z" fill="currentColor"/></svg>`
  },
  pencil: {
    label: "Pencil",
    svg: `<svg viewBox="0 0 24 24"><g transform="rotate(45 12 12)"><path d="M9.6 6.2V4.7a2.4 2.4 0 0 1 4.8 0v1.5H9.6Z" fill="currentColor"/><rect x="9.6" y="7.2" width="4.8" height="8.6" fill="currentColor"/><path d="M9.8 16.5L12 21.2l2.2-4.7H9.8Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M10.9 18.8L12 21.2l1.1-2.4H10.9Z" fill="currentColor"/></g></svg>`
  }
};

export const DEFAULT_ICON_KEY = "check";

/**
 * Renders a habit's logo into a container element.
 *
 * A habit may use either a built-in preset icon or a custom uploaded image
 * (stored as a small data URL in Firestore). Custom images win when present.
 */
export function renderHabitLogo(container, habit = {}) {
  container.innerHTML = "";

  if (habit.iconType === "custom" && habit.customIconDataUrl) {
    const img = document.createElement("img");
    img.src = habit.customIconDataUrl;
    img.alt = habit.name ? `${habit.name} logo` : "Habit logo";
    img.loading = "lazy";
    container.appendChild(img);
    return;
  }

  const icon = PRESET_ICONS[habit.presetIcon] || PRESET_ICONS[DEFAULT_ICON_KEY];
  container.innerHTML = icon.svg;
}
