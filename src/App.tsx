import { useEffect, useState } from 'react';
import {
  Cloud,
  Image as ImageIcon,
  Lock,
  Settings,
  ArrowUpDown,
} from 'lucide-react';
import { AuthScreen, type TelegramLoginPayload } from './components/tvd/AuthScreen';
import { DriveTab } from './components/tvd/DriveTab';
import { GalleryTab } from './components/tvd/GalleryTab';
import { SettingsTab } from './components/tvd/SettingsTab';
import { TransfersTab } from './components/tvd/TransfersTab';
import { VaultTab, type VaultItem } from './components/tvd/VaultTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { getStrings } from './lib/televaultI18n';
import type {
  AutoBackupRule,
  CloudFile,
  CloudFolder,
  Language,
  MainTab,
  TelegramAccount,
  ThemeMode,
  TransferTask,
} from './types/televault';

const STORAGE_KEY = 'televault_drive_state_v2';

const DEFAULT_FOLDERS: CloudFolder[] = [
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
];

const DEFAULT_RULES: AutoBackupRule[] = [
  {
    id: 'rule_cam',
    label: 'Camera Roll (DCIM)',
    sourceDirectory: '/storage/emulated/0/DCIM/Camera',
    targetFolderId: 'f_media',
    wifiOnly: true,
    chargingOnly: false,
    isEnabled: true,
  },
  {
    id: 'rule_wa',
    label: 'WhatsApp Media',
    sourceDirectory: '/storage/emulated/0/Android/media/com.whatsapp',
    targetFolderId: 'f_docs',
    wifiOnly: true,
    chargingOnly: true,
    isEnabled: false,
  },
];

