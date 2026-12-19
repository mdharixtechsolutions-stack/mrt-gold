import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { initDb, flushStoreSync } from './db.js';

import authRouter, { requireAuth, requirePermission } from './routes/auth.js';
import customersRouter from './routes/customers.js';
import pledgeRouter from './routes/pledge.js';
import repledgeRouter from './routes/repledge.js';
import schemesRouter from './routes/schemes.js';
import repaymentsRouter from './routes/repayments.js';
import statsRouter from './routes/stats.js';
import mastersRouter from './routes/masters.js';
import verificationRouter from './routes/verification.js';
import staffRouter from './routes/staff.js';
import settingsRouter from './routes/settings.js';
import accountsRouter from './routes/accounts.js';
import operationsRouter from './routes/operations.js';
import publicStatusRouter from './routes/publicStatus.js';
import scaleRouter from './routes/scale.js';
import syncRouter from './routes/sync.js';
import customerAppRouter from './routes/customerApp.js';
import approvalsRouter from './routes/approvals.js';
import goldSavingsRouter from './routes/goldSavings.js';
import goldTradeRouter from './routes/goldTrade.js';
import errorHandler from './middleware/errorHandler.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || process.env.BACKEND_PORT) || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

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

// CORS headers for development/cross-origin if run separately
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Mount Public Auth & Customer Self-Service QR Status Routes
app.use('/api/auth', authRouter);
app.use('/api/public', publicStatusRouter);
app.use('/api/customer-app', customerAppRouter);
app.use('/api/approvals', requireAuth, approvalsRouter);

// Mount Protected Routes
app.use('/api/customers', requireAuth, customersRouter);
app.use('/api/pledges', requireAuth, pledgeRouter);
app.use('/api/repledges', requireAuth, repledgeRouter);
app.use('/api/schemes', requireAuth, schemesRouter);
app.use('/api/repayments', requireAuth, repaymentsRouter);
app.use('/api/stats', requireAuth, statsRouter);
app.use('/api/masters', mastersRouter);
app.use('/api/verify', requireAuth, verificationRouter);
app.use('/api/staff', requireAuth, requirePermission('staff'), staffRouter);
app.use('/api/settings', requireAuth, settingsRouter);
app.use('/api/accounts', requireAuth, requirePermission('accounts'), accountsRouter);
app.use('/api/operations', requireAuth, operationsRouter);
app.use('/api/scale', scaleRouter);
app.use('/api/sync', syncRouter);
app.use('/api/gold-savings', requireAuth, goldSavingsRouter);
app.use('/api/gold-trade', requireAuth, goldTradeRouter);

// Centralized Error Handling for API routes
app.use('/api', errorHandler);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'MRT Gold Unified Fullstack',
    timestamp: new Date().toISOString()
  });
});

// Single-Port Mode: Serve compiled frontend if dist directory exists
const distDir = path.join(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    const url = req.originalUrl;
    if (url.startsWith('/api') || url.startsWith('/uploads') || url.startsWith('/downloads')) {
      return next();
    }
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    return next();
  });
}

export { app };

// If executed directly
if (process.argv[1] && process.argv[1].endsWith('backend/server.js')) {
  initDb().then(() => {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[MRT Gold Backend] Server running on http://0.0.0.0:${PORT}`);
    });

    const shutdown = () => {
      console.log('\n[MRT Gold Backend] Gracefully closing server...');
      flushStoreSync();
      server.close(() => {
        console.log('[MRT Gold Backend] Stopped cleanly.');
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 2000);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });
}
