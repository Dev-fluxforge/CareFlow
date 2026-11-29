import type {IncomingMessage, ServerResponse} from 'node:http';
import {generateExplainBriefing, isValidExplainBody} from '../src/explain-core';

type VercelLikeRequest = IncomingMessage & {
  body?: unknown;
};

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return undefined;
      }
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, {error: 'Method not allowed. Use POST.'});
    return;
  }

  const body = await readJsonBody(req);
  if (!isValidExplainBody(body)) {
    sendJson(res, 400, {error: 'Missing required scenario fields (regionId, regionName).'});
    return;
  }

  const result = await generateExplainBriefing(body);
  sendJson(res, 200, result);
}
