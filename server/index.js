import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { initDb, getDbMode } from './db.js';
import { seedDatabase } from './seed.js';
import { startSchedulers } from './services/scheduler.js';

import authRoutes from './routes/auth.js';
import networkRoutes from './routes/network.js';
import attendanceRoutes from './routes/attendance.js';
import penaltiesRoutes from './routes/penalties.js';
import leavesRoutes from './routes/leaves.js';
import studentsRoutes from './routes/students.js';
import emailsRoutes from './routes/emails.js';
import reportsRoutes from './routes/reports.js';
import locationRoutes from './routes/location.js';
import vehiclesRoutes from './routes/vehicles.js';
import helmetsRoutes from './routes/helmets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', dbMode: getDbMode(), timezone: config.timezone });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/network', networkRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/penalties', penaltiesRoutes);
  app.use('/api/leaves', leavesRoutes);
  app.use('/api/students', studentsRoutes);
  app.use('/api/emails', emailsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/location', locationRoutes);
  app.use('/api/vehicles', vehiclesRoutes);
  app.use('/api/helmets', helmetsRoutes);

  // Serve built React frontend in production/combined mode
  const clientDist = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Internal server error',
    });
  });

  return app;
}

const isMain = process.argv[1] && process.argv[1].endsWith('index.js');
if (isMain) {
  initDb()
    .then(async () => {
      const seedRes = await seedDatabase();
      if (seedRes.seeded) {
        console.log('[DB]', seedRes.message);
      }
      startSchedulers();
      const app = createApp();
      app.listen(config.port, '0.0.0.0', () => {
        console.log(
          `[Server] Smart Company Attendance System running on http://localhost:${config.port} (${getDbMode()})`
        );
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
