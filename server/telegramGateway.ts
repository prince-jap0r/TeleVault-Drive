import { Api, TelegramClient } from 'telegram';
import { CustomFile } from 'telegram/client/uploads.js';
import { StringSession } from 'telegram/sessions/index.js';
import type { CloudFile, CloudFolder, TelegramAccount } from '../src/types/televault.ts';

interface PendingAuthSession {
  client: TelegramClient;
  phoneNumber?: string;
  phoneCodeHash?: string;
  qrAuthorized?: boolean;
  createdAt: number;
}

interface TelegramDriveIndex {
  version: number;
  folders: CloudFolder[];
  files: CloudFile[];
  updatedAt: string;
}

const ROOT_INDEX_TITLE = '[TVD-ROOT-INDEX]';
const TRASH_TITLE = '[TVD-TRASH]';

const pendingLogins = new Map<string, PendingAuthSession>();

// Clean stale pending auth sessions older than 10 minutes
setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, entry] of pendingLogins.entries()) {
    if (entry.createdAt < cutoff) {
      void entry.client.disconnect().catch(() => {});
      pendingLogins.delete(id);
    }
  }
}, 60_000).unref();

function getApiCredentials(): { apiId: number; apiHash: string } {
  const apiId = Number(process.env.TG_API_ID || 0);
  const apiHash = String(process.env.TG_API_HASH || '').trim();
  if (!apiId || !apiHash) {
    throw new Error('TELEGRAM_CREDENTIALS_NOT_CONFIGURED');
  }
  return { apiId, apiHash };
}

export function isTelegramGatewayConfigured(): boolean {
  const apiId = Number(process.env.TG_API_ID || 0);
  const apiHash = String(process.env.TG_API_HASH || '').trim();
  return apiId > 0 && apiHash.length > 0;
}

async function createConnectedClient(sessionString = ''): Promise<TelegramClient> {
  const { apiId, apiHash } = getApiCredentials();
  const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
    connectionRetries: 4,
  });
  await client.connect();
  return client;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '+•• ••••';
  return `+${digits.slice(0, 2)} •••• ${digits.slice(-4)}`;
}

async function ensurePrivateChannel(
  client: TelegramClient,
  title: string,
  about: string,
): Promise<Api.Channel> {
  const dialogs = await client.getDialogs({ limit: 100 });
  for (const d of dialogs) {
    if (d.title === title && d.entity instanceof Api.Channel) {
      return d.entity;
    }
  }

  const created = await client.invoke(
    new Api.channels.CreateChannel({
      title,
      about,
      broadcast: true,
    }),
  );

  if ('chats' in created && Array.isArray(created.chats) && created.chats[0] instanceof Api.Channel) {
    return created.chats[0];
  }
  throw new Error(`Unable to locate or create Telegram channel: ${title}`);
}

async function readOrInitializeIndex(
  client: TelegramClient,
  rootChannel: Api.Channel,
): Promise<{ index: TelegramDriveIndex; messageId: number | null }> {
  const messages = await client.getMessages(rootChannel, { limit: 10 });
  for (const msg of messages) {
    if (msg.message && msg.message.startsWith('TVD_INDEX:')) {
      try {
        const parsed = JSON.parse(msg.message.slice('TVD_INDEX:'.length)) as TelegramDriveIndex;
        return { index: parsed, messageId: msg.id };
      } catch {
        // Fallback to fresh index if corrupted
      }
    }
  }

  const initial: TelegramDriveIndex = {
    version: 1,
    folders: [
      {
        id: 'f_docs',
        parentId: null,
        name: 'Personal Documents',
        colorHex: '#00D2FF',
        telegramGroupName: '[TVD] Personal Documents',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'f_media',
        parentId: null,
        name: 'Camera & Videos',
        colorHex: '#10B981',
        telegramGroupName: '[TVD] Camera & Videos',
        createdAt: new Date().toISOString(),
      },
    ],
    files: [],
    updatedAt: new Date().toISOString(),
  };

  const sent = await client.sendMessage(rootChannel, {
    message: `TVD_INDEX:${JSON.stringify(initial)}`,
  });
  await client.pinMessage(rootChannel, sent.id, { notify: false }).catch(() => {});
  return { index: initial, messageId: sent.id };
}

