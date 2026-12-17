const requestCodeForm = document.getElementById('requestCodeForm');
const resetPassForm = document.getElementById('resetPassForm');
const fpEmailInput = document.getElementById('fpEmail');
const fpCodeInput = document.getElementById('fpCode');
const newPassInput = document.getElementById('newPassword');
const confirmPassInput = document.getElementById('confirmNewPassword');
const sendCodeBtn = document.getElementById('sendCodeBtn');
const resetPassBtn = document.getElementById('resetPassBtn');
const fpMessage = document.getElementById('fpMessage');
const fpSubtitle = document.getElementById('fpSubtitle');
const backToEmailBtn = document.getElementById('backToEmailBtn');
const themeToggle = document.getElementById('themeToggle');

const OFFLINE_RESET_STORAGE_KEY = 'leyeco_offline_reset_v1';
let activeEmail = '';
let fpMessageTimer = null;

if (fpMessage && !fpMessage.dataset.toastBound) {
  fpMessage.dataset.toastBound = '1';
  fpMessage.setAttribute('title', 'Click to dismiss');
  if (document.body && fpMessage.parentElement !== document.body) {
    document.body.appendChild?.(fpMessage);
  }
  fpMessage.addEventListener('click', () => {
    clearTimeout(fpMessageTimer);
    fpMessage.classList.add('hidden');
  });
}

function showMessage(text, isError = false) {
  if (!fpMessage) return;
  if (document.body && fpMessage.parentElement !== document.body) {
    document.body.appendChild?.(fpMessage);
  }
  fpMessage.textContent = text;
  fpMessage.classList.remove('hidden', 'error', 'success');
  fpMessage.classList.add(isError ? 'error' : 'success');
  clearTimeout(fpMessageTimer);
  fpMessageTimer = setTimeout(() => {
    fpMessage.classList.add('hidden');
  }, isError ? 6000 : 4500);
}

function hideMessage() {
  if (!fpMessage) return;
  clearTimeout(fpMessageTimer);
  fpMessage.classList.add('hidden');
}

function setButtonLoading(btn, isLoading, loadingText, idleText) {
  if (!btn) return;
  btn.disabled = isLoading;
  (btn.querySelector('.auth-btn-label') || btn).textContent = isLoading ? loadingText : idleText;
}

const EYE_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

document.querySelectorAll('.toggle-pass').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    btn.innerHTML = isPassword ? EYE_OFF_ICON_SVG : EYE_ICON_SVG;
    btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
  });
});

function isChristmasSeason() {
  return new Date().getMonth() === 11; // December ONLY
}

function normalizeThemeChoice(theme) {
  if (theme === 'christmas') {
    return isChristmasSeason() ? 'christmas' : 'light';
  }
  return theme === 'dark' ? 'dark' : 'light';
}

function getNextTheme(currentTheme) {
  const cur = normalizeThemeChoice(currentTheme);
  if (cur === 'light') return 'dark';
  if (cur === 'dark') return isChristmasSeason() ? 'christmas' : 'light';
  return 'light';
}

function syncForgotChristmasDecorations(enabled) {
  const existingSnow = document.getElementById('leyecoChristmasSnow');
  const existingLights = document.getElementById('leyecoChristmasLights');
  if (!enabled) {
    existingSnow?.remove?.();
    existingLights?.remove?.();
    return;
  }
  if (!existingSnow && document.body) {
    const snowLayer = document.createElement('div');
    snowLayer.id = 'leyecoChristmasSnow';
    snowLayer.className = 'christmas-snow-layer no-print';
    snowLayer.setAttribute('aria-hidden', 'true');
    const glyphs = ['❄', '❅', '•', '❄', '•'];
    for (let i = 0; i < 20; i++) {
      const flake = document.createElement('span');
      flake.className = 'xmas-flake';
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
  const topbar = document.querySelector('header.topbar');
  if (!existingLights && topbar) {
    const lightsBar = document.createElement('div');
    lightsBar.id = 'leyecoChristmasLights';
    lightsBar.className = 'christmas-lights-bar no-print';
    lightsBar.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 18; i++) {
      const bulb = document.createElement('span');
      bulb.className = 'xmas-bulb';
      lightsBar.appendChild(bulb);
    }
    topbar.appendChild(lightsBar);
  }
}

function getSavedTheme() {
  const raw = localStorage.getItem('leyeco_theme') || localStorage.getItem('theme') || 'light';
  return normalizeThemeChoice(raw);
}

function applyTheme(theme) {
  const normalized = normalizeThemeChoice(theme);
  const isChristmas = normalized === 'christmas';
  const baseMode = isChristmas || normalized === 'dark' ? 'dark' : 'light';

  document.documentElement.setAttribute('data-theme', baseMode);
  document.body.setAttribute('data-theme', baseMode);
  if (isChristmas) {
    document.documentElement.setAttribute('data-seasonal-theme', 'christmas');
    document.body.setAttribute('data-seasonal-theme', 'christmas');
  } else {
    document.documentElement.removeAttribute?.('data-seasonal-theme');
    document.body.removeAttribute?.('data-seasonal-theme');
  }
  document.body.classList.toggle('light-mode', baseMode === 'light');
  document.body.classList.toggle('dark-mode', baseMode === 'dark');

  localStorage.setItem('leyeco_theme', normalized);
  localStorage.setItem('theme', normalized);
  syncForgotChristmasDecorations(isChristmas);

  if (themeToggle) {
    const nextTheme = getNextTheme(normalized);
    themeToggle.textContent = nextTheme === 'christmas' ? '🎄' : nextTheme === 'dark' ? '🌙' : '☀️';
    const label = nextTheme === 'christmas' ? 'Christmas Theme' : nextTheme === 'dark' ? 'Dark Mode' : 'Light Mode';
    themeToggle.setAttribute('aria-label', label);
    themeToggle.setAttribute('title', label);
  }
}

applyTheme(getSavedTheme());

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const current =
      document.body.getAttribute('data-seasonal-theme') === 'christmas'
        ? 'christmas'
        : document.body.getAttribute('data-theme') || 'light';
    applyTheme(getNextTheme(current));
  });
}

