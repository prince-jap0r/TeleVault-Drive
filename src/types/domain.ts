export type Language = 'bn' | 'en';
export type ThemeMode = 'light' | 'dark';

export type FarmType = 'broiler' | 'layer' | 'sonali' | 'native' | 'mixed';
export type AreaUnit = 'sq_ft' | 'decimal' | 'acre';
export type Species = 'chicken' | 'duck' | 'quail' | 'turkey';
export type FlockPurpose = 'broiler' | 'layer' | 'sonali' | 'native' | 'dual_purpose';
export type FlockStatus = 'active' | 'completed' | 'archived';
export type FlockEventType = 'placement' | 'mortality' | 'sale' | 'addition' | 'transfer' | 'correction';
export type UrgencyLevel = 'routine' | 'prompt_vet' | 'emergency';
export type HealthCaseStatus = 'open' | 'monitoring' | 'referred' | 'resolved';
export type FeedStage = 'starter' | 'grower' | 'finisher' | 'layer' | 'pre_lay';

export interface UserProfile {
  uid: string;
  displayName?: string;
  email?: string;
  preferredLanguage: Language;
  themeMode?: ThemeMode;
  consentAiMedia?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Farm {
  id: string;
  ownerUid: string;
  name: string;
  locationLabel?: string;
  farmType: FarmType;
  shedCount?: number;
  capacity?: number;
  areaValue?: number;
  areaUnit?: AreaUnit;
  timezone: string;
  currency: 'BDT';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Flock {
  id: string;
  ownerUid: string;
  farmId: string;
  name: string;
  species: Species;
  breed?: string;
  purpose: FlockPurpose;
  startDate: string;
  initialCount: number;
  currentCount: number;
  housingType?: string;
  status: FlockStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FlockEvent {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId: string;
  type: FlockEventType;
  quantity: number;
  occurredAt: string;
  reason?: string;
  notes?: string;
  idempotencyKey?: string;
  createdAt?: unknown;
}

export interface DailyRecord {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId: string;
  recordDate: string;
  feedKg: number;
  waterLitres: number;
  mortality: number;
  eggCount?: number;
  temperatureC?: number;
  humidityPercent?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeightRecord {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId: string;
  measuredAt: string;
  sampleSize: number;
  averageWeightGrams: number;
  minWeightGrams?: number;
  maxWeightGrams?: number;
  notes?: string;
  createdAt?: unknown;
}

export interface HealthAssessmentResult {
  assessmentStatus: 'preliminary';
  imageQuality: string;
  visibleFindings: string[];
  possibleCauses: { name: string; reasoning: string; likelihoodNote: string }[];
  confidenceLimitations: string;
  urgency: UrgencyLevel;
  safeNextSteps: string[];
  whenToContactVet: string[];
  missingInformation: string[];
  medicationAdvice: {
    status: 'not_provided';
    reason: string;
  };
  sources: SourceCitation[];
  vetReviewRecommended: boolean;
}

export interface HealthCase {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId: string;
  reportedAt: string;
  symptoms: string[];
  affectedCount?: number;
  durationDays?: number;
  notes?: string;
  mediaPreview?: string;
  aiAssessment?: HealthAssessmentResult;
  vetDiagnosis?: string;
  urgency: UrgencyLevel;
  status: HealthCaseStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeedPlan {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId: string;
  stage: FeedStage;
  feedType?: string;
  birdCount: number;
  ageDays?: number;
  dailyPerBirdGrams?: number;
  dailyTotalKg: number;
  periodDays?: number;
  periodTotalKg?: number;
  pricePerKgMinor?: number;
  estimatedCostMinor?: number;
  currency: 'BDT';
  basis: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VaccinationRecord {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId: string;
  vaccineName: string;
  targetDisease?: string;
  scheduledAt: string;
  administeredAt?: string;
  doseText?: string;
  route?: string;
  batchNumber?: string;
  sourceRef?: string;
  status: 'scheduled' | 'completed' | 'skipped';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FarmTask {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId?: string;
  title: string;
  description?: string;
  dueAt: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'completed';
  type: 'vaccination' | 'feed' | 'cleaning' | 'biosecurity' | 'general';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId?: string;
  category: 'chicks' | 'feed' | 'medicine' | 'vaccine' | 'labor' | 'utilities' | 'other';
  amountMinor: number;
  currency: 'BDT';
  occurredAt: string;
  description?: string;
  createdAt?: unknown;
}

export interface Sale {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId?: string;
  category: 'live_birds' | 'eggs' | 'manure' | 'other';
  quantity: number;
  unit: 'birds' | 'kg' | 'tray' | 'pcs';
  unitPriceMinor?: number;
  totalAmountMinor: number;
  currency: 'BDT';
  occurredAt: string;
  buyerNote?: string;
  createdAt?: unknown;
}

export interface SourceCitation {
  title: string;
  uri: string;
  publisher?: string;
  retrievedAt?: string;
}

export interface ChatMessageRecord {
  id: string;
  ownerUid: string;
  farmId: string;
  flockId?: string;
  role: 'user' | 'assistant';
  content: string;
  inputType: 'text' | 'voice_transcript';
  intent?: string;
  sources?: SourceCitation[];
  feedback?: 'none' | 'helpful' | 'not_helpful' | 'reported_unsafe';
  createdAt?: unknown;
}
