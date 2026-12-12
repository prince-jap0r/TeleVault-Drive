import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);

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
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      data: {
        status: 'ok',
        service: 'televault-drive-preview',
        timestamp: new Date().toISOString(),
      },
    });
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
