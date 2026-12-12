import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Moon,
  Play,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { apiFetch, saveFeedPlan, updateUserPreferences } from '../lib/firestoreRepo';
import { t } from '../lib/i18n';
import {
  calculateFeedPlan,
  calculateFlockAgeDays,
  formatBDT,
} from '../lib/poultryMath';
import type {
  DailyRecord,
  Expense,
  Farm,
  FeedPlan,
  Flock,
  FlockPurpose,
  Language,
  Sale,
  Species,
  ThemeMode,
} from '../types/domain';

interface ReportsSettingsTabProps {
  uid: string;
  lang: Language;
  theme: ThemeMode;
  selectedFarm: Farm | null;
  selectedFlock: Flock | null;
  dailyRecords: DailyRecord[];
  feedPlans: FeedPlan[];
  expenses: Expense[];
  sales: Sale[];
  onChangeLang: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onSignOut: () => void;
}

interface McpToolItem {
  name: string;
  displayNameBn: string;
  displayNameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  requiresConfirmation: boolean;
  permissionScope: string;
  status: string;
}

export function ReportsSettingsTab({
  uid,
  lang,
  theme,
  selectedFarm,
  selectedFlock,
  dailyRecords,
  feedPlans,
  expenses,
  sales,
  onChangeLang,
  onChangeTheme,
  onSignOut,
}: ReportsSettingsTabProps) {
  const strings = t(lang);

  // Feed Planner State
  const [species, setSpecies] = useState<Species>(selectedFlock?.species || 'chicken');
  const [purpose, setPurpose] = useState<FlockPurpose>(selectedFlock?.purpose || 'broiler');
  const [birdCount, setBirdCount] = useState<string>(String(selectedFlock?.currentCount || 500));
  const [ageDays, setAgeDays] = useState<string>(
    String((selectedFlock ? calculateFlockAgeDays(selectedFlock.startDate) : 14) ?? 14),
  );
  const [periodDays, setPeriodDays] = useState<string>('7');
  const [pricePerKgBdt, setPricePerKgBdt] = useState<string>('68');
  const [feedGuidanceText, setFeedGuidanceText] = useState<string>('');
  const [feedLoading, setFeedLoading] = useState(false);
  const [planSaved, setPlanSaved] = useState(false);

  // MCP Tools State
  const [mcpTools, setMcpTools] = useState<McpToolItem[]>([]);
  const [mcpOutput, setMcpOutput] = useState<string>('');
  const [mcpError, setMcpError] = useState<string>('');
  const [confirmTool, setConfirmTool] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ tools: McpToolItem[] }>('/api/v1/mcp/tools')
      .then((res) => setMcpTools(res.tools || []))
      .catch(() => {
        /* ignore if offline */
      });
  }, []);

  const liveCalc = calculateFeedPlan({
    species,
    purpose,
    ageDays: Number(ageDays) || 0,
    birdCount: Number(birdCount) || 0,
    periodDays: Number(periodDays) || 7,
    pricePerKgBdt: Number(pricePerKgBdt) || 0,
  });

  const actualFeedKg = dailyRecords.reduce((s, d) => s + d.feedKg, 0);
  const totalExpensesMinor = expenses.reduce((s, e) => s + e.amountMinor, 0);
  const totalSalesMinor = sales.reduce((s, sl) => s + sl.totalAmountMinor, 0);
  const netActualMinor = totalSalesMinor - totalExpensesMinor;

  const exportCsv = () => {
    const rows = [
      ['Type', 'Date', 'Category', 'Amount_BDT', 'Notes'],
      ...expenses.map((e) => [
        'Expense',
        e.occurredAt,
        e.category,
        (e.amountMinor / 100).toFixed(2),
        e.description || '',
      ]),
      ...sales.map((s) => [
        'Sale',
        s.occurredAt,
        s.category,
        (s.totalAmountMinor / 100).toFixed(2),
        `${s.quantity} ${s.unit}`,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khamar-bondhu-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runMcpTool = async (toolName: string, confirmationId?: string) => {
    setMcpError('');
    setMcpOutput('');
    try {
      const res = await apiFetch<Record<string, unknown>>(`/api/v1/mcp/tools/${toolName}/execute`, {
        method: 'POST',
        body: JSON.stringify({
          language: lang,
          userConfirmationId: confirmationId || null,
          arguments:
            toolName === 'feed_nutrient_reference_check'
              ? { purpose }
              : toolName === 'flock_fcr_audit'
                ? {
                    totalFeedKg: actualFeedKg,
                    totalWeightGainKg: selectedFlock ? selectedFlock.currentCount * 1.4 : 0,
                    totalMortality: dailyRecords.reduce((s, d) => s + d.mortality, 0),
                    initialCount: selectedFlock?.initialCount || 0,
                  }
                : { topic: 'Bangladesh poultry biosecurity DLS guideline' },
        }),
      });
      setMcpOutput(JSON.stringify(res, null, 2));
      setConfirmTool(null);
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : 'MCP execution failed.');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">{strings.reports.title}</h1>

      {/* 1. Feed & Nutrition Planner */}
      <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-base font-semibold">{strings.reports.feedPlanner}</h2>
          <span className="text-xs text-[var(--text-secondary)]">
            {lang === 'bn'
              ? 'নির্দেশিকা মাত্র · দ্রুত বৃদ্ধির কোনো গ্যারান্টি নয়'
              : 'Indicative guidance only · Not a growth guarantee'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Species</label>
            <select
              value={species}
              onChange={(e) => setSpecies(e.target.value as Species)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
            >
              <option value="chicken">Chicken</option>
              <option value="duck">Duck</option>
              <option value="quail">Quail</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Purpose</label>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as FlockPurpose)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
            >
              <option value="broiler">Broiler</option>
              <option value="layer">Layer</option>
              <option value="sonali">Sonali</option>
              <option value="native">Native</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              {lang === 'bn' ? 'পাখির সংখ্যা' : 'Birds'}
            </label>
            <input
              type="number"
              min={1}
              value={birdCount}
              onChange={(e) => setBirdCount(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              {lang === 'bn' ? 'বয়স (দিন)' : 'Age (days)'}
            </label>
            <input
              type="number"
              min={0}
              value={ageDays}
              onChange={(e) => setAgeDays(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              {lang === 'bn' ? 'সময়কাল (দিন)' : 'Period (days)'}
            </label>
            <input
              type="number"
              min={1}
              value={periodDays}
              onChange={(e) => setPeriodDays(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              {lang === 'bn' ? 'দাম (৳/কেজি)' : 'Price (BDT/kg)'}
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              value={pricePerKgBdt}
              onChange={(e) => setPricePerKgBdt(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
            />
          </div>
        </div>

        {liveCalc.valid && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
                <p className="text-xs text-[var(--text-secondary)]">
                  {lang === 'bn' ? 'পাখি প্রতি দৈনিক' : 'Per Bird / Day'} ({liveCalc.stage})
                </p>
                <p className="font-mono-num text-xl font-bold mt-0.5">{liveCalc.dailyPerBirdGrams} g</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
                <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'মোট দৈনিক খাবার' : 'Daily Total'}</p>
                <p className="font-mono-num text-xl font-bold mt-0.5">{liveCalc.dailyTotalKg} kg</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
                <p className="text-xs text-[var(--text-secondary)]">
                  {periodDays} {lang === 'bn' ? 'দিনের মোট খাবার' : 'Days Total'}
                </p>
                <p className="font-mono-num text-xl font-bold mt-0.5">{liveCalc.periodTotalKg} kg</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
                <p className="text-xs text-[var(--text-secondary)]">
                  {lang === 'bn' ? 'আনুমানিক খরচ' : 'Estimated Cost'}
                </p>
                <p className="font-mono-num text-xl font-bold mt-0.5">
                  {formatBDT(liveCalc.estimatedCostMinor, lang)}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-surface-variant)] text-xs text-[var(--text-secondary)] space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">
                {liveCalc.proteinTargetRange} · {liveCalc.energyTargetRange} · Water ~{liveCalc.waterLitresEstimate} L/day
              </p>
              <p>{liveCalc.basis}</p>
              {liveCalc.assumptions.map((a, i) => (
                <p key={i}>• {a}</p>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              {selectedFarm && selectedFlock && (
                <button
                  type="button"
                  onClick={async () => {
                    await saveFeedPlan(uid, selectedFarm.id, {
                      flockId: selectedFlock.id,
                      stage: liveCalc.stage,
                      birdCount: Number(birdCount),
                      ageDays: Number(ageDays),
                      dailyPerBirdGrams: liveCalc.dailyPerBirdGrams,
                      dailyTotalKg: liveCalc.dailyTotalKg,
                      periodDays: Number(periodDays),
                      periodTotalKg: liveCalc.periodTotalKg,
                      pricePerKgMinor: liveCalc.pricePerKgMinor,
                      estimatedCostMinor: liveCalc.estimatedCostMinor,
                      currency: 'BDT',
                      basis: liveCalc.basis,
                    });
                    setPlanSaved(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-medium"
                >
                  {planSaved
                    ? lang === 'bn'
                      ? 'পরিকল্পনা সংরক্ষিত হয়েছে'
                      : 'Plan Saved'
                    : lang === 'bn'
                      ? 'ফিড প্ল্যান সংরক্ষণ করুন'
                      : 'Save Feed Plan'}
                </button>
              )}
              <button
                type="button"
                disabled={feedLoading}
                onClick={async () => {
                  setFeedLoading(true);
                  try {
                    const res = await apiFetch<{ guidance: string }>('/api/v1/ai/feed-guidance', {
                      method: 'POST',
                      body: JSON.stringify({
                        language: lang,
                        input: {
                          species,
                          purpose,
                          ageDays: Number(ageDays) || 0,
                          birdCount: Number(birdCount) || 1,
                          periodDays: Number(periodDays) || 7,
                          pricePerKgBdt: Number(pricePerKgBdt) || 0,
                        },
                      }),
                    });
                    setFeedGuidanceText(res.guidance);
                  } finally {
                    setFeedLoading(false);
                  }
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-outline)] text-sm font-medium hover:bg-[var(--bg-surface-variant)]"
              >
                {feedLoading
                  ? lang === 'bn'
                    ? 'AI পরামর্শ তৈরি হচ্ছে...'
                    : 'Generating tips...'
                  : lang === 'bn'
                    ? 'AI পুষ্টি পরামর্শ দেখুন'
                    : 'Get AI Feed Guidance'}
              </button>
            </div>
            {feedGuidanceText && (
              <div className="p-4 rounded-xl border border-[var(--border-outline)] text-sm whitespace-pre-wrap">
                {feedGuidanceText}
              </div>
            )}
            {feedPlans.length > 0 && (
              <p className="text-xs text-[var(--text-secondary)]">
                {lang === 'bn' ? 'সংরক্ষিত প্ল্যান বনাম প্রকৃত ব্যবহার:' : 'Saved plans vs actual feed logged:'}{' '}
                {feedPlans[0].dailyTotalKg} kg/day planned · {actualFeedKg} kg total recorded.
              </p>
            )}
          </div>
        )}
      </section>

      {/* 2. Financial Summary */}
      <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{strings.reports.financeSummary}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {lang === 'bn'
                ? 'শুধুমাত্র সংরক্ষিত প্রকৃত আয় ও ব্যয়ের হিসাব (কোনো অনুমিত লাভ নয়)'
                : 'Calculated strictly from recorded actual expenses and sales'}
            </p>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-outline)] text-sm font-medium hover:bg-[var(--bg-surface-variant)]"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
            <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'মোট প্রকৃত ব্যয়' : 'Actual Expenses'}</p>
            <p className="font-mono-num text-xl font-bold mt-1">{formatBDT(totalExpensesMinor, lang)}</p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
            <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'মোট প্রকৃত বিক্রি' : 'Actual Sales'}</p>
            <p className="font-mono-num text-xl font-bold mt-1 text-[var(--status-success)]">
              {formatBDT(totalSalesMinor, lang)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)]">
            <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'নিট প্রকৃত স্থিতি' : 'Net Recorded Balance'}</p>
            <p
              className={`font-mono-num text-xl font-bold mt-1 ${
                netActualMinor >= 0 ? 'text-[var(--status-success)]' : 'text-[var(--status-error)]'
              }`}
            >
              {formatBDT(netActualMinor, lang)}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Server-Managed MCP Integrations */}
      <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[var(--brand-primary)]" />
          <h2 className="text-base font-semibold">{strings.reports.mcpTools}</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          {lang === 'bn'
            ? 'সব বাহ্যিক টুল সার্ভার-সাইড অ্যালাউলিস্ট দ্বারা নিয়ন্ত্রিত। ক্লায়েন্টে কোনো গোপন কী বা টোকেন রাখা হয় না।'
            : 'All external tools run behind a server-managed allowlist with explicit confirmation gates and zero client secrets.'}
        </p>
        <div className="divide-y divide-[var(--border-outline)] border border-[var(--border-outline)] rounded-xl">
          {mcpTools.map((tool) => (
            <div key={tool.name} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">
                  {lang === 'bn' ? tool.displayNameBn : tool.displayNameEn}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {lang === 'bn' ? tool.descriptionBn : tool.descriptionEn} · {tool.permissionScope} · {tool.status}
                </p>
              </div>
              {confirmTool === tool.name ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => runMcpTool(tool.name, `confirm_${Date.now()}`)}
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-xs font-semibold"
                  >
                    {lang === 'bn' ? 'নিশ্চিত করুন' : 'Confirm Run'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmTool(null)}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border-outline)] text-xs"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    tool.requiresConfirmation ? setConfirmTool(tool.name) : runMcpTool(tool.name)
                  }
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--border-outline)] text-xs font-medium hover:bg-[var(--bg-surface-variant)] shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'চালান' : 'Run Tool'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
        {mcpError && <p className="text-xs text-[var(--status-error)]">{mcpError}</p>}
        {mcpOutput && (
          <pre className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)] text-xs overflow-x-auto font-mono-num">
            {mcpOutput}
          </pre>
        )}
      </section>

      {/* 4. Native Android Project & Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[var(--brand-primary)]" />
            <h2 className="text-base font-semibold">{strings.reports.androidApk}</h2>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {lang === 'bn'
              ? 'এই প্রজেক্টে সম্পূর্ণ Native Android (Kotlin + Jetpack Compose + Material 3) কোড এবং GitHub Actions APK বিল্ড ওয়ার্কফ্লো যুক্ত করা হয়েছে। GitHub-এ পুশ করলে স্বয়ংক্রিয়ভাবে KhamarBondhu.apk তৈরি হবে।'
              : 'This workspace includes the Native Android (Kotlin + Jetpack Compose + Material 3) source project and automated GitHub Actions APK release workflow.'}
          </p>
          <div className="flex items-center gap-2 text-xs text-[var(--status-success)] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Kotlin Compose · Material 3 · Retrofit · JUnit Tests · GitHub Actions CI</span>
          </div>
          <a
            href="https://github.com/new"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-tertiary)] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>github.com/new</span>
          </a>
        </section>

        <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h2 className="text-base font-semibold">{strings.reports.settings}</h2>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={async () => {
                const next: Language = lang === 'bn' ? 'en' : 'bn';
                onChangeLang(next);
                await updateUserPreferences(uid, { preferredLanguage: next });
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-outline)] text-sm font-medium hover:bg-[var(--bg-surface-variant)]"
            >
              {lang === 'bn' ? 'ভাষা: বাংলা (English-এ পরিবর্তন)' : 'Language: English (Switch to বাংলা)'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
                onChangeTheme(next);
                await updateUserPreferences(uid, { themeMode: next });
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-outline)] text-sm font-medium hover:bg-[var(--bg-surface-variant)]"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--status-error)] text-[var(--status-error)] text-sm font-medium"
          >
            {strings.signOut}
          </button>
        </section>
      </div>
    </div>
  );
}
