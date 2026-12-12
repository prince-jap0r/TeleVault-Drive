import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDaysRemainingInTrash,
  getMaxChunkThreshold,
  parseFloodWaitSeconds,
  planFileChunks,
  PREMIUM_TELEGRAM_CHUNK_BYTES,
  STANDARD_TELEGRAM_CHUNK_BYTES,
} from '../src/lib/chunkEngine.ts';
import { decryptVaultText, encryptVaultText } from '../src/lib/vaultCrypto.ts';

test('planFileChunks splits >2GB standard file into sequential .part001/.part002', () => {
  const twoPointFiveGb = 2_684_354_560;
  const maxBytes = getMaxChunkThreshold(false);
  assert.equal(maxBytes, STANDARD_TELEGRAM_CHUNK_BYTES);

  const chunks = planFileChunks('archive.tar', twoPointFiveGb, maxBytes);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].partFileName, 'archive.tar.part001');
  assert.equal(chunks[1].partFileName, 'archive.tar.part002');
  assert.equal(chunks[0].lengthBytes + chunks[1].lengthBytes, twoPointFiveGb);
});

test('planFileChunks respects Telegram Premium 3.95 GiB threshold', () => {
  const threeGb = 3_221_225_472;
  const maxBytes = getMaxChunkThreshold(true);
  assert.equal(maxBytes, PREMIUM_TELEGRAM_CHUNK_BYTES);

  const chunks = planFileChunks('video4k.mkv', threeGb, maxBytes);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].partFileName, 'video4k.mkv');
});

test('parseFloodWaitSeconds extracts wait seconds accurately', () => {
  assert.equal(parseFloodWaitSeconds('RPC_ERROR: FLOOD_WAIT_14'), 14);
  assert.equal(parseFloodWaitSeconds('Too Many Requests: retry after 27'), 27);
  assert.equal(parseFloodWaitSeconds('Network timeout'), null);
});

test('getDaysRemainingInTrash computes 30-day retention window', () => {
  const now = new Date('2026-12-12T00:00:00Z');
  const fiveDaysAgo = new Date('2026-12-07T00:00:00Z').toISOString();
  const fortyDaysAgo = new Date('2026-11-01T00:00:00Z').toISOString();

  assert.equal(getDaysRemainingInTrash(fiveDaysAgo, now), 25);
  assert.equal(getDaysRemainingInTrash(fortyDaysAgo, now), 0);
});

test('AES-256-GCM + PBKDF2 encrypts and decrypts Vault payloads safely', async () => {
  const secret = 'TeleVault Private Seed Phrase 2026';
  const encrypted = await encryptVaultText(secret, '654321');
  assert.ok(!encrypted.includes(secret));

  const decrypted = await decryptVaultText(encrypted, '654321');
  assert.equal(decrypted, secret);

  await assert.rejects(async () => {
    await decryptVaultText(encrypted, '000000');
  });
});
