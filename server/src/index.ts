import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { seedIfEmpty } from './db/seed.js';
import { apiRouter } from './routes/api.js';
import { realtimeHub } from './ws/hub.js';

const PORT = Number(process.env.PORT) || 3001;

seedIfEmpty();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'roastline-server', timestamp: new Date().toISOString() });
});

app.use('/api', apiRouter);

const server = http.createServer(app);
realtimeHub.attach(server);

server.listen(PORT, () => {
  console.log(`[Roastline API] Listening on http://localhost:${PORT} (WS at ws://localhost:${PORT}/ws)`);
});