function TeleVaultShell() {
  const [lang, setLang] = useState<Language>('en');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeTab, setActiveTab] = useState<MainTab>('drive');
  const [account, setAccount] = useState<TelegramAccount | null>(null);
  const [telegramSession, setTelegramSession] = useState<string>('');
  const [folders, setFolders] = useState<CloudFolder[]>(DEFAULT_FOLDERS);
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [transfers, setTransfers] = useState<TransferTask[]>([]);
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [backupRules, setBackupRules] = useState<AutoBackupRule[]>(DEFAULT_RULES);
  const [floodCountdown, setFloodCountdown] = useState<number | null>(null);
  const [syncNotice, setSyncNotice] = useState<string>('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          lang?: Language;
          theme?: ThemeMode;
          account?: TelegramAccount | null;
          telegramSession?: string;
          folders?: CloudFolder[];
          files?: CloudFile[];
          vaultItems?: VaultItem[];
          backupRules?: AutoBackupRule[];
        };
        if (parsed.lang) setLang(parsed.lang);
        if (parsed.theme) setTheme(parsed.theme);
        if (parsed.account) setAccount(parsed.account);
        if (parsed.telegramSession) setTelegramSession(parsed.telegramSession);
        if (Array.isArray(parsed.folders) && parsed.folders.length > 0) {
          setFolders(parsed.folders);
        }
        if (Array.isArray(parsed.files)) setFiles(parsed.files);
        if (Array.isArray(parsed.vaultItems)) setVaultItems(parsed.vaultItems);
        if (Array.isArray(parsed.backupRules)) setBackupRules(parsed.backupRules);
      }
    } catch {
      // Ignore corrupt local cache
    }
  }, []);

  // Automatic silent restore from the user's own Telegram [TVD-ROOT-INDEX] if session exists
  useEffect(() => {
    if (!telegramSession) return;
    fetch('/api/v1/telegram/cloud/bootstrap', {
      method: 'POST',
      headers: { 'x-telegram-session': telegramSession },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!res?.data) return;
        if (Array.isArray(res.data.folders) && res.data.folders.length > 0) {
          setFolders(res.data.folders);
        }
        if (Array.isArray(res.data.files)) {
          setFiles(res.data.files);
        }
      })
      .catch(() => {});
  }, [telegramSession]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          lang,
          theme,
          account,
          telegramSession,
          folders,
          files,
          vaultItems,
          backupRules,
        }),
      );
    } catch {
      // Ignore quota exceeded for large preview images
    }
  }, [lang, theme, account, telegramSession, folders, files, vaultItems, backupRules]);

  const strings = getStrings(lang);

  const syncIndexToUserTelegram = async (
    nextFolders: CloudFolder[],
    nextFiles: CloudFile[],
  ) => {
    if (!telegramSession) return;
    try {
      await fetch('/api/v1/telegram/cloud/sync-index', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-telegram-session': telegramSession,
        },
        body: JSON.stringify({ folders: nextFolders, files: nextFiles }),
      });
    } catch {
      setSyncNotice('Offline: changes cached locally and will sync to Telegram on reconnect.');
    }
  };

  const handleAuthenticated = (payload: TelegramLoginPayload) => {
    setAccount(payload.account);
    setTelegramSession(payload.sessionString);
    if (payload.folders && payload.folders.length > 0) {
      setFolders(payload.folders);
    }
    if (payload.files) {
      setFiles(payload.files);
    }
    setSyncNotice(
      payload.isSandbox
        ? ''
        : lang === 'bn'
          ? 'টেলিগ্রাম ক্লাউড স্বয়ংক্রিয়ভাবে সংযুক্ত হয়েছে — আপনার সব ডাটা আপনার টেলিগ্রামে সংরক্ষিত থাকবে।'
          : 'Connected to your Telegram Cloud — all folders & files sync automatically inside your Telegram.',
    );
  };

  const handleSimulateFloodWait = () => {
    setFloodCountdown(5);
    const timer = setInterval(() => {
      setFloodCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  if (!account) {
    return (
      <AuthScreen
        lang={lang}
        theme={theme}
        onToggleLang={() => setLang(lang === 'en' ? 'bn' : 'en')}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const navItems: Array<{ id: MainTab; label: string; Icon: typeof Cloud }> = [
    { id: 'drive', label: strings.nav.drive, Icon: Cloud },
    { id: 'transfers', label: strings.nav.transfers, Icon: ArrowUpDown },
    { id: 'gallery', label: strings.nav.gallery, Icon: ImageIcon },
    { id: 'vault', label: strings.nav.vault, Icon: Lock },
    { id: 'settings', label: strings.nav.settings, Icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-8">
      <header className="sticky top-0 z-30 h-14 glass-panel border-x-0 border-t-0">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className="text-lg font-bold tracking-tight text-[var(--brand-primary)] whitespace-nowrap shrink-0"
          >
            TeleVault Drive
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === item.id
                    ? 'border-[var(--brand-primary)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              className="min-h-[38px] px-3 rounded-xl glass-panel text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-4">
        {syncNotice && (
          <div className="glass-panel rounded-2xl px-4 py-2.5 text-xs text-[var(--status-success)] flex items-center justify-between gap-2">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice('')}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'drive' && (
          <DriveTab
            lang={lang}
            account={account}
            folders={folders}
            files={files}
            onCreateFolder={(name, parentId, colorHex) => {
              const nextFolders: CloudFolder[] = [
                ...folders,
                {
                  id: `fld_${Date.now()}`,
                  parentId,
                  name,
                  colorHex,
                  telegramGroupName: `[TVD] ${name}`,
                  createdAt: new Date().toISOString(),
                },
              ];
              setFolders(nextFolders);
              void syncIndexToUserTelegram(nextFolders, files);
            }}
            onUploadFile={(file, rawFile) => {
              const nextFiles = [file, ...files];
              setFiles(nextFiles);
              const taskId = `tx_${Date.now()}`;
              setTransfers((prev) => [
                {
                  taskId,
                  fileId: file.id,
                  fileName: file.name,
                  direction: 'upload',
                  totalBytes: file.sizeBytes,
                  transferredBytes: telegramSession && rawFile ? 0 : file.sizeBytes,
                  currentChunkIndex: 0,
                  totalChunks: file.chunkCount,
                  status: telegramSession && rawFile ? 'running' : 'completed',
                },
                ...prev,
              ]);

              if (telegramSession && rawFile) {
                const folderObj = folders.find((f) => f.id === file.folderId);
                const form = new FormData();
                form.append('file', rawFile);
                form.append('folderName', folderObj?.name || 'Personal Documents');
                form.append('captionJson', JSON.stringify({ id: file.id, sha256: file.sha256Hash }));
                fetch('/api/v1/telegram/files/upload', {
                  method: 'POST',
                  headers: { 'x-telegram-session': telegramSession },
                  body: form,
                })
                  .then((r) => {
                    setTransfers((prev) =>
                      prev.map((t) =>
                        t.taskId === taskId
                          ? {
                              ...t,
                              transferredBytes: file.sizeBytes,
                              currentChunkIndex: Math.max(0, file.chunkCount - 1),
                              status: r.ok ? 'completed' : 'failed',
                            }
                          : t,
                      ),
                    );
                    if (r.ok) void syncIndexToUserTelegram(folders, nextFiles);
                  })
                  .catch(() => {
                    setTransfers((prev) =>
                      prev.map((t) => (t.taskId === taskId ? { ...t, status: 'failed' } : t)),
                    );
                  });
              } else {
                void syncIndexToUserTelegram(folders, nextFiles);
              }
            }}
            onToggleStar={(fileId) => {
              const nextFiles = files.map((f) =>
                f.id === fileId ? { ...f, isStarred: !f.isStarred } : f,
              );
              setFiles(nextFiles);
              void syncIndexToUserTelegram(folders, nextFiles);
            }}
            onMoveToTrash={(fileId) => {
              const nextFiles = files.map((f) =>
                f.id === fileId ? { ...f, deletedAt: new Date().toISOString() } : f,
              );
              setFiles(nextFiles);
              void syncIndexToUserTelegram(folders, nextFiles);
            }}
            onRestoreFromTrash={(fileId) => {
              const nextFiles = files.map((f) =>
                f.id === fileId ? { ...f, deletedAt: null } : f,
              );
              setFiles(nextFiles);
              void syncIndexToUserTelegram(folders, nextFiles);
            }}
            onDeleteForever={(fileId) => {
              const nextFiles = files.filter((f) => f.id !== fileId);
              setFiles(nextFiles);
              void syncIndexToUserTelegram(folders, nextFiles);
            }}
          />
        )}

        {activeTab === 'transfers' && (
          <TransfersTab
            lang={lang}
            tasks={transfers}
            floodCountdown={floodCountdown}
            onSimulateFloodWait={handleSimulateFloodWait}
            onTogglePause={(taskId) =>
              setTransfers((prev) =>
                prev.map((t) =>
                  t.taskId === taskId
                    ? { ...t, status: t.status === 'paused' ? 'running' : 'paused' }
                    : t,
                ),
              )
            }
          />
        )}

        {activeTab === 'gallery' && <GalleryTab lang={lang} files={files} />}

        {activeTab === 'vault' && (
          <VaultTab
            lang={lang}
            items={vaultItems}
            onAddItem={(item) => setVaultItems((prev) => [item, ...prev])}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            lang={lang}
            theme={theme}
            account={account}
            files={files}
            backupRules={backupRules}
            onToggleRule={(ruleId) =>
              setBackupRules((prev) =>
                prev.map((r) => (r.id === ruleId ? { ...r, isEnabled: !r.isEnabled } : r)),
              )
            }
            onToggleLang={() => setLang(lang === 'en' ? 'bn' : 'en')}
            onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            onSignOut={() => {
              setAccount(null);
              setTelegramSession('');
              setSyncNotice('');
            }}
          />
        )}
      </main>

      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe glass-panel border-x-0 border-b-0 grid grid-cols-5 items-center"
      >
        {navItems.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[var(--brand-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TeleVaultShell />
    </ErrorBoundary>
  );
}
