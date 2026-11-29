import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_TIMEOUT_MS,
  buildTemplateExplanation,
  DEFAULT_AI_MODEL,
  generateExplainBriefing,
  getAiHealthStatus,
  isValidExplainBody,
  resolveAiModel,
} from './explain-core';

test('AI_TIMEOUT_MS is 8 seconds and DEFAULT_AI_MODEL is gemini-2.5-flash', () => {
  assert.equal(AI_TIMEOUT_MS, 8000);
  assert.equal(DEFAULT_AI_MODEL, 'gemini-2.5-flash');
});

test('resolveAiModel respects AI_MODEL env var and falls back to default', () => {
  const prev = process.env['AI_MODEL'];
  try {
    delete process.env['AI_MODEL'];
    assert.equal(resolveAiModel(), DEFAULT_AI_MODEL);

    process.env['AI_MODEL'] = 'gemini-2.5-pro';
    assert.equal(resolveAiModel(), 'gemini-2.5-pro');
  } finally {
    if (prev === undefined) delete process.env['AI_MODEL'];
    else process.env['AI_MODEL'] = prev;
  }
});

test('getAiHealthStatus reports boolean aiConfigured without exposing secrets', () => {
  const prevKey = process.env['GEMINI_API_KEY'];
  try {
    delete process.env['GEMINI_API_KEY'];
    assert.deepEqual(getAiHealthStatus(), {aiConfigured: false, model: resolveAiModel()});

    process.env['GEMINI_API_KEY'] = 'MY_GEMINI_API_KEY';
    assert.equal(getAiHealthStatus().aiConfigured, false);

    process.env['GEMINI_API_KEY'] = 'test-configured-placeholder';
    const configuredStatus = getAiHealthStatus();
    assert.equal(configuredStatus.aiConfigured, true);
    assert.equal('apiKey' in configuredStatus, false);
  } finally {
    if (prevKey === undefined) delete process.env['GEMINI_API_KEY'];
    else process.env['GEMINI_API_KEY'] = prevKey;
  }
});

test('generateExplainBriefing falls back to template-fallback when GEMINI_API_KEY is absent', async () => {
  const prevKey = process.env['GEMINI_API_KEY'];
  try {
    delete process.env['GEMINI_API_KEY'];
    const result = await generateExplainBriefing({
      regionId: 'GBR-R09',
      regionName: 'United Kingdom Region 09',
      countryName: 'United Kingdom',
      baselineAlosDays: 7.7,
      targetAlosDays: 6.9,
      medicinesWasteCutPct: 10,
      readmissionCutPctPoints: 0,
      assumedBedOccupancyPct: 85,
      turnoverCapturePct: 50,
      patientsGained: 46078,
      patientsGainedPct: 5.8,
      totalBedDaysSaved: 635875,
      totalPoundsSavedGbp: 264708662,
      totalCo2eAvoidedTonnes: 17034.8,
      peerBestId: 'GBR-R06',
    });

    assert.equal(result.mode, 'template-fallback');
    assert.equal(result.model, 'deterministic-template');
    assert.match(result.explanation, /GBR-R09/);
    assert.match(result.explanation, /85% acute bed occupancy/);
    assert.match(result.explanation, /50% bed-turnover capture/);
    assert.match(result.explanation, /association rather than guaranteed cause/i);
  } finally {
    if (prevKey === undefined) delete process.env['GEMINI_API_KEY'];
    else process.env['GEMINI_API_KEY'] = prevKey;
  }
});

test('isValidExplainBody rejects empty payloads and accepts regionId + regionName', () => {
  assert.equal(isValidExplainBody(null), false);
  assert.equal(isValidExplainBody({regionId: 'GBR-R09'}), false);
  assert.equal(isValidExplainBody({regionId: 'GBR-R09', regionName: 'United Kingdom Region 09'}), true);
});

test('buildTemplateExplanation handles zero ALOS change cleanly', () => {
  const text = buildTemplateExplanation({
    regionId: 'GBR-R06',
    regionName: 'United Kingdom Region 06',
    countryName: 'United Kingdom',
    baselineAlosDays: 6.15,
    targetAlosDays: 6.15,
    medicinesWasteCutPct: 10,
    readmissionCutPctPoints: 0,
    assumedBedOccupancyPct: 85,
    turnoverCapturePct: 50,
    patientsGained: 0,
    patientsGainedPct: 0,
    totalBedDaysSaved: 0,
    totalPoundsSavedGbp: 3000044,
    totalCo2eAvoidedTonnes: 2343.8,
  });

  assert.match(text, /Keeping average length of stay steady/);
  assert.match(text, /6\.15 days/);
});