function issueOfflineResetCode(email) {
  const accounts = window.LeyecoAuthCrypto?.getLocalAccounts
    ? window.LeyecoAuthCrypto.getLocalAccounts()
    : [];
  const hit = accounts.find((a) => String(a.email || '').toLowerCase() === email.toLowerCase());
  if (!hit) {
    return { ok: false, error: 'No account found for that email address.' };
  }
  const array = new Uint32Array(1);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(array);
  } else {
    array[0] = Math.floor(Math.random() * 900000);
  }
  const code = String(100000 + (array[0] % 900000));
  const codeHash = window.LeyecoAuthCrypto ? window.LeyecoAuthCrypto.sha256Hex(`${email.toLowerCase()}::${code}`) : code;

  sessionStorage.setItem(
    OFFLINE_RESET_STORAGE_KEY,
    JSON.stringify({
      email: email.toLowerCase(),
      codeHash,
      expiresAt: Date.now() + 15 * 60 * 1000,
    })
  );
  return { ok: true, code };
}

function verifyAndApplyOfflineReset(email, code, newPassword) {
  try {
    const raw = sessionStorage.getItem(OFFLINE_RESET_STORAGE_KEY);
    if (!raw) return { ok: false, error: 'No active reset request found. Please request a new code.' };
    const record = JSON.parse(raw);
    if (!record || record.email !== email.toLowerCase()) {
      return { ok: false, error: 'Reset code does not match this email.' };
    }
    if (Date.now() > Number(record.expiresAt || 0)) {
      sessionStorage.removeItem(OFFLINE_RESET_STORAGE_KEY);
      return { ok: false, error: 'This reset code has expired. Please request a new code.' };
    }
    const checkHash = window.LeyecoAuthCrypto
      ? window.LeyecoAuthCrypto.sha256Hex(`${email.toLowerCase()}::${code}`)
      : code;
    if (checkHash !== record.codeHash) {
      return { ok: false, error: 'Invalid reset code. Please check the 6-digit code and try again.' };
    }
    const updated = window.LeyecoAuthCrypto?.updateAccountPasswordHash(email, newPassword);
    if (!updated) {
      return { ok: false, error: 'Account not found in local directory.' };
    }
    sessionStorage.removeItem(OFFLINE_RESET_STORAGE_KEY);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'Unable to complete offline password reset.' };
  }
}

function transitionToStep2(email, displayMessage) {
  activeEmail = email;
  requestCodeForm?.classList.add('hidden');
  resetPassForm?.classList.remove('hidden');
  if (fpSubtitle) {
    fpSubtitle.textContent = `Enter the 6-digit reset code for ${activeEmail} and set your new password.`;
  }
  showMessage(displayMessage);
  fpCodeInput?.focus();
}

async function sendResetCodeEmail(email, code) {
  try {
    const res = await fetch('/api/notifications/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LeyecoApp',
      },
      body: JSON.stringify({
        to: [email],
        title: 'Password Reset Verification Code',
        message: `Your 6-digit LEYECO III password reset code is: ${code}. This code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.`,
        ref: email,
        stage: 'Password Recovery',
      }),
    });
    const data = await res.json().catch(() => null);
    return Boolean(res.ok && data && data.success);
  } catch (e) {
    return false;
  }
}

