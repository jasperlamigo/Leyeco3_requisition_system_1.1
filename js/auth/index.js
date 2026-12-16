(function () {
  "use strict";

  const htmlEl = document.documentElement;
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");

const ACCOUNTS_STORAGE_KEY = "leyeco_accounts_v1";

function getLocalAccounts() {
  if (window.LeyecoAuthCrypto?.getLocalAccounts) {
    return window.LeyecoAuthCrypto.getLocalAccounts();
  }
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

function applyTheme(theme) {
  htmlEl.setAttribute("data-theme", theme);
  localStorage.setItem("leyeco_theme", theme);
  if (themeIcon) {
    themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
  }
  if (themeToggleBtn) {
    const label = theme === "dark" ? "Light Mode" : "Dark Mode";
    themeToggleBtn.setAttribute("aria-label", label);
    themeToggleBtn.setAttribute("title", label);
  }
}

applyTheme(localStorage.getItem("leyeco_theme") || "light");

if (themeToggleBtn && !themeToggleBtn.dataset.bound) {
  themeToggleBtn.dataset.bound = "1";
  themeToggleBtn.addEventListener("click", () => {
    const current = htmlEl.getAttribute("data-theme");
    applyTheme(current === "light" ? "dark" : "light");
  });
}

const EYE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

document.querySelectorAll(".toggle-pass").forEach((btn) => {
  if (btn.dataset.passBound) return;
  btn.dataset.passBound = "1";
  btn.addEventListener("click", () => {
    const targetId = btn.dataset.target || "loginPassword";
    const input = document.getElementById(targetId);
    if (!input) return;
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    btn.innerHTML = isHidden ? EYE_OFF_ICON_SVG : EYE_ICON_SVG;
    btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
  });
});

// Mobile Sign In <-> Create Account switcher
const authDualCard = document.getElementById("authDualCard");
document.getElementById("mobileShowRegisterBtn")?.addEventListener("click", () => {
  authDualCard?.classList.add("mobile-show-register");
  window.scrollTo({ top: 0, behavior: "smooth" });
});
document.getElementById("mobileBackToLoginBtn")?.addEventListener("click", () => {
  authDualCard?.classList.remove("mobile-show-register");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

const authMessage = document.getElementById("authMessage");

function showAuthMessage(text, isError = false) {
  if (!authMessage) return;
  authMessage.textContent = text;
  authMessage.style.borderColor = isError ? "#ef4444" : "var(--primary)";
  authMessage.style.background = isError
    ? "rgba(239, 68, 68, 0.14)"
    : "rgba(29, 78, 216, 0.12)";
  authMessage.classList.remove("hidden");
}

function getRedirectForRole(role) {
  const normalized = (role || "").toLowerCase();
  if (normalized === "admin" || normalized === "super_admin") {
    return "../admin/dashboard.html";
  }
  if (normalized === "department head" || normalized === "depthead" || normalized === "approver") {
    return "../approvals/dept_head.html";
  }
  if (normalized === "warehouse head" || normalized === "warehouse section head" || normalized === "warehousecheck") {
    return "../approvals/warehouse_check.html";
  }
  if (normalized === "budget officer" || normalized === "budget") {
    return "../approvals/budget_officer.html";
  }
  if (normalized === "internal auditor" || normalized === "auditor") {
    return "../approvals/auditor.html";
  }
  if (normalized === "general manager" || normalized === "gm") {
    return "../approvals/general_manager.html";
  }
  if (
    normalized === "canvasing" ||
    normalized === "canvassing" ||
    normalized === "canvasser" ||
    normalized === "bac secretary" ||
    normalized === "bac member" ||
    normalized === "bac chairperson" ||
    normalized === "purchaser"
  ) {
    return "../bac/canvassing.html";
  }
  return "../requestor/dashboard.html";
}

const LOGIN_HISTORY_KEY = "leyeco_login_history_v1";

function getSeededHistory(email, role) {
  return [
    { timestamp: "Dec 08, 2026, 08:42 AM", method: "Credentials", status: "Success" },
    { timestamp: "Dec 07, 2026, 04:15 PM", method: "Portal Session", status: "Verified" },
  ];
}

function getLoginHistoryMap() {
  try {
    return JSON.parse(localStorage.getItem(LOGIN_HISTORY_KEY) || "{}");
  } catch (e) {
    return {};
  }
}

function getAccountLoginHistory(email, role) {
  const map = getLoginHistoryMap();
  const key = (email || "").toLowerCase();
  if (Array.isArray(map[key]) && map[key].length) {
    return map[key];
  }
  return getSeededHistory(email, role);
}

function recordLoginHistory(user) {
  if (!user || !user.email) return;
  const map = getLoginHistoryMap();
  const key = user.email.toLowerCase();
  const existing = Array.isArray(map[key]) ? map[key] : getSeededHistory(user.email, user.role);
  existing.unshift({
    timestamp: new Date().toLocaleString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    method: user.provider || "Credentials",
    status: "Success",
  });
  map[key] = existing.slice(0, 4);
  localStorage.setItem(LOGIN_HISTORY_KEY, JSON.stringify(map));
}

function completeLogin(user) {
  recordLoginHistory(user);
  try {
    const avMap = JSON.parse(localStorage.getItem("leyeco_avatars_v1") || "{}");
    const emailKey = user.email ? `email:${user.email.toLowerCase()}` : null;
    if (user.avatarDataUrl) {
      if (emailKey) {
        avMap[emailKey] = user.avatarDataUrl;
      } else if (user.role) {
        avMap[`role:${user.role.toLowerCase()}`] = user.avatarDataUrl;
      }
      localStorage.setItem("leyeco_avatars_v1", JSON.stringify(avMap));
    } else if (user.avatarDataUrl === null && emailKey && avMap[emailKey]) {
      delete avMap[emailKey];
      localStorage.setItem("leyeco_avatars_v1", JSON.stringify(avMap));
    }
  } catch (e) {
    // ignore
  }
  localStorage.setItem("leyeco_current_user", JSON.stringify(user));
  localStorage.setItem("leyeco_firebase_session_v1", JSON.stringify(user));
  const displayName = user.full_name || user.name || user.email;
  showAuthMessage(`Welcome, ${displayName} (${user.role}). Redirecting...`);
  setTimeout(() => {
    window.location.href = user.redirect || getRedirectForRole(user.role);
  }, 450);
}

// Show redirect prompt if redirected by Session Guard
(function checkAuthGuardNotice() {
  try {
    const params = new URLSearchParams(window.location.search);
    const authReason = params.get("auth");
    if (authReason === "required") {
      showAuthMessage("Please sign in with an authorized account to access that portal.", true);
    } else if (authReason === "expired") {
      showAuthMessage("Your session expired or ended. Please sign in again.", true);
    }
  } catch (e) {
    // ignore
  }
})();

function tryLocalLogin(email, password) {
  const accounts = getLocalAccounts();
  const match = accounts.find(
    (a) =>
      (a.email || "").toLowerCase() === email.toLowerCase() &&
      Boolean(window.LeyecoAuthCrypto?.verifyPassword(a, password))
  );
  if (!match) {
    return { ok: false, error: "Invalid email or password." };
  }
  if (match.status === "pending" || match.status === "deactivated") {
    return {
      ok: false,
      error: "Account status: Pending Approval. Please wait for the Administrator to activate your account and assign your role.",
    };
  }
  if (match.status !== "active") {
    return {
      ok: false,
      error: "Account status: Inactive or Restricted (" + (match.status || "inactive") + "). Contact the Administrator.",
    };
  }
  if (!match.role) {
    return {
      ok: false,
      error: "Account status: Pending Approval (No role assigned yet by the Administrator).",
    };
  }
  return {
    ok: true,
    user: {
      id: match.id,
      uid: match.uid || null,
      full_name: match.full_name,
      email: match.email,
      department: match.department,
      gender: match.gender || "male",
      role: match.role,
      secondary_role: match.secondary_role || "",
      status: match.status,
    },
  };
}

// Quick View Accounts Modal with Hover Login History (Email-only fill)
const quickViewModal = document.getElementById("quickViewModal");
const openQuickViewBtn = document.getElementById("openQuickViewBtn");
const closeQuickViewBtn = document.getElementById("closeQuickViewBtn");
const demoAccountsGrid = document.getElementById("demoAccountsGrid");

async function renderQuickViewAccounts() {
  if (!demoAccountsGrid) return;

  let activeAccounts = null;
  try {
    const res = await window.LeyecoData.fetch("auth/login_history", {
      method: "GET",
      cache: "no-store",
    });
    const ct = res.headers.get("content-type") || "";
    if (res.ok && ct.includes("application/json")) {
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        activeAccounts = data.accounts;
      }
    }
  } catch (err) {
    // Offline fallback below
  }

  if (!activeAccounts) {
    activeAccounts = getLocalAccounts()
      .filter((a) => a.status === "active")
      .map((acc) =>
        Object.assign({}, acc, {
          history: getAccountLoginHistory(acc.email, acc.role).slice(0, 3),
        })
      );
  }

  const SUPPORTED_QUICK_ROLES = new Set([
    "admin",
    "super_admin",
    "requestor",
    "requester",
    "department head",
    "depthead",
    "approver",
    "warehouse head",
    "warehouse section head",
    "warehousecheck",
    "budget officer",
    "budget",
    "auditor",
    "internal auditor",
    "general manager",
    "gm",
    "canvasing",
    "canvassing",
    "canvasser",
  ]);

  const filteredAccounts = activeAccounts.filter((acc) =>
    SUPPORTED_QUICK_ROLES.has(String(acc.role || "").trim().toLowerCase())
  );

  demoAccountsGrid.innerHTML = filteredAccounts
    .map((acc) => {
      const history = (acc.history || getAccountLoginHistory(acc.email, acc.role)).slice(0, 3);
      const historyHtml = history
        .map(
          (entry) => `
          <div class="qhc-entry">
            <strong>${entry.timestamp}</strong>
            <span>${entry.method} &bull; ${entry.status}</span>
          </div>`
        )
        .join("");

      const displayRole = String(acc.role || "").replace(/\bWarehouse Section Head\b/gi, "Warehouse Head");
      const displayDept = String(acc.department || "").replace(/\s*\/\s*Internal Audit\b/gi, "");

      return `
        <div class="quick-acc-item">
          <button type="button" class="demo-acc-pill" data-fill-email="${acc.email}">
            <div>
              <strong>${acc.full_name}</strong>
              <small>${acc.email}</small>
            </div>
            <span class="quick-role-tag">${displayRole}</span>
          </button>

          <div class="quick-history-hover-card" role="tooltip">
            <div class="qhc-head">
              <strong>${displayRole} (${displayDept})</strong>
              <span class="qhc-status">Active</span>
            </div>
            <div class="qhc-list">
              ${historyHtml}
            </div>
            <div class="qhc-foot">Click to fill email &bull; Default password: password</div>
          </div>
        </div>`;
    })
    .join("");
}

openQuickViewBtn?.addEventListener("click", () => {
  renderQuickViewAccounts();
  quickViewModal?.classList.remove("hidden");
});

function bindSafeBackdropClose(modalEl, onClose) {
  if (!modalEl) return;
  let pointerDownOnBackdrop = false;
  modalEl.addEventListener("pointerdown", (e) => {
    pointerDownOnBackdrop = e.target === modalEl;
  });
  modalEl.addEventListener("click", (e) => {
    if (pointerDownOnBackdrop && e.target === modalEl) {
      onClose();
    }
    pointerDownOnBackdrop = false;
  });
}

closeQuickViewBtn?.addEventListener("click", () => {
  quickViewModal?.classList.add("hidden");
});

bindSafeBackdropClose(quickViewModal, () => {
  quickViewModal?.classList.add("hidden");
});

demoAccountsGrid?.addEventListener("click", (e) => {
  const pill = e.target.closest("[data-fill-email]");
  if (!pill) return;
  const emailEl = document.getElementById("loginEmail");
  if (emailEl) {
    emailEl.value = pill.dataset.fillEmail;
    updateForgotPasswordVisibility(emailEl.value);
  }
  quickViewModal?.classList.add("hidden");
  document.getElementById("loginPassword")?.focus();
  showAuthMessage(`Filled email ${pill.dataset.fillEmail} — enter your password to sign in.`);
});

const loginForm = document.getElementById("loginForm");
const forgotPasswordLink = document.getElementById("forgotPasswordLink");
const loginEmailInput = document.getElementById("loginEmail");
let forgotCheckTimer = null;
let forgotCheckSeq = 0;

function isLocalAccountActive(email) {
  const norm = (email || "").trim().toLowerCase();
  if (!norm) return false;
  const accounts = window.LeyecoAuthCrypto?.getLocalAccounts
    ? window.LeyecoAuthCrypto.getLocalAccounts()
    : [];
  const hit = accounts.find((a) => String(a.email || "").toLowerCase() === norm);
  return Boolean(hit && hit.status === "active" && String(hit.role || "").trim() !== "");
}

async function updateForgotPasswordVisibility(rawEmail) {
  if (!forgotPasswordLink) return;
  const email = (rawEmail || "").trim();
  const seq = ++forgotCheckSeq;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    forgotPasswordLink.classList.add("hidden");
    return;
  }

  try {
    const res = await window.LeyecoData.fetch("auth/check_email_status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (seq !== forgotCheckSeq) return;
    const ct = res.headers.get("content-type") || "";
    if (res.ok && ct.includes("application/json")) {
      const data = await res.json();
      forgotPasswordLink.classList.toggle("hidden", !data.active);
      return;
    }
  } catch (err) {
    // Offline fallback below
  }

  if (seq !== forgotCheckSeq) return;
  forgotPasswordLink.classList.toggle("hidden", !isLocalAccountActive(email));
}

if (loginEmailInput && forgotPasswordLink) {
  const scheduleCheck = () => {
    clearTimeout(forgotCheckTimer);
    forgotCheckTimer = setTimeout(() => {
      updateForgotPasswordVisibility(loginEmailInput.value);
    }, 220);
  };
  loginEmailInput.addEventListener("input", scheduleCheck);
  loginEmailInput.addEventListener("change", () => updateForgotPasswordVisibility(loginEmailInput.value));
  loginEmailInput.addEventListener("blur", () => updateForgotPasswordVisibility(loginEmailInput.value));
  if (loginEmailInput.value.trim()) {
    updateForgotPasswordVisibility(loginEmailInput.value);
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const submitBtn = loginForm.querySelector('button[type="submit"]');

    if (submitBtn) {
      submitBtn.disabled = true;
      (submitBtn.querySelector(".auth-btn-label") || submitBtn).textContent = "Signing in...";
    }

    try {
      const res = await window.LeyecoData.fetch("auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = await res.json();
        if (res.ok && data.success && data.user) {
          completeLogin(
            Object.assign({}, data.user, {
              authSource: "server",
              redirect: data.redirect,
            })
          );
          return;
        }
        // Only fall back to localStorage if server threw a 500 DB connection error
        if (res.status >= 500) {
          const localAttempt = tryLocalLogin(email, password);
          if (localAttempt.ok) {
            completeLogin(Object.assign({}, localAttempt.user, { authSource: "local_offline" }));
            return;
          }
        }
        showAuthMessage(data.error || "Sign in failed.", true);
        return;
      }

      // Non-JSON response (static server without PHP)
      const localAttempt = tryLocalLogin(email, password);
      if (localAttempt.ok) {
        completeLogin(Object.assign({}, localAttempt.user, { authSource: "local_offline" }));
      } else {
        showAuthMessage(localAttempt.error, true);
      }
    } catch (err) {
      const localAttempt = tryLocalLogin(email, password);
      if (localAttempt.ok) {
        completeLogin(Object.assign({}, localAttempt.user, { authSource: "local_offline" }));
      } else {
        showAuthMessage(localAttempt.error, true);
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        (submitBtn.querySelector(".auth-btn-label") || submitBtn).textContent = "Sign In";
      }
    }
  });
}

let googleTokenClient = null;
let activeGoogleBtn = null;

function setGoogleButtonBusy(btn, busy) {
  if (!btn) return;
  const labelSpan = btn.querySelector("span");
  btn.disabled = busy;
  if (labelSpan) {
    labelSpan.textContent = busy ? "Connecting to Google..." : "Continue with Google";
  }
}

function tryOfflineGoogleEmailLogin(email, picture) {
  const accounts = getLocalAccounts();
  const match = accounts.find((a) => (a.email || "").toLowerCase() === String(email || "").toLowerCase());
  if (!match) {
    return {
      ok: false,
      error: `No LEYECO account found for ${email}. Please register first using Create Account.`,
    };
  }
  if (match.status === "pending" || match.status === "deactivated") {
    return {
      ok: false,
      error: "Account status: Pending Approval. Please wait for the Administrator to activate your account and assign your role.",
    };
  }
  if (match.status !== "active") {
    return {
      ok: false,
      error: "Account status: Inactive or Restricted (" + (match.status || "inactive") + "). Contact the Administrator.",
    };
  }
  if (!match.role) {
    return {
      ok: false,
      error: "Account status: Pending Approval (No role assigned yet by the Administrator).",
    };
  }
  return {
    ok: true,
    user: {
      id: match.id,
      full_name: match.full_name,
      email: match.email,
      department: match.department,
      gender: match.gender || "male",
      role: match.role,
      status: match.status,
      avatarDataUrl: match.avatarDataUrl || picture || null,
      provider: "Google",
      authSource: "local_offline",
    },
  };
}

async function handleGoogleAccessToken(accessToken) {
  try {
    const res = await window.LeyecoData.fetch("auth/google_login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: accessToken }),
    });

    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        completeLogin(
          Object.assign({}, data.user, {
            provider: "Google",
            authSource: "server",
            redirect: data.redirect,
          })
        );
        return;
      }
      if (res.status < 500) {
        showAuthMessage(data.error || "Google sign-in failed.", true);
        return;
      }
    }

    // Offline fallback: verify token directly with Google userinfo endpoint
    const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!gRes.ok) {
      showAuthMessage("Unable to verify your Google / Gmail account.", true);
      return;
    }
    const profile = await gRes.json();
    const offlineAttempt = tryOfflineGoogleEmailLogin(profile.email, profile.picture);
    if (offlineAttempt.ok) {
      completeLogin(offlineAttempt.user);
    } else {
      showAuthMessage(offlineAttempt.error, true);
    }
  } catch (err) {
    showAuthMessage("Google sign-in failed. Please check your connection and try again.", true);
  } finally {
    setGoogleButtonBusy(activeGoogleBtn, false);
    activeGoogleBtn = null;
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && quickViewModal && !quickViewModal.classList.contains("hidden")) {
    quickViewModal.classList.add("hidden");
  }
});

