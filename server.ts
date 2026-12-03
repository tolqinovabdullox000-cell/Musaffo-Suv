import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import {createApp} from './server/app.ts';
import {runHourlyMaintenance} from './server/store.ts';
import {
  notifyOrderStatusChanged,
  restartTelegramBots,
  sendHourlyDeliveredReportToAdminBot,
} from './server/telegramEngine.ts';
import {wsHub} from './server/wsHub.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  wsHub.init(server);

  // Vite middleware in dev, static build in prod
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Musaffo Suv server running on http://localhost:${PORT}`);
    // Start Telegram pollers in background if tokens are already configured
    void restartTelegramBots();

    // Run hourly maintenance to auto-complete older orders, broadcast updates, and report delivered orders to Admin Bot
    setInterval(async () => {
      const updated = runHourlyMaintenance();
      for (const order of updated) {
        wsHub.broadcastOrderUpdated(order);
        await notifyOrderStatusChanged(order, 'Soatlik tizim');
      }
      await sendHourlyDeliveredReportToAdminBot(updated);
    }, 3600_000);
  });
}

void startServer();
