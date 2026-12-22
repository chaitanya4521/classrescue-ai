import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { findResourceByName, RESOURCE_REGISTRY } from './src/shared/campusData.ts';
import type { ParsedDisruption } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-helium';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const PARSE_SCHEMA = {
  type: 'object',
  properties: {
    resourceType: {
      type: 'string',
      description: 'One of: faculty, room, lab, unknown, or empty string if unspecified.',
    },
    resourceName: {
      type: 'string',
      description:
        'Canonical resource name if matched: Patil, Joshi, Deshmukh, Kulkarni, Room 301, Room 302, Room 303, Lab 1, Lab 2. If an unlisted resource is named, return that name. Empty string if no resource was specified.',
    },
    startHour: {
      type: 'integer',
      description:
        'Start hour in 24-hour format between 10 and 12 (10 for 10 AM, 11 for 11 AM, 12 for 12 PM). Use 0 if unspecified.',
    },
    endHour: {
      type: 'integer',
      description:
        'End hour in 24-hour format between 11 and 13 (11 for 11 AM, 12 for 12 PM, 13 for 1 PM). Treat "1" or "1 PM" as 13. Use 0 if unspecified.',
    },
    reason: {
      type: 'string',
      description: 'Concise plain-English disruption reason.',
    },
    clarificationRequired: {
      type: 'boolean',
      description:
        'True if the message is ambiguous, missing the resource name, mentions multiple conflicting resources, or names an unknown resource not in the registry.',
    },
    clarificationQuestion: {
      type: 'string',
      description:
        'Short clear question asking the coordinator for the missing/ambiguous detail. Empty string if clarificationRequired is false.',
    },
    detectedLanguage: {
      type: 'string',
      description: 'Detected language of the input (e.g., English, Hindi, Marathi).',
    },
  },
  required: [
    'resourceType',
    'resourceName',
    'startHour',
    'endHour',
    'reason',
    'clarificationRequired',
    'clarificationQuestion',
    'detectedLanguage',
  ],
};

const SYSTEM_INSTRUCTION = `You are the natural-language disruption parser for ClassRescue AI, a college timetable recovery system.
Your ONLY job is to extract structured JSON about a scheduling disruption from English, Hindi, or Marathi messages. Do NOT suggest replacements or invent schedules.

Official campus resource registry (the ONLY valid resources):
- Faculty: Patil, Joshi, Deshmukh, Kulkarni
- Classrooms: Room 301, Room 302, Room 303
- Laboratories: Lab 1, Lab 2

Campus operating hours today:
- 10:00 AM to 1:00 PM (24h integers: start 10, end 13).
- Treat "12-1" or "1" as 12:00 PM to 1:00 PM (start 12, end 13).
- "after 11" / "post 11" / "11 बजे के बाद" / "11 नंतर" => startHour: 11, endHour: 13.
- "after 12" / "post 12" => startHour: 12, endHour: 13.
- "today" / "entire day" / "all day" / "full day" => startHour: 10, endHour: 13.
- "from 11 to 12" / "11-12" => startHour: 11, endHour: 12.

Rules:
1. Map aliases like "Patil sir", "पाटील सर", "Prof. Patil" to canonical resourceName "Patil" (resourceType "faculty").
2. Map "302", "Room 302", "class 302" to "Room 302" (resourceType "room").
3. Map "Lab 2", "lab2", "लॅब 2" to "Lab 2" (resourceType "lab").
4. If the user does NOT name a specific resource (e.g., "Sir is absent.", "Lab is down."), set clarificationRequired: true, resourceName: "", and ask which specific faculty/room/lab from the registry is affected.
5. If the user names a resource NOT in the official registry (e.g., "Mehta sir", "Room 405", "Lab 3"), set resourceType: "unknown", resourceName to the mentioned name, clarificationRequired: true, and clearly explain it is not in the official registry.
6. Never guess when ambiguous. Return valid JSON matching the schema.`;

