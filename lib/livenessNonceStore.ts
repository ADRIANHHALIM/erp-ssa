const NONCE_TTL_MS = 10 * 60 * 1000;

const globalForNonces = globalThis as unknown as {
  ssaConsumedNonces?: Map<string, number>;
};

const consumedNonces: Map<string, number> =
  globalForNonces.ssaConsumedNonces ?? new Map<string, number>();

if (!globalForNonces.ssaConsumedNonces) {
  globalForNonces.ssaConsumedNonces = consumedNonces;
}

function pruneExpiredNonces(now: number) {
  for (const [key, ts] of consumedNonces.entries()) {
    if (now - ts > NONCE_TTL_MS) {
      consumedNonces.delete(key);
    }
  }
}

/**
 * Marks a challengeNonce as consumed. Returns false if already consumed (replay).
 */
export function consumeChallengeNonce(nonce: string): boolean {
  const now = Date.now();
  pruneExpiredNonces(now);
  if (consumedNonces.has(nonce)) {
    return false;
  }
  consumedNonces.set(nonce, now);
  return true;
}

export function roundDescriptor(vec: number[]): number[] {
  return vec.map((v) => Number(v.toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