async function handleOfflineCodeDelivery(email) {
  const localRes = issueOfflineResetCode(email);
  if (!localRes.ok) {
    showMessage(localRes.error, true);
    return;
  }
  const sent = await sendResetCodeEmail(email, localRes.code);
  transitionToStep2(
    email,
    sent
      ? `A 6-digit password reset code has been sent to ${email} (expires in 15 minutes).`
      : `Preview recovery mode: use temporary reset code ${localRes.code} (expires in 15 minutes).`
  );
}

// Step 1: Request reset code
if (requestCodeForm) {
  requestCodeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideMessage();

    const email = fpEmailInput ? fpEmailInput.value.trim() : '';
    if (!email) {
      showMessage('Please enter your email address.', true);
      fpEmailInput?.focus();
      return;
    }

    setButtonLoading(sendCodeBtn, true, 'Sending...', 'Send Reset Code');

    try {
      const res = await window.LeyecoData.fetch('auth/forgot_password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();

        if (!res.ok || !data.success) {
          if (res.status >= 500) {
            await handleOfflineCodeDelivery(email);
            return;
          }
          showMessage(data.error || 'Unable to generate password reset code.', true);
          return;
        }

        if (data.mail_sent) {
          transitionToStep2(
            email,
            data.message || `A 6-digit password reset code has been sent to ${email} (expires in 15 minutes).`
          );
          return;
        }

        const localDevCode = data.dev_reset_code || data.demo_code || '';
        const codeNotice = localDevCode ? ` (Preview Reset Code: ${localDevCode})` : '';
        transitionToStep2(email, (data.message || 'Reset code generated.') + codeNotice);
        return;
      }

      await handleOfflineCodeDelivery(email);
    } catch (err) {
      await handleOfflineCodeDelivery(email);
    } finally {
      setButtonLoading(sendCodeBtn, false, 'Sending...', 'Send Reset Code');
    }
  });
}

// Back to Step 1
if (backToEmailBtn) {
  backToEmailBtn.addEventListener('click', () => {
    hideMessage();
    resetPassForm?.classList.add('hidden');
    requestCodeForm?.classList.remove('hidden');
    if (fpSubtitle) {
      fpSubtitle.textContent = 'Enter your email to receive a password reset code.';
    }
    fpEmailInput?.focus();
  });
}

// Step 2: Verify code & update password
if (resetPassForm) {
  resetPassForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideMessage();

    const code = fpCodeInput ? fpCodeInput.value.trim() : '';
    const newPassword = newPassInput ? newPassInput.value : '';
    const confirmPassword = confirmPassInput ? confirmPassInput.value : '';

    if (!code) {
      showMessage('Please enter your 6-digit reset code.', true);
      fpCodeInput?.focus();
      return;
    }

    if (newPassword.length < 6) {
      showMessage('New password must be at least 6 characters.', true);
      newPassInput?.focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage('New Password and Confirm New Password do not match.', true);
      confirmPassInput?.focus();
      return;
    }

    setButtonLoading(resetPassBtn, true, 'Updating...', 'Update Password');

    try {
      const res = await window.LeyecoData.fetch('auth/reset_password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: activeEmail,
          code,
          password: newPassword,
        }),
      });

      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();

        if (!res.ok || !data.success) {
          if (res.status >= 500) {
            const off = verifyAndApplyOfflineReset(activeEmail, code, newPassword);
            if (!off.ok) {
              showMessage(off.error, true);
              return;
            }
            showMessage('Password updated successfully! Redirecting to Sign In...');
            resetPassForm.reset();
            setTimeout(() => {
              window.location.href = './index.html';
            }, 1300);
            return;
          }
          showMessage(data.error || 'Unable to update password.', true);
          return;
        }

        // Keep local SHA-256 hash cache synchronized with MySQL password update
        window.LeyecoAuthCrypto?.updateAccountPasswordHash(activeEmail, newPassword);

        showMessage(data.message || 'Password updated successfully! Redirecting to Sign In...');
        resetPassForm.reset();
        setTimeout(() => {
          window.location.href = './index.html';
        }, 1300);
        return;
      }

      const off = verifyAndApplyOfflineReset(activeEmail, code, newPassword);
      if (!off.ok) {
        showMessage(off.error, true);
        return;
      }
      showMessage('Password updated successfully! Redirecting to Sign In...');
      resetPassForm.reset();
      setTimeout(() => {
        window.location.href = './index.html';
      }, 1300);
    } catch (err) {
      const off = verifyAndApplyOfflineReset(activeEmail, code, newPassword);
      if (!off.ok) {
        showMessage(off.error, true);
        return;
      }
      showMessage('Password updated successfully! Redirecting to Sign In...');
      resetPassForm.reset();
      setTimeout(() => {
        window.location.href = './index.html';
      }, 1300);
    } finally {
      setButtonLoading(resetPassBtn, false, 'Updating...', 'Update Password');
    }
  });
}
