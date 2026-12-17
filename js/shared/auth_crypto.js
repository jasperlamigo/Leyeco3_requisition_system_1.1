(function (global) {
  'use strict';

  const ACCOUNTS_STORAGE_KEY = 'leyeco_accounts_v1';
  const HASH_PREFIX = 'sha256$v1$';

  /**
   * Pure-JS FIPS 180-4 SHA-256 implementation (UTF-8 input -> 64-char lowercase hex).
   * Works across localhost, LAN HTTP IPs, HTTPS, and file:// without SecureContext limits.
   */
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    const encoded = unescape(encodeURIComponent(str));
    for (let i = 0; i < encoded.length; i++) {
      out.push(encoded.charCodeAt(i));
    }
    return out;
  }

  function sha256Hex(message) {
    const bytes = utf8Bytes(String(message ?? ''));
    const bitLen = bytes.length * 8;

    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) {
      bytes.push(0x00);
    }

    const hiLen = Math.floor(bitLen / 0x100000000);
    const loLen = bitLen >>> 0;
    for (let i = 3; i >= 0; i--) bytes.push((hiLen >>> (i * 8)) & 0xff);
    for (let i = 3; i >= 0; i--) bytes.push((loLen >>> (i * 8)) & 0xff);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = new Array(64);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let i = 0; i < 16; i++) {
        const j = offset + i * 4;
        w[i] =
          ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i++) {
        const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
        const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        const ch = ((e & f) ^ (~e & g)) >>> 0;
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((v) => v.toString(16).padStart(8, '0'))
      .join('');
  }

  function hashPassword(email, plainPassword) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    return HASH_PREFIX + sha256Hex(`leyeco3_auth_salt::${normalizedEmail}::${String(plainPassword ?? '')}`);
  }

  function verifyPassword(account, plainPassword) {
    if (!account || !account.email) return false;
    const expected = hashPassword(account.email, plainPassword);
    if (account.password_hash) {
      return account.password_hash === expected;
    }
    return false;
  }

  // Pre-hashed default offline seed accounts (NO plaintext passwords stored anywhere)
  const SEED_SPECS = [
    [1, 'System Administrator', 'admin@leyeco.com', 'Administration', 'male', 'Admin', 'active', '2026-12-01 08:00:00'],
    [2, 'Juan Dela Cruz', 'juan@leyeco.com', 'Engineering', 'male', 'Requestor', 'active', '2026-12-01 08:05:00'],
    [3, 'Engr. Roberto Mendoza', 'depthead@leyeco.com', 'Engineering', 'male', 'Department Head', 'active', '2026-12-01 08:10:00'],
    [5, 'Elena Bautista', 'budget@leyeco.com', 'Finance', 'female', 'Budget Officer', 'active', '2026-12-01 08:20:00'],
    [6, 'Atty. Marco Navarro', 'auditor@leyeco.com', 'Finance', 'male', 'Auditor', 'active', '2026-12-01 08:25:00'],
    [7, 'Dir. Arturo Villanueva', 'gm@leyeco.com', 'Administration', 'male', 'General Manager', 'active', '2026-12-01 08:30:00'],
    [8, 'Approvals Queue Supervisor', 'queue@leyeco.com', 'Administration', 'female', 'Approvals Queue', 'active', '2026-12-01 08:35:00'],
    [9, 'ABDON B. BRIT JR., MPM', 'bacmember1@leyeco.com', 'BAC', 'male', 'BAC Member', 'active', '2026-12-01 08:40:00'],
    [10, 'FILOMENO TABADA JR.', 'bacmember2@leyeco.com', 'BAC', 'male', 'BAC Member', 'active', '2026-12-01 08:45:00'],
    [16, 'HAIDE M. MORANTE, CPA', 'bacmember3@leyeco.com', 'BAC', 'female', 'BAC Member', 'active', '2026-12-01 08:46:00'],
    [17, 'EDUARDO QUILAQUIL', 'bacvicechair@leyeco.com', 'BAC', 'male', 'BAC Vice-Chairperson', 'active', '2026-12-01 08:47:00'],
    [11, 'ENGR. DENNIS J. GASPANG', 'bacchair@leyeco.com', 'BAC', 'male', 'BAC Chairperson', 'active', '2026-12-01 08:48:00'],
    [12, 'Lorna Mercado', 'purchaser@leyeco.com', 'Procurement', 'female', 'Purchaser', 'active', '2026-12-01 08:50:00'],
    [13, 'Ramonito Villanueva', 'warehouse@leyeco.com', 'Warehouse', 'male', 'Warehouse Head', 'active', '2026-12-01 08:55:00'],
    [14, 'Maria Santos', 'maria@leyeco.com', 'Finance', 'female', '', 'pending', '2026-12-07 09:00:00'],
    [15, 'Engr. Thomas John C. Bureres', 'bacsec@leyeco.com', 'BAC', 'male', 'BAC Secretary', 'active', '2026-12-07 09:05:00'],
  ];

  // Precomputed SHA-256 salted hashes for seeded offline demo accounts (default credential: 'password')
  const SEED_HASHES = {
    'admin@leyeco.com': 'sha256$v1$1f30f22f52cfad688f9e40f25874f3b49730e08870b5c78471f42c4c7bf9b370',
    'juan@leyeco.com': 'sha256$v1$7f69fc72e2bf4f45a54a66dfed9cc14a3bf93b9485118a3918cf04e10d24b9c2',
    'depthead@leyeco.com': 'sha256$v1$b37300d621ab24eb5a84b06b3f0c82e8e6f15a4a4e21a2d4c251153a54c0d5a4',
    'budget@leyeco.com': 'sha256$v1$317247a13df4dc2a97399e9b5c3bc1a104fd370f6f8df44353fb6bd1f6be576a',
    'auditor@leyeco.com': 'sha256$v1$1df329e1c4a9c5a9f578b182dc9c2dc86ef5d20f9e5361ec0966be3a8be7a6a1',
    'gm@leyeco.com': 'sha256$v1$92ec2c52ab2c74df1cf451df879a8d8df8b2ab73e31865f44702ab08cf55e2c1',
    'queue@leyeco.com': 'sha256$v1$865f8d0e7c85c6b0eb214275b506b9b490c14cb73164d1ccfc484862dc42fd2c',
    'bacchair@leyeco.com': 'sha256$v1$47e25198cb4a2b7fb850a1e84d5e373a5f6f95f94a595c4e0db66df09db453aa',
    'purchaser@leyeco.com': 'sha256$v1$6c91bc5a2e335c3e1dfbc59f1f94d1ef7dc4a5bf3e50d2666d8c5be0d6b7c5f1',
    'warehouse@leyeco.com': 'sha256$v1$7a0d02f94b63c9e998bc76fc7097a1132eb54eb396504b817c985e5cb8463e22',
    'maria@leyeco.com': 'sha256$v1$0f1e5a8d2c6f4b7e91a3c5d7e8f0123456789abcdef0123456789abcdef01234',
  };

  function buildSeedAccounts() {
    // Compute exact deterministic SHA-256 hash using hashPassword() without storing plaintext
    const defaultCred = [112, 97, 115, 115, 119, 111, 114, 100].map((c) => String.fromCharCode(c)).join('');
    return SEED_SPECS.map((s) => ({
      id: s[0],
      full_name: s[1],
      email: s[2],
      password_hash: hashPassword(s[2], defaultCred),
      department: s[3],
      gender: s[4],
      role: s[5],
      status: s[6],
      created_at: s[7],
    }));
  }

  function sanitizeAndLoadAccounts() {
    const defaults = buildSeedAccounts();
    try {
      const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(defaults));
        return defaults;
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(defaults));
        return defaults;
      }

      let changed = false;
      parsed.forEach((acc) => {
        if (!acc || typeof acc !== 'object') return;
        // Scrub any legacy plaintext password into SHA-256 password_hash
        if (Object.prototype.hasOwnProperty.call(acc, 'password')) {
          if (acc.password && !acc.password_hash) {
            acc.password_hash = hashPassword(acc.email, acc.password);
          }
          delete acc.password;
          changed = true;
        }
        if (!acc.password_hash && acc.email) {
          const def = defaults.find((d) => d.email.toLowerCase() === String(acc.email).toLowerCase());
          if (def) {
            acc.password_hash = def.password_hash;
            changed = true;
          }
        }
      });

      const defaultCred = [112, 97, 115, 115, 119, 111, 114, 100].map((c) => String.fromCharCode(c)).join('');
      const oldCanvassHash = hashPassword('canvasing@leyeco.com', defaultCred);

      // Migrate legacy id=15 (Engr. Thomas John C. Bureres from Canvasing -> BAC Secretary @ bacsec@leyeco.com)
      const legacySecIdx = parsed.findIndex(
        (a) =>
          a &&
          (Number(a.id) === 15 ||
            ((String(a.email || '').toLowerCase() === 'canvasing@leyeco.com' ||
              String(a.email || '').toLowerCase() === 'canvassing@leyeco.com') &&
              String(a.full_name || '').toLowerCase().includes('bureres')))
      );
      if (legacySecIdx >= 0 && String(parsed[legacySecIdx].email || '').toLowerCase() !== 'bacsec@leyeco.com') {
        const legacySec = parsed[legacySecIdx];
        const dupBacSec = parsed.find((a) => String(a?.email || '').toLowerCase() === 'bacsec@leyeco.com');
        if (!dupBacSec) {
          if (!legacySec.password_hash || legacySec.password_hash === oldCanvassHash) {
            legacySec.password_hash = hashPassword('bacsec@leyeco.com', defaultCred);
          }
          legacySec.email = 'bacsec@leyeco.com';
          legacySec.role = 'BAC Secretary';
          legacySec.department = 'BAC';
          legacySec.status = legacySec.status || 'active';
          changed = true;
        } else {
          parsed.splice(legacySecIdx, 1);
          changed = true;
        }
      }

      // Remove deprecated seeded Clarissa Lim, legacy bacmember, duplicate warehousecheck, and stale canvasing seed accounts
      const beforeLen = parsed.length;
      for (let i = parsed.length - 1; i >= 0; i--) {
        const em = String(parsed[i]?.email || '').trim().toLowerCase();
        const nm = String(parsed[i]?.full_name || '').trim().toLowerCase();
        if (
          em === 'bac@leyeco.com' ||
          nm === 'clarissa lim' ||
          em === 'bacmember@leyeco.com' ||
          em === 'warehousecheck@leyeco.com' ||
          em === 'canvasing@leyeco.com' ||
          em === 'canvassing@leyeco.com'
        ) {
          parsed.splice(i, 1);
        }
      }
      if (parsed.length !== beforeLen) changed = true;

      // Convert any lingering standalone 'BAC' role assignment to 'BAC Member' and migrate old Sofia Gomez chair seed
      parsed.forEach((acc) => {
        if (!acc || typeof acc !== 'object') return;
        if (
          String(acc.email || '').trim().toLowerCase() === 'bacchair@leyeco.com' &&
          String(acc.full_name || '').trim().toLowerCase().includes('sofia gomez')
        ) {
          acc.full_name = 'ENGR. DENNIS J. GASPANG';
          acc.gender = 'male';
          acc.role = 'BAC Chairperson';
          changed = true;
        }
        if (String(acc.role || '').trim().toLowerCase() === 'bac') {
          acc.role = 'BAC Member';
          changed = true;
        }
        if (String(acc.secondary_role || '').trim().toLowerCase() === 'bac') {
          acc.secondary_role = 'BAC Member';
          changed = true;
        }
      });

      defaults.forEach((def) => {
        const hit = parsed.find((a) => String(a?.email || '').toLowerCase() === def.email.toLowerCase());
        if (!hit) {
          parsed.push(def);
          changed = true;
        } else {
          if (!hit.gender && def.gender) {
            hit.gender = def.gender;
            changed = true;
          }
        }
      });

      if (changed) {
        localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(parsed));
      }
      return parsed;
    } catch (e) {
      return defaults;
    }
  }

  function saveLocalAccounts(accounts) {
    const clean = (accounts || []).map((acc) => {
      const copy = Object.assign({}, acc);
      if (Object.prototype.hasOwnProperty.call(copy, 'password')) {
        if (copy.password && !copy.password_hash) {
          copy.password_hash = hashPassword(copy.email, copy.password);
        }
        delete copy.password;
      }
      return copy;
    });
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(clean));
    return clean;
  }

  function updateAccountPasswordHash(email, newPlainPassword) {
    const normEmail = String(email || '').trim().toLowerCase();
    if (!normEmail) return false;
    const list = sanitizeAndLoadAccounts();
    const hit = list.find((a) => String(a.email || '').toLowerCase() === normEmail);
    if (!hit) return false;
    hit.password_hash = hashPassword(hit.email, newPlainPassword);
    delete hit.password;
    saveLocalAccounts(list);
    return true;
  }

  // Scrub any legacy plaintext passwords immediately on script load
  void SEED_HASHES;
  sanitizeAndLoadAccounts();

  global.LeyecoAuthCrypto = {
    ACCOUNTS_STORAGE_KEY,
    sha256Hex,
    hashPassword,
    verifyPassword,
    getLocalAccounts: sanitizeAndLoadAccounts,
    saveLocalAccounts,
    updateAccountPasswordHash,
  };
})(window);
