import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import {GoogleGenAI} from '@google/genai';
import express from 'express';
import {join} from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.use(express.json({limit: '256kb'}));
const angularApp = new AngularNodeAppEngine();

interface ExplainPayload {
  regionId: string;
  regionName: string;
  countryName: string;
  baselineAlosDays: number;
  targetAlosDays: number;
  medicinesWasteCutPct: number;
  readmissionCutPctPoints: number;
  patientsGained: number;
  patientsGainedPct: number;
  totalBedDaysSaved: number;
  totalPoundsSavedGbp: number;
  totalCo2eAvoidedTonnes: number;
  peerBestId?: string;
}

function buildTemplateExplanation(p: ExplainPayload): string {
  const alosDelta = Math.max(0, p.baselineAlosDays - p.targetAlosDays).toFixed(2);
  const gbpFormatted = `£${Math.round(p.totalPoundsSavedGbp).toLocaleString('en-GB')}`;
  const bedDaysFormatted = Math.round(p.totalBedDaysSaved).toLocaleString('en-GB');
  const patientsFormatted = Math.round(p.patientsGained).toLocaleString('en-GB');

  const stayClause =
    Number(alosDelta) > 0
      ? `Reducing average length of stay in ${p.regionName} (${p.regionId}) from ${p.baselineAlosDays} days to ${p.targetAlosDays} days (${alosDelta} days shorter per inpatient stay) frees ${bedDaysFormatted} bed-days annually.`
      : `Keeping average length of stay steady at ${p.baselineAlosDays} days focuses the intervention entirely on medicines waste.`;

  const medClause =
    p.medicinesWasteCutPct > 0
      ? ` Cutting wasted medicines by ${p.medicinesWasteCutPct}% reduces over-ordering and unnecessary ward-stock expiry, contributing directly to the ${gbpFormatted} combined annual saving.`
      : '';

  const peerClause = p.peerBestId
    ? ` Operational benchmarking against domestic peer ${p.peerBestId} indicates this improvement sits within observed regional feasibility, though this comparison shows association rather than guaranteed cause.`
    : '';

  return `${stayClause} At an effective bed-turnover capture rate of 40.5%, this creates capacity for roughly ${patientsFormatted} additional inpatient treatments (+${p.patientsGainedPct}%) and avoids ${p.totalCo2eAvoidedTonnes.toLocaleString('en-GB')} tonnes CO2e per year.${medClause}${peerClause} Manager review and formal sign-off remain required before any operational change.`;
}

app.post('/api/explain', async (req, res) => {
  const body = req.body as Partial<ExplainPayload> | undefined;
  if (!body || typeof body.regionId !== 'string' || typeof body.regionName !== 'string') {
    res.status(400).json({error: 'Missing required scenario fields (regionId, regionName).'});
    return;
  }

  const payload: ExplainPayload = {
    regionId: body.regionId,
    regionName: body.regionName,
    countryName: String(body.countryName ?? 'United Kingdom'),
    baselineAlosDays: Number(body.baselineAlosDays ?? 7.0),
    targetAlosDays: Number(body.targetAlosDays ?? 6.3),
    medicinesWasteCutPct: Number(body.medicinesWasteCutPct ?? 10),
    readmissionCutPctPoints: Number(body.readmissionCutPctPoints ?? 0),
    patientsGained: Number(body.patientsGained ?? 0),
    patientsGainedPct: Number(body.patientsGainedPct ?? 0),
    totalBedDaysSaved: Number(body.totalBedDaysSaved ?? 0),
    totalPoundsSavedGbp: Number(body.totalPoundsSavedGbp ?? 0),
    totalCo2eAvoidedTonnes: Number(body.totalCo2eAvoidedTonnes ?? 0),
    peerBestId: typeof body.peerBestId === 'string' ? body.peerBestId : undefined,
  };

  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.json({
      explanation: buildTemplateExplanation(payload),
      mode: 'template-fallback',
      model: 'deterministic-template',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt = [
      `Write a concise, grounded 3-4 sentence plain-English briefing for a regional health authority director reviewing this CareFlow What-If scenario.`,
      `Region: ${payload.regionName} (${payload.regionId}, ${payload.countryName}).`,
      `Levers: Average length of stay from ${payload.baselineAlosDays} days to ${payload.targetAlosDays} days; readmission cut ${payload.readmissionCutPctPoints} percentage points; medicines waste cut ${payload.medicinesWasteCutPct}%.`,
      `Outputs: +${payload.patientsGained.toLocaleString('en-GB')} additional patients treated (+${payload.patientsGainedPct}%), ${payload.totalBedDaysSaved.toLocaleString('en-GB')} bed-days saved, £${payload.totalPoundsSavedGbp.toLocaleString('en-GB')} saved, ${payload.totalCo2eAvoidedTonnes.toLocaleString('en-GB')} tonnes CO2e avoided.`,
      `Rules: Keep tone calm and clinical. Note that peer benchmarks show association, not guaranteed cause, and state that human approval is required before implementation. Do not use markdown bullet lists.`,
    ].join('\n');

    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are CareFlow, an operational briefing assistant for NHS and regional health authority directors. Be factual, concise, and never invent numbers outside the provided inputs.',
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timeout')), 4000),
      ),
    ]);

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty model response');
    }
    res.json({
      explanation: text,
      mode: 'gemini',
      model: 'gemini-4-hydrogen',
    });
  } catch {
    res.json({
      explanation: buildTemplateExplanation(payload),
      mode: 'template-fallback',
      model: 'deterministic-template',
    });
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
