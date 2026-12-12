import type { FeedStage, FlockPurpose, Language, Species } from '../types/domain';

export interface MetricCalculationResult {
  valid: boolean;
  value: number | null;
  unit: string;
  formula: string;
  missingReason?: string;
}

export interface FeedCalculationInput {
  species: Species;
  purpose: FlockPurpose;
  ageDays: number;
  birdCount: number;
  stage?: FeedStage;
  periodDays: number;
  pricePerKgBdt?: number;
}

export interface FeedCalculationOutput {
  valid: boolean;
  stage: FeedStage;
  dailyPerBirdGrams: number;
  dailyTotalKg: number;
  periodTotalKg: number;
  waterLitresEstimate: number;
  pricePerKgMinor: number;
  estimatedCostMinor: number;
  proteinTargetRange: string;
  energyTargetRange: string;
  basis: string;
  assumptions: string[];
  missingReason?: string;
}

export function calculateFlockAgeDays(startDateIso: string, nowDate: Date = new Date()): number | null {
  if (!startDateIso) return null;
  const start = new Date(startDateIso);
  if (Number.isNaN(start.getTime())) return null;
  const diffMs = nowDate.getTime() - start.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return days < 0 ? 0 : days;
}

export function calculateMortalityRate(
  totalMortality: number,
  initialCount: number,
): MetricCalculationResult {
  const formula = '(totalMortality / initialCount) * 100';
  if (!Number.isFinite(initialCount) || initialCount <= 0) {
    return {
      valid: false,
      value: null,
      unit: '%',
      formula,
      missingReason: 'Initial bird count must be greater than zero.',
    };
  }
  if (!Number.isFinite(totalMortality) || totalMortality < 0) {
    return {
      valid: false,
      value: null,
      unit: '%',
      formula,
      missingReason: 'Mortality count cannot be negative.',
    };
  }
  const pct = Number(((totalMortality / initialCount) * 100).toFixed(2));
  return { valid: true, value: pct, unit: '%', formula };
}

export function calculateFCR(
  totalFeedConsumedKg: number,
  totalLiveWeightGainKg: number,
): MetricCalculationResult {
  const formula = 'totalFeedConsumedKg / totalLiveWeightGainKg';
  if (!Number.isFinite(totalFeedConsumedKg) || totalFeedConsumedKg <= 0) {
    return {
      valid: false,
      value: null,
      unit: 'kg feed / kg gain',
      formula,
      missingReason: 'Cumulative feed intake must be recorded (> 0 kg).',
    };
  }
  if (!Number.isFinite(totalLiveWeightGainKg) || totalLiveWeightGainKg <= 0) {
    return {
      valid: false,
      value: null,
      unit: 'kg feed / kg gain',
      formula,
      missingReason: 'Positive weight gain data is required to compute FCR.',
    };
  }
  const fcr = Number((totalFeedConsumedKg / totalLiveWeightGainKg).toFixed(2));
  return { valid: true, value: fcr, unit: 'kg/kg', formula };
}

export function calculateADG(
  previousWeightGrams: number,
  currentWeightGrams: number,
  daysElapsed: number,
): MetricCalculationResult {
  const formula = '(currentWeightGrams - previousWeightGrams) / daysElapsed';
  if (!Number.isFinite(daysElapsed) || daysElapsed <= 0) {
    return {
      valid: false,
      value: null,
      unit: 'g/day',
      formula,
      missingReason: 'At least two weight records on different dates are required.',
    };
  }
  if (!Number.isFinite(previousWeightGrams) || !Number.isFinite(currentWeightGrams) || currentWeightGrams <= 0) {
    return {
      valid: false,
      value: null,
      unit: 'g/day',
      formula,
      missingReason: 'Valid positive sample weights are required.',
    };
  }
  const adg = Number(((currentWeightGrams - previousWeightGrams) / daysElapsed).toFixed(1));
  return { valid: true, value: adg, unit: 'g/day', formula };
}

export function inferFeedStage(purpose: FlockPurpose, ageDays: number): FeedStage {
  if (purpose === 'layer') {
    if (ageDays < 42) return 'starter';
    if (ageDays < 112) return 'grower';
    if (ageDays < 133) return 'pre_lay';
    return 'layer';
  }
  if (purpose === 'sonali' || purpose === 'native' || purpose === 'dual_purpose') {
    if (ageDays <= 21) return 'starter';
    if (ageDays <= 49) return 'grower';
    return 'finisher';
  }
  // Broiler default
  if (ageDays <= 14) return 'starter';
  if (ageDays <= 28) return 'grower';
  return 'finisher';
}

