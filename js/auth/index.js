(function () {
  "use strict";

  const htmlEl = document.documentElement;
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");

function isChristmasSeason() {
  return new Date().getMonth() === 11; // December ONLY
}

function normalizeThemeChoice(theme) {
  if (theme === "christmas") {
    return isChristmasSeason() ? "christmas" : "light";
  }
  return theme === "dark" ? "dark" : "light";
}

function getNextTheme(currentTheme) {
  const cur = normalizeThemeChoice(currentTheme);
  if (cur === "light") return "dark";
  if (cur === "dark") return isChristmasSeason() ? "christmas" : "light";
  return "light";
}

function syncAuthChristmasDecorations(enabled) {
  const existingSnow = document.getElementById("leyecoChristmasSnow");
  const existingLights = document.getElementById("leyecoChristmasLights");
  if (!enabled) {
    existingSnow?.remove?.();
    existingLights?.remove?.();
    return;
  }
  if (!existingSnow && document.body) {
    const snowLayer = document.createElement("div");
    snowLayer.id = "leyecoChristmasSnow";
    snowLayer.className = "christmas-snow-layer no-print";
    snowLayer.setAttribute("aria-hidden", "true");
    const glyphs = ["❄", "❅", "•", "❄", "•"];
    for (let i = 0; i < 20; i++) {
      const flake = document.createElement("span");
      flake.className = "xmas-flake";
      flake.textContent = glyphs[i % glyphs.length];
      flake.style.left = `${((i * 4.9 + 1.5) % 97).toFixed(1)}%`;
      flake.style.fontSize = `${(0.58 + (i % 4) * 0.16).toFixed(2)}rem`;
      flake.style.opacity = `${(0.24 + (i % 5) * 0.08).toFixed(2)}`;
      flake.style.animationDuration = `${(10 + (i % 7) * 1.6).toFixed(1)}s`;
      flake.style.animationDelay = `-${((i * 1.35) % 14).toFixed(2)}s`;
      snowLayer.appendChild(flake);
    }
    document.body.appendChild(snowLayer);
  }
  const topbar = document.querySelector("header.topbar");
  if (!existingLights && topbar) {
    const lightsBar = document.createElement("div");
    lightsBar.id = "leyecoChristmasLights";
    lightsBar.className = "christmas-lights-bar no-print";
    lightsBar.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 18; i++) {
      const bulb = document.createElement("span");
      bulb.className = "xmas-bulb";
      lightsBar.appendChild(bulb);
    }
    topbar.appendChild(lightsBar);
  }
}

function applyTheme(theme) {
  const normalized = normalizeThemeChoice(theme);
  const isChristmas = normalized === "christmas";
  const baseMode = isChristmas || normalized === "dark" ? "dark" : "light";

  htmlEl.setAttribute("data-theme", baseMode);
  document.body?.setAttribute("data-theme", baseMode);
  if (isChristmas) {
    htmlEl.setAttribute("data-seasonal-theme", "christmas");
    document.body?.setAttribute("data-seasonal-theme", "christmas");
  } else {
    htmlEl.removeAttribute?.("data-seasonal-theme");
    document.body?.removeAttribute?.("data-seasonal-theme");
  }
  localStorage.setItem("leyeco_theme", normalized);
  localStorage.setItem("theme", normalized);
  syncAuthChristmasDecorations(isChristmas);

  const nextTheme = getNextTheme(normalized);
  if (themeIcon) {
    themeIcon.textContent = nextTheme === "christmas" ? "🎄" : nextTheme === "dark" ? "🌙" : "☀️";
  }
  if (themeToggleBtn) {
    const label = nextTheme === "christmas" ? "Christmas Theme" : nextTheme === "dark" ? "Dark Mode" : "Light Mode";
    themeToggleBtn.setAttribute("aria-label", label);
    themeToggleBtn.setAttribute("title", label);
  }
}

applyTheme(localStorage.getItem("leyeco_theme") || localStorage.getItem("theme") || "light");

if (themeToggleBtn && !themeToggleBtn.dataset.bound) {
  themeToggleBtn.dataset.bound = "1";
  themeToggleBtn.addEventListener("click", () => {
    const current =
      htmlEl.getAttribute("data-seasonal-theme") === "christmas"
        ? "christmas"
        : htmlEl.getAttribute("data-theme") || "light";
    applyTheme(getNextTheme(current));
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

function ensureAuthHeadsUpHelper() {
  if (window.LeyecoAuthHeadsUp) return window.LeyecoAuthHeadsUp;

  const esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const iconSvg = (isError) =>
    isError
      ? `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`
      : `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;

  const getStack = () => {
    let stack = document.getElementById("leyecoHeadsUpStack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "leyecoHeadsUpStack";
      stack.className = "leyeco-headsup-stack no-print";
      stack.setAttribute("aria-live", "polite");
      stack.setAttribute("aria-atomic", "false");
      document.body.appendChild(stack);
    }
    return stack;
  };

  window.LeyecoAuthHeadsUp = {
    clear() {
      const stack = document.getElementById("leyecoHeadsUpStack");
      if (stack) stack.innerHTML = "";
    },
    show(text, isError = false, title = "") {
      const cleanMsg = String(text || "").trim();
      if (!cleanMsg) return;
      const stack = getStack();
      while (stack.children.length >= 2) {
        stack.lastElementChild?.remove();
      }
      const type = isError ? "error" : "success";
      const resolvedTitle = title || (isError ? "Action Required" : "LEYECO III Notification");
      const card = document.createElement("div");
      card.className = `leyeco-headsup-toast type-${type}`;
      card.setAttribute("role", isError ? "alert" : "status");
      card.innerHTML = `
        <div class="leyeco-headsup-icon">${iconSvg(isError)}</div>
        <div class="leyeco-headsup-body">
          <div class="leyeco-headsup-meta">
            <span>LEYECO III</span>
            <span>now</span>
          </div>
          <div class="leyeco-headsup-title">${esc(resolvedTitle)}</div>
          <div class="leyeco-headsup-msg">${esc(cleanMsg)}</div>
        </div>
        <button type="button" class="leyeco-headsup-close" aria-label="Dismiss notification" title="Close">&#10005;</button>
      `;

      let timer = null;
      const dismiss = () => {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        if (card.classList.contains("leaving")) return;
        card.classList.add("leaving");
        setTimeout(() => card.remove(), 220);
      };

      card.querySelector(".leyeco-headsup-close")?.addEventListener("click", (e) => {
        e.stopPropagation();
        dismiss();
      });
      card.addEventListener("click", dismiss);

      let touchStartY = 0;
      card.addEventListener("touchstart", (e) => {
        touchStartY = e.touches?.[0]?.clientY || 0;
      }, { passive: true });
      card.addEventListener("touchend", (e) => {
        const endY = e.changedTouches?.[0]?.clientY || 0;
        if (touchStartY && touchStartY - endY > 24) dismiss();
      }, { passive: true });

      stack.prepend(card);
      timer = setTimeout(dismiss, isError ? 6000 : 4500);
    },
  };
  return window.LeyecoAuthHeadsUp;
}

function hideAuthMessage() {
  if (authMessage) {
    authMessage.classList.add("hidden");
    authMessage.classList.remove("error", "success");
    authMessage.textContent = "";
  }
  ensureAuthHeadsUpHelper().clear();
}

function showAuthMessage(text, isError = false) {
  if (authMessage) {
    authMessage.classList.add("hidden");
  }
  ensureAuthHeadsUpHelper().show(text, isError, isError ? "Sign In Notice" : "Sign In");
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
    normalized === "bac" ||
    normalized === "bac member" ||
    normalized === "bac member 2" ||
    normalized === "bac vice-chairperson" ||
    normalized === "bac vice -chairperson" ||
    normalized === "bac chairperson"
  ) {
    return "../bac/abstract.html";
  }
  if (
    normalized === "canvasing" ||
    normalized === "canvassing" ||
    normalized === "canvasser" ||
    normalized === "bac secretary" ||
    normalized === "purchaser"
  ) {
    return "../bac/canvassing.html";
  }
  return "../requestor/dashboard.html";
}

function completeLogin(user) {
  if (user && (user.provider === "Google" || !user.dbBacked)) {
    window.LeyecoData?.fetch?.("auth/record_login_event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: user.full_name || user.name || "",
        email: user.email || "",
        role: user.role || "",
        department: user.department || "",
        method: user.provider || "Credentials",
        status: "Success",
      }),
    }).catch(() => {});
  }
  const loginSessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sessionUser = Object.assign({}, user, { loginSessionId });
  try {
    sessionStorage.removeItem("leyeco_sig_verified_session");
    sessionStorage.removeItem("leyeco_session_login_sig_v1");
    sessionStorage.setItem("leyeco_sig_gate_pending", loginSessionId);
  } catch (e) {
    // ignore
  }
  try {
    const avMap = JSON.parse(localStorage.getItem("leyeco_avatars_v1") || "{}");
    const emailKey = sessionUser.email ? `email:${sessionUser.email.toLowerCase()}` : null;
    if (sessionUser.avatarDataUrl) {
      if (emailKey) {
        avMap[emailKey] = sessionUser.avatarDataUrl;
      } else if (sessionUser.role) {
        avMap[`role:${sessionUser.role.toLowerCase()}`] = sessionUser.avatarDataUrl;
      }
      localStorage.setItem("leyeco_avatars_v1", JSON.stringify(avMap));
    } else if (sessionUser.avatarDataUrl === null && emailKey && avMap[emailKey]) {
      delete avMap[emailKey];
      localStorage.setItem("leyeco_avatars_v1", JSON.stringify(avMap));
    }
  } catch (e) {
    // ignore
  }
  localStorage.setItem("leyeco_current_user", JSON.stringify(sessionUser));
  localStorage.setItem("leyeco_firebase_session_v1", JSON.stringify(sessionUser));
  const displayName = sessionUser.full_name || sessionUser.name || sessionUser.email;
  let targetRedirect = sessionUser.redirect || getRedirectForRole(sessionUser.role);
  try {
    const nextRaw = new URLSearchParams(window.location.search || "").get("next") || "";
    const roleLower = String(sessionUser.role || "").trim().toLowerCase();
    const isAdmin = roleLower === "admin" || roleLower === "super_admin";
    if (
      nextRaw &&
      nextRaw.startsWith("/html/") &&
      !nextRaw.startsWith("//") &&
      !/[\r\n]/.test(nextRaw) &&
      (!nextRaw.toLowerCase().includes("/admin/") || isAdmin)
    ) {
      targetRedirect = nextRaw;
    }
  } catch (e) {
    // ignore invalid query params
  }
  const emailPortalUrl = targetRedirect.startsWith("/html/")
    ? targetRedirect
    : `/html/${String(targetRedirect || "").replace(/^\.\.\//, "")}`;
  hideAuthMessage();

  if (sessionUser.email && typeof fetch === "function") {
    try {
      fetch("/api/notifications/email", {
        method: "POST",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "LeyecoApp",
        },
        body: JSON.stringify({
          to: [sessionUser.email],
          title: `Welcome, ${displayName}!`,
          message: `Welcome back to the LEYECO III Requisition System, ${displayName} (${sessionUser.role}). You have successfully signed in${sessionUser.provider ? ` using ${sessionUser.provider}` : ""}.`,
          ref: sessionUser.email,
          stage: `${sessionUser.role} Portal`,
          actions: [
            {
              label: "Open Portal",
              url: emailPortalUrl,
              variant: "primary",
            },
          ],
        }),
      }).catch(() => {});
    } catch (e) {
      // ignore offline email dispatch errors
    }
  }

  setTimeout(() => {
    window.location.href = targetRedirect;
  }, 150);
}

// Show redirect prompt if redirected by Session Guard
(function checkAuthGuardNotice() {
  try {
    const params = new URLSearchParams(window.location.search);
    const authReason = params.get("auth");
    if (authReason === "required") {
      showAuthMessage("Please sign in with an authorized account to access that portal.", true);
    } else if (authReason === "sig_required") {
      showAuthMessage("Signature required. Please sign in and draw your signature to enter your portal.", true);
    } else if (authReason === "expired") {
      showAuthMessage("Your session expired or ended. Please sign in again.", true);
    }
  } catch (e) {
    // ignore
  }
})();

const loginForm = document.getElementById("loginForm");
const forgotPasswordLink = document.getElementById("forgotPasswordLink");
const loginEmailInput = document.getElementById("loginEmail");
let forgotCheckTimer = null;
let forgotCheckSeq = 0;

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
    // Ignore check errors and keep hidden
  }

  if (seq !== forgotCheckSeq) return;
  forgotPasswordLink.classList.add("hidden");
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
    hideAuthMessage();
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
        showAuthMessage(data.error || "Invalid email or password.", true);
        return;
      }

      showAuthMessage("Authentication server is unavailable. Please try again.", true);
    } catch (err) {
      showAuthMessage("Unable to connect to authentication server. Please try again.", true);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        (submitBtn.querySelector(".auth-btn-label") || submitBtn).textContent = "Sign In";
      }
    }
  });
}

