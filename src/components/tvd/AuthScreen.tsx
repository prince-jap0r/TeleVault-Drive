import { useMemo, useState } from 'react';
import { QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { getStrings } from '../../lib/televaultI18n';
import type { AuthStage, Language, TelegramAccount, ThemeMode } from '../../types/televault';

interface AuthScreenProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onAuthenticated: (account: TelegramAccount) => void;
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
  const [mode, setMode] = useState<'phone' | 'qr'>('phone');
  const [stage, setStage] = useState<AuthStage>('unauthenticated');
  const [phone, setPhone] = useState('+880 1711-000084');
  const [otp, setOtp] = useState('');
  const [twoFa, setTwoFa] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [error, setError] = useState('');

  const qrValue = useMemo(
    () => `tg://login?token=TVD_${phone.replace(/\D/g, '') || 'SESSION'}`,
    [phone],
  );

  const handleSendOtp = () => {
    setError('');
    if (phone.trim().length < 8) {
      setError(lang === 'bn' ? 'সঠিক ফোন নম্বর লিখুন।' : 'Enter a valid phone number.');
      return;
    }
    setStage('awaiting_otp');
  };

  const handleVerifyOtp = () => {
    setError('');
    if (otp.trim().length < 5) {
      setError(
        lang === 'bn'
          ? '৫-সংখ্যার টেলিগ্রাম কোড লিখুন (উদাহরণ: 48291)।'
          : 'Enter a 5-digit Telegram code (e.g. 48291).',
      );
      return;
    }
    const digits = phone.replace(/\D/g, '');
    const masked = digits.length >= 4 ? `+•• •••• ${digits.slice(-4)}` : '+880 •••• 0084';
    onAuthenticated({
      id: `acc_${Date.now()}`,
      displayName: twoFa.trim() ? 'Protected Cloud' : 'Personal Telegram Cloud',
      phoneMasked: masked,
      isPremium,
      loginMethod: 'phone_otp',
      rootIndexGroup: '[TVD-ROOT-INDEX]',
      trashGroup: '[TVD-TRASH]',
      connectedAt: new Date().toISOString(),
    });
  };

  const handleConfirmQr = () => {
    onAuthenticated({
      id: `acc_${Date.now()}`,
      displayName: 'QR Linked Session',
      phoneMasked: '+880 •••• 9412',
      isPremium,
      loginMethod: 'qr_code',
      rootIndexGroup: '[TVD-ROOT-INDEX]',
      trashGroup: '[TVD-TRASH]',
      connectedAt: new Date().toISOString(),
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
              onClick={() => {
                setMode('qr');
                setStage('awaiting_qr');
                setError('');
              }}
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

          {error && (
            <p className="text-xs text-[var(--status-error)] font-medium">{error}</p>
          )}

          {mode === 'qr' ? (
            <div className="flex flex-col items-center text-center space-y-4">
              <DeterministicQrSvg value={qrValue} />
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {strings.auth.qrHint}
              </p>
              <button
                type="button"
                onClick={handleConfirmQr}
                className="w-full min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95 transition-opacity"
              >
                {strings.auth.confirmQr}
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
                  onClick={handleVerifyOtp}
                  className="flex-1 min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95"
                >
                  {strings.auth.verify}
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

              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                <span className="text-xs text-[var(--text-secondary)]">
                  {lang === 'bn'
                    ? 'Telegram Premium (৪ জিবি পর্যন্ত সিঙ্গেল পার্ট)'
                    : 'Telegram Premium account (3.95 GiB chunk limit)'}
                </span>
                <input
                  type="checkbox"
                  checked={isPremium}
                  onChange={(e) => setIsPremium(e.target.checked)}
                  className="w-4 h-4 accent-[var(--brand-primary)]"
                />
              </label>

              <button
                type="button"
                onClick={handleSendOtp}
                className="w-full min-h-[48px] rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-bold hover:opacity-95"
              >
                {strings.auth.sendOtp}
              </button>
            </div>
          )}

          <p className="text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-outline)]">
            {strings.auth.zeroServerNote}
          </p>
        </div>
      </div>
    </div>
  );
}
