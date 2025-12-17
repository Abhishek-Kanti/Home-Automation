// main.js (module)
// Uses Firebase Web modular SDK from CDN. Clean, correct, production-ready.

// ---------- IMPORTS ----------
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  onValue,
  get
} from "https://www.gstatic.com/firebasejs/9.22.1/firebase-database.js";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/9.22.1/firebase-auth.js";

// ---------- FIREBASE CONFIG ----------
const firebaseConfig = {
  apiKey: "AIzaSyCa9tfp8RFiu1Lb9KRKifPWxI_tRBojHaM",
  authDomain: "yield-smart.firebaseapp.com",
  databaseURL: "https://yield-smart-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "yield-smart",
  storageBucket: "yield-smart.firebasestorage.app",
  messagingSenderId: "565775619582",
  appId: "1:565775619582:web:13a6098348e2df3e189caf",
  measurementId: "G-M21W6TY94K"
};

// ---------- INITIALIZE FIREBASE ----------
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

// ---------- UI ELEMENTS ----------
const loginSection = document.getElementById("login-section");
const appSection = document.getElementById("app-section");
const loginBtn = document.getElementById("login-btn");
const logoutAppBtn = document.getElementById("logout-app-btn");
const logoutDeniedBtn = document.getElementById("logout-denied-btn");
const adminNavBtn = document.getElementById("admin-nav-btn");

const btnOn = document.getElementById("btn-on");
const btnOff = document.getElementById("btn-off");
const status = document.getElementById("status");

const espIndicator = document.getElementById("esp-indicator");
const espStatusText = document.getElementById("esp-status-text");
const espLastSeenEl = document.getElementById("esp-lastseen");

const deniedSection = document.getElementById("denied-section");
const requestAccessBtn = document.getElementById("request-access-btn");

// ---------- CONFIG ----------
const ONLINE_THRESHOLD_SECONDS = 6;

// ---------- AUTH HELPERS ----------
async function loginWithGoogle() {
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    console.error("Login failed", err);
    alert("Login failed");
  }
}

async function isAllowedUser(uid) {
  const snap = await get(ref(db, `allowedUsers/${uid}`));
  return snap.exists(); // presence = allowed
}

loginBtn?.addEventListener("click", loginWithGoogle);
logoutAppBtn?.addEventListener("click", () => signOut(auth));
logoutDeniedBtn?.addEventListener("click", () => signOut(auth));

// ---------- ADMIN CHECK ----------
async function isAdmin(uid) {
  const snap = await get(ref(db, `admins/${uid}`));
  return snap.exists() && snap.val() === true;
}

// ---------- AUTH STATE (SINGLE SOURCE OF TRUTH) ----------

onAuthStateChanged(auth, async (user) => {
  // Hide everything first
  loginSection.style.display = "none";
  appSection.style.display = "none";
  deniedSection.style.display = "none";
  adminNavBtn.style.display = "none";

  if (!user) {
    loginSection.style.display = "block";
    return;
  }

  const uid = user.uid;

  const [admin, allowed] = await Promise.all([
    isAdmin(uid),
    isAllowedUser(uid)
  ]);

  if (admin || allowed) {
    appSection.style.display = "block";
    if (admin) adminNavBtn.style.display = "inline-block";
  } else {
    deniedSection.style.display = "block";
  }
});

// ---------- ADMIN NAV ----------
adminNavBtn?.addEventListener("click", () => {
  window.location.href = "/admin.html";
});

// ---------- STATUS UI ----------
function showStatus(msg, isError = false) {
  if (!status) return;
  status.textContent = msg;
  status.style.color = isError ? "salmon" : "";
}

// ---------- WRITE LIGHT COMMAND ----------
async function writeButtonValue(value) {
  showStatus("Sending...");
  try {
    await set(ref(db, "light/value"), String(value));
    await set(ref(db, "light/timestamp"), Date.now());
    showStatus(`Wrote ${value}`);
  } catch (err) {
    console.error(err);
    showStatus("Write failed", true);
  }
}

btnOn?.addEventListener("click", () => writeButtonValue(1));
btnOff?.addEventListener("click", () => writeButtonValue(0));

document.addEventListener("keydown", (e) => {
  if (e.key === "o") writeButtonValue(1);
  if (e.key === "f") writeButtonValue(0);
});

//------------Request Access Button ----------
requestAccessBtn?.addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;

  await set(ref(db, `accessRequests/${user.uid}`), {
    email: user.email || "",
    requestedAt: Date.now()
  });

  alert("Access request sent to admin");
  requestAccessBtn.disabled = true;
  requestAccessBtn.textContent = "Request sent";
});

// ---------- ESP32 PRESENCE ----------
function parseLastSeenToEpochSec(raw) {
  if (raw == null) return null;

  if (typeof raw === "number") {
    return raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
  }

  if (typeof raw === "string") {
    const n = parseInt(raw, 10);
    if (!isNaN(n)) return n > 1e12 ? Math.floor(n / 1000) : n;

    const d = Date.parse(raw);
    if (!isNaN(d)) return Math.floor(d / 1000);
  }

  return null;
}

function updateEspUI(data) {
  if (!espIndicator || !espStatusText) return;

  const lastSeenSec = parseLastSeenToEpochSec(data?.lastSeen);
  const nowSec = Math.floor(Date.now() / 1000);
  const age = lastSeenSec ? nowSec - lastSeenSec : Infinity;
  const isOnline = age <= ONLINE_THRESHOLD_SECONDS;

  espIndicator.classList.toggle("online", isOnline);
  espIndicator.classList.toggle("offline", !isOnline);
  espStatusText.textContent = isOnline ? "ESP32: Online" : "ESP32: Offline";

  if (espLastSeenEl && lastSeenSec) {
    espLastSeenEl.textContent = new Date(lastSeenSec * 1000).toLocaleString();
  }
}

// ---------- REALTIME LISTENER ----------
onValue(ref(db, "esp32"), (snapshot) => {
  updateEspUI(snapshot.val());
}, (error) => {
  console.error("ESP listener error:", error);
  espIndicator?.classList.remove("online");
  espIndicator?.classList.add("offline");
  if (espStatusText) espStatusText.textContent = "ESP32: Error";
});