async function saveIndexToTelegram(
  client: TelegramClient,
  rootChannel: Api.Channel,
  index: TelegramDriveIndex,
): Promise<void> {
  const payload = `TVD_INDEX:${JSON.stringify({
    ...index,
    updatedAt: new Date().toISOString(),
  })}`;

  const messages = await client.getMessages(rootChannel, { limit: 10 });
  const existing = messages.find((m) => m.message?.startsWith('TVD_INDEX:'));
  if (existing) {
    await client.editMessage(rootChannel, { message: existing.id, text: payload });
  } else {
    const sent = await client.sendMessage(rootChannel, { message: payload });
    await client.pinMessage(rootChannel, sent.id, { notify: false }).catch(() => {});
  }
}

/**
 * Automatic zero-friction post-login bootstrap:
 * Provisions [TVD-ROOT-INDEX] & [TVD-TRASH] inside the user's own Telegram account
 * and restores their saved folders/files automatically.
 */
export async function bootstrapUserTelegramCloud(
  client: TelegramClient,
  loginMethod: 'phone_otp' | 'qr_code',
): Promise<{
  sessionString: string;
  account: TelegramAccount;
  folders: CloudFolder[];
  files: CloudFile[];
}> {
  const me = await client.getMe();
  const rootChannel = await ensurePrivateChannel(
    client,
    ROOT_INDEX_TITLE,
    'TeleVault Drive Root Metadata Index (Auto-managed)',
  );
  await ensurePrivateChannel(
    client,
    TRASH_TITLE,
    'TeleVault Drive 30-Day Recycle Bin (Auto-managed)',
  );

  const { index } = await readOrInitializeIndex(client, rootChannel);
  const fullName = [me.firstName, me.lastName].filter(Boolean).join(' ').trim() || me.username || 'Telegram User';
  const rawSession = client.session.save() as unknown;
  const sessionString = typeof rawSession === 'string' ? rawSession : '';

  const account: TelegramAccount = {
    id: `tg_${me.id.toString()}`,
    displayName: fullName,
    phoneMasked: maskPhone(me.phone || ''),
    isPremium: Boolean((me as unknown as { premium?: boolean }).premium),
    loginMethod,
    rootIndexGroup: ROOT_INDEX_TITLE,
    trashGroup: TRASH_TITLE,
    connectedAt: new Date().toISOString(),
  };

  return {
    sessionString,
    account,
    folders: index.folders,
    files: index.files,
  };
}

export async function startPhoneOtpLogin(phoneNumber: string): Promise<{
  pendingId: string;
  phoneCodeHash: string;
}> {
  const { apiId, apiHash } = getApiCredentials();
  const client = await createConnectedClient('');
  const result = await client.sendCode({ apiId, apiHash }, phoneNumber.trim());
  const pendingId = `otp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  pendingLogins.set(pendingId, {
    client,
    phoneNumber: phoneNumber.trim(),
    phoneCodeHash: result.phoneCodeHash,
    createdAt: Date.now(),
  });

  return { pendingId, phoneCodeHash: result.phoneCodeHash };
}

export async function verifyPhoneOtpLogin(
  pendingId: string,
  code: string,
): Promise<
  | { status: 'needs_2fa'; pendingId: string }
  | {
      status: 'authenticated';
      sessionString: string;
      account: TelegramAccount;
      folders: CloudFolder[];
      files: CloudFile[];
    }
> {
  const pending = pendingLogins.get(pendingId);
  if (!pending || !pending.phoneNumber || !pending.phoneCodeHash) {
    throw new Error('OTP session expired. Please request a new code.');
  }

  try {
    await pending.client.invoke(
      new Api.auth.SignIn({
        phoneNumber: pending.phoneNumber,
        phoneCodeHash: pending.phoneCodeHash,
        phoneCode: code.trim(),
      }),
    );
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (errorMsg.includes('SESSION_PASSWORD_NEEDED')) {
      return { status: 'needs_2fa', pendingId };
    }
    throw err;
  }

  try {
    const hydrated = await bootstrapUserTelegramCloud(pending.client, 'phone_otp');
    return { status: 'authenticated', ...hydrated };
  } finally {
    await pending.client.disconnect().catch(() => {});
    pendingLogins.delete(pendingId);
  }
}

export async function verifyTwoFactorLogin(pendingId: string, password: string) {
  const pending = pendingLogins.get(pendingId);
  if (!pending) {
    throw new Error('2FA session expired. Please sign in again.');
  }

  const passwordInfo = await pending.client.invoke(new Api.account.GetPassword());
  const { computeCheck } = await import('telegram/Password.js');
  const passwordHash = await computeCheck(passwordInfo, password);

  await pending.client.invoke(
    new Api.auth.CheckPassword({
      password: passwordHash,
    }),
  );

  try {
    const hydrated = await bootstrapUserTelegramCloud(pending.client, 'phone_otp');
    return { status: 'authenticated' as const, ...hydrated };
  } finally {
    await pending.client.disconnect().catch(() => {});
    pendingLogins.delete(pendingId);
  }
}

function toQrUri(tokenBytes: Uint8Array | Buffer): string {
  const b64 = Buffer.from(tokenBytes)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `tg://login?token=${b64}`;
}