function getIndicativePerBirdGrams(species: Species, purpose: FlockPurpose, ageDays: number): {
  grams: number;
  protein: string;
  energy: string;
  basis: string;
} {
  if (species === 'duck') {
    const grams = ageDays <= 14 ? 45 : ageDays <= 42 ? 115 : 155;
    return {
      grams,
      protein: ageDays <= 21 ? '20–22% CP' : '16–18% CP',
      energy: '2800–2950 kcal ME/kg',
      basis: 'Indicative duck nutrition range (FAO / DLS guidance; adjust to actual breed & forage).',
    };
  }
  if (species === 'quail') {
    const grams = ageDays <= 14 ? 12 : ageDays <= 35 ? 24 : 30;
    return {
      grams,
      protein: ageDays <= 21 ? '24–26% CP' : '20–22% CP',
      energy: '2850–2950 kcal ME/kg',
      basis: 'Indicative Japanese quail feeding standard (NRC poultry baseline).',
    };
  }
  if (purpose === 'layer') {
    let grams = 115;
    let protein = '16.5–17.5% CP';
    let energy = '2750–2800 kcal ME/kg';
    if (ageDays <= 7) grams = 15;
    else if (ageDays <= 21) {
      grams = 28;
      protein = '19–20% CP';
      energy = '2850–2900 kcal ME/kg';
    } else if (ageDays <= 42) {
      grams = 45;
      protein = '18–19% CP';
    } else if (ageDays <= 112) {
      grams = 72;
      protein = '15.5–16.5% CP';
    } else if (ageDays <= 133) {
      grams = 90;
      protein = '16.5–17.5% CP (Pre-lay Ca ~2%)';
    }
    return {
      grams,
      protein,
      energy,
      basis: 'Indicative commercial layer guidance (DLS / Hy-Line & ISA management ranges; verify feed bag tag).',
    };
  }
  if (purpose === 'sonali' || purpose === 'native' || purpose === 'dual_purpose') {
    let grams = 72;
    if (ageDays <= 7) grams = 14;
    else if (ageDays <= 14) grams = 24;
    else if (ageDays <= 28) grams = 40;
    else if (ageDays <= 42) grams = 56;
    else if (ageDays <= 56) grams = 68;
    return {
      grams,
      protein: ageDays <= 21 ? '20–21% CP' : ageDays <= 45 ? '18–19% CP' : '16.5–17.5% CP',
      energy: '2850–3000 kcal ME/kg',
      basis: 'Indicative Sonali / slow-growing poultry feeding guideline (DLS Bangladesh / BAU reference).',
    };
  }

  // Broiler (standard curve up to day 42+)
  let grams = 165;
  let protein = '19–20% CP';
  let energy = '3100–3200 kcal ME/kg';
  if (ageDays <= 3) {
    grams = 18;
    protein = '22–23% CP';
    energy = '3000 kcal ME/kg';
  } else if (ageDays <= 7) {
    grams = 30;
    protein = '22–23% CP';
    energy = '3000 kcal ME/kg';
  } else if (ageDays <= 14) {
    grams = 56;
    protein = '22–23% CP';
    energy = '3000 kcal ME/kg';
  } else if (ageDays <= 21) {
    grams = 92;
    protein = '20–21% CP';
    energy = '3100 kcal ME/kg';
  } else if (ageDays <= 28) {
    grams = 128;
    protein = '20–21% CP';
    energy = '3100 kcal ME/kg';
  } else if (ageDays <= 35) {
    grams = 156;
  }
  return {
    grams,
    protein,
    energy,
    basis: 'Indicative commercial broiler baseline (Ross 308 / Cobb 500 general range; not a growth guarantee).',
  };
}

export function calculateFeedPlan(input: FeedCalculationInput): FeedCalculationOutput {
  if (!Number.isFinite(input.birdCount) || input.birdCount < 1) {
    return {
      valid: false,
      stage: input.stage ?? 'starter',
      dailyPerBirdGrams: 0,
      dailyTotalKg: 0,
      periodTotalKg: 0,
      waterLitresEstimate: 0,
      pricePerKgMinor: 0,
      estimatedCostMinor: 0,
      proteinTargetRange: '',
      energyTargetRange: '',
      basis: '',
      assumptions: [],
      missingReason: 'Bird count must be at least 1.',
    };
  }
  if (!Number.isFinite(input.ageDays) || input.ageDays < 0) {
    return {
      valid: false,
      stage: input.stage ?? 'starter',
      dailyPerBirdGrams: 0,
      dailyTotalKg: 0,
      periodTotalKg: 0,
      waterLitresEstimate: 0,
      pricePerKgMinor: 0,
      estimatedCostMinor: 0,
      proteinTargetRange: '',
      energyTargetRange: '',
      basis: '',
      assumptions: [],
      missingReason: 'Age in days must be 0 or greater.',
    };
  }

  const stage = input.stage ?? inferFeedStage(input.purpose, input.ageDays);
  const periodDays = Math.max(1, Math.min(365, Math.round(input.periodDays || 7)));
  const ref = getIndicativePerBirdGrams(input.species, input.purpose, input.ageDays);
  const dailyTotalKg = Number(((input.birdCount * ref.grams) / 1000).toFixed(2));
  const periodTotalKg = Number((dailyTotalKg * periodDays).toFixed(2));
  const waterLitresEstimate = Number((dailyTotalKg * 2.0).toFixed(1));

  const pricePerKgMinor =
    input.pricePerKgBdt && input.pricePerKgBdt > 0
      ? Math.round(input.pricePerKgBdt * 100)
      : 0;
  const estimatedCostMinor = Math.round(periodTotalKg * pricePerKgMinor);

  return {
    valid: true,
    stage,
    dailyPerBirdGrams: ref.grams,
    dailyTotalKg,
    periodTotalKg,
    waterLitresEstimate,
    pricePerKgMinor,
    estimatedCostMinor,
    proteinTargetRange: ref.protein,
    energyTargetRange: ref.energy,
    basis: ref.basis,
    assumptions: [
      `Bird count: ${input.birdCount}, Age: ${input.ageDays} days, Stage: ${stage}`,
      `Formula: (birdCount × ${ref.grams} g/bird/day) / 1000 = ${dailyTotalKg} kg/day`,
      'Water estimate uses 2.0× feed weight baseline (increase during heat stress > 30°C).',
      'Guidance only — check local commercial feed bag analysis and consult a poultry nutritionist for custom mixing.',
    ],
  };
}

export function formatBDT(minorUnits: number, lang: Language = 'bn'): string {
  const safeMinor = Number.isFinite(minorUnits) ? Math.round(minorUnits) : 0;
  const taka = safeMinor / 100;
  const formatted = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    minimumFractionDigits: safeMinor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(taka);
  return lang === 'bn' ? `৳ ${formatted}` : `BDT ${formatted}`;
}
