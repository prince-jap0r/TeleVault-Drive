import { useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileWarning,
  ShieldAlert,
  Stethoscope,
  Upload,
} from 'lucide-react';
import { apiFetch, saveHealthCase } from '../lib/firestoreRepo';
import { t } from '../lib/i18n';
import { calculateFlockAgeDays } from '../lib/poultryMath';
import type { Farm, Flock, HealthAssessmentResult, Language } from '../types/domain';

interface DiseaseScannerTabProps {
  uid: string;
  lang: Language;
  selectedFarm: Farm | null;
  selectedFlock: Flock | null;
}

const SYMPTOM_OPTIONS = [
  { id: 'reduced_appetite', bn: 'খাবার কম খাচ্ছে', en: 'Reduced appetite' },
  { id: 'loose_droppings', bn: 'পাতলা/সাদা/সবুজ পায়খানা', en: 'Loose or discolored droppings' },
  { id: 'bloody_droppings', bn: 'রক্ত মিশ্রিত পায়খানা', en: 'Bloody droppings' },
  { id: 'breathing_distress', bn: 'শ্বাসকষ্ট / হাঁপানি / কাশি', en: 'Breathing distress / gasping / cough' },
  { id: 'swollen_face_eye', bn: 'চোখ বা মুখ ফোলা / পানি ঝরা', en: 'Swollen face or eye discharge' },
  { id: 'lethargy_ruffled', bn: 'ঝিমাচ্ছে / পালক উস্কোখুস্কো', en: 'Lethargy / ruffled feathers' },
  { id: 'lameness_neck', bn: 'খোঁড়ানো / ঘাড় বাঁকা / প্যারালাইসিস', en: 'Lameness / twisted neck / paralysis' },
  { id: 'sudden_mortality', bn: 'হঠাৎ মৃত্যু বেড়ে যাওয়া', en: 'Sudden rise in mortality' },
];

async function compressImage(file: File): Promise<{ base64: string; mimeType: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg', dataUrl });
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Unable to read image.'));
    reader.readAsDataURL(file);
  });
}

