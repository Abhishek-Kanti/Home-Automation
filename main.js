// main.js (module)
// Uses Firebase Web modular SDK from CDN. Keeps code small and clear.

import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  onValue
} from "https://www.gstatic.com/firebasejs/9.22.1/firebase-database.js";

// Your Firebase config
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

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// UI elements (existing)
const btnOn = document.getElementById('btn-on');
const btnOff = document.getElementById('btn-off');
const status = document.getElementById('status');

// ESP indicator elements (may be present in your modified HTML)
const espIndicator = document.getElementById('esp-indicator');       // dot element
const espStatusText = document.getElementById('esp-status-text');    // text beside dot
const espLastSeenEl = document.getElementById('esp-lastseen');       // last seen timestamp (optional)

// Config: how many seconds without update => considered offline
const ONLINE_THRESHOLD_SECONDS = 10;

function showStatus(msg, isError = false) {
  if (!status) return;
  status.textContent = msg;
  status.style.color = isError ? 'salmon' : '';
}

async function writeButtonValue(value) {
  showStatus('Sending...');
  try {
    // Write to /light (simple object with value + readable timestamp)
    await set(ref(db, 'light'), {
      value: String(value),
      timestamp: Date.now()
    });
    showStatus(`Wrote ${value} — ${new Date().toLocaleString()}`);
  } catch (err) {
    console.error(err);
    showStatus('Write failed: ' + (err.message || err), true);
  }
}

btnOn?.addEventListener('click', () => writeButtonValue(1));
btnOff?.addEventListener('click', () => writeButtonValue(0));

// Optional: keyboard accessibility
document.addEventListener('keydown', (e) => {
  if (e.key === 'o') writeButtonValue(1);
  if (e.key === 'f') writeButtonValue(0);
});

/* -------------------------
   ESP32 presence listener
   ------------------------- */

// Helper: convert various possible lastSeen formats to epoch seconds (number)
function parseLastSeenToEpochSec(raw) {
  if (raw === undefined || raw === null) return null;

  // numeric types
  if (typeof raw === 'number') {
    // millis vs seconds detection:
    if (raw > 1e12) return Math.floor(raw / 1000); // looks like ms
    if (raw > 1e9) return Math.floor(raw); // looks like seconds
    return Math.floor(raw);
  }

  // string types
  if (typeof raw === 'string') {
    // try parse as integer
    const asInt = parseInt(raw, 10);
    if (!isNaN(asInt)) {
      // if looks like ms (13+ digits), convert
      if (asInt > 1e12) return Math.floor(asInt / 1000);
      return Math.floor(asInt);
    }
    // try parse ISO date string
    const parsedDate = Date.parse(raw);
    if (!isNaN(parsedDate)) return Math.floor(parsedDate / 1000);
  }

  return null;
}

// update UI according to online/offline
function updateEspUI(data) {
  if (!espIndicator && !espStatusText && !espLastSeenEl) return; // nothing to update

  if (!data) {
    // No data present in DB
    if (espIndicator) {
      espIndicator.classList.remove('online');
      espIndicator.classList.add('offline');
    }
    if (espStatusText) espStatusText.textContent = 'ESP32: Unknown';
    if (espLastSeenEl) espLastSeenEl.textContent = '—';
    return;
  }

  const statusFromDb = data.status;    // optional "online"/"offline"
  const rawLastSeen = data.lastSeen || data.lastSeenSec || data.lastSeenMs || data.lastSeenStr || null;

  const lastSeenSec = parseLastSeenToEpochSec(rawLastSeen);

  // Decide online status:
  let isOnline = false;

  // Prefer timestamp-based check if available
  if (lastSeenSec !== null) {
    const nowSec = Math.floor(Date.now() / 1000);
    const age = nowSec - lastSeenSec;
    isOnline = age <= ONLINE_THRESHOLD_SECONDS;
  } else if (typeof statusFromDb === 'string') {
    isOnline = statusFromDb.toLowerCase() === 'online';
  }

  // Apply UI updates
  if (isOnline) {
    if (espIndicator) {
      espIndicator.classList.remove('offline');
      espIndicator.classList.add('online');
    }
    if (espStatusText) espStatusText.textContent = 'ESP32: Online';
  } else {
    if (espIndicator) {
      espIndicator.classList.remove('online');
      espIndicator.classList.add('offline');
    }
    if (espStatusText) espStatusText.textContent = 'ESP32: Offline';
  }

  // Show last seen nicely if available
  if (espLastSeenEl) {
    if (lastSeenSec !== null) {
      const date = new Date(lastSeenSec * 1000);
      espLastSeenEl.textContent = date.toLocaleString();
    } else {
      espLastSeenEl.textContent = '—';
    }
  }
}

// Attach realtime listener to /esp32
try {
  const espRef = ref(db, 'esp32');
  onValue(espRef, (snapshot) => {
    const data = snapshot.val();
    updateEspUI(data);
  }, (error) => {
    console.error('ESP listener error:', error);
    // fallback UI on error
    if (espIndicator) {
      espIndicator.classList.remove('online');
      espIndicator.classList.add('offline');
    }
    if (espStatusText) espStatusText.textContent = 'ESP32: Error';
    if (espLastSeenEl) espLastSeenEl.textContent = '—';
  });
} catch (err) {
  console.error('Failed to set esp32 listener:', err);
}
