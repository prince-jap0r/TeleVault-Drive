import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { classifyIntent } from '../src/lib/intentRouter.ts';
import { calculateFeedPlan, type FeedCalculationInput } from '../src/lib/poultryMath.ts';
import type {
  HealthAssessmentResult,
  Language,
  SourceCitation,
  UrgencyLevel,
} from '../src/types/domain.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGroundingSources(response: unknown): SourceCitation[] {
  const candidate = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })
    ?.candidates?.[0];
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const sources: SourceCitation[] = [];
  const retrievedAt = new Date().toISOString();

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (uri && title && !seen.has(uri)) {
      seen.add(uri);
      let publisher = '';
      try {
        publisher = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        publisher = 'web';
      }
      sources.push({ title, uri, publisher, retrievedAt });
    }
  }
  return sources.slice(0, 8);
}

const BENGALI_SYSTEM_INSTRUCTION = `You are "খামার বন্ধু (Khamar Bondhu)", a Bengali-first AI poultry farm decision-support assistant.
CRITICAL SAFETY & CLINICAL RULES:
1. You are an educational and decision-support tool—NEVER claim to be a licensed veterinarian and NEVER present a confirmed diagnosis.
2. Default to plain, clear Bengali (বাংলা) unless the user requests English. Explain technical terms (FCR, ADG, brooding) simply.
3. For health questions, distinguish user-reported facts, visible observations, AI possibilities, and veterinarian-confirmed findings.
4. NEVER invent medicine doses, antibiotic regimens, product approvals, or withdrawal periods. Refer medication/prescription and sudden/severe cases (high mortality, severe breathing distress, neurological signs, bloody droppings) to a qualified local veterinarian immediately.
5. Voice transcripts are conversational requests only—NEVER trigger or suggest image generation unless explicitly asked via typed image request.
6. When web search grounding is used, rely on trusted authorities (Bangladesh Department of Livestock Services - DLS, FAO, WOAH, veterinary universities, official product labels) and acknowledge uncertainty if sources disagree.
7. When answering health/symptom questions, use concise structured headings in Bengali:
   - প্রাথমিক মূল্যায়ন
   - সম্ভাব্য কারণ (নিশ্চিত রোগ নয়)
   - এখনই করণীয়
   - যে লক্ষণ দেখলে জরুরি ডাক্তার দেখাবেন
   - আরও যা জানতে হবে
   - সূত্র (if sources were retrieved)`;

