import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Camera,
  CheckCircle2,
  ClipboardList,
  MessageSquare,
  PlusCircle,
  Scale,
} from 'lucide-react';
import { t } from '../lib/i18n';
import { calculateFlockAgeDays, calculateMortalityRate } from '../lib/poultryMath';
import type {
  DailyRecord,
  Farm,
  FarmTask,
  Flock,
  HealthCase,
  Language,
  VaccinationRecord,
  WeightRecord,
} from '../types/domain';

export type MainTab = 'home' | 'assistant' | 'scan' | 'farms' | 'reports';

interface DashboardTabProps {
  lang: Language;
  farms: Farm[];
  selectedFarm: Farm | null;
  flocks: Flock[];
  selectedFlock: Flock | null;
  dailyRecords: DailyRecord[];
  weightRecords: WeightRecord[];
  healthCases: HealthCase[];
  tasks: FarmTask[];
  vaccinations: VaccinationRecord[];
  onSelectFarm: (id: string) => void;
  onSelectFlock: (id: string) => void;
  onNavigateTab: (tab: MainTab, subAction?: string) => void;
}

export function DashboardTab({
  lang,
  farms,
  selectedFarm,
  flocks,
  selectedFlock,
  dailyRecords,
  weightRecords,
  healthCases,
  tasks,
  vaccinations,
  onSelectFarm,
  onSelectFlock,
  onNavigateTab,
}: DashboardTabProps) {
  const strings = t(lang);
  const todayIso = new Date().toISOString().slice(0, 10);

  const activeFlocks = flocks.filter((f) => f.status === 'active');
  const totalBirds = selectedFlock
    ? selectedFlock.currentCount
    : activeFlocks.reduce((sum, f) => sum + f.currentCount, 0);

  const relevantDaily = selectedFlock
    ? dailyRecords.filter((r) => r.flockId === selectedFlock.id)
    : dailyRecords;
  const todayLogs = relevantDaily.filter((r) => r.recordDate === todayIso);
  const hasTodayLog = todayLogs.length > 0;
  const todayMortality = todayLogs.reduce((sum, r) => sum + r.mortality, 0);
  const todayFeedKg = todayLogs.reduce((sum, r) => sum + r.feedKg, 0);

  const relevantWeights = (
    selectedFlock
      ? weightRecords.filter((w) => w.flockId === selectedFlock.id)
      : weightRecords
  ).slice().sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  const latestWeight = relevantWeights[0];

  // Early-warning rule calculation (transparent trigger)
  const alerts: Array<{ level: 'emergency' | 'warning'; title: string; detail: string; targetTab: MainTab }> = [];
  const openEmergencyCases = healthCases.filter(
    (c) => c.status !== 'resolved' && c.urgency === 'emergency',
  );
  if (openEmergencyCases.length > 0) {
    alerts.push({
      level: 'emergency',
      title: lang === 'bn' ? 'জরুরি ভেটেরিনারি পরামর্শ প্রয়োজন' : 'Urgent Veterinary Review Needed',
      detail:
        lang === 'bn'
          ? `${openEmergencyCases.length}টি স্বাস্থ্য কেসে জরুরি লক্ষণ পাওয়া গেছে। দ্রুত ভেটেরিনারিয়ানের সাথে যোগাযোগ করুন।`
          : `${openEmergencyCases.length} open health case(s) flagged urgent signs. Contact a veterinarian promptly.`,
      targetTab: 'farms',
    });
  }

  if (selectedFlock) {
    const recent3DaysMortality = relevantDaily
      .slice(0, 3)
      .reduce((sum, r) => sum + r.mortality, 0);
    const mortRate = calculateMortalityRate(recent3DaysMortality, selectedFlock.initialCount);
    if (mortRate.valid && (mortRate.value ?? 0) >= 2.0) {
      alerts.push({
        level: 'warning',
        title: strings.alerts.attentionTitle,
        detail:
          lang === 'bn'
            ? `গত ৩ দিনের রেকর্ডে মৃত্যুহার ${mortRate.value}% (${recent3DaysMortality}টি পাখি)। পানি ও পায়খানা পর্যবেক্ষণ করুন।`
            : `Recent 3-day recorded mortality is ${mortRate.value}% (${recent3DaysMortality} birds). Inspect water intake and droppings.`,
        targetTab: 'scan',
      });
    }
    if (!hasTodayLog) {
      alerts.push({
        level: 'warning',
        title: lang === 'bn' ? 'আজকের দৈনিক রেকর্ড বাকি আছে' : "Today's Daily Record Missing",
        detail:
          lang === 'bn'
            ? `${selectedFlock.name} ঝাঁকের আজকের (${todayIso}) খাবার, পানি ও মৃত্যুর হিসাব যোগ করুন।`
            : `Add today's (${todayIso}) feed, water, and mortality entry for ${selectedFlock.name}.`,
        targetTab: 'farms',
      });
    }
  }

  const pendingTasks = tasks.filter((item) => item.status === 'pending').slice(0, 4);
  const upcomingVaccines = vaccinations.filter((v) => v.status === 'scheduled').slice(0, 3);
  const ageDays = selectedFlock ? calculateFlockAgeDays(selectedFlock.startDate) : null;

  return (
    <div className="space-y-6">
      {/* Farm & Flock Selector Bar */}
      <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              {lang === 'bn' ? 'আজকের খামার সারসংক্ষেপ' : "Today's Farm Summary"} · {todayIso}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
              {selectedFarm
                ? selectedFarm.name
                : lang === 'bn'
                  ? 'স্বাগতম, খামার বন্ধু'
                  : 'Welcome to Khamar Bondhu'}
            </h1>
            {selectedFlock && (
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {selectedFlock.name} · {selectedFlock.purpose} ·{' '}
                {ageDays !== null
                  ? lang === 'bn'
                    ? `বয়স ${ageDays} দিন`
                    : `Age ${ageDays} days`
                  : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {farms.length > 0 ? (
              <>
                <select
                  aria-label={lang === 'bn' ? 'খামার নির্বাচন করুন' : 'Select farm'}
                  value={selectedFarm?.id || ''}
                  onChange={(e) => onSelectFarm(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-medium"
                >
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                {flocks.length > 0 && (
                  <select
                    aria-label={lang === 'bn' ? 'ঝাঁক নির্বাচন করুন' : 'Select flock'}
                    value={selectedFlock?.id || ''}
                    onChange={(e) => onSelectFlock(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-medium"
                  >
                    {flocks.map((fl) => (
                      <option key={fl.id} value={fl.id}>
                        {fl.name} ({fl.currentCount})
                      </option>
                    ))}
                  </select>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab('farms', 'add-farm')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-medium"
              >
                <PlusCircle className="w-4 h-4" />
                {strings.farms.addFarm}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4 Summary Metric Cards (no fake zeros on missing daily data) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4">
          <p className="text-sm text-[var(--text-secondary)]">{strings.metrics.totalBirds}</p>
          {farms.length === 0 || (!selectedFlock && activeFlocks.length === 0) ? (
            <button
              type="button"
              onClick={() => onNavigateTab('farms', 'add-flock')}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline min-h-[40px]"
            >
              {strings.metrics.addData} <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <p className="font-mono-num text-2xl sm:text-3xl font-bold mt-1">{totalBirds}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {selectedFlock ? selectedFlock.name : `${activeFlocks.length} active`}
              </p>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4">
          <p className="text-sm text-[var(--text-secondary)]">{strings.metrics.todayMortality}</p>
          {!hasTodayLog ? (
            <button
              type="button"
              onClick={() => onNavigateTab('farms', 'daily')}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline min-h-[40px]"
            >
              {strings.metrics.addData} <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <p className="font-mono-num text-2xl sm:text-3xl font-bold mt-1">{todayMortality}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {todayIso} · {lang === 'bn' ? 'টি পাখি' : 'birds'}
              </p>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4">
          <p className="text-sm text-[var(--text-secondary)]">{strings.metrics.todayFeed}</p>
          {!hasTodayLog ? (
            <button
              type="button"
              onClick={() => onNavigateTab('farms', 'daily')}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline min-h-[40px]"
            >
              {strings.metrics.addData} <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <p className="font-mono-num text-2xl sm:text-3xl font-bold mt-1">{todayFeedKg} kg</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">{todayIso}</p>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4">
          <p className="text-sm text-[var(--text-secondary)]">{strings.metrics.avgWeight}</p>
          {!latestWeight ? (
            <button
              type="button"
              onClick={() => onNavigateTab('farms', 'growth')}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-primary)] hover:underline min-h-[40px]"
            >
              {strings.metrics.addData} <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <p className="font-mono-num text-2xl sm:text-3xl font-bold mt-1">
                {latestWeight.averageWeightGrams} g
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {latestWeight.measuredAt} · n={latestWeight.sampleSize}
              </p>
            </>
          )}
        </div>
      </section>

      {/* Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          {lang === 'bn' ? 'দ্রুত কাজ' : 'Quick Actions'}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab('scan')}
            className="flex items-center sm:flex-col sm:items-start gap-3 p-4 min-h-[48px] rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-variant)] transition-colors text-left"
          >
            <Camera className="w-5 h-5 text-[var(--brand-primary)] shrink-0" />
            <span className="text-sm font-medium">{strings.quickActions.scanDisease}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('assistant')}
            className="flex items-center sm:flex-col sm:items-start gap-3 p-4 min-h-[48px] rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-variant)] transition-colors text-left"
          >
            <MessageSquare className="w-5 h-5 text-[var(--brand-primary)] shrink-0" />
            <span className="text-sm font-medium">{strings.quickActions.askAi}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('reports', 'feed')}
            className="flex items-center sm:flex-col sm:items-start gap-3 p-4 min-h-[48px] rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-variant)] transition-colors text-left"
          >
            <Calculator className="w-5 h-5 text-[var(--brand-tertiary)] shrink-0" />
            <span className="text-sm font-medium">{strings.quickActions.feedCalc}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('farms', 'growth')}
            className="flex items-center sm:flex-col sm:items-start gap-3 p-4 min-h-[48px] rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-variant)] transition-colors text-left"
          >
            <Scale className="w-5 h-5 text-[var(--brand-secondary)] shrink-0" />
            <span className="text-sm font-medium">{strings.quickActions.addWeight}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('farms', 'daily')}
            className="col-span-2 sm:col-span-1 flex items-center sm:flex-col sm:items-start gap-3 p-4 min-h-[48px] rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-variant)] transition-colors text-left"
          >
            <ClipboardList className="w-5 h-5 text-[var(--brand-primary)] shrink-0" />
            <span className="text-sm font-medium">{strings.quickActions.dailyLog}</span>
          </button>
        </div>
      </section>

      {/* Attention Panel & Upcoming Tasks */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h2 className="text-base font-semibold">{strings.alerts.attentionTitle}</h2>
          {alerts.length === 0 ? (
            <div className="flex items-start gap-3 text-sm text-[var(--text-secondary)]">
              <CheckCircle2 className="w-5 h-5 text-[var(--status-success)] shrink-0 mt-0.5" />
              <p>{strings.alerts.noAlerts}</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-outline)]">
              {alerts.map((al, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        al.level === 'emergency' ? 'text-[var(--status-error)]' : 'text-[var(--status-warning)]'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold">{al.title}</p>
                      <p className="text-sm text-[var(--text-secondary)] mt-0.5">{al.detail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(al.targetTab)}
                    className="shrink-0 min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--border-outline)] text-xs font-medium hover:bg-[var(--bg-surface-variant)] whitespace-nowrap"
                  >
                    {strings.alerts.viewDetails}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {lang === 'bn' ? 'আসন্ন কাজ ও টিকা' : 'Upcoming Tasks & Vaccines'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('farms', 'vaccines')}
              className="text-xs font-medium text-[var(--brand-primary)] hover:underline min-h-[36px]"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'Manage'}
            </button>
          </div>
          {pendingTasks.length === 0 && upcomingVaccines.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              {lang === 'bn'
                ? 'কোনো নির্ধারিত কাজ বা টিকার সময়সূচি এখনো যোগ করা হয়নি।'
                : 'No upcoming tasks or vaccination reminders scheduled yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-outline)] text-sm">
              {upcomingVaccines.map((v) => (
                <li key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{v.vaccineName}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {lang === 'bn' ? 'টিকা' : 'Vaccine'} · {v.scheduledAt}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[var(--brand-tertiary)]">
                    {lang === 'bn' ? 'নির্ধারিত' : 'Scheduled'}
                  </span>
                </li>
              ))}
              {pendingTasks.map((task) => (
                <li key={task.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{task.title}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {task.type} · {task.dueAt}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[var(--status-warning)]">
                    {task.priority}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
