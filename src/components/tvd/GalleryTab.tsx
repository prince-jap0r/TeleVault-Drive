import { useMemo, useState } from 'react';
import { Film, Image as ImageIcon, X } from 'lucide-react';
import { formatBytes } from '../../lib/chunkEngine';
import type { CloudFile, Language } from '../../types/televault';

interface GalleryTabProps {
  lang: Language;
  files: CloudFile[];
}

export function GalleryTab({ lang, files }: GalleryTabProps) {
  const [filter, setFilter] = useState<'All' | 'Portraits' | 'Videos'>('All');
  const [selectedMedia, setSelectedMedia] = useState<CloudFile | null>(null);

  const mediaFiles = useMemo(() => {
    return files.filter((f) => {
      if (f.deletedAt || f.isEncryptedVault) return false;
      const isMedia = f.mimeType.startsWith('image/') || f.mimeType.startsWith('video/');
      if (!isMedia) return false;
      if (filter === 'Portraits') return f.mimeType.startsWith('image/');
      if (filter === 'Videos') return f.mimeType.startsWith('video/');
      return true;
    });
  }, [files, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">
            {lang === 'bn'
              ? 'স্মার্ট ফটো ও ভিডিও টাইমলাইন'
              : 'Smart Photo Timeline & Byte-Range Streaming'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            On-device ML clustering · Zero external AI cloud uploads
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface-elevated)]">
          {(['All', 'Portraits', 'Videos'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                filter === tab
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {mediaFiles.length === 0 ? (
        <div className="glass-panel rounded-3xl p-8 text-center text-sm text-[var(--text-secondary)]">
          {lang === 'bn'
            ? 'ড্রাইভে যেকোনো ছবি বা ভিডিও আপলোড করলে এখানে স্মার্ট গ্যালারিতে দেখাবে।'
            : 'Upload any photo or video in Drive to preview it in the Smart Gallery.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {mediaFiles.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedMedia(item)}
              className="glass-panel rounded-2xl overflow-hidden text-left hover:border-[var(--brand-primary)] transition-colors"
            >
              <div className="aspect-square bg-[var(--bg-surface-elevated)] flex items-center justify-center overflow-hidden">
                {item.previewDataUrl ? (
                  <img
                    src={item.previewDataUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                ) : item.mimeType.startsWith('video/') ? (
                  <Film className="w-10 h-10 text-[var(--brand-primary)]" />
                ) : (
                  <ImageIcon className="w-10 h-10 text-[var(--brand-primary)]" />
                )}
              </div>
              <div className="p-3">
                <div className="text-xs font-semibold truncate">{item.name}</div>
                <div className="text-[11px] text-[var(--text-secondary)] font-mono-num">
                  {formatBytes(item.sizeBytes)} · {new Date(item.createdAt).toLocaleDateString()}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedMedia && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-3xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold truncate">{selectedMedia.name}</div>
              <button
                type="button"
                onClick={() => setSelectedMedia(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl glass-panel flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selectedMedia.previewDataUrl ? (
              <img
                src={selectedMedia.previewDataUrl}
                alt={selectedMedia.name}
                className="w-full max-h-80 object-contain rounded-2xl bg-black/40"
              />
            ) : (
              <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                Sequential TDLib byte-range streaming ready ({selectedMedia.chunkCount} chunk parts).
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
