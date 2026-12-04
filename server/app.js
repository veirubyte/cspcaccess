import express from 'express';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.js';
import stateRoutes from './routes/state.js';
import scheduleRoutes from './routes/schedules.js';
import sessionRoutes from './routes/sessions.js';
import incidentRoutes from './routes/incidents.js';
import adminRoutes from './routes/admin.js';
import { ApiError, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use((req, _res, next) => {
    if (process.env.VERCEL && req.url && !req.url.startsWith('/api')) {
      req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'CSPC A.C.C.E.S.S. API',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount REST API modules
  app.use('/api/auth', authRoutes);
  app.use('/api', stateRoutes);
  app.use('/api/schedules', scheduleRoutes);
  app.use('/api', sessionRoutes);
  app.use('/api', incidentRoutes);
  app.use('/api/admin', adminRoutes);

  // Catch unmatched /api/* routes with clean JSON 404
  app.use('/api', (req, _res, next) => {
    next(new ApiError(404, `API endpoint not found: ${req.method} ${req.originalUrl}`));
  });

  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;
