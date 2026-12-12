import { useEffect, useState } from 'react';
import { CloudUpload, Pause, Play, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatBytes } from '../../lib/chunkEngine';
import type { Language, TransferTask } from '../../types/televault';

interface TransfersTabProps {
  lang: Language;
  tasks: TransferTask[];
  onTogglePause: (taskId: string) => void;
  onSimulateFloodWait: () => void;
  floodCountdown: number | null;
}

export function TransfersTab({
  lang,
  tasks,
  onTogglePause,
  onSimulateFloodWait,
  floodCountdown,
}: TransfersTabProps) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  void tick;

  return (
    <div className="space-y-4">
      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">
            {lang === 'bn'
              ? 'মাল্টি-থ্রেডেড চাংক ট্রান্সফার কিউ'
              : 'Multi-Threaded Chunk Transfer Queue'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Max 3 concurrent threads · Resumable 1 MB IO stream checkpoints
          </p>
        </div>

        <button
          type="button"
          onClick={onSimulateFloodWait}
          disabled={floodCountdown !== null}
          className="min-h-[44px] px-4 rounded-xl glass-panel text-xs font-semibold flex items-center gap-2 hover:border-[var(--brand-primary)]"
        >
          <ShieldAlert className="w-4 h-4 text-[var(--status-warning)]" />
          <span>
            {floodCountdown !== null
              ? `FLOOD_WAIT Recovery: ${floodCountdown}s`
              : lang === 'bn'
                ? 'FLOOD_WAIT_4 পরীক্ষা করুন'
                : 'Test FLOOD_WAIT_4 Recovery'}
          </span>
        </button>
      </div>

      {floodCountdown !== null && (
        <div className="glass-panel rounded-2xl p-4 text-xs text-[var(--status-warning)] flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>
            RateLimitQueue paused all Telegram uploads cleanly and will auto-resume in{' '}
            <strong className="font-mono-num">{floodCountdown}s</strong> without dropping chunks.
          </span>
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="glass-panel rounded-3xl p-8 text-center text-sm text-[var(--text-secondary)]">
          {lang === 'bn'
            ? 'ড্রাইভ ট্যাব থেকে কোনো ফাইল আপলোড করলে এখানে লাইভ চাংক অগ্রগতি দেখাবে।'
            : 'Upload a file in the Drive tab to monitor live chunked transfer progress.'}
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const pct = task.totalBytes > 0
              ? Math.min(100, Math.round((task.transferredBytes / task.totalBytes) * 100))
              : 100;
            return (
              <div key={task.taskId} className="glass-panel rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CloudUpload className="w-5 h-5 text-[var(--brand-primary)] shrink-0" />
                    <span className="text-sm font-semibold truncate">{task.fileName}</span>
                  </div>
                  {task.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => onTogglePause(task.taskId)}
                      className="min-h-[40px] min-w-[40px] rounded-xl glass-panel flex items-center justify-center"
                    >
                      {task.status === 'paused' ? (
                        <Play className="w-4 h-4" />
                      ) : (
                        <Pause className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>

                <div className="h-2 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--brand-primary)] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="text-xs text-[var(--text-secondary)] font-mono-num">
                  {formatBytes(task.transferredBytes)} / {formatBytes(task.totalBytes)} · Chunk{' '}
                  {task.currentChunkIndex + 1}/{task.totalChunks} · {pct}% · {task.status}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
