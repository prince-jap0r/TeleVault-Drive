import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  FolderPlus,
  Folder,
  Grid,
  List,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  FileText,
  Film,
  Image as ImageIcon,
} from 'lucide-react';
import {
  computeFileSha256,
  formatBytes,
  getDaysRemainingInTrash,
  getMaxChunkThreshold,
  planFileChunks,
} from '../../lib/chunkEngine';
import { getStrings } from '../../lib/televaultI18n';
import type { CloudFile, CloudFolder, Language, TelegramAccount } from '../../types/televault';

interface DriveTabProps {
  lang: Language;
  account: TelegramAccount;
  folders: CloudFolder[];
  files: CloudFile[];
  onCreateFolder: (name: string, parentId: string | null, colorHex: string) => void;
  onUploadFile: (file: CloudFile, rawFile?: File) => void;
  onToggleStar: (fileId: string) => void;
  onMoveToTrash: (fileId: string) => void;
  onRestoreFromTrash: (fileId: string) => void;
  onDeleteForever: (fileId: string) => void;
}

const FOLDER_COLORS = ['#00D2FF', '#10B981', '#F59E0B', '#A855F7', '#F43F5E'];

export function DriveTab({
  lang,
  account,
  folders,
  files,
  onCreateFolder,
  onUploadFile,
  onToggleStar,
  onMoveToTrash,
  onRestoreFromTrash,
  onDeleteForever,
}: DriveTabProps) {
  const strings = getStrings(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showTrash, setShowTrash] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [demoSplitThresholdKb, setDemoSplitThresholdKb] = useState<number>(0); // 0 = Real 1.95/3.95 GiB limit
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);
  const [duplicateNotice, setDuplicateNotice] = useState('');
  const [isHashing, setIsHashing] = useState(false);

  const currentFolder = folders.find((f) => f.id === currentFolderId) ?? null;

  const visibleFolders = useMemo(() => {
    if (showTrash || searchQuery.trim()) return [];
    return folders.filter((f) => f.parentId === currentFolderId);
  }, [folders, currentFolderId, showTrash, searchQuery]);

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      if (file.isEncryptedVault) return false;
      if (showTrash) return file.deletedAt !== null;
      if (file.deletedAt !== null) return false;
      if (q) {
        return (
          file.name.toLowerCase().includes(q) ||
          file.mimeType.toLowerCase().includes(q) ||
          file.sha256Hash.toLowerCase().includes(q)
        );
      }
      if (currentFolderId) return file.folderId === currentFolderId;
      return true;
    });
  }, [files, showTrash, searchQuery, currentFolderId]);

  const handleFileSelected = async (selected: File | null) => {
    if (!selected) return;
    setIsHashing(true);
    setDuplicateNotice('');
    try {
      const sha256 = await computeFileSha256(selected);
      const duplicate = files.find((f) => !f.deletedAt && f.sha256Hash === sha256);
      if (duplicate) {
        setDuplicateNotice(
          lang === 'bn'
            ? `সতর্কতা: "${duplicate.name}"-এর সাথে হুবহু SHA-256 মিল পাওয়া গেছে।`
            : `Duplicate detected: matches existing file "${duplicate.name}" (identical SHA-256).`,
        );
      }

      const maxChunk =
        demoSplitThresholdKb > 0
          ? demoSplitThresholdKb * 1024
          : getMaxChunkThreshold(account.isPremium);

      const chunks = planFileChunks(selected.name, selected.size, maxChunk);

      let previewDataUrl: string | undefined;
      if (selected.type.startsWith('image/') && selected.size <= 3_500_000) {
        previewDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(selected);
        });
      }

      onUploadFile(
        {
          id: `file_${Date.now()}`,
          folderId: currentFolderId ?? folders[0]?.id ?? 'f_docs',
          name: selected.name,
          mimeType: selected.type || 'application/octet-stream',
          sizeBytes: selected.size,
          sha256Hash: sha256,
          isChunked: chunks.length > 1,
          chunkCount: chunks.length,
          chunkPartNames: chunks.map((c) => c.partFileName),
          isEncryptedVault: false,
          isStarred: false,
          faceCluster: selected.type.startsWith('image/')
            ? 'Portraits'
            : selected.type.startsWith('video/')
              ? 'Videos'
              : 'Documents',
          previewDataUrl,
          createdAt: new Date().toISOString(),
          deletedAt: null,
        },
        selected,
      );
    } finally {
      setIsHashing(false);
    }
  };

  const handleCreateFolderSubmit = () => {
    if (!newFolderName.trim()) return;
    onCreateFolder(newFolderName.trim(), currentFolderId, newFolderColor);
    setNewFolderName('');
    setIsAddingFolder(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={strings.drive.searchPlaceholder}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl glass-panel text-sm focus:outline-none focus:border-[var(--brand-primary)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Chunk threshold mode"
            value={demoSplitThresholdKb}
            onChange={(e) => setDemoSplitThresholdKb(Number(e.target.value))}
            className="min-h-[44px] px-3 rounded-xl glass-panel text-xs font-medium"
          >
            <option value={0}>
              {account.isPremium ? 'Split > 3.95 GiB (Prod)' : 'Split > 1.95 GiB (Prod)'}
            </option>
            <option value={256}>Test Split &gt; 256 KB</option>
            <option value={1024}>Test Split &gt; 1 MB</option>
          </select>

          <button
            type="button"
            onClick={() => setShowTrash(!showTrash)}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
              showTrash
                ? 'bg-[var(--status-error)] text-white'
                : 'glass-panel text-[var(--text-primary)]'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>{showTrash ? strings.drive.rootLabel : strings.drive.trashTitle}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            className="min-h-[44px] min-w-[44px] rounded-xl glass-panel flex items-center justify-center"
            aria-label="Toggle grid or list layout"
          >
            {viewMode === 'grid' ? <List className="w-4 h-4" /> : <Grid className="w-4 h-4" />}
          </button>

          {!showTrash && (
            <>
              <button
                type="button"
                onClick={() => setIsAddingFolder(true)}
                className="min-h-[44px] px-3.5 rounded-xl glass-panel text-xs font-semibold flex items-center gap-2"
              >
                <FolderPlus className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>{strings.drive.newFolder}</span>
              </button>

              <button
                type="button"
                disabled={isHashing}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-xs font-bold flex items-center gap-2 hover:opacity-95"
              >
                <Upload className="w-4 h-4" />
                <span>{isHashing ? 'Hashing...' : strings.drive.uploadFile}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null;
                  void handleFileSelected(chosen);
                  e.target.value = '';
                }}
              />
            </>
          )}
        </div>
      </div>

      {duplicateNotice && (
        <div className="glass-panel rounded-2xl p-3.5 text-xs text-[var(--status-warning)]">
          {duplicateNotice}
        </div>
      )}

      {isAddingFolder && (
        <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="e.g. Client Videos or Tax Receipts"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] text-sm focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            {FOLDER_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setNewFolderColor(hex)}
                aria-label={`Select color ${hex}`}
                className={`w-7 h-7 rounded-full border-2 ${
                  newFolderColor === hex ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAddingFolder(false)}
              className="min-h-[44px] px-3 rounded-xl glass-panel text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreateFolderSubmit}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-xs font-bold"
            >
              Create
            </button>
          </div>
        </div>
      )}

      {/* Breadcrumb */}
      {!showTrash && currentFolder && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentFolderId(currentFolder.parentId)}
            className="min-h-[40px] px-3 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{strings.drive.rootLabel}</span>
          </button>
          <span className="text-sm font-semibold">{currentFolder.name}</span>
          <span className="text-xs text-[var(--text-secondary)]">
            · {currentFolder.telegramGroupName}
          </span>
        </div>
      )}

      {/* Folders Grid */}
      {visibleFolders.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {visibleFolders.map((folder) => {
            const count = files.filter(
              (f) => !f.deletedAt && !f.isEncryptedVault && f.folderId === folder.id,
            ).length;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => setCurrentFolderId(folder.id)}
                className="glass-panel rounded-2xl p-4 text-left hover:border-[var(--brand-primary)] transition-colors space-y-2"
              >
                <Folder className="w-7 h-7" style={{ color: folder.colorHex }} />
                <div className="font-semibold text-sm truncate">{folder.name}</div>
                <div className="text-xs text-[var(--text-secondary)] font-mono-num">
                  {count} items · {folder.telegramGroupName}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Files */}
      {visibleFiles.length === 0 ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            {showTrash
              ? lang === 'bn'
                ? '৩০-দিনের ট্র্যাশ খালি আছে।'
                : 'Your 30-day Recycle Bin is empty.'
              : strings.drive.emptyFolder}
          </p>
          {!showTrash && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-xs font-bold"
            >
              {strings.drive.uploadFile}
            </button>
          )}
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'
              : 'space-y-2.5'
          }
        >
          {visibleFiles.map((file) => {
            const Icon = file.mimeType.startsWith('image/')
              ? ImageIcon
              : file.mimeType.startsWith('video/')
                ? Film
                : FileText;
            const daysLeft = getDaysRemainingInTrash(file.deletedAt);

            return (
              <div
                key={file.id}
                className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-elevated)] flex items-center justify-center shrink-0 text-[var(--brand-primary)]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{file.name}</div>
                    <div className="text-xs text-[var(--text-secondary)] font-mono-num truncate">
                      {formatBytes(file.sizeBytes)} ·{' '}
                      {file.isChunked ? `${file.chunkCount} chunks` : '1 part'} · sha256:
                      {file.sha256Hash.slice(0, 8)}
                      {showTrash ? ` · ${daysLeft}d left` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {showTrash ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRestoreFromTrash(file.id)}
                        title={strings.drive.restore}
                        className="min-h-[40px] min-w-[40px] rounded-xl glass-panel flex items-center justify-center text-[var(--status-success)]"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteForever(file.id)}
                        title={strings.drive.deleteForever}
                        className="min-h-[40px] min-w-[40px] rounded-xl glass-panel flex items-center justify-center text-[var(--status-error)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleStar(file.id)}
                        aria-label="Star file"
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            file.isStarred
                              ? 'fill-[var(--status-warning)] text-[var(--status-warning)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveToTrash(file.id)}
                        title={strings.drive.moveToTrash}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--status-error)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
