(function () {
  "use strict";

  // 1. DARK / LIGHT MODE TOGGLE (Synced with index.html)
  const htmlEl = document.documentElement;
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const themeIcon = document.getElementById("themeIcon");
  const themeLabel = document.getElementById("themeLabel");

  const ACCOUNTS_STORAGE_KEY = "leyeco_accounts_v1";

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

// 2. SHOW / HIDE PASSWORD BUTTONS (Eye SVG Icon)
const REG_EYE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const REG_EYE_OFF_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

document.querySelectorAll(".toggle-pass").forEach((btn) => {
  if (btn.dataset.passBound) return;
  btn.dataset.passBound = "1";
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    btn.innerHTML = isHidden ? REG_EYE_OFF_ICON_SVG : REG_EYE_ICON_SVG;
    btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
  });
});

// 3. CREATE ACCOUNT FORM SUBMIT
const createAccForm = document.getElementById("createAccForm");
const authMessage = document.getElementById("regAuthMessage") || document.getElementById("authMessage");

function showMessage(text, isError = false) {
  authMessage.textContent = text;
  authMessage.style.borderColor = isError ? "#ef4444" : "var(--primary)";
  authMessage.style.background = isError
    ? "rgba(239, 68, 68, 0.14)"
    : "rgba(29, 78, 216, 0.12)";
  authMessage.classList.remove("hidden");
}

function registerLocalAccount({ full_name, department, gender = "male", role = "", email, password }) {
  const accounts = window.LeyecoAuthCrypto?.getLocalAccounts
    ? window.LeyecoAuthCrypto.getLocalAccounts()
    : JSON.parse(localStorage.getItem(ACCOUNTS_STORAGE_KEY) || "[]");
  if (accounts.some((a) => (a.email || "").toLowerCase() === email.toLowerCase())) {
    return { ok: false, error: "An account with this email already exists." };
  }
  const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ");
  accounts.push({
    id: Date.now(),
    full_name,
    email,
    password_hash: window.LeyecoAuthCrypto ? window.LeyecoAuthCrypto.hashPassword(email, password) : "",
    department,
    gender: gender === "female" ? "female" : "male",
    role: role || "",
    status: "pending",
    created_at: nowStr,
  });
  if (window.LeyecoAuthCrypto?.saveLocalAccounts) {
    window.LeyecoAuthCrypto.saveLocalAccounts(accounts);
  } else {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  }

  try {
    const notifKey = "leyeco_notifications_v1";
    const list = JSON.parse(localStorage.getItem(notifKey) || "[]");
    list.unshift({
      id: Date.now() + 1,
      targetRole: "Admin",
      title: "New Account Registration",
      message: `${full_name} (${department}) registered with status Pending Approval. Assign role to activate.`,
      type: "info",
      ref: email,
      timestamp: nowStr,
      read: false,
    });
    localStorage.setItem(notifKey, JSON.stringify(list.slice(0, 50)));
  } catch (e) {
    // ignore storage errors
  }

  try {
    const adminEmails = accounts
      .filter((a) => a && a.email && String(a.status || '').toLowerCase() === 'active' && String(a.role || '').toLowerCase() === 'admin')
      .map((a) => String(a.email).trim().toLowerCase());
    const emailParam = encodeURIComponent(email);
    if (adminEmails.length) {
      fetch("/api/notifications/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "LeyecoApp" },
        body: JSON.stringify({
          to: adminEmails,
          title: "New Account Registration Pending Approval",
          message: `${full_name} (${department}) registered with email ${email} requesting the ${role || "Staff"} role. Please review in the Admin Portal.`,
          ref: email,
          stage: "Pending Admin Approval",
          actions: [
            {
              label: "✓ Review & Accept",
              url: `/html/admin/dashboard.html?view=approvals&ref=${emailParam}&emailAction=accept`,
              variant: "approve",
            },
            {
              label: "✕ Review & Reject",
              url: `/html/admin/dashboard.html?view=approvals&ref=${emailParam}&emailAction=reject`,
              variant: "reject",
            },
          ],
        }),
      }).catch(() => {});
    }
    fetch("/api/notifications/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "LeyecoApp" },
      body: JSON.stringify({
        to: [email],
        title: "Registration Received — Pending Admin Approval",
        message: `Hi ${full_name}, your LEYECO III Requisition System registration (${department}) has been submitted and is pending Administrator approval.`,
        ref: email,
        stage: "Pending Admin Approval",
        actions: [
          {
            label: "Open Login Portal",
            url: "/html/auth/index.html",
            variant: "primary",
          },
        ],
      }),
    }).catch(() => {});
  } catch (e) {
    // ignore network errors
  }

  return { ok: true };
}

if (createAccForm) {
  createAccForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = document.getElementById("regName").value.trim();
    const department = document.getElementById("regDepartment").value;
    const gender = document.getElementById("regGender")?.value || "";
    const roleEl = document.getElementById("regRole");
    const role = roleEl ? roleEl.value : "";
    const secRoleEl = document.getElementById("regSecondaryRole");
    const secondaryRole = secRoleEl && secRoleEl.value !== role ? secRoleEl.value : "";
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;
    const confirmPassword = document.getElementById("regConfirmPassword").value;

    if (!department || !gender || !role) {
      showMessage("Please select your Department, Gender, and Role.", true);
      return;
    }

    if (password.length < 6) {
      showMessage("Password must be at least 6 characters.", true);
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Password and Confirm Password do not match.", true);
      return;
    }

    const submitBtn = createAccForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      (submitBtn.querySelector(".auth-btn-label") || submitBtn).textContent = "Submitting Registration...";
    }

    const pendingMsg = `Registration submitted for ${name} (${department}). Status: Pending Approval until an Administrator activates your account and assigns your role.`;

    try {
      const res = await window.LeyecoData.fetch("auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: name,
          department,
          gender,
          role,
          secondary_role: secondaryRole,
          email,
          password,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = await res.json();
        if (!res.ok || !data.success) {
          if (res.status >= 500) {
            const localFallback = registerLocalAccount({ full_name: name, department, gender, role, email, password });
            if (!localFallback.ok) {
              showMessage(localFallback.error, true);
              return;
            }
            showMessage(pendingMsg);
            createAccForm.reset();
            return;
          }
          showMessage(data.error || "Registration failed.", true);
          return;
        }
        showMessage(data.message || pendingMsg);
        createAccForm.reset();
        return;
      }

      const localResult = registerLocalAccount({ full_name: name, department, gender, role, email, password });
      if (!localResult.ok) {
        showMessage(localResult.error, true);
        return;
      }
      showMessage(pendingMsg);
      createAccForm.reset();
    } catch (err) {
      const localResult = registerLocalAccount({ full_name: name, department, gender, role, email, password });
      if (!localResult.ok) {
        showMessage(localResult.error, true);
        return;
      }
      showMessage(pendingMsg);
      createAccForm.reset();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        (submitBtn.querySelector(".auth-btn-label") || submitBtn).textContent = "Register";
      }
    }
  });
}
})();
