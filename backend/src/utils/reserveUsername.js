import crypto from "crypto";

class BloomFilter {
  constructor(size = 200000, hashCount = 4) {
    this.size = size;
    this.hashCount = hashCount;
    this.bits = new Uint8Array(size);
  }

  normalize(value) {
    return String(value || "").trim().toLowerCase();
  }

  getIndices(value) {
    const norm = this.normalize(value);
    const indices = [];
    for (let i = 0; i < this.hashCount; i++) {
      const digest = crypto
        .createHash("sha256")
        .update(`${i}:${norm}`)
        .digest();
      const num = digest.readUInt32BE(0);
      indices.push(num % this.size);
    }
    return indices;
  }

  add(value) {
    for (const idx of this.getIndices(value)) {
      this.bits[idx] = 1;
    }
  }

  mightContain(value) {
    for (const idx of this.getIndices(value)) {
      if (this.bits[idx] === 0) return false;
    }
    return true;
  }
}

const LOCK_TTL_MS = 2 * 60 * 1000; // 2 minutes
const locks = new Map(); // normalized username -> { holderId, expiresAt }

let bloom = new BloomFilter(200000, 4);
let isSeeded = false;
let trackedCount = 0;

function findUserByUsername(prisma, trimmedUsername) {
  // Note: use `mode: "insensitive"` only if your Prisma provider is PostgreSQL or MongoDB
  return prisma.user.findFirst({
    where: {
      username: trimmedUsername,
    },
    select: { id: true },
  });
}

export async function initUsernameBloom(prisma) {
  const nextBloom = new BloomFilter(200000, 4);

  const users = await prisma.user.findMany({
    select: { username: true },
  });

  for (const user of users) {
    if (user.username) {
      nextBloom.add(user.username);
    }
  }

  bloom = nextBloom;
  trackedCount = users.length;
  isSeeded = true;

  console.log(`[Bloom] Seeded ${trackedCount} existing usernames.`);
}

export function addUsernameToBloom(username) {
  if (!username) return;
  bloom.add(username);
  trackedCount += 1;
}

export function getBloomStatus() {
  return {
    isSeeded,
    trackedCount,
    size: bloom.size,
    hashCount: bloom.hashCount,
  };
}

function cleanExpiredLock(normUsername) {
  const entry = locks.get(normUsername);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    locks.delete(normUsername);
    return null;
  }
  return entry;
}

export async function checkUsername(prisma, rawUsername, viewerKey = null) {
  const trimmed = String(rawUsername || "").trim();
  const norm = trimmed.toLowerCase();

  // 1. Check active 2-minute lock first
  const activeLock = cleanExpiredLock(norm);
  if (activeLock && activeLock.holderId !== viewerKey) {
    return {
      isAvailable: false,
      reason: "locked",
      expiresAt: activeLock.expiresAt,
      checkedBloom: isSeeded,
    };
  }

  // 2. Fast negative check via Bloom filter (only when seeded)
  if (isSeeded && !bloom.mightContain(norm)) {
    return {
      isAvailable: true,
      reason: "bloom_miss",
      expiresAt: activeLock ? activeLock.expiresAt : null,
      checkedBloom: true,
    };
  }

  // 3. Bloom hit (or unseeded): verify in database
  const existing = await findUserByUsername(prisma, trimmed);

  if (existing) {
    bloom.add(norm);
    return {
      isAvailable: false,
      reason: "taken",
      expiresAt: null,
      checkedBloom: isSeeded,
    };
  }

  return {
    isAvailable: true,
    reason: isSeeded ? "bloom_false_positive" : "db_unseeded",
    expiresAt: activeLock ? activeLock.expiresAt : null,
    checkedBloom: isSeeded,
  };
}

export async function lockUsername(prisma, rawUsername, holderId) {
  const trimmed = String(rawUsername || "").trim();
  const norm = trimmed.toLowerCase();

  const existing = await findUserByUsername(prisma, trimmed);

  if (existing) {
    bloom.add(norm);
    return { locked: false, reason: "taken" };
  }

  const currentLock = cleanExpiredLock(norm);
  if (currentLock && currentLock.holderId !== holderId) {
    return {
      locked: false,
      reason: "locked_by_other",
      expiresAt: currentLock.expiresAt,
    };
  }

  const expiresAt = Date.now() + LOCK_TTL_MS;
  locks.set(norm, { holderId, expiresAt });

  return {
    locked: true,
    expiresAt,
    ttlSeconds: 120,
  };
}

export function verifyUsernameLock(rawUsername, holderId) {
  const norm = String(rawUsername || "").trim().toLowerCase();
  const entry = cleanExpiredLock(norm);
  return !entry || entry.holderId === holderId;
}

export function releaseUsernameLock(rawUsername, holderId) {
  const norm = String(rawUsername || "").trim().toLowerCase();
  const entry = cleanExpiredLock(norm);
  if (entry && entry.holderId === holderId) {
    locks.delete(norm);
    return true;
  }
  return false;
}