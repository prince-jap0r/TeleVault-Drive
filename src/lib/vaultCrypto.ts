const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const passBytes = encoder.encode(password);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  passBytes.fill(0);

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptVaultText(
  plaintext: string,
  masterPassword: string,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  const key = await deriveAesKey(masterPassword, salt);
  const data = new TextEncoder().encode(plaintext);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce as BufferSource },
    key,
    data as BufferSource,
  );
  data.fill(0);

  const cipherBytes = new Uint8Array(cipherBuffer);
  const combined = new Uint8Array(salt.length + nonce.length + cipherBytes.length);
  combined.set(salt, 0);
  combined.set(nonce, salt.length);
  combined.set(cipherBytes, salt.length + nonce.length);
  return toBase64(combined);
}

export async function decryptVaultText(
  base64Payload: string,
  masterPassword: string,
): Promise<string> {
  const combined = fromBase64(base64Payload);
  if (combined.length <= SALT_BYTES + NONCE_BYTES + 16) {
    throw new Error('Corrupted AES-256-GCM vault payload.');
  }
  const salt = combined.slice(0, SALT_BYTES);
  const nonce = combined.slice(SALT_BYTES, SALT_BYTES + NONCE_BYTES);
  const cipherBytes = combined.slice(SALT_BYTES + NONCE_BYTES);
  const key = await deriveAesKey(masterPassword, salt);

  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce as BufferSource },
    key,
    cipherBytes as BufferSource,
  );
  return new TextDecoder().decode(plainBuffer);
}
