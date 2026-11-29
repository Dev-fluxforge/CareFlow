import {GoogleGenAI} from '@google/genai';

export const DEFAULT_AI_MODEL = 'gemini-2.5-flash';
export const AI_TIMEOUT_MS = 8000;

export interface ExplainPayload {
  regionId: string;
  regionName: string;
  countryName: string;
  baselineAlosDays: number;
  targetAlosDays: number;
  medicinesWasteCutPct: number;
  readmissionCutPctPoints: number;
  assumedBedOccupancyPct: number;
  turnoverCapturePct: number;
  patientsGained: number;
  patientsGainedPct: number;
  totalBedDaysSaved: number;
  totalPoundsSavedGbp: number;
  totalCo2eAvoidedTonnes: number;
  peerBestId?: string;
}

export interface ExplainResponse {
  explanation: string;
  mode: 'gemini' | 'template-fallback';
  model: string;
}

export interface AiHealthStatus {
  aiConfigured: boolean;
  model: string;
}

export function resolveAiModel(): string {
  const configured = process.env['AI_MODEL']?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_AI_MODEL;
}

export function hasConfiguredGeminiKey(): boolean {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  return Boolean(
    apiKey &&
      apiKey !== 'MY_GEMINI_API_KEY' &&
      apiKey !== 'YOUR_GEMINI_API_KEY',
  );
}

export function getAiHealthStatus(): AiHealthStatus {
  return {
    aiConfigured: hasConfiguredGeminiKey(),
    model: resolveAiModel(),
  };
}

export function isValidExplainBody(
  body: unknown,
): body is Partial<ExplainPayload> & {regionId: string; regionName: string} {
  if (!body || typeof body !== 'object') return false;
  const rec = body as Record<string, unknown>;
  return (
    typeof rec['regionId'] === 'string' &&
    rec['regionId'].trim().length > 0 &&
    typeof rec['regionName'] === 'string' &&
    rec['regionName'].trim().length > 0
  );
}

export function normalizeExplainPayload(
  body: Partial<ExplainPayload> & {regionId: string; regionName: string},
): ExplainPayload {
  return {
    regionId: body.regionId,
    regionName: body.regionName,
    countryName: String(body.countryName ?? ''),
    baselineAlosDays: Number(body.baselineAlosDays ?? 0),
    targetAlosDays: Number(body.targetAlosDays ?? 0),
    medicinesWasteCutPct: Number(body.medicinesWasteCutPct ?? 0),
    readmissionCutPctPoints: Number(body.readmissionCutPctPoints ?? 0),
    assumedBedOccupancyPct: Number(body.assumedBedOccupancyPct ?? 85),
    turnoverCapturePct: Number(body.turnoverCapturePct ?? 50),
    patientsGained: Number(body.patientsGained ?? 0),
    patientsGainedPct: Number(body.patientsGainedPct ?? 0),
    totalBedDaysSaved: Number(body.totalBedDaysSaved ?? 0),
    totalPoundsSavedGbp: Number(body.totalPoundsSavedGbp ?? 0),
    totalCo2eAvoidedTonnes: Number(body.totalCo2eAvoidedTonnes ?? 0),
    peerBestId: typeof body.peerBestId === 'string' ? body.peerBestId : undefined,
  };
}