if (window.location.protocol === "file:") {
  showAuthMessage(
    "This app cannot run directly from a local file. Please open the live web link in Chrome/Edge or run the server (http://localhost:3000).",
    true
  );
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

async function waitForFirebaseSdk(timeoutMs = 6000) {
  if (window.LeyecoFirebaseSDK && typeof window.LeyecoFirebaseSDK.signInWithGoogle === "function") {
    return window.LeyecoFirebaseSDK;
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (window.LeyecoFirebaseSDK && typeof window.LeyecoFirebaseSDK.signInWithGoogle === "function") {
      return window.LeyecoFirebaseSDK;
    }
  }
  return window.LeyecoFirebaseSDK || null;
}

function handleGoogleSignInOutcome(res) {
  if (res && res.ok && res.user) {
    completeLogin(
      Object.assign({}, res.user, {
        provider: "Google",
        authSource: "firebase",
        redirect: res.redirect,
      })
    );
    return;
  }
  if (res?.redirecting) {
    return;
  }
  if (res?.notRegistered) {
    showAuthMessage(
      res.error || "Di ka pa nakapag-create ng account. Please register in Create Account first before signing in with Google.",
      true
    );
    const regNameEl = document.getElementById("regName");
    const regEmailEl = document.getElementById("regEmail");
    if (regNameEl && res.displayName && !regNameEl.value.trim()) {
      regNameEl.value = res.displayName;
      regNameEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (regEmailEl && res.email) {
      regEmailEl.value = res.email;
      regEmailEl.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (authDualCard) {
      authDualCard.classList.add("mobile-show-register");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setTimeout(() => {
      const focusEl =
        regNameEl && !regNameEl.value.trim()
          ? regNameEl
          : document.getElementById("regDepartment") || regEmailEl;
      focusEl?.focus?.();
    }, 120);
    return;
  }
  if (res?.isNewPending && res?.error) {
    showAuthMessage(res.error, false);
    return;
  }
  if (res?.cancelled) {
    hideAuthMessage();
    return;
  }
  if (res?.error) {
    showAuthMessage(res.error, true);
    return;
  }
  hideAuthMessage();
}

const googleSignInBtn = document.getElementById("googleSignInBtn");
if (googleSignInBtn) {
  googleSignInBtn.addEventListener("click", async () => {
    hideAuthMessage();
    setGoogleButtonBusy(googleSignInBtn, true);
    try {
      const sdk = await waitForFirebaseSdk(6000);
      if (!sdk || typeof sdk.signInWithGoogle !== "function") {
        showAuthMessage(
          window.location.protocol === "file:"
            ? "Google Sign-In requires opening the app through its web link (not a local HTML file)."
            : "Google Sign-In service is still loading or blocked by your browser. Please check your internet connection, disable strict tracker blockers, or sign in with your email and password.",
          true
        );
        return;
      }
      const res = await sdk.signInWithGoogle();
      handleGoogleSignInOutcome(res);
    } catch (err) {
      showAuthMessage(
        err?.message || "Unable to complete Google Sign-In. Please allow popups or sign in with your email and password.",
        true
      );
    } finally {
      setGoogleButtonBusy(googleSignInBtn, false);
    }
  });

  // Complete Google redirect flow if popup was blocked on desktop/laptop and redirected
  (async () => {
    try {
      const sdk = await waitForFirebaseSdk(6000);
      if (!sdk || typeof sdk.consumeGoogleRedirectResult !== "function") return;
      const redirectRes = await sdk.consumeGoogleRedirectResult();
      if (redirectRes) {
        handleGoogleSignInOutcome(redirectRes);
      }
    } catch (err) {
      // Ignore redirect probe errors on normal loads
    }
  })();
}

document.querySelectorAll('.social-btn[data-provider="Google"]').forEach((btn) => {
  btn.addEventListener("click", () => {
    googleSignInBtn?.click();
  });
});
})();
