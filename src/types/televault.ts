export type Language = 'en' | 'bn';
export type ThemeMode = 'dark' | 'light';
export type MainTab = 'drive' | 'transfers' | 'gallery' | 'vault' | 'settings';

export type AuthStage =
  | 'unauthenticated'
  | 'awaiting_otp'
  | 'awaiting_2fa'
  | 'awaiting_qr'
  | 'authenticated';

export interface TelegramAccount {
  id: string;
  displayName: string;
  phoneMasked: string;
  isPremium: boolean;
  loginMethod: 'phone_otp' | 'qr_code';
  rootIndexGroup: string;
  trashGroup: string;
  connectedAt: string;
}

export interface CloudFolder {
  id: string;
  parentId: string | null;
  name: string;
  colorHex: string;
  telegramGroupName: string;
  createdAt: string;
}

export interface CloudFile {
  id: string;
  folderId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  isChunked: boolean;
  chunkCount: number;
  chunkPartNames: string[];
  isEncryptedVault: boolean;
  isStarred: boolean;
  faceCluster?: 'Portraits' | 'Documents' | 'Landscapes' | 'Videos';
  previewDataUrl?: string;
  encryptedPayload?: string;
  createdAt: string;
  deletedAt: string | null;
}

export type TransferDirection = 'upload' | 'download';
export type TransferStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'waiting_flood'
  | 'completed'
  | 'failed';

export interface TransferTask {
  taskId: string;
  fileId: string;
  fileName: string;
  direction: TransferDirection;
  totalBytes: number;
  transferredBytes: number;
  currentChunkIndex: number;
  totalChunks: number;
  status: TransferStatus;
  floodWaitSeconds?: number;
}

export interface AutoBackupRule {
  id: string;
  label: string;
  sourceDirectory: string;
  targetFolderId: string;
  wifiOnly: boolean;
  chargingOnly: boolean;
  isEnabled: boolean;
  lastSyncedAt?: string;
}

export interface FlutterProjectFile {
  path: string;
  sizeBytes: number;
  content: string;
}