export function DiseaseScannerTab({ uid, lang, selectedFarm, selectedFlock }: DiseaseScannerTabProps) {
  const strings = t(lang);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [affectedCount, setAffectedCount] = useState<string>('1');
  const [durationDays, setDurationDays] = useState<string>('1');
  const [mortality24h, setMortality24h] = useState<string>('0');
  const [feedWaterChange, setFeedWaterChange] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [consentGiven, setConsentGiven] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<HealthAssessmentResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImage(file);
      setImagePreview(compressed.dataUrl);
      setImageBase64(compressed.base64);
      setImageMimeType(compressed.mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load image.');
    }
  };

  const toggleSymptom = (id: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleAnalyze = async () => {
    setErrorMsg('');
    setSavedNotice(false);
    if (!consentGiven) {
      setErrorMsg(
        lang === 'bn'
          ? 'বিশ্লেষণ শুরু করার আগে অনুগ্রহ করে প্রাথমিক পর্যবেক্ষণ ও সম্মতি বক্সে টিক দিন।'
          : 'Please confirm consent before submitting photos or observations.',
      );
      return;
    }
    if (!imageBase64 && selectedSymptoms.length === 0 && !notes.trim()) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে অন্তত একটি স্পষ্ট ছবি আপলোড করুন অথবা লক্ষণ নির্বাচন করুন।'
          : 'Please upload a photo or select at least one symptom.',
      );
      return;
    }

    setLoading(true);
    try {
      const ageDays = selectedFlock ? calculateFlockAgeDays(selectedFlock.startDate) ?? undefined : undefined;
      const assessment = await apiFetch<HealthAssessmentResult>('/api/v1/ai/health-assessment', {
        method: 'POST',
        body: JSON.stringify({
          language: lang,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageBase64 ? imageMimeType : undefined,
          observations: {
            species: selectedFlock?.species || 'chicken',
            breed: selectedFlock?.breed,
            purpose: selectedFlock?.purpose || 'broiler',
            ageDays,
            flockSize: selectedFlock?.currentCount,
            affectedCount: Number(affectedCount) || 0,
            durationDays: Number(durationDays) || 0,
            symptoms: selectedSymptoms,
            feedWaterChange,
            mortalityLast24h: Number(mortality24h) || 0,
            notes,
          },
        }),
      });
      setResult(assessment);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Assessment failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCase = async () => {
    if (!result || !selectedFarm || !selectedFlock) return;
    setErrorMsg('');
    try {
      await saveHealthCase(uid, selectedFarm.id, {
        flockId: selectedFlock.id,
        reportedAt: new Date().toISOString().slice(0, 10),
        symptoms: selectedSymptoms.length > 0 ? selectedSymptoms : ['visual_scan'],
        affectedCount: Number(affectedCount) || 0,
        durationDays: Number(durationDays) || 0,
        notes,
        mediaPreview: imagePreview && imagePreview.length < 190000 ? imagePreview : undefined,
        aiAssessment: result,
        urgency: result.urgency,
        status: result.urgency === 'emergency' ? 'referred' : 'open',
      });
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save case.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-2">
        <div className="flex items-center gap-2 text-[var(--status-warning)]">
          <FileWarning className="w-5 h-5 shrink-0" />
          <p className="text-sm font-semibold">{strings.scanner.preliminaryBanner}</p>
        </div>
        <h1 className="text-xl font-bold">{strings.scanner.title}</h1>
        <ul className="text-sm text-[var(--text-secondary)] list-disc pl-5 space-y-1">
          {strings.scanner.captureTips.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Capture & Context Form */}
        <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              {lang === 'bn' ? '১. স্পষ্ট ছবি সংযুক্ত করুন (ঐচ্ছিক তবে সহায়ক)' : '1. Upload Clear Photo (Optional)'}
            </label>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 min-h-[48px] px-4 py-2 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-variant)] text-sm font-medium cursor-pointer">
                <Camera className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>{lang === 'bn' ? 'ক্যামেরা / ছবি তুলুন' : 'Take Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-2 min-h-[48px] px-4 py-2 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-variant)] text-sm font-medium cursor-pointer">
                <Upload className="w-4 h-4 text-[var(--brand-tertiary)]" />
                <span>{lang === 'bn' ? 'গ্যালারি থেকে বাছাই' : 'Choose Gallery'}</span>
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
            {imagePreview && (
              <div className="mt-3 relative rounded-xl overflow-hidden border border-[var(--border-outline)] max-w-xs">
                <img
                  src={imagePreview}
                  alt={lang === 'bn' ? 'আপলোডকৃত মুরগির ছবি' : 'Uploaded poultry photo'}
                  className="w-full h-48 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImagePreview('');
                    setImageBase64('');
                  }}
                  className="mt-2 w-full py-2 text-xs font-medium text-[var(--status-error)] bg-[var(--bg-surface)] border-t border-[var(--border-outline)]"
                >
                  {lang === 'bn' ? 'ছবি সরান' : 'Remove photo'}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              {lang === 'bn' ? '২. দৃশ্যমান লক্ষণ নির্বাচন করুন' : '2. Select Observed Symptoms'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SYMPTOM_OPTIONS.map((opt) => {
                const active = selectedSymptoms.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleSymptom(opt.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-sm transition-colors ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--bg-surface-variant)] font-medium'
                        : 'border-[var(--border-outline)] hover:bg-[var(--bg-canvas)]'
                    }`}
                  >
                    {lang === 'bn' ? opt.bn : opt.en}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {lang === 'bn' ? 'আক্রান্ত সংখ্যা' : 'Affected'}
              </label>
              <input
                type="number"
                min={0}
                value={affectedCount}
                onChange={(e) => setAffectedCount(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {lang === 'bn' ? 'কতদিন ধরে' : 'Days'}
              </label>
              <input
                type="number"
                min={0}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {lang === 'bn' ? '২৪ ঘণ্টায় মৃত্যু' : '24h Deaths'}
              </label>
              <input
                type="number"
                min={0}
                value={mortality24h}
                onChange={(e) => setMortality24h(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'bn' ? 'খাবার, পানি ও পরিবেশের পরিবর্তন' : 'Feed, water & environment notes'}
            </label>
            <input
              type="text"
              value={feedWaterChange}
              onChange={(e) => setFeedWaterChange(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: পানি কম খাচ্ছে, লিটার ভেজা' : 'e.g., drinking less, wet litter'}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'bn' ? 'অতিরিক্ত বিবরণ' : 'Additional observations'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[var(--brand-primary)]"
            />
            <span>{strings.scanner.consentLabel}</span>
          </label>

          {errorMsg && (
            <div className="flex items-center gap-2 text-sm text-[var(--status-error)]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-semibold disabled:opacity-60"
          >
            {loading ? strings.scanner.analyzing : strings.scanner.analyzeBtn}
          </button>
        </section>

        {/* Right: Structured Preliminary Result */}
        <section className="rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-5 space-y-4">
          {!result ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3 text-[var(--text-secondary)]">
              <Stethoscope className="w-10 h-10 opacity-60" />
              <p className="text-sm max-w-sm">
                {lang === 'bn'
                  ? 'ছবি ও লক্ষণ জমা দিলে এখানে প্রাথমিক পর্যবেক্ষণ, সম্ভাব্য কারণ, জরুরি সতর্কতা এবং নিরাপদ করণীয় দেখানো হবে।'
                  : 'Submit observations or a photo to view structured preliminary observations, possible causes, and safe next steps.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  result.urgency === 'emergency'
                    ? 'border-[var(--status-error)] bg-red-500/10 text-[var(--status-error)]'
                    : result.urgency === 'prompt_vet'
                      ? 'border-[var(--status-warning)] bg-amber-500/10 text-[var(--status-warning)]'
                      : 'border-[var(--status-success)] bg-emerald-500/10 text-[var(--status-success)]'
                }`}
              >
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">
                    {result.urgency === 'emergency'
                      ? lang === 'bn'
                        ? 'জরুরি: অবিলম্বে ভেটেরিনারি ডাক্তারের সাথে যোগাযোগ করুন'
                        : 'EMERGENCY: Contact a Veterinarian Immediately'
                      : result.urgency === 'prompt_vet'
                        ? lang === 'bn'
                          ? 'দ্রুত পশুচিকিৎসকের পরামর্শ নিন'
                          : 'Prompt Veterinary Review Recommended'
                        : lang === 'bn'
                          ? 'নিবিড় পর্যবেক্ষণ ও ব্যবস্থাপনা'
                          : 'Routine Monitoring & Supportive Care'}
                  </p>
                  <p className="text-xs mt-1 opacity-90">{result.confidenceLimitations}</p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold">
                  {lang === 'bn' ? 'ছবি ও তথ্যের মান' : 'Image & Evidence Quality'}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{result.imageQuality}</p>
              </div>

              {result.visibleFindings.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">
                    {lang === 'bn' ? 'দৃশ্যমান পর্যবেক্ষণ' : 'Visible Findings'}
                  </h3>
                  <ul className="list-disc pl-5 text-sm text-[var(--text-secondary)] mt-1 space-y-1">
                    {result.visibleFindings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold">
                  {lang === 'bn' ? 'সম্ভাব্য কারণসমূহ (নিশ্চিত রোগ নয়)' : 'Possible Causes (Differential, Not Confirmed)'}
                </h3>
                <div className="mt-2 divide-y divide-[var(--border-outline)] border border-[var(--border-outline)] rounded-xl">
                  {result.possibleCauses.map((c, i) => (
                    <div key={i} className="p-3 text-sm">
                      <p className="font-semibold">
                        {c.name} · <span className="text-xs font-normal text-[var(--text-secondary)]">{c.likelihoodNote}</span>
                      </p>
                      <p className="text-[var(--text-secondary)] mt-0.5">{c.reasoning}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold">
                  {lang === 'bn' ? 'নিরাপদ তাৎক্ষণিক করণীয়' : 'Safe Immediate Steps'}
                </h3>
                <ul className="list-disc pl-5 text-sm text-[var(--text-secondary)] mt-1 space-y-1">
                  {result.safeNextSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-surface-variant)] text-xs text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">
                  {lang === 'bn' ? 'ওষুধ সংক্রান্ত নীতি: ' : 'Medication Policy: '}
                </span>
                {result.medicationAdvice.reason}
              </div>

              {selectedFarm && selectedFlock && (
                <div className="pt-2">
                  {savedNotice ? (
                    <div className="flex items-center gap-2 text-sm text-[var(--status-success)] font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{strings.scanner.savedSuccess}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveCase}
                      className="w-full min-h-[48px] px-4 py-2 rounded-xl border border-[var(--brand-primary)] text-[var(--brand-primary)] text-sm font-semibold hover:bg-[var(--bg-surface-variant)]"
                    >
                      {strings.scanner.saveCase}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
