export const STANDARD_TELEGRAM_CHUNK_BYTES = 2_093_796_556; // 1.95 GiB
export const PREMIUM_TELEGRAM_CHUNK_BYTES = 4_241_280_204; // 3.95 GiB
export const TRASH_RETENTION_DAYS = 30;

export interface ChunkPlanItem {
  index: number;
  startByte: number;
  endByte: number;
  lengthBytes: number;
  partFileName: string;
}

export function getMaxChunkThreshold(isPremium: boolean): number {
  return isPremium ? PREMIUM_TELEGRAM_CHUNK_BYTES : STANDARD_TELEGRAM_CHUNK_BYTES;
}

export function planFileChunks(
  fileName: string,
  totalBytes: number,
  maxChunkBytes: number,
): ChunkPlanItem[] {
  if (totalBytes <= 0 || maxChunkBytes <= 0) return [];
  if (totalBytes <= maxChunkBytes) {
    return [
      {
        index: 0,
        startByte: 0,
        endByte: totalBytes,
        lengthBytes: totalBytes,
        partFileName: fileName,
      },
    ];
  }

  const chunks: ChunkPlanItem[] = [];
  let offset = 0;
  let index = 0;
  while (offset < totalBytes) {
    const end = Math.min(offset + maxChunkBytes, totalBytes);
    const partSuffix = String(index + 1).padStart(3, '0');
    chunks.push({
      index,
      startByte: offset,
      endByte: end,
      lengthBytes: end - offset,
      partFileName: `${fileName}.part${partSuffix}`,
    });
    offset = end;
    index++;
  }
  return chunks;
}

export async function computeFileSha256(file: File | Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let unitIdx = 0;
  while (val >= 1024 && unitIdx < units.length - 1) {
    val /= 1024;
    unitIdx++;
  }
  return `${val.toFixed(val >= 100 ? 0 : 1)} ${units[unitIdx]}`;
}

export function getDaysRemainingInTrash(
  deletedAtIso: string | null,
  now: Date = new Date(),
  retentionDays: number = TRASH_RETENTION_DAYS,
): number {
  if (!deletedAtIso) return retentionDays;
  const deletedMs = new Date(deletedAtIso).getTime();
  const elapsedDays = Math.floor((now.getTime() - deletedMs) / (1000 * 60 * 60 * 24));
  return Math.max(0, retentionDays - elapsedDays);
}

export function parseFloodWaitSeconds(errorMessage: string): number | null {
  const floodMatch = /FLOOD_WAIT_(\d+)/.exec(errorMessage);
  if (floodMatch) return Number(floodMatch[1]);
  const retryMatch = /retry after (\d+)/i.exec(errorMessage);
  if (retryMatch) return Number(retryMatch[1]);
  return null;
}
