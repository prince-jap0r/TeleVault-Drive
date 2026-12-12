import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ChatMessageRecord,
  DailyRecord,
  Expense,
  Farm,
  FarmTask,
  FeedPlan,
  Flock,
  FlockEvent,
  HealthCase,
  Language,
  Sale,
  ThemeMode,
  UserProfile,
  VaccinationRecord,
  WeightRecord,
} from '../types/domain';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function cleanPayload<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== '') {
      result[k] = v;
    }
  }
  return result as Partial<T>;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(url, { ...options, headers });
  const json = (await resp.json()) as { data?: T; error?: { message?: string } };
  if (!resp.ok) {
    throw new Error(json.error?.message || `Request failed (${resp.status})`);
  }
  return json.data as T;
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  preferredLanguage?: Language;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const payload = cleanPayload({
      uid: params.uid,
      displayName: params.displayName?.slice(0, 100) || undefined,
      email: params.email?.slice(0, 254) || undefined,
      preferredLanguage: params.preferredLanguage || 'bn',
      themeMode: 'light' as ThemeMode,
      consentAiMedia: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(ref, payload);
    return {
      uid: params.uid,
      displayName: params.displayName || undefined,
      email: params.email || undefined,
      preferredLanguage: params.preferredLanguage || 'bn',
      themeMode: 'light',
      consentAiMedia: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { preferredLanguage?: Language; themeMode?: ThemeMode; consentAiMedia?: boolean },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...cleanPayload(updates),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeFarms(uid: string, onData: (farms: Farm[]) => void): Unsubscribe {
  const path = `users/${uid}/farms`;
  const q = query(collection(db, 'users', uid, 'farms'), where('ownerUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Farm, 'id'>) }));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function createFarm(
  uid: string,
  input: Omit<Farm, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const farmId = makeId('farm');
  const path = `users/${uid}/farms/${farmId}`;
  try {
    const payload = cleanPayload({
      ownerUid: uid,
      name: input.name.trim().slice(0, 120),
      locationLabel: input.locationLabel?.trim().slice(0, 120),
      farmType: input.farmType,
      shedCount: input.shedCount,
      capacity: input.capacity,
      areaValue: input.areaValue,
      areaUnit: input.areaUnit,
      timezone: input.timezone || 'Asia/Dhaka',
      currency: 'BDT',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', uid, 'farms', farmId), payload);
    return farmId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeFarmSubcollection<T extends { id: string }>(
  uid: string,
  farmId: string,
  subcollection: string,
  onData: (items: T[]) => void,
  orderField?: string,
): Unsubscribe {
  const path = `users/${uid}/farms/${farmId}/${subcollection}`;
  const colRef = collection(db, 'users', uid, 'farms', farmId, subcollection);
  const q = orderField
    ? query(colRef, where('ownerUid', '==', uid), orderBy(orderField, 'desc'))
    : query(colRef, where('ownerUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function createFlockWithPlacement(
  uid: string,
  farmId: string,
  input: {
    name: string;
    species: Flock['species'];
    breed?: string;
    purpose: Flock['purpose'];
    startDate: string;
    initialCount: number;
    housingType?: string;
  },
): Promise<string> {
  const flockId = makeId('flock');
  const eventId = makeId('evt');
  const path = `users/${uid}/farms/${farmId}/flocks/${flockId}`;
  try {
    const batch = writeBatch(db);
    const flockRef = doc(db, 'users', uid, 'farms', farmId, 'flocks', flockId);
    const eventRef = doc(db, 'users', uid, 'farms', farmId, 'flock_events', eventId);

    batch.set(
      flockRef,
      cleanPayload({
        ownerUid: uid,
        farmId,
        name: input.name.trim().slice(0, 120),
        species: input.species,
        breed: input.breed?.trim().slice(0, 80),
        purpose: input.purpose,
        startDate: input.startDate,
        initialCount: Math.max(0, Math.round(input.initialCount)),
        currentCount: Math.max(0, Math.round(input.initialCount)),
        housingType: input.housingType?.trim().slice(0, 80),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    batch.set(
      eventRef,
      cleanPayload({
        ownerUid: uid,
        farmId,
        flockId,
        type: 'placement',
        quantity: Math.max(0, Math.round(input.initialCount)),
        occurredAt: input.startDate,
        reason: 'Initial placement',
        idempotencyKey: eventId,
        createdAt: serverTimestamp(),
      }),
    );

    await batch.commit();
    return flockId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function recordFlockEventTransaction(
  uid: string,
  farmId: string,
  input: {
    flockId: string;
    type: FlockEvent['type'];
    quantity: number;
    occurredAt: string;
    reason?: string;
    notes?: string;
  },
): Promise<void> {
  const flockPath = `users/${uid}/farms/${farmId}/flocks/${input.flockId}`;
  const qty = Math.max(0, Math.round(input.quantity));
  if (qty <= 0) throw new Error('Quantity must be greater than zero.');

  try {
    await runTransaction(db, async (tx) => {
      const flockRef = doc(db, 'users', uid, 'farms', farmId, 'flocks', input.flockId);
      const flockSnap = await tx.get(flockRef);
      if (!flockSnap.exists()) {
        throw new Error('Selected flock does not exist.');
      }
      const flock = flockSnap.data() as Flock;
      let nextCount = flock.currentCount;
      if (input.type === 'mortality' || input.type === 'sale' || input.type === 'transfer') {
        nextCount = flock.currentCount - qty;
      } else if (input.type === 'addition' || input.type === 'placement') {
        nextCount = flock.currentCount + qty;
      } else if (input.type === 'correction') {
        nextCount = qty;
      }
      if (nextCount < 0) {
        throw new Error('Resulting bird count cannot be negative.');
      }

      const eventId = makeId('evt');
      const eventRef = doc(db, 'users', uid, 'farms', farmId, 'flock_events', eventId);

      tx.update(flockRef, {
        currentCount: nextCount,
        updatedAt: serverTimestamp(),
      });

      tx.set(
        eventRef,
        cleanPayload({
          ownerUid: uid,
          farmId,
          flockId: input.flockId,
          type: input.type,
          quantity: qty,
          occurredAt: input.occurredAt,
          reason: input.reason?.trim().slice(0, 200),
          notes: input.notes?.trim().slice(0, 500),
          idempotencyKey: eventId,
          createdAt: serverTimestamp(),
        }),
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('cannot be negative')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, flockPath);
  }
}

export async function addDailyRecord(
  uid: string,
  farmId: string,
  input: Omit<DailyRecord, 'id' | 'ownerUid' | 'farmId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const id = makeId('daily');
  const path = `users/${uid}/farms/${farmId}/daily_records/${id}`;
  try {
    // Also deduct mortality atomically if mortality > 0
    if (input.mortality > 0) {
      await runTransaction(db, async (tx) => {
        const flockRef = doc(db, 'users', uid, 'farms', farmId, 'flocks', input.flockId);
        const flockSnap = await tx.get(flockRef);
        if (!flockSnap.exists()) throw new Error('Flock not found.');
        const flock = flockSnap.data() as Flock;
        const nextCount = flock.currentCount - Math.round(input.mortality);
        if (nextCount < 0) throw new Error('Mortality exceeds current bird count.');

        tx.update(flockRef, { currentCount: nextCount, updatedAt: serverTimestamp() });
        tx.set(
          doc(db, 'users', uid, 'farms', farmId, 'daily_records', id),
          cleanPayload({
            ownerUid: uid,
            farmId,
            flockId: input.flockId,
            recordDate: input.recordDate,
            feedKg: Math.max(0, Number(input.feedKg)),
            waterLitres: Math.max(0, Number(input.waterLitres)),
            mortality: Math.max(0, Math.round(input.mortality)),
            eggCount: input.eggCount !== undefined ? Math.max(0, Math.round(input.eggCount)) : undefined,
            temperatureC: input.temperatureC,
            humidityPercent: input.humidityPercent,
            notes: input.notes?.trim().slice(0, 500),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      });
      return;
    }

    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'daily_records', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        flockId: input.flockId,
        recordDate: input.recordDate,
        feedKg: Math.max(0, Number(input.feedKg)),
        waterLitres: Math.max(0, Number(input.waterLitres)),
        mortality: 0,
        eggCount: input.eggCount !== undefined ? Math.max(0, Math.round(input.eggCount)) : undefined,
        temperatureC: input.temperatureC,
        humidityPercent: input.humidityPercent,
        notes: input.notes?.trim().slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    if (err instanceof Error && err.message.includes('Mortality exceeds')) throw err;
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addWeightRecord(
  uid: string,
  farmId: string,
  input: Omit<WeightRecord, 'id' | 'ownerUid' | 'farmId' | 'createdAt'>,
): Promise<void> {
  const id = makeId('wt');
  const path = `users/${uid}/farms/${farmId}/weight_records/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'weight_records', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        flockId: input.flockId,
        measuredAt: input.measuredAt,
        sampleSize: Math.max(1, Math.round(input.sampleSize)),
        averageWeightGrams: Number(input.averageWeightGrams),
        minWeightGrams: input.minWeightGrams,
        maxWeightGrams: input.maxWeightGrams,
        notes: input.notes?.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveHealthCase(
  uid: string,
  farmId: string,
  input: Omit<HealthCase, 'id' | 'ownerUid' | 'farmId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('hc');
  const path = `users/${uid}/farms/${farmId}/health_cases/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'health_cases', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        flockId: input.flockId,
        reportedAt: input.reportedAt,
        symptoms: input.symptoms.slice(0, 20),
        affectedCount: input.affectedCount,
        durationDays: input.durationDays,
        notes: input.notes?.trim().slice(0, 1000),
        mediaPreview: input.mediaPreview?.slice(0, 195000),
        aiAssessment: input.aiAssessment,
        vetDiagnosis: input.vetDiagnosis?.trim().slice(0, 500),
        urgency: input.urgency,
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateHealthCaseStatus(
  uid: string,
  farmId: string,
  caseId: string,
  updates: { status: HealthCase['status']; vetDiagnosis?: string; notes?: string },
): Promise<void> {
  const path = `users/${uid}/farms/${farmId}/health_cases/${caseId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'farms', farmId, 'health_cases', caseId), {
      ...cleanPayload(updates),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveFeedPlan(
  uid: string,
  farmId: string,
  input: Omit<FeedPlan, 'id' | 'ownerUid' | 'farmId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const id = makeId('fp');
  const path = `users/${uid}/farms/${farmId}/feed_plans/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'feed_plans', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        ...input,
        currency: 'BDT',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addVaccinationRecord(
  uid: string,
  farmId: string,
  input: Omit<VaccinationRecord, 'id' | 'ownerUid' | 'farmId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const id = makeId('vac');
  const path = `users/${uid}/farms/${farmId}/vaccination_records/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'vaccination_records', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        ...input,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateVaccinationRecord(
  uid: string,
  farmId: string,
  recordId: string,
  updates: Partial<Pick<VaccinationRecord, 'status' | 'administeredAt' | 'doseText' | 'route' | 'batchNumber' | 'notes'>>,
): Promise<void> {
  const path = `users/${uid}/farms/${farmId}/vaccination_records/${recordId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'farms', farmId, 'vaccination_records', recordId), {
      ...cleanPayload(updates),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addFarmTask(
  uid: string,
  farmId: string,
  input: Omit<FarmTask, 'id' | 'ownerUid' | 'farmId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const id = makeId('task');
  const path = `users/${uid}/farms/${farmId}/tasks/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'tasks', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        ...input,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleFarmTaskStatus(
  uid: string,
  farmId: string,
  taskId: string,
  nextStatus: 'pending' | 'completed',
): Promise<void> {
  const path = `users/${uid}/farms/${farmId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'farms', farmId, 'tasks', taskId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addExpense(
  uid: string,
  farmId: string,
  input: Omit<Expense, 'id' | 'ownerUid' | 'farmId' | 'createdAt'>,
): Promise<void> {
  const id = makeId('exp');
  const path = `users/${uid}/farms/${farmId}/expenses/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'expenses', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        ...input,
        amountMinor: Math.max(0, Math.round(input.amountMinor)),
        currency: 'BDT',
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addSale(
  uid: string,
  farmId: string,
  input: Omit<Sale, 'id' | 'ownerUid' | 'farmId' | 'createdAt'>,
): Promise<void> {
  const id = makeId('sale');
  const path = `users/${uid}/farms/${farmId}/sales/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'sales', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        ...input,
        totalAmountMinor: Math.max(0, Math.round(input.totalAmountMinor)),
        currency: 'BDT',
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveChatMessage(
  uid: string,
  farmId: string,
  input: Omit<ChatMessageRecord, 'id' | 'ownerUid' | 'farmId' | 'createdAt'>,
): Promise<string> {
  const id = makeId('msg');
  const path = `users/${uid}/farms/${farmId}/chat_messages/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'farms', farmId, 'chat_messages', id),
      cleanPayload({
        ownerUid: uid,
        farmId,
        ...input,
        content: input.content.slice(0, 12000),
        feedback: input.feedback || 'none',
        createdAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateChatFeedback(
  uid: string,
  farmId: string,
  messageId: string,
  feedback: ChatMessageRecord['feedback'],
): Promise<void> {
  const path = `users/${uid}/farms/${farmId}/chat_messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'farms', farmId, 'chat_messages', messageId), {
      feedback,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSubcollectionDoc(
  uid: string,
  farmId: string,
  subcollection: string,
  docId: string,
): Promise<void> {
  const path = `users/${uid}/farms/${farmId}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'farms', farmId, subcollection, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
