import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Camera,
  Home,
  MessageSquare,
  ShieldAlert,
  Warehouse,
  WifiOff,
} from 'lucide-react';
import { AssistantTab } from './components/AssistantTab';
import { DashboardTab, type MainTab } from './components/DashboardTab';
import { DiseaseScannerTab } from './components/DiseaseScannerTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FarmsTab } from './components/FarmsTab';
import { ReportsSettingsTab } from './components/ReportsSettingsTab';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  ensureUserProfile,
  subscribeFarms,
  subscribeFarmSubcollection,
} from './lib/firestoreRepo';
import { t } from './lib/i18n';
import type {
  ChatMessageRecord,
  DailyRecord,
  Expense,
  Farm,
  FarmTask,
  FeedPlan,
  Flock,
  HealthCase,
  Language,
  Sale,
  ThemeMode,
  VaccinationRecord,
  WeightRecord,
} from './types/domain';

function AppShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [lang, setLang] = useState<Language>('bn');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [subAction, setSubAction] = useState<string | undefined>(undefined);

  // Farm Data State
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [flocks, setFlocks] = useState<Flock[]>([]);
  const [selectedFlockId, setSelectedFlockId] = useState<string>('');
  const [dailyRecords, setDailyRecords] = useState<DailyRecord[]>([]);
  const [weightRecords, setWeightRecords] = useState<WeightRecord[]>([]);
  const [healthCases, setHealthCases] = useState<HealthCase[]>([]);
  const [feedPlans, setFeedPlans] = useState<FeedPlan[]>([]);
  const [vaccinations, setVaccinations] = useState<VaccinationRecord[]>([]);
  const [tasks, setTasks] = useState<FarmTask[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([]);

  const strings = t(lang);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    testConnection().then((res) => {
      if (!res.online) setIsOffline(true);
    });
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        try {
          const profile = await ensureUserProfile({
            uid: fbUser.uid,
            displayName: fbUser.displayName,
            email: fbUser.email,
            preferredLanguage: lang,
          });
          if (profile.preferredLanguage) setLang(profile.preferredLanguage);
          if (profile.themeMode) setTheme(profile.themeMode);
        } catch (err) {
          console.error(err);
        }
      } else {
        setFarms([]);
        setFlocks([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeFarms(user.uid, (list) => {
      setFarms(list);
      if (list.length > 0 && !list.some((f) => f.id === selectedFarmId)) {
        setSelectedFarmId(list[0].id);
      }
    });
    return () => unsub();
  }, [authReady, user, selectedFarmId]);

  useEffect(() => {
    if (!authReady || !user || !selectedFarmId) {
      setFlocks([]);
      setDailyRecords([]);
      setWeightRecords([]);
      setHealthCases([]);
      setFeedPlans([]);
      setVaccinations([]);
      setTasks([]);
      setExpenses([]);
      setSales([]);
      setChatMessages([]);
      return;
    }

    const uid = user.uid;
    const unsubs = [
      subscribeFarmSubcollection<Flock>(uid, selectedFarmId, 'flocks', (list) => {
        setFlocks(list);
        if (list.length > 0 && !list.some((fl) => fl.id === selectedFlockId)) {
          setSelectedFlockId(list[0].id);
        }
      }),
      subscribeFarmSubcollection<DailyRecord>(uid, selectedFarmId, 'daily_records', setDailyRecords, 'recordDate'),
      subscribeFarmSubcollection<WeightRecord>(uid, selectedFarmId, 'weight_records', setWeightRecords, 'measuredAt'),
      subscribeFarmSubcollection<HealthCase>(uid, selectedFarmId, 'health_cases', setHealthCases, 'reportedAt'),
      subscribeFarmSubcollection<FeedPlan>(uid, selectedFarmId, 'feed_plans', setFeedPlans, 'createdAt'),
      subscribeFarmSubcollection<VaccinationRecord>(uid, selectedFarmId, 'vaccination_records', setVaccinations, 'scheduledAt'),
      subscribeFarmSubcollection<FarmTask>(uid, selectedFarmId, 'tasks', setTasks, 'dueAt'),
      subscribeFarmSubcollection<Expense>(uid, selectedFarmId, 'expenses', setExpenses, 'occurredAt'),
      subscribeFarmSubcollection<Sale>(uid, selectedFarmId, 'sales', setSales, 'occurredAt'),
      subscribeFarmSubcollection<ChatMessageRecord>(uid, selectedFarmId, 'chat_messages', setChatMessages, 'createdAt'),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, [authReady, user, selectedFarmId]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-[var(--brand-primary)]">{strings.appName}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{strings.tagline}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="max-w-lg w-full rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xl font-bold text-[var(--brand-primary)]">{strings.appName}</span>
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-outline)] text-xs font-medium"
            >
              {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold">{strings.tagline}</h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {lang === 'bn'
                ? 'খামারের দৈনিক হিসাব, ওজন ও FCR বিশ্লেষণ, খাবারের পরিকল্পনা, প্রাথমিক রোগ স্ক্যান এবং বাংলা AI সহকারীর মাধ্যমে আপনার পোল্ট্রি খামার পরিচালনা করুন।'
                : 'Manage flock records, daily logs, FCR growth tracking, feed planning, preliminary visual screening, and Bengali AI support in one secure place.'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--bg-surface-variant)] text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
            <span>{strings.vetDisclaimer}</span>
          </div>

          {authError && <p className="text-xs text-[var(--status-error)]">{authError}</p>}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold hover:opacity-95 transition-opacity"
          >
            {strings.signInGoogle}
          </button>
        </div>
      </div>
    );
  }

  const selectedFarm = farms.find((f) => f.id === selectedFarmId) || null;
  const selectedFlock = flocks.find((f) => f.id === selectedFlockId) || null;

  const navItems: Array<{ id: MainTab; label: string; Icon: typeof Home }> = [
    { id: 'home', label: strings.nav.home, Icon: Home },
    { id: 'assistant', label: strings.nav.assistant, Icon: MessageSquare },
    { id: 'scan', label: strings.nav.scan, Icon: Camera },
    { id: 'farms', label: strings.nav.farms, Icon: Warehouse },
    { id: 'reports', label: strings.nav.reports, Icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-20 md:pb-6">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-outline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-lg font-bold tracking-tight text-[var(--brand-primary)] whitespace-nowrap shrink-0"
          >
            {strings.appName}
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
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-outline)] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-variant)]"
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </div>
      </header>

      {/* Offline Banner */}
      {isOffline && (
        <div className="bg-amber-500/15 border-b border-[var(--status-warning)] px-4 py-2 text-xs text-[var(--status-warning)] flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'bn'
              ? 'অফলাইন মোড: সংরক্ষিত তথ্য দেখা যাচ্ছে, তবে AI বিশ্লেষণের জন্য ইন্টারনেট প্রয়োজন।'
              : 'Offline mode: cached farm data remains viewable; AI features require internet.'}
          </span>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 space-y-4">
        {activeTab === 'home' && (
          <DashboardTab
            lang={lang}
            farms={farms}
            selectedFarm={selectedFarm}
            flocks={flocks}
            selectedFlock={selectedFlock}
            dailyRecords={dailyRecords}
            weightRecords={weightRecords}
            healthCases={healthCases}
            tasks={tasks}
            vaccinations={vaccinations}
            onSelectFarm={setSelectedFarmId}
            onSelectFlock={setSelectedFlockId}
            onNavigateTab={(tab, action) => {
              setSubAction(action);
              setActiveTab(tab);
            }}
          />
        )}
        {activeTab === 'assistant' && (
          <AssistantTab
            uid={user.uid}
            lang={lang}
            selectedFarm={selectedFarm}
            selectedFlock={selectedFlock}
            dailyRecords={dailyRecords}
            messages={chatMessages}
          />
        )}
        {activeTab === 'scan' && (
          <DiseaseScannerTab
            uid={user.uid}
            lang={lang}
            selectedFarm={selectedFarm}
            selectedFlock={selectedFlock}
          />
        )}
        {activeTab === 'farms' && (
          <FarmsTab
            uid={user.uid}
            lang={lang}
            farms={farms}
            selectedFarm={selectedFarm}
            flocks={flocks}
            selectedFlock={selectedFlock}
            dailyRecords={dailyRecords}
            weightRecords={weightRecords}
            healthCases={healthCases}
            vaccinations={vaccinations}
            tasks={tasks}
            expenses={expenses}
            sales={sales}
            initialSubTab={subAction}
            onSelectFarm={setSelectedFarmId}
            onSelectFlock={setSelectedFlockId}
          />
        )}
        {activeTab === 'reports' && (
          <ReportsSettingsTab
            uid={user.uid}
            lang={lang}
            theme={theme}
            selectedFarm={selectedFarm}
            selectedFlock={selectedFlock}
            dailyRecords={dailyRecords}
            feedPlans={feedPlans}
            expenses={expenses}
            sales={sales}
            onChangeLang={setLang}
            onChangeTheme={setTheme}
            onSignOut={() => signOut(auth)}
          />
        )}
      </main>

      {/* Mobile 5-Tab Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe border-t border-[var(--border-outline)] bg-[var(--bg-surface)]/95 backdrop-blur-md grid grid-cols-5 items-center"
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
      <AppShell />
    </ErrorBoundary>
  );
}
