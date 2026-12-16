/**
 * Cryptographic helpers (PBKDF2-SHA256 & PII masking) built on Web Crypto API.
 * Used to hash Admin PINs and Developer passwords before persistence so plaintext
 * secrets are never stored in Firestore or browser localStorage.
 */

const PBKDF2_ITERATIONS = 120_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = (hex || '').trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export async function hashSecretPbkdf2(
  secret: string,
  existingSaltHex?: string
): Promise<{ hashHex: string; saltHex: string }> {
  const saltHex = existingSaltHex && existingSaltHex.length >= 16 ? existingSaltHex : generateSaltHex(16);
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltBuffer = hexToBytes(saltHex);
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hashHex: bytesToHex(new Uint8Array(derivedBits)),
    saltHex,
  };
}

export async function verifySecretPbkdf2(
  inputSecret: string,
  storedHashHex?: string,
  storedSaltHex?: string
): Promise<boolean> {
  if (!inputSecret || !storedHashHex || !storedSaltHex) return false;
  try {
    const { hashHex } = await hashSecretPbkdf2(inputSecret, storedSaltHex);
    return constantTimeEqual(hashHex, storedHashHex);
  } catch {
    return false;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await window.crypto.subtle.digest('SHA-256', encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export function maskSensitiveDigits(value?: string, visibleTail = 4): string {
  const raw = (value || '').trim();
  if (!raw) return '-';
  if (raw.length <= visibleTail) return '****';
  return `${'*'.repeat(Math.min(8, Math.max(4, raw.length - visibleTail)))}${raw.slice(-visibleTail)}`;
}
