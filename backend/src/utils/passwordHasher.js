const argon2 = require("argon2");
const bcrypt = require("bcryptjs");

/** Argon2id: memory 19 MiB, 2 iterasi - cukup kuat untuk serverless tanpa timeout. */
const ARGON_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

let dummyHashPromise = null;

function dummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = argon2.hash("not-a-real-password", ARGON_OPTIONS);
  }
  return dummyHashPromise;
}

async function hashPassword(plain) {
  return argon2.hash(String(plain), ARGON_OPTIONS);
}

function isArgon2(hash) {
  return typeof hash === "string" && hash.startsWith("$argon2");
}

function isBcrypt(hash) {
  return typeof hash === "string" && /^\$2[aby]\$/.test(hash);
}

/**
 * Verifikasi password. Hash lama bcrypt tetap diterima; hash baru Argon2id.
 * Username tidak dikenal tetap menjalankan Argon2 agar timing tidak bocor.
 */
async function verifyPassword(plain, hash) {
  const value = String(plain ?? "");
  if (isArgon2(hash)) {
    try {
      return await argon2.verify(hash, value);
    } catch {
      return false;
    }
  }
  if (isBcrypt(hash)) {
    try {
      return await bcrypt.compare(value, hash);
    } catch {
      return false;
    }
  }
  try {
    await argon2.verify(await dummyHash(), value);
  } catch {
    /* dummy selalu gagal */
  }
  return false;
}

function needsRehash(hash) {
  return !isArgon2(hash);
}

module.exports = { hashPassword, verifyPassword, needsRehash };
