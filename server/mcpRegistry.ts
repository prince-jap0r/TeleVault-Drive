import { calculateFCR, calculateMortalityRate } from '../src/lib/poultryMath.ts';
import type { Language } from '../src/types/domain.ts';
import { runWebResearch } from './aiService.ts';

export interface McpToolDefinition {
  name: string;
  displayNameBn: string;
  displayNameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  requiresConfirmation: boolean;
  permissionScope: 'read_only' | 'advisory_write';
  status: 'connected';
}

export const ALLOWED_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'dls_disease_alert_lookup',
    displayNameBn: 'প্রাণিসম্পদ অধিদপ্তর (DLS) ও FAO তথ্য অনুসন্ধান',
    displayNameEn: 'DLS & FAO Poultry Advisory Lookup',
    descriptionBn: 'সরকারি ও আন্তর্জাতিক পোল্ট্রি স্বাস্থ্য নির্দেশিকা যাচাই করে (শুধুমাত্র পঠনযোগ্য)।',
    descriptionEn: 'Queries verified DLS Bangladesh, FAO, and WOAH poultry advisories (read-only).',
    requiresConfirmation: false,
    permissionScope: 'read_only',
    status: 'connected',
  },
  {
    name: 'feed_nutrient_reference_check',
    displayNameBn: 'ফিড পুষ্টিমান স্ট্যান্ডার্ড যাচাই',
    displayNameEn: 'Feed Nutrient Reference Check',
    descriptionBn: 'বয়স ও জাত অনুযায়ী প্রোটিন ও এনার্জির অনুমিত স্ট্যান্ডার্ড যাচাই করে।',
    descriptionEn: 'Checks indicative NRC/DLS crude protein & ME targets by species and stage.',
    requiresConfirmation: false,
    permissionScope: 'read_only',
    status: 'connected',
  },
  {
    name: 'flock_fcr_audit',
    displayNameBn: 'ঝাঁকের FCR ও মৃত্যুহার অডিট',
    displayNameEn: 'Flock FCR & Mortality Audit',
    descriptionBn: 'খাবার, ওজন ও মৃত্যুহারের হিসাব যাচাই করে অসংগতি চিহ্নিত করে (নিশ্চিতকরণ প্রয়োজন)।',
    descriptionEn: 'Audits feed, weight gain, and mortality denominators with explicit formulas.',
    requiresConfirmation: true,
    permissionScope: 'advisory_write',
    status: 'connected',
  },
];

export async function executeAllowedMcpTool(params: {
  toolName: string;
  args: Record<string, unknown>;
  userConfirmationId?: string | null;
  language: Language;
}) {
  const tool = ALLOWED_MCP_TOOLS.find((t) => t.name === params.toolName);
  if (!tool) {
    throw new Error('TOOL_NOT_ALLOWED: Requested tool is not in the server allowlist.');
  }
  if (tool.requiresConfirmation && !params.userConfirmationId) {
    throw new Error('CONFIRMATION_REQUIRED: Explicit user confirmation is required before running this tool.');
  }

  if (tool.name === 'dls_disease_alert_lookup') {
    const topic = typeof params.args.topic === 'string' && params.args.topic.trim()
      ? params.args.topic.trim().slice(0, 160)
      : 'Bangladesh poultry biosecurity Newcastle Gumboro DLS guideline';
    const research = await runWebResearch({ query: topic, language: params.language });
    return {
      toolName: tool.name,
      untrustedDataNotice: 'Retrieved external data is informational only and does not override veterinary care.',
      result: research,
    };
  }

  if (tool.name === 'feed_nutrient_reference_check') {
    const purpose = String(params.args.purpose || 'broiler');
    const references: Record<string, { starter: string; grower: string; finisherOrLayer: string }> = {
      broiler: {
        starter: '0–14d: 22–23% CP, ~3000 kcal ME/kg',
        grower: '15–28d: 20–21% CP, ~3100 kcal ME/kg',
        finisherOrLayer: '29d+: 19–20% CP, ~3150–3200 kcal ME/kg',
      },
      layer: {
        starter: '0–6w: 19–20% CP, ~2850 kcal ME/kg',
        grower: '7–16w: 15.5–17% CP, ~2750 kcal ME/kg',
        finisherOrLayer: 'Laying: 16.5–17.5% CP, 3.6–4.0% Ca',
      },
      sonali: {
        starter: '0–21d: 20–21% CP, ~2900 kcal ME/kg',
        grower: '22–45d: 18–19% CP, ~2900 kcal ME/kg',
        finisherOrLayer: '46d+: 16.5–17.5% CP, ~2950 kcal ME/kg',
      },
    };
    return {
      toolName: tool.name,
      untrustedDataNotice: 'Indicative nutrition reference only; verify commercial feed bag labels.',
      result: references[purpose] || references.broiler,
    };
  }

  if (tool.name === 'flock_fcr_audit') {
    const totalFeedKg = Number(params.args.totalFeedKg ?? 0);
    const totalWeightGainKg = Number(params.args.totalWeightGainKg ?? 0);
    const totalMortality = Number(params.args.totalMortality ?? 0);
    const initialCount = Number(params.args.initialCount ?? 0);
    return {
      toolName: tool.name,
      untrustedDataNotice: 'Calculated solely from supplied numbers.',
      result: {
        fcr: calculateFCR(totalFeedKg, totalWeightGainKg),
        mortalityRate: calculateMortalityRate(totalMortality, initialCount),
      },
    };
  }

  throw new Error('TOOL_NOT_IMPLEMENTED');
}
