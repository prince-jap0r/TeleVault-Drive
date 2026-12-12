import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addDailyRecord,
  addExpense,
  addFarmTask,
  addSale,
  addVaccinationRecord,
  addWeightRecord,
  createFarm,
  createFlockWithPlacement,
  deleteSubcollectionDoc,
  recordFlockEventTransaction,
  toggleFarmTaskStatus,
  updateHealthCaseStatus,
  updateVaccinationRecord,
} from '../lib/firestoreRepo';
import { t } from '../lib/i18n';
import {
  calculateADG,
  calculateFCR,
  calculateFlockAgeDays,
  calculateMortalityRate,
  formatBDT,
} from '../lib/poultryMath';
import type {
  DailyRecord,
  Expense,
  Farm,
  FarmTask,
  FarmType,
  Flock,
  FlockEventType,
  FlockPurpose,
  HealthCase,
  Language,
  Sale,
  Species,
  VaccinationRecord,
  WeightRecord,
} from '../types/domain';

interface FarmsTabProps {
  uid: string;
  lang: Language;
  farms: Farm[];
  selectedFarm: Farm | null;
  flocks: Flock[];
  selectedFlock: Flock | null;
  dailyRecords: DailyRecord[];
  weightRecords: WeightRecord[];
  healthCases: HealthCase[];
  vaccinations: VaccinationRecord[];
  tasks: FarmTask[];
  expenses: Expense[];
  sales: Sale[];
  initialSubTab?: string;
  onSelectFarm: (id: string) => void;
  onSelectFlock: (id: string) => void;
}

type FarmSubTab = 'overview' | 'daily' | 'growth' | 'health' | 'vaccines' | 'finance';

