import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { initDb, flushStoreSync, flushStoreToMongo } from './backend/db.js';
import authRouter, { requireAuth, requirePermission } from './backend/routes/auth.js';
import customersRouter from './backend/routes/customers.js';
import pledgeRouter from './backend/routes/pledge.js';
import repledgeRouter from './backend/routes/repledge.js';
import schemesRouter from './backend/routes/schemes.js';
import repaymentsRouter from './backend/routes/repayments.js';
import statsRouter from './backend/routes/stats.js';
import mastersRouter from './backend/routes/masters.js';
import verificationRouter from './backend/routes/verification.js';
import staffRouter from './backend/routes/staff.js';
import settingsRouter from './backend/routes/settings.js';
import accountsRouter from './backend/routes/accounts.js';
import operationsRouter from './backend/routes/operations.js';
import publicStatusRouter from './backend/routes/publicStatus.js';
import customerAppRouter from './backend/routes/customerApp.js';
import approvalsRouter from './backend/routes/approvals.js';
import scaleRouter from './backend/routes/scale.js';
import syncRouter from './backend/routes/sync.js';
import goldSavingsRouter from './backend/routes/goldSavings.js';
import goldTradeRouter from './backend/routes/goldTrade.js';
import errorHandler from './backend/middleware/errorHandler.js';

dotenv.config();

