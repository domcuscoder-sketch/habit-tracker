export const PRESET_ICONS = {
  flame: {
    label: "Streak Flame",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c.5 4-3 6-3 10a4 4 0 0 0 8 0c0-2-1-4-2-5 2 1 4 3.5 4 6.5A7 7 0 1 1 5 13c0-3.5 2.5-6.5 7-11Z"/></svg>`
  },
  dumbbell: {
    label: "Workout",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5h1v11h-1a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 6.5 6.5ZM16.5 6.5h1A1.5 1.5 0 0 1 19 8v8a1.5 1.5 0 0 1-1.5 1.5h-1v-11ZM7.5 12h9M3 9.5v5M21 9.5v5"/></svg>`
  },
  book: {
    label: "Reading",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/></svg>`
  },
  droplet: {
    label: "Hydration",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7s6 6.8 6 11.3a6 6 0 1 1-12 0c0-4.5 6-11.3 6-11.3Z"/></svg>`
  },
  moon: {
    label: "Sleep",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`
  },
  leaf: {
    label: "Healthy Food",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`
  },
  brain: {
    label: "Focus",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A4.5 4.5 0 0 0 5 6.5c0 .4.05.8.15 1.15A4 4 0 0 0 3 11.5a4 4 0 0 0 2.1 3.5A4 4 0 0 0 9 20h1V2h-.5ZM14.5 2A4.5 4.5 0 0 1 19 6.5c0 .4-.05.8-.15 1.15A4 4 0 0 1 21 11.5a4 4 0 0 1-2.1 3.5A4 4 0 0 1 15 20h-1V2h.5Z"/></svg>`
  },
  bolt: {
    label: "Energy",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>`
  },
  heart: {
    label: "Wellness",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`
  },
  phone: {
    label: "Screen Time",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/></svg>`
  },
  burger: {
    label: "Junk Food",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16a8 8 0 0 0-16 0Z"/><path d="M3 15h18"/><path d="M5 19h14a2 2 0 0 0 2-2v-1H3v1a2 2 0 0 0 2 2Z"/></svg>`
  },
  star: {
    label: "Milestone",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
  }
};

export const DEFAULT_ICON_KEY = "flame";

/**
 * Renders a habit's logo (uploaded data URL or built-in preset SVG) into a container element.
 */
export function renderHabitLogo(container, { imageDataUrl, presetIcon }, altText = "Habit logo") {
  container.innerHTML = "";
  if (imageDataUrl) {
    const img = document.createElement("img");
    img.src = imageDataUrl;
    img.alt = altText;
    container.appendChild(img);
    return;
  }

  const icon = PRESET_ICONS[presetIcon] || PRESET_ICONS[DEFAULT_ICON_KEY];
  container.innerHTML = icon.svg;
}