export function buildTemplateExplanation(p: ExplainPayload): string {
  const alosDelta = Math.max(0, p.baselineAlosDays - p.targetAlosDays).toFixed(2);
  const gbpFormatted = `£${Math.round(p.totalPoundsSavedGbp).toLocaleString('en-GB')}`;
  const bedDaysFormatted = Math.round(p.totalBedDaysSaved).toLocaleString('en-GB');
  const patientsFormatted = Math.round(p.patientsGained).toLocaleString('en-GB');

  const stayClause =
    Number(alosDelta) > 0
      ? `Reducing average length of stay in ${p.regionName} (${p.regionId}) from ${p.baselineAlosDays} days to ${p.targetAlosDays} days (${alosDelta} days shorter per inpatient stay) frees ${bedDaysFormatted} estimated bed-days annually.`
      : `Keeping average length of stay steady at ${p.baselineAlosDays} days focuses the intervention entirely on medicines waste.`;

  const medClause =
    p.medicinesWasteCutPct > 0
      ? ` Cutting wasted medicines by ${p.medicinesWasteCutPct}% reduces over-ordering and unnecessary ward-stock expiry, contributing directly to the ${gbpFormatted} combined annual saving.`
      : '';

  const peerClause = p.peerBestId
    ? ` Operational benchmarking against domestic peer ${p.peerBestId} indicates this improvement sits within observed regional feasibility, though this comparison shows association rather than guaranteed cause.`
    : '';

  return `${stayClause} Under the selected assumptions (${p.assumedBedOccupancyPct}% acute bed occupancy and ${p.turnoverCapturePct}% bed-turnover capture), this illustrative estimate creates capacity for roughly ${patientsFormatted} additional inpatient treatments (+${p.patientsGainedPct}%) and avoids ${p.totalCo2eAvoidedTonnes.toLocaleString('en-GB')} tonnes CO2e per year.${medClause}${peerClause} Manager review and formal sign-off remain required before any operational change.`;
}

export async function generateExplainBriefing(
  rawBody: Partial<ExplainPayload> & {regionId: string; regionName: string},
): Promise<ExplainResponse> {
  const payload = normalizeExplainPayload(rawBody);
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  const model = resolveAiModel();

  if (!hasConfiguredGeminiKey() || !apiKey) {
    console.warn('[api/explain] GEMINI_API_KEY is missing or unset; serving deterministic template.');
    return {
      explanation: buildTemplateExplanation(payload),
      mode: 'template-fallback',
      model: 'deterministic-template',
    };
  }

  try {
    const ai = new GoogleGenAI({apiKey});

    const prompt = [
      `Write a concise, grounded 3-4 sentence plain-English briefing for a regional health authority director reviewing this CareFlow What-If scenario.`,
      `Region: ${payload.regionName} (${payload.regionId}, ${payload.countryName}).`,
      `Levers: Average length of stay from ${payload.baselineAlosDays} days to ${payload.targetAlosDays} days; readmission cut ${payload.readmissionCutPctPoints} percentage points; medicines waste cut ${payload.medicinesWasteCutPct}%.`,
      `Assumptions: ${payload.assumedBedOccupancyPct}% acute bed occupancy, ${payload.turnoverCapturePct}% turnover capture rate.`,
      `Illustrative Outputs: +${payload.patientsGained.toLocaleString('en-GB')} additional patients treated (+${payload.patientsGainedPct}%), ${payload.totalBedDaysSaved.toLocaleString('en-GB')} bed-days saved, £${payload.totalPoundsSavedGbp.toLocaleString('en-GB')} saved, ${payload.totalCo2eAvoidedTonnes.toLocaleString('en-GB')} tonnes CO2e avoided.`,
      `Rules: Keep tone calm and clinical. Label patient-gain projections as illustrative estimates, note that peer benchmarks show association rather than guaranteed cause, and state that human approval is required before implementation. Do not use markdown bullet lists.`,
    ].join('\n');

    let timer: ReturnType<typeof setTimeout> | undefined;
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are CareFlow, an operational briefing assistant for NHS and regional health authority directors. Be factual, concise, and never invent numbers outside the provided inputs.',
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Gemini request timed out after ${AI_TIMEOUT_MS}ms`)),
          AI_TIMEOUT_MS,
        );
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty model response');
    }

    return {
      explanation: text,
      mode: 'gemini',
      model,
    };
  } catch (err) {
    console.error(`[api/explain] Gemini API call failed (model=${model}):`, err);
    return {
      explanation: buildTemplateExplanation(payload),
      mode: 'template-fallback',
      model: 'deterministic-template',
    };
  }
}