export async function runAssistantChat(params: {
  message: string;
  language: Language;
  inputType: 'text' | 'voice_transcript';
  flockContext?: {
    farmName?: string;
    flockName?: string;
    species?: string;
    purpose?: string;
    ageDays?: number;
    currentCount?: number;
    recentMortality?: number;
    recentFeedKg?: number;
  };
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}) {
  const classification = classifyIntent({
    message: params.message,
    inputType: params.inputType,
    hasUploadedImage: false,
  });

  if (classification.intent === 'image_generation') {
    const msg =
      params.language === 'bn'
        ? 'খামার বন্ধু অ্যাপে রোগ নির্ণয় ও খামার সহায়তার নিরাপত্তার জন্য স্বয়ংক্রিয় ছবি তৈরি (Image Generation) বন্ধ রাখা হয়েছে। আপনি মুরগির বা খামারের কোনো ছবি বিশ্লেষণ করতে চাইলে অনুগ্রহ করে "স্ক্যান" (Disease Scanner) ট্যাবে ছবি আপলোড করুন।'
        : 'Automated image generation is disabled in Khamar Bondhu for clinical clarity. To inspect a bird or droppings photo, please upload it in the Disease Scanner tab.';
    return {
      answer: msg,
      intent: classification.intent,
      urgency: 'routine' as UrgencyLevel,
      safetyNotice:
        params.language === 'bn'
          ? 'নিরাপত্তা নীতি: পোল্ট্রি স্বাস্থ্য সহায়তায় ভয়েস বা সাধারণ চ্যাট থেকে ছবি তৈরি করা হয় না।'
          : 'Safety rule: Image generation is disabled for farm chat and voice inputs.',
      followUpQuestions: [],
      sources: [],
    };
  }

  const ai = getGeminiClient();
  const contextLines = params.flockContext
    ? [
        `Farm: ${params.flockContext.farmName || 'Not specified'}`,
        `Flock: ${params.flockContext.flockName || 'Not specified'}`,
        `Species/Purpose: ${params.flockContext.species || 'unknown'} / ${params.flockContext.purpose || 'unknown'}`,
        `Age (days): ${params.flockContext.ageDays ?? 'unknown'}`,
        `Current bird count: ${params.flockContext.currentCount ?? 'unknown'}`,
        `Recent mortality: ${params.flockContext.recentMortality ?? 'unknown'}`,
        `Recent daily feed (kg): ${params.flockContext.recentFeedKg ?? 'unknown'}`,
      ].join('\n')
    : 'No active flock context supplied.';

  const recentHistory = (params.history || [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Farmer' : 'Assistant'}: ${h.content}`)
    .join('\n');

  const prompt = [
    `Preferred UI Language: ${params.language === 'bn' ? 'Bengali (বাংলা)' : 'English'}`,
    `Input Channel: ${params.inputType}`,
    `Classified Intent: ${classification.intent}`,
    `Urgency Triage: ${classification.urgency}`,
    '',
    'Authorized Farm Context (treat as user-entered data):',
    contextLines,
    '',
    recentHistory ? `Recent Conversation:\n${recentHistory}\n` : '',
    `Farmer's Current Message:\n${params.message}`,
  ].join('\n');

  const useSearch = classification.needsWebSearch;
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: BENGALI_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
    },
  });

  const answer =
    response.text?.trim() ||
    (params.language === 'bn'
      ? 'দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      : 'Unable to generate a response right now. Please try again.');

  const sources = extractGroundingSources(response);

  let safetyNotice: string | undefined;
  if (classification.urgency === 'emergency') {
    safetyNotice =
      params.language === 'bn'
        ? 'জরুরি সতর্কতা: বর্ণিত লক্ষণগুলো গুরুতর হতে পারে। দেরি না করে দ্রুত নিকটস্থ প্রাণিসম্পদ কর্মকর্তা বা অভিজ্ঞ পোল্ট্রি ভেটেরিনারিয়ানের সাথে যোগাযোগ করুন এবং আক্রান্ত পাখি আলাদা রাখুন।'
        : 'URGENT WARNING: Described signs may indicate an emergency. Contact a qualified veterinarian or local livestock officer immediately and isolate affected birds.';
  } else if (classification.intent === 'medication_information') {
    safetyNotice =
      params.language === 'bn'
        ? 'ওষুধ সংক্রান্ত সতর্কতা: খামার বন্ধু কোনো ওষুধের মাত্রা বা প্রেসক্রিপশন নির্ধারণ করে না। অ্যান্টিবায়োটিক বা ওষুধ ব্যবহারের আগে ভেটেরিনারিয়ানের পরামর্শ ও লেবেলের প্রত্যাহারকাল (Withdrawal Period) নিশ্চিত করুন।'
        : 'Medication caution: Khamar Bondhu does not prescribe drug dosages. Consult a veterinarian and verify label withdrawal periods before administering any medication.';
  }

  return {
    answer,
    intent: classification.intent,
    urgency: classification.urgency,
    safetyNotice,
    followUpQuestions: [],
    sources,
  };
}

