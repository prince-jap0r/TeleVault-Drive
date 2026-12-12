import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  isTelegramGatewayConfigured,
  pollQrCodeLogin,
  restoreUserTelegramCloud,
  startPhoneOtpLogin,
  startQrCodeLogin,
  syncUserIndex,
  uploadFileDirectToUserTelegram,
  verifyPhoneOtpLogin,
  verifyTwoFactorLogin,
} from './server/telegramGateway.ts';
import type { CloudFile, CloudFolder } from './src/types/televault.ts';

const PORT = Number(process.env.PORT || 3000);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

interface ProjectFileEntry {
  path: string;
  sizeBytes: number;
  content: string;
}

async function collectFiles(baseDir: string, relativePrefix: string): Promise<ProjectFileEntry[]> {
  const results: ProjectFileEntry[] = [];
  let entries;
  try {
    entries = await fs.readdir(baseDir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (entry.name === 'build' || entry.name === '.dart_tool' || entry.name === 'node_modules') {
      continue;
    }
    const fullPath = path.join(baseDir, entry.name);
    const relPath = `${relativePrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      const nested = await collectFiles(fullPath, relPath);
      results.push(...nested);
    } else if (entry.isFile()) {
      const stat = await fs.stat(fullPath);
      if (stat.size <= 150_000) {
        const content = await fs.readFile(fullPath, 'utf8');
        results.push({ path: relPath, sizeBytes: stat.size, content });
      }
    }
  }
  return results;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      data: {
        status: 'ok',
        service: 'televault-drive-preview',
        liveTelegramConfigured: isTelegramGatewayConfigured(),
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Checks if server-side Telegram app credentials are configured (never reveals secrets)
  app.get('/api/v1/telegram/status', (_req, res) => {
    res.json({
      data: {
        liveTelegramConfigured: isTelegramGatewayConfigured(),
      },
    });
  });

  app.post('/api/v1/telegram/auth/send-code', async (req, res) => {
    try {
      const phoneNumber = String(req.body?.phoneNumber || '').trim();
      if (!phoneNumber) {
        res.status(400).json({ error: { message: 'Phone number is required.' } });
        return;
      }
      const data = await startPhoneOtpLogin(phoneNumber);
      res.json({ data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send Telegram OTP.';
      res.status(msg === 'TELEGRAM_CREDENTIALS_NOT_CONFIGURED' ? 503 : 400).json({
        error: { code: msg, message: msg },
      });
    }
  });

  app.post('/api/v1/telegram/auth/verify-code', async (req, res) => {
    try {
      const pendingId = String(req.body?.pendingId || '');
      const code = String(req.body?.code || '');
      if (!pendingId || !code) {
        res.status(400).json({ error: { message: 'OTP code and session are required.' } });
        return;
      }
      const data = await verifyPhoneOtpLogin(pendingId, code);
      res.json({ data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid Telegram OTP code.';
      res.status(400).json({ error: { message: msg } });
    }
  });

  app.post('/api/v1/telegram/auth/verify-2fa', async (req, res) => {
    try {
      const pendingId = String(req.body?.pendingId || '');
      const password = String(req.body?.password || '');
      if (!pendingId || !password) {
        res.status(400).json({ error: { message: '2FA Cloud Password is required.' } });
        return;
      }
      const data = await verifyTwoFactorLogin(pendingId, password);
      res.json({ data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid 2FA Cloud Password.';
      res.status(400).json({ error: { message: msg } });
    }
  });

  app.post('/api/v1/telegram/auth/qr-start', async (_req, res) => {
    try {
      const data = await startQrCodeLogin();
      res.json({ data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start QR login.';
      res.status(msg === 'TELEGRAM_CREDENTIALS_NOT_CONFIGURED' ? 503 : 400).json({
        error: { code: msg, message: msg },
      });
    }
  });

  app.post('/api/v1/telegram/auth/qr-poll', async (req, res) => {
    try {
      const pendingId = String(req.body?.pendingId || '');
      const data = await pollQrCodeLogin(pendingId);
      res.json({ data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'QR poll failed.';
      res.status(400).json({ error: { message: msg } });
    }
  });

  app.post('/api/v1/telegram/cloud/bootstrap', async (req, res) => {
    try {
      const sessionString = String(req.headers['x-telegram-session'] || '');
      if (!sessionString) {
        res.status(401).json({ error: { message: 'Missing Telegram session.' } });
        return;
      }
      const data = await restoreUserTelegramCloud(sessionString);
      res.json({ data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sync Telegram cloud.';
      res.status(502).json({ error: { message: msg } });
    }
  });

  app.post('/api/v1/telegram/cloud/sync-index', async (req, res) => {
    try {
      const sessionString = String(req.headers['x-telegram-session'] || '');
      if (!sessionString) {
        res.status(401).json({ error: { message: 'Missing Telegram session.' } });
        return;
      }
      const folders = (req.body?.folders ?? []) as CloudFolder[];
      const files = (req.body?.files ?? []) as CloudFile[];
      await syncUserIndex(sessionString, folders, files);
      res.json({ data: { synced: true } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Index sync failed.';
      res.status(502).json({ error: { message: msg } });
    }
  });

  app.post('/api/v1/telegram/files/upload', upload.single('file'), async (req, res) => {
    try {
      const sessionString = String(req.headers['x-telegram-session'] || '');
      if (!sessionString) {
        res.status(401).json({ error: { message: 'Missing Telegram session.' } });
        return;
      }
      const uploadedFile = req.file;
      if (!uploadedFile) {
        res.status(400).json({ error: { message: 'File binary is required.' } });
        return;
      }
      const folderName = String(req.body?.folderName || 'Personal Documents');
      const captionJson = String(req.body?.captionJson || uploadedFile.originalname);
      const result = await uploadFileDirectToUserTelegram({
        sessionString,
        folderName,
        fileName: uploadedFile.originalname,
        fileBuffer: uploadedFile.buffer,
        captionJson,
      });
      res.json({ data: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Telegram file upload failed.';
      res.status(502).json({ error: { message: msg } });
    }
  });

  // Read-only inspector endpoint returning the generated Flutter project & GitHub Actions workflow files.
  app.get('/api/v1/flutter-project', async (_req, res) => {
    try {
      const root = process.cwd();
      const flutterDir = path.resolve(root, 'televault_drive');
      const workflowPath = path.resolve(root, '.github/workflows/flutter-android.yml');

      const files = await collectFiles(flutterDir, 'televault_drive');
      try {
        const wfContent = await fs.readFile(workflowPath, 'utf8');
        files.unshift({
          path: '.github/workflows/flutter-android.yml',
          sizeBytes: Buffer.byteLength(wfContent, 'utf8'),
          content: wfContent,
        });
      } catch {
        // Workflow optional if deleted by user
      }

      res.json({
        data: {
          fileCount: files.length,
          files,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: {
          code: 'PROJECT_INSPECT_ERROR',
          message: err instanceof Error ? err.message : 'Unable to read Flutter project files.',
        },
      });
    }
  });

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
    console.log(`TeleVault Drive preview server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
