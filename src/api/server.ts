import express, { Request, Response } from 'express';
import cors from 'cors';
import drugListRouter from './routes/drugList.js';
import stockRouter from './routes/stock.js';
import prescriptionsRouter from './routes/prescriptions.js';
import detectRouter from './routes/detect.js';
import gapsRouter from './routes/gaps.js';
import noticeRouter from './routes/notice.js';
import noticeLlmRouter from './routes/notice-llm.js';
import historyRouter from './routes/history.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Health check route
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'drug-channel-detector-api'
  });
});

// API routes
app.use('/api/drug-list', drugListRouter);
app.use('/api/stock', stockRouter);
app.use('/api/prescriptions', prescriptionsRouter);
app.use('/api/detect', detectRouter);
app.use('/api/gaps', gapsRouter);
app.use('/api/notice', noticeRouter);
app.use('/api/notice-llm', noticeLlmRouter);
app.use('/api/history', historyRouter);

// Start server only if this file is run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/health`);
  });
}

export default app;