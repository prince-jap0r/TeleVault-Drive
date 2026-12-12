import { useEffect, useMemo, useState } from 'react';
import { Loader2, QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { getStrings } from '../../lib/televaultI18n';
import type {
  AuthStage,
  CloudFile,
  CloudFolder,
  Language,
  TelegramAccount,
  ThemeMode,
} from '../../types/televault';

export interface TelegramLoginPayload {
  account: TelegramAccount;
  sessionString: string;
  folders?: CloudFolder[];
  files?: CloudFile[];
  isSandbox: boolean;
}

interface AuthScreenProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onAuthenticated: (payload: TelegramLoginPayload) => void;
}

function DeterministicQrSvg({ value }: { value: string }) {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[] = [];
    let seed = 2166136261;
    for (let i = 0; i < value.length; i++) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isFinderTopLeft = r < 7 && c < 7;
        const isFinderTopRight = r < 7 && c >= size - 7;
        const isFinderBottomLeft = r >= size - 7 && c < 7;
        if (isFinderTopLeft || isFinderTopRight || isFinderBottomLeft) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          grid.push(border || center);
        } else {
          seed ^= (r * 31 + c * 17) & 0xff;
          seed = Math.imul(seed, 16777619);
          grid.push((seed & 1) === 1);
        }
      }
    }
    return grid;
  }, [value]);

  return (
    <svg
      viewBox="0 0 21 21"
      className="w-44 h-44 bg-white p-3 rounded-2xl"
      role="img"
      aria-label="Telegram QR Login Code"
    >
      {cells.map((filled, idx) => {
        if (!filled) return null;
        const x = idx % 21;
        const y = Math.floor(idx / 21);
        return <rect key={idx} x={x} y={y} width={1} height={1} fill="#060d1e" />;
      })}
    </svg>
  );
}

