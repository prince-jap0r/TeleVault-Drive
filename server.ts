import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  attachRequestId,
  rateLimit,
  requireAuth,
  type AuthenticatedRequest,
} from './server/authMiddleware.ts';
import {
  runAssistantChat,
  runFeedGuidance,
  runHealthAssessment,
  runWebResearch,
} from './server/aiService.ts';
import { ALLOWED_MCP_TOOLS, executeAllowedMcpTool } from './server/mcpRegistry.ts';
import type { FeedCalculationInput } from './src/lib/poultryMath.ts';
import type { Language } from './src/types/domain.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));
  app.use(attachRequestId);

  // Liveness endpoint (no secrets exposed)
  app.get('/api/v1/health', (req: AuthenticatedRequest, res) => {
    res.json({
      data: {
        status: 'ok',
        service: 'khamar-bondhu-api',
        timestamp: new Date().toISOString(),
      },
      meta: { requestId: req.requestId },
    });
  });

  // Verified user summary
  app.get('/api/v1/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      data: req.user,
      meta: { requestId: req.requestId },
    });
  });

  // AI Bengali Chat & Voice Intent Endpoint
  app.post(
    '/api/v1/ai/chat',
    requireAuth,
    rateLimit(25, 60_000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          message?: string;
          language?: Language;
          inputType?: 'text' | 'voice_transcript';
          flockContext?: Record<string, unknown>;
          history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        };
        const message = typeof body.message === 'string' ? body.message.trim() : '';
        if (!message || message.length > 4000) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Message must be between 1 and 4000 characters.',
              requestId: req.requestId,
            },
          });
          return;
        }
        const language: Language = body.language === 'en' ? 'en' : 'bn';
        const inputType = body.inputType === 'voice_transcript' ? 'voice_transcript' : 'text';
        const result = await runAssistantChat({
          message,
          language,
          inputType,
          flockContext: body.flockContext as Parameters<typeof runAssistantChat>[0]['flockContext'],
          history: Array.isArray(body.history) ? body.history : [],
        });

        res.json({
          data: result,
          meta: { requestId: req.requestId },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI service error';
        const status = msg.includes('GEMINI_API_KEY') ? 503 : 502;
        res.status(status).json({
          error: {
            code: 'AI_UPSTREAM_ERROR',
            message: 'AI assistant is temporarily unavailable. Please verify API configuration or try again.',
            requestId: req.requestId,
          },
        });
      }
    },
  );

  // Preliminary Visual + Symptom Health Assessment
  app.post(
    '/api/v1/ai/health-assessment',
    requireAuth,
    rateLimit(15, 60_000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          language?: Language;
          imageBase64?: string;
          imageMimeType?: string;
          observations?: {
            species?: string;
            breed?: string;
            purpose?: string;
            ageDays?: number;
            flockSize?: number;
            affectedCount?: number;
            durationDays?: number;
            symptoms?: string[];
            feedWaterChange?: string;
            mortalityLast24h?: number;
            notes?: string;
          };
        };

        const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        if (body.imageBase64 && (!body.imageMimeType || !allowedMimes.includes(body.imageMimeType))) {
          res.status(415).json({
            error: {
              code: 'UNSUPPORTED_MEDIA_TYPE',
              message: 'Only JPEG, PNG, and WEBP images are supported.',
              requestId: req.requestId,
            },
          });
          return;
        }

        const symptoms = Array.isArray(body.observations?.symptoms)
          ? body.observations.symptoms.slice(0, 20).map(String)
          : [];

        if (!body.imageBase64 && symptoms.length === 0 && !body.observations?.notes?.trim()) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Please attach a photo or describe at least one symptom.',
              requestId: req.requestId,
            },
          });
          return;
        }

        const result = await runHealthAssessment({
          language: body.language === 'en' ? 'en' : 'bn',
          imageBase64: body.imageBase64,
          imageMimeType: body.imageMimeType,
          observations: {
            species: body.observations?.species || 'chicken',
            breed: body.observations?.breed,
            purpose: body.observations?.purpose,
            ageDays: body.observations?.ageDays,
            flockSize: body.observations?.flockSize,
            affectedCount: body.observations?.affectedCount,
            durationDays: body.observations?.durationDays,
            symptoms,
            feedWaterChange: body.observations?.feedWaterChange,
            mortalityLast24h: body.observations?.mortalityLast24h,
            notes: body.observations?.notes,
          },
        });

        res.json({
          data: result,
          meta: { requestId: req.requestId },
        });
      } catch {
        res.status(502).json({
          error: {
            code: 'HEALTH_ASSESSMENT_ERROR',
            message: 'Unable to complete preliminary assessment right now. Consult a local veterinarian if urgent.',
            requestId: req.requestId,
          },
        });
      }
    },
  );

  // Feed Guidance & Deterministic Calculator
  app.post(
    '/api/v1/ai/feed-guidance',
    requireAuth,
    rateLimit(20, 60_000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as { language?: Language; input?: FeedCalculationInput };
        if (!body.input) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Feed calculation input is required.', requestId: req.requestId },
          });
          return;
        }
        const result = await runFeedGuidance({
          language: body.language === 'en' ? 'en' : 'bn',
          input: body.input,
        });
        res.json({ data: result, meta: { requestId: req.requestId } });
      } catch {
        res.status(502).json({
          error: { code: 'FEED_GUIDANCE_ERROR', message: 'Unable to generate feed guidance right now.', requestId: req.requestId },
        });
      }
    },
  );

  // Source-Verified Web Research
  app.post(
    '/api/v1/research/search',
    requireAuth,
    rateLimit(15, 60_000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as { query?: string; language?: Language };
        const query = typeof body.query === 'string' ? body.query.trim() : '';
        if (!query || query.length > 300) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Query must be between 1 and 300 characters.', requestId: req.requestId },
          });
          return;
        }
        const result = await runWebResearch({
          query,
          language: body.language === 'en' ? 'en' : 'bn',
        });
        res.json({ data: result, meta: { requestId: req.requestId } });
      } catch {
        res.status(502).json({
          error: { code: 'RESEARCH_ERROR', message: 'Web research lookup failed.', requestId: req.requestId },
        });
      }
    },
  );

  // Server-managed MCP Tool Registry & Allowlisted Execution
  app.get('/api/v1/mcp/tools', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      data: { tools: ALLOWED_MCP_TOOLS },
      meta: { requestId: req.requestId },
    });
  });

  app.post(
    '/api/v1/mcp/tools/:toolName/execute',
    requireAuth,
    rateLimit(15, 60_000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const toolName = String(req.params.toolName || '');
        const body = req.body as {
          arguments?: Record<string, unknown>;
          userConfirmationId?: string | null;
          language?: Language;
        };
        const result = await executeAllowedMcpTool({
          toolName,
          args: body.arguments || {},
          userConfirmationId: body.userConfirmationId,
          language: body.language === 'en' ? 'en' : 'bn',
        });
        res.json({ data: result, meta: { requestId: req.requestId } });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tool execution error';
        const code = msg.startsWith('TOOL_NOT_ALLOWED')
          ? 403
          : msg.startsWith('CONFIRMATION_REQUIRED')
            ? 400
            : 502;
        res.status(code).json({
          error: {
            code: msg.split(':')[0] || 'MCP_EXECUTION_ERROR',
            message: msg,
            requestId: req.requestId,
          },
        });
      }
    },
  );

  // Serve Vite or built assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Khamar Bondhu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
