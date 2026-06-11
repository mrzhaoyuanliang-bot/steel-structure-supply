// src/lib/codeStore.ts
type CodeEntry = {
  code: string;
  expiresAt: number;
  nextSendAt: number;
  failedAttempts: number;
};

const CODE_TTL_MS = 5 * 60 * 1000;
const SEND_COOLDOWN_MS = 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

function nowMs() {
  return Date.now();
}

function retryAfterSeconds(target: number, now = nowMs()) {
  return Math.max(1, Math.ceil((target - now) / 1000));
}

class VerificationCodeStore {
  private readonly store = new Map<string, CodeEntry>();

  get(phone: string) {
    const entry = this.store.get(phone);
    if (!entry) return undefined;
    if (entry.expiresAt <= nowMs()) {
      this.store.delete(phone);
      return undefined;
    }
    return entry.code;
  }

  set(phone: string, code: string) {
    const now = nowMs();
    this.store.set(phone, {
      code,
      expiresAt: now + CODE_TTL_MS,
      nextSendAt: now + SEND_COOLDOWN_MS,
      failedAttempts: 0,
    });
  }

  delete(phone: string) {
    this.store.delete(phone);
  }

  canSend(phone: string) {
    const entry = this.store.get(phone);
    const now = nowMs();
    if (!entry) return { ok: true as const };
    if (entry.expiresAt <= now) {
      this.store.delete(phone);
      return { ok: true as const };
    }
    if (entry.nextSendAt > now) {
      return {
        ok: false as const,
        retryAfter: retryAfterSeconds(entry.nextSendAt, now),
      };
    }
    return { ok: true as const };
  }

  verify(phone: string, code: string) {
    const entry = this.store.get(phone);
    const now = nowMs();
    if (!entry || entry.expiresAt <= now) {
      this.store.delete(phone);
      return { ok: false as const, msg: "验证码错误或过期" };
    }

    if (entry.code !== code) {
      entry.failedAttempts += 1;
      if (entry.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        this.store.delete(phone);
        return { ok: false as const, msg: "验证码错误次数过多，请重新获取" };
      }
      return { ok: false as const, msg: "验证码错误或过期" };
    }

    this.store.delete(phone);
    return { ok: true as const };
  }
}

export const codeStore = new VerificationCodeStore();