const googleSignInBtn = document.getElementById("googleSignInBtn");
if (googleSignInBtn) {
  googleSignInBtn.addEventListener("click", async () => {
    const sdk = window.LeyecoFirebaseSDK;
    if (!sdk || typeof sdk.signInWithGoogle !== "function") {
      showAuthMessage("Firebase Google Sign-In is still initializing. Please try again in a moment.", true);
      return;
    }
    setGoogleButtonBusy(googleSignInBtn, true);
    try {
      const res = await sdk.signInWithGoogle();
      if (res && res.ok && res.user) {
        completeLogin(
          Object.assign({}, res.user, {
            provider: "Google",
            authSource: "firebase",
            redirect: res.redirect,
          })
        );
      } else {
        showAuthMessage(res?.error || "Google sign-in failed.", !res?.isNewPending);
      }
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        // User closed popup intentionally
      } else if (code === "auth/popup-blocked") {
        showAuthMessage("Popup was blocked by your browser. Please allow popups and try again.", true);
      } else {
        showAuthMessage(err?.message || "Google sign-in failed. Please try again.", true);
      }
    } finally {
      setGoogleButtonBusy(googleSignInBtn, false);
    }
  });
}

document.querySelectorAll('.social-btn[data-provider="Google"]').forEach((btn) => {
  btn.addEventListener("click", () => {
    googleSignInBtn?.click();
  });
});
})();
