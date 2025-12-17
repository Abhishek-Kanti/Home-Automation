// admin.js (module)
// Admin-only logic for LazySwitch

import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  get,
  set,
  remove
} from "https://www.gstatic.com/firebasejs/9.22.1/firebase-database.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/9.22.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCa9tfp8RFiu1Lb9KRKifPWxI_tRBojHaM",
  authDomain: "yield-smart.firebaseapp.com",
  databaseURL: "https://yield-smart-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "yield-smart",
  storageBucket: "yield-smart.firebasestorage.app",
  messagingSenderId: "565775619582",
  appId: "1:565775619582:web:13a6098348e2df3e189caf"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

// UI
const adminOnlyDiv = document.getElementById("admin-only");
const notAdminDiv = document.getElementById("not-admin");
const approvedUsersDiv = document.getElementById("approved-users");
const accessRequestsDiv = document.getElementById("access-requests");
const logoutBtn = document.getElementById("logout-btn");

// State
let approvedListenerAttached = false;
let requestListenerAttached = false;

// Helpers
async function isAdmin(uid) {
  const snap = await get(ref(db, `admins/${uid}`));
  return snap.exists() && snap.val() === true;
}

function row(email, time, buttons = []) {
  const row = document.createElement("div");
  row.className = "admin-row";

  const emailCell = document.createElement("div");
  emailCell.className = "admin-cell admin-email";
  emailCell.textContent = email;
  emailCell.title = email;


  const timeCell = document.createElement("div");
  timeCell.className = "admin-cell admin-time";
  timeCell.textContent = time;

  const actionsCell = document.createElement("div");
  actionsCell.className = "admin-actions";
  buttons.forEach(b => actionsCell.appendChild(b));

  row.appendChild(emailCell);
  row.appendChild(timeCell);
  row.appendChild(actionsCell);

  return row;
}


function btn(text, fn, danger = false) {
  const b = document.createElement("button");
  b.textContent = text;
  b.className = "btn";
  if (danger) b.style.background = "#ef4444";
  b.onclick = fn;
  return b;
}

// Auth gate
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "/index.html";
    return;
  }

  if (!(await isAdmin(user.uid))) {
    adminOnlyDiv.style.display = "none";
    notAdminDiv.style.display = "block";
    return;
  }

  notAdminDiv.style.display = "none";
  adminOnlyDiv.style.display = "block";

  if (!approvedListenerAttached) {
    initApprovedUsers(user.uid);
    approvedListenerAttached = true;
  }

  if (!requestListenerAttached) {
    initAccessRequests();
    requestListenerAttached = true;
  }
});

// Approved users
function initApprovedUsers(currentAdminUid) {
  onValue(ref(db, "allowedUsers"), (snap) => {
    approvedUsersDiv.innerHTML = "";

    if (!snap.exists()) {
      approvedUsersDiv.textContent = "No approved users.";
      return;
    }

    snap.forEach(child => {
      const uid = child.key;
      const data = child.val();
      const email = data?.email || "unknown";

      const self = uid === currentAdminUid;

      const revoke = btn(
        self ? "You" : "Revoke",
        async () => {
          if (self) return;
          if (!confirm("Revoke access?")) return;
          await remove(ref(db, `allowedUsers/${uid}`));
        },
        true
      );

      if (self) revoke.disabled = true;

      approvedUsersDiv.appendChild(
        row(email || uid, "Approved", [revoke])
      );
    });
  });
}

// Access requests
function initAccessRequests() {
  onValue(ref(db, "accessRequests"), (snap) => {
    accessRequestsDiv.innerHTML = "";

    if (!snap.exists()) {
      accessRequestsDiv.textContent = "No pending requests.";
      return;
    }

    snap.forEach(child => {
      const uid = child.key;
      const data = child.val();

      const approve = btn("Approve", async () => {
        await set(ref(db, `allowedUsers/${uid}`), {
          email: data.email || ""
        });
        await remove(ref(db, `accessRequests/${uid}`));
      });

      const reject = btn("Reject", async () => {
        await remove(ref(db, `accessRequests/${uid}`));
      }, true);

      accessRequestsDiv.appendChild(
        row(
            data.email || uid,
            new Date(data.requestedAt).toLocaleString(),
            [approve, reject]
        )
      );
    });
  });
}

// Logout
logoutBtn?.addEventListener("click", () => {
  signOut(auth).then(() => {
    window.location.href = "/index.html";
  });
});