export function FarmsTab({
  uid,
  lang,
  farms,
  selectedFarm,
  flocks,
  selectedFlock,
  dailyRecords,
  weightRecords,
  healthCases,
  vaccinations,
  tasks,
  expenses,
  sales,
  initialSubTab,
  onSelectFarm,
  onSelectFlock,
}: FarmsTabProps) {
  const strings = t(lang);
  const validInitial = (['overview', 'daily', 'growth', 'health', 'vaccines', 'finance'].includes(
    initialSubTab || '',
  )
    ? initialSubTab
    : 'overview') as FarmSubTab;
  const [subTab, setSubTab] = useState<FarmSubTab>(validInitial);
  const [statusError, setStatusError] = useState('');
  const [showFarmForm, setShowFarmForm] = useState(farms.length === 0 || initialSubTab === 'add-farm');
  const [showFlockForm, setShowFlockForm] = useState(initialSubTab === 'add-flock');

  // Farm Form
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [farmType, setFarmType] = useState<FarmType>('broiler');
  const [farmCapacity, setFarmCapacity] = useState('1000');

  // Flock Form
  const [flockName, setFlockName] = useState('');
  const [species, setSpecies] = useState<Species>('chicken');
  const [breed, setBreed] = useState('');
  const [purpose, setPurpose] = useState<FlockPurpose>('broiler');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [initialCount, setInitialCount] = useState('500');

  // Flock Event Form
  const [eventType, setEventType] = useState<FlockEventType>('mortality');
  const [eventQty, setEventQty] = useState('1');
  const [eventReason, setEventReason] = useState('');

  // Daily Record Form
  const [dailyDate, setDailyDate] = useState(new Date().toISOString().slice(0, 10));
  const [feedKg, setFeedKg] = useState('');
  const [waterLitres, setWaterLitres] = useState('');
  const [mortality, setMortality] = useState('0');
  const [eggCount, setEggCount] = useState('');
  const [tempC, setTempC] = useState('');
  const [dailyNotes, setDailyNotes] = useState('');

  // Weight Form
  const [weightDate, setWeightDate] = useState(new Date().toISOString().slice(0, 10));
  const [sampleSize, setSampleSize] = useState('20');
  const [avgGrams, setAvgGrams] = useState('');

  // Vaccine & Task Forms
  const [vacName, setVacName] = useState('');
  const [vacDate, setVacDate] = useState(new Date().toISOString().slice(0, 10));
  const [vacRoute, setVacRoute] = useState('');
  const [vacSource, setVacSource] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(new Date().toISOString().slice(0, 10));

  // Finance Forms
  const [expCategory, setExpCategory] = useState<Expense['category']>('feed');
  const [expTaka, setExpTaka] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [saleCategory, setSaleCategory] = useState<Sale['category']>('live_birds');
  const [saleQty, setSaleQty] = useState('');
  const [saleUnit, setSaleUnit] = useState<Sale['unit']>('kg');
  const [saleTaka, setSaleTaka] = useState('');

  const handleCreateFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError('');
    if (!farmName.trim()) return;
    try {
      const id = await createFarm(uid, {
        name: farmName,
        locationLabel: farmLocation || undefined,
        farmType,
        capacity: Number(farmCapacity) || undefined,
        timezone: 'Asia/Dhaka',
        currency: 'BDT',
      });
      onSelectFarm(id);
      setFarmName('');
      setFarmLocation('');
      setShowFarmForm(false);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to create farm');
    }
  };

  const handleCreateFlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarm || !flockName.trim()) return;
    setStatusError('');
    try {
      const id = await createFlockWithPlacement(uid, selectedFarm.id, {
        name: flockName,
        species,
        breed: breed || undefined,
        purpose,
        startDate,
        initialCount: Number(initialCount) || 0,
      });
      onSelectFlock(id);
      setFlockName('');
      setBreed('');
      setShowFlockForm(false);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to create flock');
    }
  };

  const handleRecordEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarm || !selectedFlock) return;
    setStatusError('');
    try {
      await recordFlockEventTransaction(uid, selectedFarm.id, {
        flockId: selectedFlock.id,
        type: eventType,
        quantity: Number(eventQty) || 0,
        occurredAt: new Date().toISOString().slice(0, 10),
        reason: eventReason || undefined,
      });
      setEventReason('');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Event update failed');
    }
  };

  const flockDaily = selectedFlock
    ? dailyRecords.filter((d) => d.flockId === selectedFlock.id)
    : dailyRecords;
  const flockWeights = (selectedFlock
    ? weightRecords.filter((w) => w.flockId === selectedFlock.id)
    : weightRecords
  ).slice().sort((a, b) => a.measuredAt.localeCompare(b.measuredAt));

  // Compute Growth Metrics transparently
  const totalFeedKg = flockDaily.reduce((s, d) => s + d.feedKg, 0);
  const totalMortality = flockDaily.reduce((s, d) => s + d.mortality, 0);
  const mortalityPct = selectedFlock
    ? calculateMortalityRate(totalMortality, selectedFlock.initialCount)
    : null;

  const latestWeight = flockWeights[flockWeights.length - 1];
  const prevWeight = flockWeights.length >= 2 ? flockWeights[flockWeights.length - 2] : null;
  const daysBetween =
    latestWeight && prevWeight
      ? Math.round(
          (new Date(latestWeight.measuredAt).getTime() - new Date(prevWeight.measuredAt).getTime()) /
            (1000 * 60 * 60 * 24),
        )
      : 0;
  const adgResult =
    latestWeight && prevWeight
      ? calculateADG(prevWeight.averageWeightGrams, latestWeight.averageWeightGrams, daysBetween)
      : calculateADG(0, 0, 0);

  const estimatedTotalBirdWeightKg =
    selectedFlock && latestWeight
      ? Number(((selectedFlock.currentCount * latestWeight.averageWeightGrams) / 1000).toFixed(2))
      : 0;
  const fcrResult = calculateFCR(totalFeedKg, estimatedTotalBirdWeightKg);

  return (
    <div className="space-y-6">
      {/* Farm & Flock Header */}
      <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h1 className="text-xl font-bold">{strings.farms.title}</h1>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowFarmForm(!showFarmForm)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--border-outline)] text-sm font-medium hover:bg-[var(--bg-surface-variant)]"
            >
              <Plus className="w-4 h-4" />
              {strings.farms.addFarm}
            </button>
            {selectedFarm && (
              <button
                type="button"
                onClick={() => setShowFlockForm(!showFlockForm)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                {strings.farms.addFlock}
              </button>
            )}
          </div>
        </div>

        {statusError && (
          <div className="flex items-center gap-2 text-sm text-[var(--status-error)]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}

        {/* Create Farm Form */}
        {showFarmForm && (
          <form onSubmit={handleCreateFarm} className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)] grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder={lang === 'bn' ? 'খামারের নাম (যেমন: সবুজ পোল্ট্রি)' : 'Farm name'}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            />
            <input
              value={farmLocation}
              onChange={(e) => setFarmLocation(e.target.value)}
              placeholder={lang === 'bn' ? 'এলাকা / উপজেলা' : 'District / Upazila'}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            />
            <select
              value={farmType}
              onChange={(e) => setFarmType(e.target.value as FarmType)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            >
              <option value="broiler">Broiler</option>
              <option value="layer">Layer</option>
              <option value="sonali">Sonali</option>
              <option value="native">Native</option>
              <option value="mixed">Mixed</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={farmCapacity}
                onChange={(e) => setFarmCapacity(e.target.value)}
                placeholder="Capacity"
                className="w-24 min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm font-mono-num"
              />
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold"
              >
                {lang === 'bn' ? 'সংরক্ষণ' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {/* Create Flock Form */}
        {showFlockForm && selectedFarm && (
          <form onSubmit={handleCreateFlock} className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-outline)] grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <input
              required
              value={flockName}
              onChange={(e) => setFlockName(e.target.value)}
              placeholder={lang === 'bn' ? 'ব্যাচ নাম (ব্যাচ-০১)' : 'Batch name'}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            />
            <select
              value={species}
              onChange={(e) => setSpecies(e.target.value as Species)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            >
              <option value="chicken">Chicken</option>
              <option value="duck">Duck</option>
              <option value="quail">Quail</option>
              <option value="turkey">Turkey</option>
            </select>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as FlockPurpose)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            >
              <option value="broiler">Broiler</option>
              <option value="layer">Layer</option>
              <option value="sonali">Sonali</option>
              <option value="native">Native</option>
            </select>
            <input
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder={lang === 'bn' ? 'জাত (Ross 308 / Cobb)' : 'Breed'}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                required
                value={initialCount}
                onChange={(e) => setInitialCount(e.target.value)}
                placeholder="Birds"
                className="w-24 min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-surface)] text-sm font-mono-num"
              />
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold"
              >
                {lang === 'bn' ? 'তৈরি' : 'Add'}
              </button>
            </div>
          </form>
        )}

        {/* Farm & Flock Switchers */}
        {farms.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedFarm?.id || ''}
              onChange={(e) => onSelectFarm(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-medium"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {f.farmType}
                </option>
              ))}
            </select>
            {flocks.length > 0 && (
              <select
                value={selectedFlock?.id || ''}
                onChange={(e) => onSelectFlock(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-medium"
              >
                {flocks.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    {fl.name} ({fl.currentCount}/{fl.initialCount})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {!selectedFarm ? (
        <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
          {strings.farms.noFarmPrompt}
        </div>
      ) : (
        <>
          {/* Segmented Sub-Navigation */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface-variant)] overflow-x-auto">
            {(
              [
                ['overview', strings.farms.tabs.overview],
                ['daily', strings.farms.tabs.daily],
                ['growth', strings.farms.tabs.growth],
                ['health', strings.farms.tabs.health],
                ['vaccines', strings.farms.tabs.vaccines],
                ['finance', strings.farms.tabs.finance],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  subTab === key
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Overview Sub-Tab */}
          {subTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">
                  {selectedFlock ? selectedFlock.name : lang === 'bn' ? 'ঝাঁক নির্বাচন করুন' : 'Select a Flock'}
                </h2>
                {selectedFlock ? (
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-3 rounded-xl bg-[var(--bg-canvas)]">
                      <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'বর্তমান সংখ্যা' : 'Current Birds'}</p>
                      <p className="font-mono-num text-xl font-bold mt-0.5">{selectedFlock.currentCount}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--bg-canvas)]">
                      <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'শুরুর সংখ্যা' : 'Initial Birds'}</p>
                      <p className="font-mono-num text-xl font-bold mt-0.5">{selectedFlock.initialCount}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--bg-canvas)]">
                      <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'বয়স' : 'Flock Age'}</p>
                      <p className="font-mono-num text-xl font-bold mt-0.5">
                        {calculateFlockAgeDays(selectedFlock.startDate) ?? 0} {lang === 'bn' ? 'দিন' : 'days'}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--bg-canvas)]">
                      <p className="text-xs text-[var(--text-secondary)]">{lang === 'bn' ? 'মৃত্যুহার' : 'Mortality Rate'}</p>
                      <p className="font-mono-num text-xl font-bold mt-0.5">
                        {mortalityPct?.valid ? `${mortalityPct.value}%` : '—'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">
                    {lang === 'bn' ? 'উপরের বাটন থেকে একটি নতুন ঝাঁক যোগ করুন।' : 'Add a flock batch above to get started.'}
                  </p>
                )}
              </div>

              {selectedFlock && (
                <form
                  onSubmit={handleRecordEvent}
                  className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3"
                >
                  <h2 className="text-base font-semibold">
                    {lang === 'bn' ? 'ঝাঁকের সংখ্যা পরিবর্তন (বিক্রি / মৃত্যু / যোগ)' : 'Record Flock Count Event'}
                  </h2>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value as FlockEventType)}
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                    >
                      <option value="mortality">{lang === 'bn' ? 'মৃত্যু (Mortality)' : 'Mortality'}</option>
                      <option value="sale">{lang === 'bn' ? 'বিক্রি (Sale)' : 'Sale'}</option>
                      <option value="addition">{lang === 'bn' ? 'নতুন যোগ (Addition)' : 'Addition'}</option>
                      <option value="transfer">{lang === 'bn' ? 'স্থানান্তর (Transfer)' : 'Transfer'}</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      required
                      value={eventQty}
                      onChange={(e) => setEventQty(e.target.value)}
                      placeholder="Quantity"
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                  <input
                    value={eventReason}
                    onChange={(e) => setEventReason(e.target.value)}
                    placeholder={lang === 'bn' ? 'কারণ বা নোট (ঐচ্ছিক)' : 'Reason / note (optional)'}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold"
                  >
                    {lang === 'bn' ? 'হিসাব আপডেট করুন' : 'Update Count Safely'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Daily Log Sub-Tab */}
          {subTab === 'daily' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selectedFlock) return;
                  setStatusError('');
                  try {
                    await addDailyRecord(uid, selectedFarm.id, {
                      flockId: selectedFlock.id,
                      recordDate: dailyDate,
                      feedKg: Number(feedKg) || 0,
                      waterLitres: Number(waterLitres) || 0,
                      mortality: Number(mortality) || 0,
                      eggCount: eggCount ? Number(eggCount) : undefined,
                      temperatureC: tempC ? Number(tempC) : undefined,
                      notes: dailyNotes || undefined,
                    });
                    setFeedKg('');
                    setWaterLitres('');
                    setMortality('0');
                    setDailyNotes('');
                  } catch (err) {
                    setStatusError(err instanceof Error ? err.message : 'Failed to save daily log');
                  }
                }}
                className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3"
              >
                <h2 className="text-base font-semibold">
                  {lang === 'bn' ? 'দৈনিক খামার রেকর্ড যোগ করুন' : 'Log Daily Flock Record'}
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      {lang === 'bn' ? 'তারিখ' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={dailyDate}
                      onChange={(e) => setDailyDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      {lang === 'bn' ? 'খাবার (কেজি)' : 'Feed (kg)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      required
                      value={feedKg}
                      onChange={(e) => setFeedKg(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      {lang === 'bn' ? 'পানি (লিটার)' : 'Water (L)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      required
                      value={waterLitres}
                      onChange={(e) => setWaterLitres(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      {lang === 'bn' ? 'মৃত্যু (সংখ্যা)' : 'Mortality'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={mortality}
                      onChange={(e) => setMortality(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      {lang === 'bn' ? 'ডিম সংখ্যা (লেয়ার)' : 'Eggs (optional)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={eggCount}
                      onChange={(e) => setEggCount(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      {lang === 'bn' ? 'তাপমাত্রা (°C)' : 'Temp (°C)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={tempC}
                      onChange={(e) => setTempC(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                </div>
                <input
                  value={dailyNotes}
                  onChange={(e) => setDailyNotes(e.target.value)}
                  placeholder={lang === 'bn' ? 'পর্যবেক্ষণ নোট' : 'Observation notes'}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                />
                <button
                  type="submit"
                  disabled={!selectedFlock}
                  className="w-full min-h-[48px] rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold disabled:opacity-50"
                >
                  {lang === 'bn' ? 'দৈনিক রেকর্ড সংরক্ষণ করুন' : 'Save Daily Record'}
                </button>
              </form>

              <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">
                  {lang === 'bn' ? 'সাম্প্রতিক দৈনিক রেকর্ড' : 'Recent Daily Logs'}
                </h2>
                {flockDaily.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    {lang === 'bn' ? 'এখনো কোনো দৈনিক রেকর্ড নেই।' : 'No daily records yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-outline)] text-sm">
                    {flockDaily.slice(0, 10).map((r) => (
                      <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-mono-num font-medium">{r.recordDate}</p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Feed {r.feedKg} kg · Water {r.waterLitres} L · Mortality {r.mortality}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteSubcollectionDoc(uid, selectedFarm.id, 'daily_records', r.id)}
                          aria-label="Delete record"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--status-error)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Growth & FCR Sub-Tab */}
          {subTab === 'growth' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4">
                  <p className="text-xs text-[var(--text-secondary)]">FCR (Feed Conversion Ratio)</p>
                  <p className="font-mono-num text-2xl font-bold mt-1">
                    {fcrResult.valid ? `${fcrResult.value} ${fcrResult.unit}` : '—'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fcrResult.valid ? fcrResult.formula : fcrResult.missingReason}</span>
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-4">
                  <p className="text-xs text-[var(--text-secondary)]">ADG (Average Daily Gain)</p>
                  <p className="font-mono-num text-2xl font-bold mt-1">
                    {adgResult.valid ? `${adgResult.value} ${adgResult.unit}` : '—'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{adgResult.valid ? adgResult.formula : adgResult.missingReason}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!selectedFlock) return;
                    await addWeightRecord(uid, selectedFarm.id, {
                      flockId: selectedFlock.id,
                      measuredAt: weightDate,
                      sampleSize: Number(sampleSize) || 10,
                      averageWeightGrams: Number(avgGrams) || 0,
                    });
                    setAvgGrams('');
                  }}
                  className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3"
                >
                  <h2 className="text-base font-semibold">
                    {lang === 'bn' ? 'নমুনা ওজন যোগ করুন (গ্রাম)' : 'Log Sample Weight (grams)'}
                  </h2>
                  <div className="grid grid-cols-3 gap-3">
                    <input
                      type="date"
                      value={weightDate}
                      onChange={(e) => setWeightDate(e.target.value)}
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      required
                      value={sampleSize}
                      onChange={(e) => setSampleSize(e.target.value)}
                      placeholder="Sample size"
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                    <input
                      type="number"
                      step="1"
                      min={1}
                      required
                      value={avgGrams}
                      onChange={(e) => setAvgGrams(e.target.value)}
                      placeholder="Avg g"
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!selectedFlock}
                    className="w-full min-h-[44px] rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold disabled:opacity-50"
                  >
                    {lang === 'bn' ? 'ওজন সংরক্ষণ করুন' : 'Save Weight Sample'}
                  </button>
                </form>

                <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
                  <h2 className="text-base font-semibold">
                    {lang === 'bn' ? 'ওজন বৃদ্ধির ধারা (গ্রাম)' : 'Weight Trend (grams)'}
                  </h2>
                  {flockWeights.length === 0 ? (
                    <p className="text-sm text-[var(--text-secondary)]">
                      {lang === 'bn' ? 'ওজনের রেকর্ড যোগ করলে চার্ট দেখা যাবে।' : 'Add weight samples to view growth trend.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {flockWeights.map((w) => {
                        const maxG = Math.max(...flockWeights.map((x) => x.averageWeightGrams), 1);
                        const pct = Math.max(8, Math.round((w.averageWeightGrams / maxG) * 100));
                        return (
                          <div key={w.id} className="space-y-1">
                            <div className="flex justify-between text-xs font-mono-num">
                              <span>{w.measuredAt} (n={w.sampleSize})</span>
                              <span className="font-semibold">{w.averageWeightGrams} g</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-[var(--bg-surface-variant)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--brand-primary)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Health History Sub-Tab */}
          {subTab === 'health' && (
            <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="text-base font-semibold">
                {lang === 'bn' ? 'স্বাস্থ্য ও রোগ পর্যবেক্ষণ ইতিহাস' : 'Health Observation History'}
              </h2>
              {healthCases.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  {lang === 'bn' ? 'সংরক্ষিত কোনো স্বাস্থ্য কেস নেই।' : 'No saved health cases yet.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-outline)]">
                  {healthCases.map((hc) => (
                    <div key={hc.id} className="py-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">
                          {hc.reportedAt} · {hc.symptoms.join(', ')}
                        </p>
                        <span className="text-xs font-medium text-[var(--status-warning)]">
                          {hc.urgency} · {hc.status}
                        </span>
                      </div>
                      {hc.aiAssessment && (
                        <p className="text-xs text-[var(--text-secondary)]">
                          {lang === 'bn' ? 'AI প্রাথমিক পর্যবেক্ষণ:' : 'Preliminary AI observation:'}{' '}
                          {hc.aiAssessment.possibleCauses.map((c) => c.name).join(', ')}
                        </p>
                      )}
                      {hc.vetDiagnosis && (
                        <p className="text-xs font-medium text-[var(--status-success)]">
                          {lang === 'bn' ? 'ভেট নিশ্চিতকৃত:' : 'Vet confirmed:'} {hc.vetDiagnosis}
                        </p>
                      )}
                      {hc.status !== 'resolved' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateHealthCaseStatus(uid, selectedFarm.id, hc.id, { status: 'resolved' })
                            }
                            className="min-h-[36px] px-3 rounded-lg border border-[var(--border-outline)] text-xs font-medium"
                          >
                            {lang === 'bn' ? 'সমাধান হয়েছে' : 'Mark Resolved'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Vaccines & Tasks Sub-Tab */}
          {subTab === 'vaccines' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">
                  {lang === 'bn' ? 'টিকা সময়সূচি (সম্পাদনযোগ্য নির্দেশিকা)' : 'Vaccination Schedule (Editable Guidance)'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {lang === 'bn'
                    ? 'স্থানীয় প্রাণিসম্পদ কর্মকর্তা বা ভেটেরিনারিয়ানের নির্দেশনা অনুযায়ী টিকা ও ডোজ নিশ্চিত করুন।'
                    : 'Always follow local veterinary instructions and official vaccine product labels.'}
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!selectedFlock || !vacName.trim()) return;
                    await addVaccinationRecord(uid, selectedFarm.id, {
                      flockId: selectedFlock.id,
                      vaccineName: vacName,
                      scheduledAt: vacDate,
                      route: vacRoute || undefined,
                      sourceRef: vacSource || undefined,
                      status: 'scheduled',
                    });
                    setVacName('');
                    setVacRoute('');
                    setVacSource('');
                  }}
                  className="grid grid-cols-2 gap-2"
                >
                  <input
                    required
                    value={vacName}
                    onChange={(e) => setVacName(e.target.value)}
                    placeholder={lang === 'bn' ? 'টিকার নাম (BCRDV / IBD)' : 'Vaccine name'}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  />
                  <input
                    type="date"
                    value={vacDate}
                    onChange={(e) => setVacDate(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  />
                  <input
                    value={vacRoute}
                    onChange={(e) => setVacRoute(e.target.value)}
                    placeholder={lang === 'bn' ? 'প্রয়োগ পদ্ধতি (চোখে / পানিতে)' : 'Route (eye drop / water)'}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={!selectedFlock}
                    className="min-h-[44px] rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold disabled:opacity-50"
                  >
                    {lang === 'bn' ? 'টিকা যোগ' : 'Add Vaccine'}
                  </button>
                </form>
                <ul className="divide-y divide-[var(--border-outline)] text-sm">
                  {vaccinations.map((v) => (
                    <li key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{v.vaccineName}</p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {v.scheduledAt} {v.route ? `· ${v.route}` : ''} · {v.status}
                        </p>
                      </div>
                      {v.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateVaccinationRecord(uid, selectedFarm.id, v.id, {
                              status: 'completed',
                              administeredAt: new Date().toISOString().slice(0, 10),
                            })
                          }
                          className="min-h-[36px] px-3 rounded-lg border border-[var(--border-outline)] text-xs font-medium"
                        >
                          {lang === 'bn' ? 'সম্পন্ন' : 'Complete'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">
                  {lang === 'bn' ? 'খামার কাজ ও রিমাইন্ডার' : 'Farm Tasks & Reminders'}
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!taskTitle.trim()) return;
                    await addFarmTask(uid, selectedFarm.id, {
                      flockId: selectedFlock?.id,
                      title: taskTitle,
                      dueAt: taskDue,
                      priority: 'medium',
                      status: 'pending',
                      type: 'general',
                    });
                    setTaskTitle('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder={lang === 'bn' ? 'কাজ (যেমন: লিটার উল্টে দেওয়া)' : 'Task title'}
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  />
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="min-h-[44px] px-2 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold"
                  >
                    {lang === 'bn' ? 'যোগ' : 'Add'}
                  </button>
                </form>
                <ul className="divide-y divide-[var(--border-outline)] text-sm">
                  {tasks.map((task) => (
                    <li key={task.id} className="py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          toggleFarmTaskStatus(
                            uid,
                            selectedFarm.id,
                            task.id,
                            task.status === 'pending' ? 'completed' : 'pending',
                          )
                        }
                        className="flex items-center gap-2 text-left min-h-[40px]"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            task.status === 'completed'
                              ? 'text-[var(--status-success)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        />
                        <span className={task.status === 'completed' ? 'line-through opacity-60' : ''}>
                          {task.title} · <span className="text-xs text-[var(--text-secondary)]">{task.dueAt}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Finance Sub-Tab */}
          {subTab === 'finance' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const taka = Number(expTaka);
                  if (!taka || taka <= 0) return;
                  await addExpense(uid, selectedFarm.id, {
                    flockId: selectedFlock?.id,
                    category: expCategory,
                    amountMinor: Math.round(taka * 100),
                    currency: 'BDT',
                    occurredAt: new Date().toISOString().slice(0, 10),
                    description: expDesc || undefined,
                  });
                  setExpTaka('');
                  setExpDesc('');
                }}
                className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3"
              >
                <h2 className="text-base font-semibold">{lang === 'bn' ? 'ব্যয় যোগ করুন (৳)' : 'Add Expense (BDT)'}</h2>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as Expense['category'])}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  >
                    <option value="feed">Feed</option>
                    <option value="chicks">Chicks</option>
                    <option value="medicine">Medicine</option>
                    <option value="vaccine">Vaccine</option>
                    <option value="labor">Labor</option>
                    <option value="utilities">Utilities</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    required
                    value={expTaka}
                    onChange={(e) => setExpTaka(e.target.value)}
                    placeholder="BDT"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                  />
                </div>
                <input
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder={lang === 'bn' ? 'বিবরণ' : 'Description'}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                />
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold"
                >
                  {lang === 'bn' ? 'ব্যয় সংরক্ষণ' : 'Save Expense'}
                </button>
                <ul className="divide-y divide-[var(--border-outline)] text-sm pt-2">
                  {expenses.slice(0, 6).map((ex) => (
                    <li key={ex.id} className="py-2 flex justify-between">
                      <span>{ex.category} · {ex.occurredAt}</span>
                      <span className="font-mono-num font-semibold">{formatBDT(ex.amountMinor, lang)}</span>
                    </li>
                  ))}
                </ul>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const taka = Number(saleTaka);
                  const qty = Number(saleQty);
                  if (!taka || taka <= 0 || !qty || qty <= 0) return;
                  await addSale(uid, selectedFarm.id, {
                    flockId: selectedFlock?.id,
                    category: saleCategory,
                    quantity: qty,
                    unit: saleUnit,
                    totalAmountMinor: Math.round(taka * 100),
                    currency: 'BDT',
                    occurredAt: new Date().toISOString().slice(0, 10),
                  });
                  setSaleQty('');
                  setSaleTaka('');
                }}
                className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-3"
              >
                <h2 className="text-base font-semibold">{lang === 'bn' ? 'বিক্রি / আয় যোগ করুন (৳)' : 'Add Sale (BDT)'}</h2>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={saleCategory}
                    onChange={(e) => setSaleCategory(e.target.value as Sale['category'])}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  >
                    <option value="live_birds">Live Birds</option>
                    <option value="eggs">Eggs</option>
                    <option value="manure">Manure</option>
                    <option value="other">Other</option>
                  </select>
                  <select
                    value={saleUnit}
                    onChange={(e) => setSaleUnit(e.target.value as Sale['unit'])}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
                  >
                    <option value="kg">kg</option>
                    <option value="birds">birds</option>
                    <option value="tray">tray</option>
                    <option value="pcs">pcs</option>
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    value={saleQty}
                    onChange={(e) => setSaleQty(e.target.value)}
                    placeholder="Quantity"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    required
                    value={saleTaka}
                    onChange={(e) => setSaleTaka(e.target.value)}
                    placeholder="Total BDT"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold"
                >
                  {lang === 'bn' ? 'আয় সংরক্ষণ' : 'Save Sale'}
                </button>
                <ul className="divide-y divide-[var(--border-outline)] text-sm pt-2">
                  {sales.slice(0, 6).map((sl) => (
                    <li key={sl.id} className="py-2 flex justify-between">
                      <span>{sl.category} ({sl.quantity} {sl.unit})</span>
                      <span className="font-mono-num font-semibold text-[var(--status-success)]">
                        {formatBDT(sl.totalAmountMinor, lang)}
                      </span>
                    </li>
                  ))}
                </ul>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
