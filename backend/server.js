require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/authRoutes');
const v1AuthRoutes = require('./routes/v1AuthRoutes');
const v1ProjectRoutes = require('./routes/v1ProjectRoutes');
const v1TaskRoutes = require('./routes/v1TaskRoutes');
const v1ActivityRoutes = require('./routes/v1ActivityRoutes');
const v1NotificationRoutes = require('./routes/v1NotificationRoutes');
const v1SearchRoutes = require('./routes/v1SearchRoutes');
const v1ReportRoutes = require('./routes/v1ReportRoutes');
const v1AccountRoutes = require('./routes/v1AccountRoutes');
const projectRoutes = require('./routes/projectRoutes');
const taskRoutes = require('./routes/taskRoutes');
const userRoutes = require('./routes/userRoutes');
const { authenticate } = require('./middleware/auth');
const parseCookies = require('./middleware/cookies');
const csrfOrigin = require('./middleware/csrfOrigin');
const requestLogger = require('./middleware/requestLogger');
const { apiVersion } = require('./middleware/apiVersion');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { attachRealtime } = require('./services/realtimeService');

const app = express();
const port = process.env.PORT || 3000;
const host = process.env.HOST || '0.0.0.0';
const frontendPath = path.join(__dirname, '..', 'frontend');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is required');
}

app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.tailwindcss.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"]
      }
    }
  })
);
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || process.env.FRONTEND_URL ? (process.env.CORS_ORIGIN || process.env.FRONTEND_URL).split(',') : true,
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(parseCookies);
app.use(csrfOrigin);
app.use(requestLogger);
app.use(apiVersion);
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 800,
    standardHeaders: true,
    legacyHeaders: false
  })
);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/v1/auth', v1AuthRoutes);
app.use('/api', authenticate);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/projects', v1ProjectRoutes);
app.use('/api/v1/tasks', v1TaskRoutes);
app.use('/api/v1/activity', v1ActivityRoutes);
app.use('/api/v1/notifications', v1NotificationRoutes);
app.use('/api/v1/search', v1SearchRoutes);
app.use('/api/v1/reports', v1ReportRoutes);
app.use('/api/v1/account', v1AccountRoutes);

app.use(express.static(frontendPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  return res.sendFile(path.join(frontendPath, 'index.html'));
});

app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  const server = app.listen(port, host, () => {
    console.log(`Team Task Manager running on ${host}:${port}`);
  });
  attachRealtime(server);
}

module.exports = app;
