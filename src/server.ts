import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, { type NextFunction, type Request, type Response } from 'express';
import { join } from 'node:path';
import { reliefStore } from './server-store';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({ limit: '256kb' }));

/**
 * Sliding-window per-IP rate limiter modeling Cloud Armor edge protection on /api/*.
 */
const RATE_LIMIT_MAX = 180;
const RATE_LIMIT_WINDOW_MS = 60_000;
const ipHits = new Map<string, { count: number; resetAt: number }>();

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip || 'local';
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    res.setHeader('X-RateLimit-Limit', String(RATE_LIMIT_MAX));
    res.setHeader('X-RateLimit-Remaining', String(RATE_LIMIT_MAX - 1));
    next();
    return;
  }

  entry.count += 1;
  const remaining = Math.max(0, RATE_LIMIT_MAX - entry.count);
  res.setHeader('X-RateLimit-Limit', String(RATE_LIMIT_MAX));
  res.setHeader('X-RateLimit-Remaining', String(remaining));

  if (entry.count > RATE_LIMIT_MAX) {
    res.status(429).json({
      error: 'Rate limit exceeded. Request throttled to protect emergency dispatch capacity.',
    });
    return;
  }
  next();
});

// -----------------------------------------------------------------------------
// REST API Endpoints
// -----------------------------------------------------------------------------
app.get('/api/healthz', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/overview', (_req: Request, res: Response) => {
  res.json(reliefStore.getOverview());
});

app.post('/api/shelters', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const name = String(body['name'] ?? '').trim();
    const district = String(body['district'] ?? '').trim();
    const address = String(body['address'] ?? '').trim();
    const totalBeds = Number(body['totalBeds']);
    const latitude = Number(body['latitude']);
    const longitude = Number(body['longitude']);
    const coordinatorPhone = String(body['coordinatorPhone'] ?? '').trim();

    if (!name || !district || !address || !Number.isInteger(totalBeds) || totalBeds < 1 || totalBeds > 5000) {
      res.status(400).json({ error: 'Please provide valid shelter details and bed capacity (1–5000).' });
      return;
    }
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    const rawSafeguards = (body['safeguards'] as Record<string, unknown> | undefined) ?? {};
    const shelter = reliefStore.createShelter({
      name,
      district,
      address,
      totalBeds,
      latitude,
      longitude,
      hazardsSupported: Array.isArray(body['hazardsSupported'])
        ? (body['hazardsSupported'] as ('FLOOD' | 'EARTHQUAKE' | 'HEATWAVE' | 'LANDSLIDE' | 'DROUGHT' | 'MEDICAL')[])
        : ['FLOOD', 'HEATWAVE', 'LANDSLIDE'],
      adaAccessible: Boolean(body['adaAccessible']),
      medicalStation: Boolean(body['medicalStation']),
      backupPower: Boolean(body['backupPower']),
      safeguards: {
        childFriendlySpace: Boolean(rawSafeguards['childFriendlySpace']),
        mhpssSupport: Boolean(rawSafeguards['mhpssSupport']),
        genderSafeWash: Boolean(rawSafeguards['genderSafeWash']),
        disabilityInclusive: Boolean(rawSafeguards['disabilityInclusive'] ?? body['adaAccessible']),
        familyUnityZones: Boolean(rawSafeguards['familyUnityZones'] ?? true),
        schoolContinuityKit: Boolean(rawSafeguards['schoolContinuityKit']),
      },
      coordinatorPhone: coordinatorPhone || '+1 (555) 210-4999',
    });
    res.status(201).json({ shelter });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to register shelter.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/shelters/:id/safeguards', async (req: Request, res: Response) => {
  try {
    const shelterId = String(req.params['id'] ?? '');
    const body = req.body as Record<string, unknown>;
    const patch: Record<string, boolean> = {};
    const allowedKeys = [
      'childFriendlySpace',
      'mhpssSupport',
      'genderSafeWash',
      'disabilityInclusive',
      'familyUnityZones',
      'schoolContinuityKit',
    ] as const;

    for (const key of allowedKeys) {
      if (typeof body[key] === 'boolean') {
        patch[key] = body[key] as boolean;
      }
    }

    const shelter = await reliefStore.updateSafeguards(shelterId, patch);
    res.status(200).json({ shelter });
  } catch (err: unknown) {
    const errorObj = err as Error & { statusCode?: number };
    res.status(errorObj.statusCode ?? 500).json({ error: errorObj.message });
  }
});