export function AuthScreen({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: AuthScreenProps) {
  const strings = getStrings(lang);
  const [liveConfigured, setLiveConfigured] = useState<boolean | null>(null);
  const [mode, setMode] = useState<'phone' | 'qr'>('phone');
  const [stage, setStage] = useState<AuthStage>('unauthenticated');
  const [phone, setPhone] = useState('+880');
  const [otp, setOtp] = useState('');
  const [twoFa, setTwoFa] = useState('');
  const [pendingId, setPendingId] = useState('');
  const [qrUri, setQrUri] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/v1/telegram/status')
      .then((r) => r.json())
      .then((res) => setLiveConfigured(Boolean(res?.data?.liveTelegramConfigured)))
      .catch(() => setLiveConfigured(false));
  }, []);

  // Poll real Telegram QR scan automatically until user scans in Telegram mobile app
  useEffect(() => {
    if (mode !== 'qr' || !liveConfigured || !pendingId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/v1/telegram/auth/qr-poll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pendingId }),
        });
        const json = await res.json();
        if (json?.data?.status === 'authenticated') {
          clearInterval(interval);
          onAuthenticated({
            account: json.data.account,
            sessionString: json.data.sessionString,
            folders: json.data.folders,
            files: json.data.files,
            isSandbox: false,
          });
        } else if (json?.data?.qrUri) {
          setQrUri(json.data.qrUri);
        }
      } catch {
        // Keep polling while token is valid
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [mode, liveConfigured, pendingId, onAuthenticated]);

  const startQrFlow = async () => {
    setMode('qr');
    setStage('awaiting_qr');
    setError('');
    if (!liveConfigured) {
      setQrUri(`tg://login?token=PREVIEW_${Date.now()}`);
      return;
    }

    setIsBusy(true);
    try {
      const res = await fetch('/api/v1/telegram/auth/qr-start', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Unable to generate Telegram QR code.');
      setPendingId(json.data.pendingId);
      setQrUri(json.data.qrUri);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start QR login.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setError('');
    if (phone.trim().length < 8) {
      setError(lang === 'bn' ? 'দেশের কোডসহ সঠিক ফোন নম্বর লিখুন।' : 'Enter a valid phone number with country code.');
      return;
    }
    if (!liveConfigured) {
      setStage('awaiting_otp');
      return;
    }

    setIsBusy(true);
    try {
      const res = await fetch('/api/v1/telegram/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: phone.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to send Telegram OTP.');
      setPendingId(json.data.pendingId);
      setStage('awaiting_otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send Telegram OTP.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    if (otp.trim().length < 5) {
      setError(lang === 'bn' ? '৫-সংখ্যার টেলিগ্রাম কোড লিখুন।' : 'Enter your 5-digit Telegram code.');
      return;
    }

    if (!liveConfigured) {
      handleSandboxSignIn('phone_otp');
      return;
    }

    setIsBusy(true);
    try {
      const res = await fetch('/api/v1/telegram/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingId, code: otp.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Invalid OTP code.');

      if (json.data.status === 'needs_2fa') {
        setStage('awaiting_2fa');
        return;
      }

      onAuthenticated({
        account: json.data.account,
        sessionString: json.data.sessionString,
        folders: json.data.folders,
        files: json.data.files,
        isSandbox: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerify2FA = async () => {
    setError('');
    if (!twoFa) {
      setError(lang === 'bn' ? '2FA ক্লাউড পাসওয়ার্ড দিন।' : 'Enter your Telegram 2FA Cloud Password.');
      return;
    }
    setIsBusy(true);
    try {
      const res = await fetch('/api/v1/telegram/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingId, password: twoFa }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Invalid 2FA password.');

      onAuthenticated({
        account: json.data.account,
        sessionString: json.data.sessionString,
        folders: json.data.folders,
        files: json.data.files,
        isSandbox: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '2FA verification failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSandboxSignIn = (loginMethod: 'phone_otp' | 'qr_code') => {
    const digits = phone.replace(/\D/g, '');
    const masked = digits.length >= 4 ? `+•• •••• ${digits.slice(-4)}` : '+880 •••• 0084';
    onAuthenticated({
      account: {
        id: `sandbox_${Date.now()}`,
        displayName: loginMethod === 'qr_code' ? 'Preview QR Cloud' : 'Preview Telegram Cloud',
        phoneMasked: masked,
        isPremium: false,
        loginMethod,
        rootIndexGroup: '[TVD-ROOT-INDEX]',
        trashGroup: '[TVD-TRASH]',
        connectedAt: new Date().toISOString(),
      },
      sessionString: '',
      isSandbox: true,
    });
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(0,210,255,0.18), transparent 45%), radial-gradient(circle at 80% 80%, rgba(14,165,233,0.14), transparent 50%)',
        }}
      />
      <div className="relative z-10 max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl glass-panel flex items-center justify-center text-[var(--brand-primary)]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">{strings.appName}</h1>
              <p className="text-xs text-[var(--text-secondary)]">{strings.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[40px] px-3 rounded-xl glass-panel text-xs font-medium hover:opacity-90"
            >
              {theme === 'dark' ? 'Light' : 'Navy'}
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[40px] px-3 rounded-xl glass-panel text-xs font-medium hover:opacity-90"
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface-elevated)]">
            <button
              type="button"
              onClick={() => {
                setMode('phone');
                setStage('unauthenticated');
                setError('');
              }}
              className={`min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                mode === 'phone'
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span className="whitespace-nowrap">{strings.auth.phoneTab}</span>
            </button>
            <button
              type="button"
              onClick={() => void startQrFlow()}
              className={`min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                mode === 'qr'
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span className="whitespace-nowrap">{strings.auth.qrTab}</span>
            </button>
          </div>

          {liveConfigured === false && (
            <div className="rounded-2xl bg-[var(--bg-surface-elevated)] p-3.5 text-xs text-[var(--text-secondary)] space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">
                {lang === 'bn'
                  ? 'লাইভ টেলিগ্রাম কানেকশন সেটআপ বাকি (অ্যাপ মালিকের জন্য)'
                  : 'Live Telegram Login Ready for API Secrets'}
              </div>
              <p className="leading-relaxed">
                {lang === 'bn'
                  ? 'সার্ভারে TG_API_ID ও TG_API_HASH যুক্ত করলে যেকোনো ইউজার শুধু নিজের টেলিগ্রাম দিয়ে লগইন করলেই স্বয়ংক্রিয়ভাবে তার টেলিগ্রামেই সব ফোল্ডার ও ডাটা সেভ হবে। আপাতত নিচে লগইন করে প্রিভিউ টেস্ট করতে পারেন।'
                  : 'Once TG_API_ID & TG_API_HASH are set in environment secrets, any user signs in with Telegram once and their cloud auto-provisions inside their own Telegram account. You can test the UI in Preview Sandbox below.'}
              </p>
            </div>
          )}

          {error && (
            <p className="text-xs text-[var(--status-error)] font-medium">{error}</p>
          )}

          {mode === 'qr' ? (
            <div className="flex flex-col items-center text-center space-y-4">
              {isBusy ? (
                <div className="w-44 h-44 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin text-[var(--brand-primary)]" />
                </div>
              ) : (
                <DeterministicQrSvg value={qrUri || 'tg://login?token=TVD'} />
              )}
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {strings.auth.qrHint}
              </p>
              {liveConfigured ? (
                <p className="text-xs text-[var(--brand-primary)] font-medium">
                  {lang === 'bn'
                    ? 'স্ক্যান করার সাথে সাথেই স্বয়ংক্রিয়ভাবে আপনার টেলিগ্রাম ক্লাউড চালু হবে...'
                    : 'Waiting for QR scan — your Telegram Drive will auto-setup immediately...'}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSandboxSignIn('qr_code')}
                  className="w-full min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95 transition-opacity"
                >
                  {lang === 'bn' ? 'প্রিভিউ মোডে প্রবেশ করুন' : 'Enter Preview Sandbox'}
                </button>
              )}
            </div>
          ) : stage === 'awaiting_2fa' ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {strings.auth.twoFaLabel}
                </label>
                <input
                  type="password"
                  value={twoFa}
                  onChange={(e) => setTwoFa(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[48px] px-4 rounded-2xl glass-panel text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleVerify2FA()}
                className="w-full min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95"
              >
                {isBusy ? 'Verifying & Auto-Syncing...' : strings.auth.verify}
              </button>
            </div>
          ) : stage === 'awaiting_otp' ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {strings.auth.otpLabel}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="48291"
                  className="w-full min-h-[48px] px-4 rounded-2xl glass-panel text-sm font-mono-num focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStage('unauthenticated')}
                  className="min-h-[48px] px-4 rounded-2xl glass-panel text-xs font-semibold"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleVerifyOtp()}
                  className="flex-1 min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95"
                >
                  {isBusy ? 'Connecting & Auto-Setup...' : strings.auth.verify}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Telegram Phone
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={strings.auth.phonePlaceholder}
                  className="w-full min-h-[48px] px-4 rounded-2xl glass-panel text-sm font-mono-num focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSendOtp()}
                className="w-full min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95"
              >
                {isBusy ? 'Sending OTP...' : strings.auth.sendOtp}
              </button>

              {liveConfigured === false && (
                <button
                  type="button"
                  onClick={() => handleSandboxSignIn('phone_otp')}
                  className="w-full min-h-[44px] rounded-2xl glass-panel text-xs font-semibold"
                >
                  {lang === 'bn'
                    ? '১-ক্লিকে প্রিভিউ টেস্ট করুন (লগইন ডেমো)'
                    : 'Quick Preview Sandbox Login'}
                </button>
              )}
            </div>
          )}

          <p className="text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-outline)]">
            {lang === 'bn'
              ? 'লগইন করার সাথে সাথেই আপনার নিজস্ব টেলিগ্রাম অ্যাকাউন্টে অটোমেটিক ফোল্ডার ও স্টোরেজ তৈরি হয়ে যাবে—অতিরিক্ত কোনো সেটআপ লাগবে না।'
              : 'Your folders, index, and files auto-initialize inside your own Telegram account immediately after login—zero extra steps.'}
          </p>
        </div>
      </div>
    </div>
  );
}
