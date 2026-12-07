# HabitPulse — Monthly Habit Score Tracker

A static HTML/CSS/JS habit tracker built for **GitHub Pages** and **Firebase** (100% free Spark plan).

## Features
- **Monthly Score Counter**: Tracks your total score for the current month, earned vs. penalty points, and tap count.
- **Monthly History & Final Scores**: Automatically rolls over each calendar month while preserving past months' final scores and per-habit breakdowns in Firebase.
- **Quick-Access Habit Buttons**: Tap any habit button to add (`+`) or subtract (`-`) its fixed points and view each habit's monthly subtotal.
- **Recent Activity & Undo**: One-click undo for accidental taps.
- **Settings & Custom Button Builder**: Create, edit, reorder, and delete buttons with custom names, positive/negative point values, built-in icons, or **your own custom uploaded logos** (automatically resized to 128×128 PNG keeping transparency, stored directly in Firestore).
- **Local Demo Mode**: Test everything in your browser before connecting Firebase.

---

## 1. Free Firebase Setup (5 minutes)

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project (the free **Spark** plan is all you need).
2. **Enable Google Sign-In**:
   - Open **Build -> Authentication -> Sign-in method**.
   - Click **Add new provider -> Google**, enable it, pick a support email, and save.
3. **Create Firestore Database**:
   - Open **Build -> Firestore Database -> Create database**.
   - Start in production mode (or test mode), pick a region close to you, and create it.
   - Go to the **Rules** tab and paste the contents of `firestore.rules` from this repo, then click **Publish**.
4. **Copy your Web App Config**:
   - Go to **Project Settings** (gear icon) -> **Your apps** -> **Web (`</>`)**.
   - Register the app (you do *not* need Firebase Hosting).
   - Copy the `firebaseConfig` object and paste it into [`firebase-config.js`](./firebase-config.js).

---

## 2. Publish Free on GitHub Pages

1. Create a new repository on GitHub (for example, `habit-tracker`) and push all files in this folder to the `main` branch.
2. In your GitHub repo, go to **Settings -> Pages**.
3. Under **Build and deployment**:
   - **Source**: Deploy from a branch
   - **Branch**: `main` / `/ (root)`
   - Click **Save**.
4. After ~1 minute, GitHub will show your live URL (e.g. `https://<your-username>.github.io/habit-tracker/`).
5. **Important — Authorize your GitHub Pages domain in Firebase**:
   - In Firebase Console, go to **Authentication -> Settings -> Authorized domains**.
   - Click **Add domain** and add `<your-username>.github.io`.
   - Without this step, Google Sign-In will block sign-ins from your live GitHub Pages URL.

---

## 3. Running Locally

Because the app uses ES modules (`<script type="module">`), open it via a local HTTP server rather than double-clicking `index.html`:

- **VS Code / Antigravity**: Use a Live Server extension, **or**
- **Python** (if installed):
  ```powershell
  cd C:\Users\nekty\.gemini\antigravity\scratch\habit-tracker
  python -m http.server 8080
  ```
- **Node.js** (if installed):
  ```powershell
  npx serve .
  ```

Then visit `http://localhost:8080` (or the port shown).