process.on('uncaughtException', (err) => {
  console.error('[MRT Gold Uncaught Exception]:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[MRT Gold Unhandled Rejection]:', reason);
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Disable framework fingerprint
  app.disable('x-powered-by');
  app.use(compression());

  // Initialize DB layer (MongoDB Atlas / MySQL pool / resilient memory store)
  await initDb();

  // Full HTTP Security Headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            "'unsafe-eval'",
            'https://translate.google.com',
            'https://translate.googleapis.com',
            'https://translate-pa.googleapis.com',
            'https://www.gstatic.com'
          ],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://fonts.googleapis.com',
            'https://translate.googleapis.com',
            'https://www.gstatic.com'
          ],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
          connectSrc: [
            "'self'",
            'https:',
            'http:',
            'ws:',
            'wss:'
          ],
          frameSrc: [
            "'self'",
            'https://translate.google.com',
            'https://translate.googleapis.com'
          ],
          frameAncestors: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"]
        }
      },
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      frameguard: { action: 'sameorigin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
    })
  );
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });

  // General API Rate Limiter (sliding 1-minute window per IP)
  const API_RATE_WINDOW_MS = 60 * 1000;
  const API_RATE_MAX = 400;
  const apiHitsByIp = new Map();
  app.use('/api', (req, res, next) => {
    const fwd = req.headers['x-forwarded-for'];
    const ip = (typeof fwd === 'string' && fwd.trim()) ? fwd.split(',')[0].trim() : (req.ip || req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const hits = (apiHitsByIp.get(ip) || []).filter((ts) => now - ts < API_RATE_WINDOW_MS);
    if (hits.length >= API_RATE_MAX) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please slow down requests.' });
    }
    hits.push(now);
    apiHitsByIp.set(ip, hits);
    next();
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads'), {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    }
  }));

  // Downloads route: Serve Android APK and downloads with proper binary attachment headers
  const downloadsDir = path.join(process.cwd(), 'public', 'downloads');
  if (!fs.existsSync(downloadsDir)) {
    fs.mkdirSync(downloadsDir, { recursive: true });
  }

  app.get('/downloads/:filename', (req, res, next) => {
    const filename = req.params.filename;
    const safeFilename = path.basename(filename);
    const filePath = path.join(downloadsDir, safeFilename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Download file not found' });
    }
    if (safeFilename.endsWith('.apk')) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    } else if (safeFilename.endsWith('.json')) {
      res.setHeader('Content-Type', 'application/json');
    }
    return res.sendFile(filePath);
  });
  app.use('/downloads', express.static(downloadsDir));

  // Public Auth & Customer QR Status Routes
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicStatusRouter);
  app.use('/api/customer-app', customerAppRouter);
  app.use('/api/approvals', requireAuth, approvalsRouter);

  // Protected API Routes (require valid Bearer JWT session token + Staff Role permissions)
  const coreDataReadPerms = ['dashboard', 'customer', 'entry', 'action_list', 'pending_list', 'reports', 'accounts', 'masters'];
  app.use('/api/customers', requireAuth, (req, res, next) =>
    requirePermission(req.method === 'GET' ? coreDataReadPerms : 'customer')(req, res, next),
    customersRouter
  );
  app.use('/api/pledges', requireAuth, (req, res, next) =>
    requirePermission(req.method === 'GET' ? coreDataReadPerms : 'entry')(req, res, next),
    pledgeRouter
  );
  app.use('/api/repledges', requireAuth, (req, res, next) =>
    requirePermission(req.method === 'GET' ? coreDataReadPerms : 'entry')(req, res, next),
    repledgeRouter
  );
  app.use('/api/schemes', requireAuth, schemesRouter);
  app.use('/api/repayments', requireAuth, (req, res, next) =>
    requirePermission(req.method === 'GET' ? coreDataReadPerms : 'entry')(req, res, next),
    repaymentsRouter
  );
  app.use('/api/stats', requireAuth, requirePermission(['dashboard', 'reports', 'accounts']), statsRouter);
  app.use('/api/gold-savings', requireAuth, goldSavingsRouter);
  app.use('/api/gold-trade', requireAuth, goldTradeRouter);
  app.use('/api/masters', mastersRouter);
  app.use('/api/verify', requireAuth, verificationRouter);
  app.use('/api/staff', requireAuth, requirePermission('staff'), staffRouter);
  app.use('/api/settings', requireAuth, settingsRouter);
  app.use('/api/accounts', requireAuth, requirePermission('accounts'), accountsRouter);
  app.use('/api/operations', requireAuth, operationsRouter);
  app.use('/api/scale', requireAuth, scaleRouter);
  app.use('/api/sync', requireAuth, syncRouter);

  // Centralized Error Handling for API routes
  app.use('/api', errorHandler);

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'MRT Gold Unified Fullstack',
      timestamp: new Date().toISOString()
    });
  });

  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.argv.includes('--production') ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(process.cwd(), 'dist', 'index.html')));

  if (isProd) {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    console.log(`[MRT Gold Production Mode] Serving compiled static assets from ${distDir}`);

    // SPA Fallback: serve compiled index.html for all non-API GET requests
    app.get('*', (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api') || url.startsWith('/uploads') || url.startsWith('/downloads')) {
        return next();
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.sendFile(indexPath);
      }
      return res.status(404).send('Application build not found. Run "npm run build" first.');
    });
  } else {
    // Vite development middleware for React SPA with safe watcher exclusions
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: {
          ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**', '**/.gemini/**', '**/uploads/**']
        }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);

    // SPA Fallback: ensure all non-API GET requests serve the transformed index.html
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api') || url.startsWith('/uploads') || url.startsWith('/downloads')) {
        return next();
      }
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        if (vite) vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MRT Gold] Server running in ${isProd ? 'PRODUCTION' : 'DEVELOPMENT'} mode on http://0.0.0.0:${PORT}`);
    console.log(`[MRT Gold] Ready to accept browser requests on http://localhost:${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[MRT Gold Error]: Port ${PORT} is already in use by another process.`);
      console.error(`[MRT Gold]: Please stop the conflicting process holding port ${PORT} or restart cleanly.`);
    } else {
      console.error('[MRT Gold Server Error]:', err);
    }
    process.exit(1);
  });

  const shutdown = async () => {
    console.log('\n[MRT Gold] Gracefully closing server...');
    flushStoreSync();
    await flushStoreToMongo();
    server.close(() => {
      console.log('[MRT Gold] Server stopped cleanly.');
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('exit', (code) => {
  flushStoreSync();
  console.log(`[MRT Gold Process Exit]: Exiting with code ${code}`);
});

startServer().catch((err) => {
  console.error('[MRT Gold] Server failed to start:', err);
  process.exit(1);
});