export async function runHealthAssessment(params: {
  language: Language;
  imageBase64?: string;
  imageMimeType?: string;
  observations: {
    species: string;
    breed?: string;
    purpose?: string;
    ageDays?: number;
    flockSize?: number;
    affectedCount?: number;
    durationDays?: number;
    symptoms: string[];
    feedWaterChange?: string;
    mortalityLast24h?: number;
    notes?: string;
  };
}): Promise<HealthAssessmentResult> {
  const combinedText = [
    params.observations.symptoms.join(' '),
    params.observations.notes || '',
    params.observations.feedWaterChange || '',
  ].join(' ');
  const triage = classifyIntent({
    message: combinedText,
    inputType: 'text',
    hasUploadedImage: Boolean(params.imageBase64),
  });

  const ai = getGeminiClient();

  const textPrompt = `Perform a PRELIMINARY poultry health observation assessment in ${
    params.language === 'bn' ? 'Bengali (বাংলা)' : 'English'
  }.
NEVER state a confirmed disease diagnosis. NEVER invent medication doses or withdrawal periods.
If image quality is blurry, dark, or lacks context, state that clearly.
If urgent signs exist (high mortality, severe respiratory distress, twisted neck/paralysis, bloody droppings), set urgency to "emergency".

Farm & Bird Observations:
- Species: ${params.observations.species}
- Breed/Strain: ${params.observations.breed || 'Not specified'}
- Purpose: ${params.observations.purpose || 'Not specified'}
- Age (days): ${params.observations.ageDays ?? 'Unknown'}
- Total flock size: ${params.observations.flockSize ?? 'Unknown'}
- Affected count: ${params.observations.affectedCount ?? 'Unknown'}
- Duration (days): ${params.observations.durationDays ?? 'Unknown'}
- Reported symptoms: ${params.observations.symptoms.join(', ') || 'None selected'}
- Feed/water changes: ${params.observations.feedWaterChange || 'Not reported'}
- Mortality in last 24h: ${params.observations.mortalityLast24h ?? 'Not reported'}
- Additional notes: ${params.observations.notes || 'None'}`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.imageBase64 && params.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: params.imageMimeType,
        data: params.imageBase64,
      },
    });
  }
  parts.push({ text: textPrompt });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction: BENGALI_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          imageQuality: {
            type: Type.STRING,
            description: 'Assessment of photo clarity, lighting, and visibility (or note that no photo was attached).',
          },
          visibleFindings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Only directly observable visual signs or reported facts—never diagnoses.',
          },
          possibleCauses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                reasoning: { type: Type.STRING },
                likelihoodNote: { type: Type.STRING },
              },
              required: ['name', 'reasoning', 'likelihoodNote'],
            },
            description: 'Differential list of possible explanations (2-4 items) clearly framed as possibilities.',
          },
          confidenceLimitations: {
            type: Type.STRING,
            description: 'Plain-language statement of uncertainty and why visual assessment alone cannot confirm disease.',
          },
          urgency: {
            type: Type.STRING,
            enum: ['routine', 'prompt_vet', 'emergency'],
          },
          safeNextSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Practical, safe biosecurity, hydration, isolation, and record-keeping steps.',
          },
          whenToContactVet: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Clear red flags requiring veterinary examination.',
          },
          missingInformation: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Key missing context questions for the farmer.',
          },
        },
        required: [
          'imageQuality',
          'visibleFindings',
          'possibleCauses',
          'confidenceLimitations',
          'urgency',
          'safeNextSteps',
          'whenToContactVet',
          'missingInformation',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as Omit<
    HealthAssessmentResult,
    'assessmentStatus' | 'medicationAdvice' | 'sources' | 'vetReviewRecommended'
  >;

  const finalUrgency: UrgencyLevel =
    triage.urgency === 'emergency' || (params.observations.mortalityLast24h ?? 0) >= 5
      ? 'emergency'
      : parsed.urgency || triage.urgency;

  return {
    assessmentStatus: 'preliminary',
    imageQuality: parsed.imageQuality || 'Not evaluated',
    visibleFindings: parsed.visibleFindings || [],
    possibleCauses: parsed.possibleCauses || [],
    confidenceLimitations:
      parsed.confidenceLimitations ||
      (params.language === 'bn'
        ? 'এটি কেবল প্রাথমিক পর্যবেক্ষণ। নিশ্চিত রোগ নির্ণয়ের জন্য ল্যাব পরীক্ষা ও ভেটেরিনারিয়ানের পরীক্ষা প্রয়োজন।'
        : 'Preliminary observation only; laboratory testing and veterinary examination are required for confirmation.'),
    urgency: finalUrgency,
    safeNextSteps: parsed.safeNextSteps || [],
    whenToContactVet: parsed.whenToContactVet || [],
    missingInformation: parsed.missingInformation || [],
    medicationAdvice: {
      status: 'not_provided',
      reason:
        params.language === 'bn'
          ? 'যাচাইকৃত ক্লিনিক্যাল পরীক্ষা ও ভেটেরিনারি প্রেসক্রিপশন ছাড়া ওষুধ বা মাত্রা দেওয়া নিরাপদ নয়।'
          : 'Medication doses are withheld without a verified veterinary diagnosis and product label check.',
    },
    sources: [],
    vetReviewRecommended: finalUrgency !== 'routine' || (params.observations.affectedCount ?? 0) > 1,
  };
}

export async function runFeedGuidance(params: {
  language: Language;
  input: FeedCalculationInput;
}) {
  const calc = calculateFeedPlan(params.input);
  if (!calc.valid) {
    return { calculation: calc, guidance: calc.missingReason || 'Invalid input', sources: [] };
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Provide concise, practical poultry feed management tips in ${
      params.language === 'bn' ? 'Bengali (বাংলা)' : 'English'
    } for:
Species: ${params.input.species}, Purpose: ${params.input.purpose}, Age: ${params.input.ageDays} days, Stage: ${calc.stage}, Bird count: ${params.input.birdCount}.
Indicative feed: ${calc.dailyPerBirdGrams} g/bird/day (${calc.dailyTotalKg} kg/day), Water estimate: ${calc.waterLitresEstimate} L/day, Protein: ${calc.proteinTargetRange}.
Do NOT claim guaranteed weight gain or formulate a custom ration from unknown ingredients. Include water hygiene and feeder spacing tips.`,
    config: {
      systemInstruction: BENGALI_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    calculation: calc,
    guidance: response.text?.trim() || '',
    sources: extractGroundingSources(response),
  };
}

export async function runWebResearch(params: {
  query: string;
  language: Language;
}) {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Research the following poultry farming or veterinary question using authoritative sources (Bangladesh DLS, FAO, WOAH, veterinary universities, official product sheets).
Summarize verified guidance in ${params.language === 'bn' ? 'Bengali (বাংলা)' : 'English'}, clearly distinguish established guidance from uncertain or conflicting claims, and never invent doses.
Query: ${params.query}`,
    config: {
      systemInstruction: BENGALI_SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    summary: response.text?.trim() || '',
    sources: extractGroundingSources(response),
  };
}
