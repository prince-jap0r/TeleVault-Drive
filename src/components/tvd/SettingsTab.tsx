import { useEffect, useState } from 'react';
import { Code2, Copy, Download, LogOut, Smartphone } from 'lucide-react';
import type {
  AutoBackupRule,
  CloudFile,
  FlutterProjectFile,
  Language,
  TelegramAccount,
  ThemeMode,
} from '../../types/televault';

interface SettingsTabProps {
  lang: Language;
  theme: ThemeMode;
  account: TelegramAccount;
  files: CloudFile[];
  backupRules: AutoBackupRule[];
  onToggleRule: (ruleId: string) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
}

export function SettingsTab({
  lang,
  theme,
  account,
  files,
  backupRules,
  onToggleRule,
  onToggleLang,
  onToggleTheme,
  onSignOut,
}: SettingsTabProps) {
  const [flutterFiles, setFlutterFiles] = useState<FlutterProjectFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loadingProject, setLoadingProject] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoadingProject(true);
    fetch('/api/v1/flutter-project')
      .then((r) => r.json())
      .then((res) => {
        const list = (res?.data?.files ?? []) as FlutterProjectFile[];
        setFlutterFiles(list);
        if (list.length > 0) setSelectedPath(list[0].path);
      })
      .catch(() => {
        setFlutterFiles([]);
      })
      .finally(() => setLoadingProject(false));
  }, []);

  const duplicateCount = (() => {
    const seen = new Set<string>();
    let dups = 0;
    for (const f of files) {
      if (f.deletedAt) continue;
      if (seen.has(f.sha256Hash)) dups++;
      seen.add(f.sha256Hash);
    }
    return dups;
  })();

  const selectedFile = flutterFiles.find((f) => f.path === selectedPath) ?? null;

  const handleCopyCode = async () => {
    if (!selectedFile) return;
    await navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadJsonBundle = () => {
    const blob = new Blob([JSON.stringify(flutterFiles, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'televault-drive-flutter-source.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Account & Appearance */}
        <div className="glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">{account.displayName}</h2>
              <p className="text-xs text-[var(--text-secondary)] font-mono-num">
                {account.phoneMasked} · {account.rootIndexGroup} · {account.trashGroup}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] px-3.5 rounded-xl glass-panel text-xs font-semibold text-[var(--status-error)] flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>

          <div className="flex items-center justify-between py-2 border-t border-[var(--border-outline)]">
            <span className="text-sm">Deep Navy Glass Theme</span>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[40px] px-3.5 rounded-xl glass-panel text-xs font-semibold"
            >
              {theme === 'dark' ? 'Dark Navy Active' : 'Light Mode Active'}
            </button>
          </div>

          <div className="flex items-center justify-between py-2 border-t border-[var(--border-outline)]">
            <span className="text-sm">Language (বাংলা / English)</span>
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[40px] px-3.5 rounded-xl glass-panel text-xs font-semibold"
            >
              {lang === 'bn' ? 'বাংলা' : 'English'}
            </button>
          </div>

          <div className="flex items-center justify-between py-2 border-t border-[var(--border-outline)]">
            <span className="text-sm">SHA-256 Duplicate Cleaner</span>
            <span className="text-xs font-mono-num text-[var(--brand-primary)]">
              {duplicateCount} duplicates detected
            </span>
          </div>
        </div>

        {/* Auto-Backup Rules */}
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <h2 className="text-base font-bold">
            {lang === 'bn' ? 'স্বয়ংক্রিয় ব্যাকআপ নিয়ম' : 'Selective Auto-Backup Rules'}
          </h2>
          {backupRules.map((rule) => (
            <label
              key={rule.id}
              className="flex items-center justify-between gap-3 py-2 border-t border-[var(--border-outline)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{rule.label}</div>
                <div className="text-xs text-[var(--text-secondary)] truncate font-mono-num">
                  {rule.sourceDirectory} · {rule.wifiOnly ? 'Wi-Fi Only' : 'Any Network'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={rule.isEnabled}
                onChange={() => onToggleRule(rule.id)}
                className="w-5 h-5 accent-[var(--brand-primary)] shrink-0"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Generated Flutter Source & GitHub APK Pipeline Inspector */}
      <div className="glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[var(--brand-primary)]" />
            <div>
              <h2 className="text-base font-bold">
                Flutter Native Project &amp; GitHub APK Workflow ({flutterFiles.length} files)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Complete Clean Architecture Dart source under televault_drive/ &amp; .github/workflows/flutter-android.yml
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadJsonBundle}
            disabled={flutterFiles.length === 0}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-xs font-bold flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>Export Flutter Bundle</span>
          </button>
        </div>

        {loadingProject ? (
          <p className="text-xs text-[var(--text-secondary)]">Loading Flutter codebase...</p>
        ) : flutterFiles.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedPath}
                onChange={(e) => setSelectedPath(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] text-xs font-mono-num"
              >
                {flutterFiles.map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path} ({f.sizeBytes} B)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[44px] px-4 rounded-xl glass-panel text-xs font-semibold flex items-center gap-2"
              >
                <Copy className="w-4 h-4" />
                <span>{copied ? 'Copied' : 'Copy File'}</span>
              </button>
            </div>

            {selectedFile && (
              <pre className="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-outline)] text-xs font-mono-num overflow-x-auto max-h-80 leading-relaxed">
                <code>{selectedFile.content}</code>
              </pre>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Code2 className="w-4 h-4" />
            <span>Flutter files are stored in televault_drive/.</span>
          </div>
        )}
      </div>
    </div>
  );
}