app.post('/api/shelters/:id/reserve', async (req: Request, res: Response) => {
  try {
    const shelterId = String(req.params['id'] ?? '');
    const body = req.body as Record<string, unknown>;
    const bedsDelta = Number(body['bedsDelta']);
    const childrenDelta = Number(body['childrenDelta'] ?? 0);
    const responderName = String(body['responderName'] ?? '').trim();
    const partyReference = String(body['partyReference'] ?? '').trim();
    const idempotencyKey =
      (req.headers['idempotency-key'] as string | undefined)?.trim() ||
      `auto-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (!responderName || !partyReference) {
      res.status(400).json({ error: 'Responder name and party reference are required.' });
      return;
    }

    const result = await reliefStore.reserveBeds({
      shelterId,
      bedsDelta,
      childrenDelta: Number.isInteger(childrenDelta) ? childrenDelta : 0,
      responderName,
      partyReference,
      idempotencyKey,
    });
    res.status(200).json(result);
  } catch (err: unknown) {
    const errorObj = err as Error & { statusCode?: number };
    res.status(errorObj.statusCode ?? 500).json({ error: errorObj.message });
  }
});

app.post('/api/shelters/:id/simulate-race', async (req: Request, res: Response) => {
  try {
    const shelterId = String(req.params['id'] ?? '');
    const result = await reliefStore.simulateConcurrentRace(shelterId);
    res.status(200).json(result);
  } catch (err: unknown) {
    const errorObj = err as Error & { statusCode?: number };
    res.status(errorObj.statusCode ?? 500).json({ error: errorObj.message });
  }
});

app.post('/api/sos', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const callerName = String(body['callerName'] ?? '').trim();
    const contactPhone = String(body['contactPhone'] ?? '').trim();
    const locationNote = String(body['locationNote'] ?? '').trim();
    const triageNotes = String(body['triageNotes'] ?? '').trim();
    const peopleCount = Number(body['peopleCount']);
    const childrenCount = Number(body['childrenCount'] ?? 0);
    const unaccompaniedMinor = Boolean(body['unaccompaniedMinor']);
    const accessibilityNeeds = String(body['accessibilityNeeds'] ?? '').trim();
    const latitude = Number(body['latitude'] ?? 37.7749);
    const longitude = Number(body['longitude'] ?? -122.25);

    if (!callerName || !contactPhone || !locationNote || !Number.isInteger(peopleCount) || peopleCount < 1) {
      res.status(400).json({ error: 'Caller name, phone, location, and valid headcount are required.' });
      return;
    }

    const ticket = reliefStore.createSosTicket({
      sourceChannel: (body['sourceChannel'] as 'SMS_WEBHOOK' | 'MOBILE_APP' | 'FIELD_RADIO') || 'SMS_WEBHOOK',
      hazardType:
        (body['hazardType'] as 'FLOOD' | 'EARTHQUAKE' | 'HEATWAVE' | 'LANDSLIDE' | 'DROUGHT' | 'MEDICAL') ||
        'FLOOD',
      severity: (body['severity'] as 'CRITICAL' | 'URGENT' | 'STANDARD') || 'URGENT',
      callerName,
      contactPhone,
      peopleCount,
      childrenCount: Number.isInteger(childrenCount) && childrenCount >= 0 ? childrenCount : 0,
      unaccompaniedMinor,
      accessibilityNeeds,
      latitude: Number.isNaN(latitude) ? 37.7749 : latitude,
      longitude: Number.isNaN(longitude) ? -122.25 : longitude,
      locationNote,
      triageNotes: triageNotes || 'Immediate field triage requested.',
    });
    res.status(201).json({ ticket });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to submit SOS ticket.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/sos/:id/dispatch', async (req: Request, res: Response) => {
  try {
    const ticketId = String(req.params['id'] ?? '');
    const body = req.body as Record<string, unknown>;
    const shelterId = String(body['shelterId'] ?? '').trim();
    const responderName = String(body['responderName'] ?? 'EOC Dispatch Desk').trim();

    if (!shelterId) {
      res.status(400).json({ error: 'Target shelter ID is required for dispatch.' });
      return;
    }

    const result = await reliefStore.dispatchSosToShelter(ticketId, shelterId, responderName);
    res.status(200).json(result);
  } catch (err: unknown) {
    const errorObj = err as Error & { statusCode?: number };
    res.status(errorObj.statusCode ?? 500).json({ error: errorObj.message });
  }
});

app.patch('/api/sos/:id/resolve', (req: Request, res: Response) => {
  try {
    const ticketId = String(req.params['id'] ?? '');
    const ticket = reliefStore.resolveSosTicket(ticketId);
    res.status(200).json({ ticket });
  } catch (err: unknown) {
    const errorObj = err as Error & { statusCode?: number };
    res.status(errorObj.statusCode ?? 500).json({ error: errorObj.message });
  }
});

app.post('/api/supplies/:id/adjust', (req: Request, res: Response) => {
  try {
    const supplyId = String(req.params['id'] ?? '');
    const delta = Number((req.body as Record<string, unknown>)['delta']);
    const item = reliefStore.adjustSupply(supplyId, delta);
    res.status(200).json({ item });
  } catch (err: unknown) {
    const errorObj = err as Error & { statusCode?: number };
    res.status(errorObj.statusCode ?? 500).json({ error: errorObj.message });
  }
});

app.post('/api/helplines', (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const agencyName = String(body['agencyName'] ?? '').trim();
    const category = String(body['category'] ?? '').trim();
    const phoneNumber = String(body['phoneNumber'] ?? '').trim();
    const hoursLabel = String(body['hoursLabel'] ?? '24/7 Active').trim();
    const languagesRaw = String(body['languages'] ?? 'English, Spanish');
    const languages = languagesRaw
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);

    if (!agencyName || !category || !phoneNumber) {
      res.status(400).json({ error: 'Agency name, category, and phone number are required.' });
      return;
    }

    const helpline = reliefStore.addHelpline({
      agencyName,
      category,
      phoneNumber,
      languages,
      hoursLabel,
    });
    res.status(201).json({ helpline });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to add helpline.';
    res.status(500).json({ error: message });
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

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`HavenGrid SSR server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