export async function startQrCodeLogin(): Promise<{ pendingId: string; qrUri: string }> {
  const { apiId, apiHash } = getApiCredentials();
  const client = await createConnectedClient('');
  const pendingId = `qr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const entry: PendingAuthSession = {
    client,
    qrAuthorized: false,
    createdAt: Date.now(),
  };
  pendingLogins.set(pendingId, entry);

  client.addEventHandler((update: unknown) => {
    if (update instanceof Api.UpdateLoginToken) {
      entry.qrAuthorized = true;
    }
  });

  const tokenRes = await client.invoke(
    new Api.auth.ExportLoginToken({
      apiId,
      apiHash,
      exceptIds: [],
    }),
  );

  if (tokenRes instanceof Api.auth.LoginToken) {
    return { pendingId, qrUri: toQrUri(tokenRes.token) };
  }

  throw new Error('Unable to generate Telegram QR login token.');
}

export async function pollQrCodeLogin(pendingId: string): Promise<
  | { status: 'pending'; qrUri?: string }
  | {
      status: 'authenticated';
      sessionString: string;
      account: TelegramAccount;
      folders: CloudFolder[];
      files: CloudFile[];
    }
> {
  const pending = pendingLogins.get(pendingId);
  if (!pending) {
    throw new Error('QR session expired. Refresh to get a new QR code.');
  }

  const { apiId, apiHash } = getApiCredentials();
  const tokenRes = await pending.client.invoke(
    new Api.auth.ExportLoginToken({
      apiId,
      apiHash,
      exceptIds: [],
    }),
  );

  if (tokenRes instanceof Api.auth.LoginTokenSuccess) {
    try {
      const hydrated = await bootstrapUserTelegramCloud(pending.client, 'qr_code');
      return { status: 'authenticated', ...hydrated };
    } finally {
      await pending.client.disconnect().catch(() => {});
      pendingLogins.delete(pendingId);
    }
  }

  if (tokenRes instanceof Api.auth.LoginToken) {
    return { status: 'pending', qrUri: toQrUri(tokenRes.token) };
  }

  return { status: 'pending' };
}

export async function restoreUserTelegramCloud(sessionString: string) {
  const client = await createConnectedClient(sessionString);
  try {
    return await bootstrapUserTelegramCloud(client, 'phone_otp');
  } finally {
    await client.disconnect().catch(() => {});
  }
}

export async function syncUserIndex(
  sessionString: string,
  folders: CloudFolder[],
  files: CloudFile[],
): Promise<void> {
  const client = await createConnectedClient(sessionString);
  try {
    const rootChannel = await ensurePrivateChannel(
      client,
      ROOT_INDEX_TITLE,
      'TeleVault Drive Root Metadata Index (Auto-managed)',
    );
    await saveIndexToTelegram(client, rootChannel, {
      version: 1,
      folders,
      files,
      updatedAt: new Date().toISOString(),
    });
  } finally {
    await client.disconnect().catch(() => {});
  }
}

export async function uploadFileDirectToUserTelegram(params: {
  sessionString: string;
  folderName: string;
  fileName: string;
  fileBuffer: Buffer;
  captionJson: string;
}): Promise<{ messageId: number; channelTitle: string }> {
  const client = await createConnectedClient(params.sessionString);
  try {
    const channelTitle = `[TVD] ${params.folderName}`;
    const targetChannel = await ensurePrivateChannel(
      client,
      channelTitle,
      `TeleVault Drive folder: ${params.folderName}`,
    );

    const customFile = new CustomFile(
      params.fileName,
      params.fileBuffer.length,
      '',
      params.fileBuffer,
    );

    const uploaded = await client.uploadFile({
      file: customFile,
      workers: 2,
    });

    const sent = await client.sendFile(targetChannel, {
      file: uploaded,
      caption: params.captionJson,
    });

    return { messageId: sent.id, channelTitle };
  } finally {
    await client.disconnect().catch(() => {});
  }
}
