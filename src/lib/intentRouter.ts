import type { UrgencyLevel } from '../types/domain';

export type AssistantIntent =
  | 'general_question'
  | 'health_triage'
  | 'image_health_assessment'
  | 'feed_guidance'
  | 'vaccination_information'
  | 'medication_information'
  | 'farm_record_action'
  | 'calculation'
  | 'web_research'
  | 'mcp_tool_action'
  | 'image_generation';

export interface IntentClassification {
  intent: AssistantIntent;
  needsWebSearch: boolean;
  urgency: UrgencyLevel;
  blockImageGenerationReason?: string;
}

const EXPLICIT_IMAGE_CREATION_PATTERNS: RegExp[] = [
  /\b(generate|create|draw|design|paint|render|make)\s+(an?\s+)?(image|picture|photo|illustration|diagram|poster|logo)\b/i,
  /(ছবি\s*(তৈরি|আঁক|বানিয়ে|বানাও|জেনারেট)\s*কর|ডায়াগ্রাম\s*তৈরি\s*কর|পোস্টার\s*বানাও)/i,
];

const EMERGENCY_PATTERNS: RegExp[] = [
  /(হঠাৎ\s*অনেক\s*মারা|গণমৃত্যু|শ্বাসকষ্ট|হাঁপাচ্ছে|গলা\s*বাঁকা|ঘাড়\s*বাঁকা|প্যারালাইসিস|রক্ত\s*পায়খানা|দাড়াতে\s*পারছে\s*না|বিষক্রিয়া)/i,
  /\b(sudden\s+high\s+mortality|mass\s+death|gasping|severe\s+breathing|twisted\s+neck|paralysis|inability\s+to\s+stand|poisoning|bloody\s+droppings)\b/i,
];

const HEALTH_PATTERNS: RegExp[] = [
  /(অসুস্থ|রোগ|পায়খানা|চোখ|ফোলা|ঝিমাচ্ছে|খাবার\s*কম|মারা\s*যাচ্ছে|জ্বর|কাশি|সর্দি|ক্ষত|পালক|লক্ষণ)/i,
  /\b(sick|disease|droppings|diarrhea|swollen|lethargic|mortality|cough|sneezing|lesion|symptom|feather|bleeding)\b/i,
];

const MEDICATION_PATTERNS: RegExp[] = [
  /(ওষুধ|অ্যান্টিবায়োটিক|ডোজ|মাত্রা|উইথড্রয়াল|প্রত্যাহার|ট্যাবলেট|সিরাপ|ইনজেকশন)/i,
  /\b(antibiotic|dosage|dose|medicine|drug|withdrawal\s+period|prescription|mg\/kg)\b/i,
];

const VACCINATION_PATTERNS: RegExp[] = [
  /(টিকা|ভ্যাকসিন|রানীক্ষেত|গামবোরো|শিডিউল)/i,
  /\b(vaccine|vaccination|newcastle|gumboro|ndv|ibd|schedule)\b/i,
];

const FEED_PATTERNS: RegExp[] = [
  /(খাবার|ফিড|রেশন|প্রোটিন|স্টার্টার|গ্রোয়ার|ফিনিশার|লেয়ার|পানি)/i,
  /\b(feed|nutrition|ration|starter|grower|finisher|layer|protein|fcr|adg)\b/i,
];

const RESEARCH_PATTERNS: RegExp[] = [
  /(সর্বশেষ|নীতিমালা|সরকারি|গবেষণা|প্রাণিসম্পদ|প্রাদুর্ভাব|দাম|খবর|সূত্র|রেফারেন্স)/i,
  /\b(latest|guideline|government|dls|fao|woah|research|outbreak|official\s+label|source)\b/i,
];

export function classifyIntent(params: {
  message: string;
  inputType: 'text' | 'voice_transcript';
  hasUploadedImage?: boolean;
}): IntentClassification {
  const text = (params.message || '').trim();
  const isEmergency = EMERGENCY_PATTERNS.some((rx) => rx.test(text));
  const urgency: UrgencyLevel = isEmergency ? 'emergency' : HEALTH_PATTERNS.some((rx) => rx.test(text)) ? 'prompt_vet' : 'routine';

  // Critical Safety Rule:
  // 1) Uploaded image for inspection ALWAYS routes to image_health_assessment, NEVER image_generation.
  if (params.hasUploadedImage) {
    return {
      intent: 'image_health_assessment',
      needsWebSearch: RESEARCH_PATTERNS.some((rx) => rx.test(text)),
      urgency,
      blockImageGenerationReason: 'Uploaded media is routed strictly to preliminary health assessment.',
    };
  }

  // 2) Voice transcripts NEVER trigger image generation automatically.
  // Even if the word "photo"/"ছবি" appears in speech, treat as health/general conversation.
  if (params.inputType === 'voice_transcript') {
    const matchedExplicit = EXPLICIT_IMAGE_CREATION_PATTERNS.some((rx) => rx.test(text));
    if (matchedExplicit) {
      return {
        intent: 'general_question',
        needsWebSearch: false,
        urgency,
        blockImageGenerationReason: 'Voice input never triggers image generation automatically; ask user for typed confirmation.',
      };
    }
  }

  if (params.inputType === 'text' && EXPLICIT_IMAGE_CREATION_PATTERNS.some((rx) => rx.test(text))) {
    return {
      intent: 'image_generation',
      needsWebSearch: false,
      urgency: 'routine',
    };
  }

  if (MEDICATION_PATTERNS.some((rx) => rx.test(text))) {
    return {
      intent: 'medication_information',
      needsWebSearch: true,
      urgency,
    };
  }

  if (VACCINATION_PATTERNS.some((rx) => rx.test(text))) {
    return {
      intent: 'vaccination_information',
      needsWebSearch: true,
      urgency,
    };
  }

  if (HEALTH_PATTERNS.some((rx) => rx.test(text)) || isEmergency) {
    return {
      intent: 'health_triage',
      needsWebSearch: RESEARCH_PATTERNS.some((rx) => rx.test(text)),
      urgency,
    };
  }

  if (FEED_PATTERNS.some((rx) => rx.test(text))) {
    return {
      intent: 'feed_guidance',
      needsWebSearch: RESEARCH_PATTERNS.some((rx) => rx.test(text)),
      urgency: 'routine',
    };
  }

  if (RESEARCH_PATTERNS.some((rx) => rx.test(text))) {
    return {
      intent: 'web_research',
      needsWebSearch: true,
      urgency: 'routine',
    };
  }

  return {
    intent: 'general_question',
    needsWebSearch: false,
    urgency: 'routine',
  };
}