function validateAndNormalizeAIOutput(raw: Record<string, unknown>): ParsedDisruption {
  const rawName = typeof raw.resourceName === 'string' ? raw.resourceName.trim() : '';
  const rawType = typeof raw.resourceType === 'string' ? raw.resourceType.trim().toLowerCase() : '';
  const reason = typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim() : 'Reported disruption';
  const detectedLanguage =
    typeof raw.detectedLanguage === 'string' && raw.detectedLanguage.trim()
      ? raw.detectedLanguage.trim()
      : 'English';

  const startRaw = typeof raw.startHour === 'number' ? raw.startHour : 0;
  const endRaw = typeof raw.endHour === 'number' ? raw.endHour : 0;
  const clarReq = Boolean(raw.clarificationRequired);
  const clarQ =
    typeof raw.clarificationQuestion === 'string' && raw.clarificationQuestion.trim()
      ? raw.clarificationQuestion.trim()
      : null;

  // Always cross-check against the official resource registry
  const matched = findResourceByName(rawName);

  if (!rawName || clarReq) {
    const unknownFlag = Boolean(rawName && !matched);
    return {
      resourceType: unknownFlag ? 'unknown' : matched ? matched.type : rawType === 'faculty' || rawType === 'room' || rawType === 'lab' ? rawType : null,
      resourceName: rawName || null,
      startHour: startRaw >= 10 && startRaw <= 12 ? startRaw : null,
      endHour: endRaw >= 11 && endRaw <= 13 ? endRaw : null,
      reason,
      clarificationRequired: true,
      unknownResource: unknownFlag,
      detectedLanguage,
      clarificationQuestion:
        clarQ ||
        (unknownFlag
          ? `"${rawName}" is not in the official campus resource registry. Known resources: ${RESOURCE_REGISTRY.map((r) => r.name).join(', ')}.`
          : 'Please specify which faculty member, classroom, or lab is unavailable and for which time period.'),
    };
  }

  if (!matched) {
    return {
      resourceType: 'unknown',
      resourceName: rawName,
      startHour: null,
      endHour: null,
      reason,
      clarificationRequired: true,
      unknownResource: true,
      detectedLanguage,
      clarificationQuestion: `"${rawName}" is not in the official campus resource registry. Known faculty: Patil, Joshi, Deshmukh, Kulkarni. Known rooms/labs: Room 301, Room 302, Room 303, Lab 1, Lab 2.`,
    };
  }

  // Normalize hours safely within 10..13; flag out-of-window ranges (e.g. "after 1 PM")
  const norm = (h: number) => (h >= 1 && h <= 6 ? h + 12 : h);
  let s = startRaw > 0 ? norm(startRaw) : 10;
  let e = endRaw > 0 ? norm(endRaw) : 13;

  if (s >= 13 || e <= 10 || (startRaw > 0 && endRaw > 0 && e <= s)) {
    return {
      resourceType: matched.type,
      resourceName: matched.name,
      startHour: null,
      endHour: null,
      reason,
      clarificationRequired: true,
      unknownResource: false,
      detectedLanguage,
      clarificationQuestion: `The requested time window is outside today's campus schedule (10:00 AM – 1:00 PM). Please specify a valid window such as 10–11, 11–12, 12–1, or after 11.`,
    };
  }

  s = Math.max(10, Math.min(12, s));
  e = Math.max(s + 1, Math.min(13, e));

  return {
    resourceType: matched.type,
    resourceName: matched.name,
    startHour: s,
    endHour: e,
    reason,
    clarificationRequired: false,
    clarificationQuestion: null,
    unknownResource: false,
    detectedLanguage,
  };
}

function stripJsonCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  // Clean JSON error response for malformed JSON bodies
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ ok: false, error: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(ai),
      model: GEMINI_MODEL,
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/parse-disruption', async (req, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (!message) {
      res.status(400).json({ ok: false, error: 'Please enter a disruption message.' });
      return;
    }

    if (message.length > 600) {
      res.status(400).json({ ok: false, error: 'Disruption message must be under 600 characters.' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        ok: false,
        aiUnavailable: true,
        code: 'NO_API_KEY',
        error: 'Gemini AI API key is not configured on the server.',
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: SYSTEM_INSTRUCTION,
        input: message,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PARSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty response.');
      }

      const jsonParsed = JSON.parse(stripJsonCodeFence(rawText)) as Record<string, unknown>;
      const validated = validateAndNormalizeAIOutput(jsonParsed);

      res.json({
        ok: true,
        engine: 'gemini',
        model: GEMINI_MODEL,
        latencyMs: Date.now() - startedAt,
        parsed: validated,
      });
    } catch (err: unknown) {
      const errMessage = err instanceof Error ? err.message : 'Gemini request failed.';
      console.error('[ClassRescue API] Gemini parse error:', errMessage);
      res.status(502).json({
        ok: false,
        aiUnavailable: true,
        code: 'GEMINI_ERROR',
        error: errMessage,
      });
    }
  });

  // Never let unknown /api/* routes fall through to SPA index.html
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  // Detect production cleanly even if NODE_ENV is unset when executing bundled dist/server.mjs
  const isBundledServer = path.basename(__filename) === 'server.mjs';
  const isProd =
    isBundledServer ||
    process.env.NODE_ENV === 'production' ||
    process.argv.includes('--prod');

  const distCandidates = [
    path.resolve(__dirname),
    path.resolve(__dirname, 'dist'),
    path.resolve(__dirname, '..', 'dist'),
  ];
  const activeDist =
    distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) || null;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (activeDist) {
    app.use(express.static(activeDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(activeDist, 'index.html'));
    });
  } else {
    resFallback(app);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `ClassRescue AI server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'}, Gemini ${ai ? 'configured' : 'not configured'})`
    );
  });
}

function resFallback(app: express.Express) {
  app.get('*', (_req, res) => {
    res.status(500).send('Production build not found. Run npm run build first.');
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClassRescue AI server:', err);
  process.exit(1);
});
