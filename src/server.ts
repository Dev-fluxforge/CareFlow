import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import {generateExplainBriefing, getAiHealthStatus, isValidExplainBody} from './explain-core';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.use(express.json({limit: '256kb'}));
const angularApp = new AngularNodeAppEngine();

app.get('/api/health', (_req, res) => {
  res.json(getAiHealthStatus());
});

app.post('/api/explain', async (req, res) => {
  if (!isValidExplainBody(req.body)) {
    res.status(400).json({error: 'Missing required scenario fields (regionId, regionName).'});
    return;
  }

  const result = await generateExplainBriefing(req.body);
  res.json(result);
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
