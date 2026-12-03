import type {Server as HttpServer} from 'node:http';
import {WebSocketServer, WebSocket} from 'ws';
import {verifySessionToken} from './auth.ts';
import {
  computeAdminStats,
  loadDb,
  toPublicOrderSummary,
} from './store.ts';
import type {BotLogEntry, BotStatusInfo, Order} from '../src/types.ts';

interface ClientMeta {
  ws: WebSocket;
  isAdmin: boolean;
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ClientMeta>();

  init(server: HttpServer): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({noServer: true});

    server.on('upgrade', (request, socket, head) => {
      const url = request.url || '';
      const pathname = url.split('?')[0];
      if (pathname !== '/ws') return;

      this.wss?.handleUpgrade(request, socket, head, (ws) => {
        this.wss?.emit('connection', ws, request);
      });
    });

    this.wss.on('connection', (ws) => {
      const client: ClientMeta = {ws, isAdmin: false};
      this.clients.add(client);

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {type?: string; token?: string};
          if (msg.type === 'auth' && typeof msg.token === 'string') {
            if (verifySessionToken(msg.token)) {
              client.isAdmin = true;
              this.sendTo(ws, {type: 'auth:ok'});
            } else {
              client.isAdmin = false;
              this.sendTo(ws, {type: 'auth:error'});
            }
          }
        } catch {
          // Ignore malformed WS messages
        }
      });

      ws.on('close', () => {
        this.clients.delete(client);
      });
      ws.on('error', () => {
        this.clients.delete(client);
      });
    });
  }

  private sendTo(ws: WebSocket, data: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }

  broadcastOrderCreated(order: Order): void {
    const publicPayload = {
      type: 'public:order:created',
      order: toPublicOrderSummary(order),
    };
    const store = loadDb();
    const adminPayload = {
      type: 'admin:order:created',
      order,
      customers: store.customers,
      products: store.products,
      stats: computeAdminStats(),
    };

    for (const client of this.clients) {
      this.sendTo(client.ws, publicPayload);
      if (client.isAdmin) {
        this.sendTo(client.ws, adminPayload);
      }
    }
  }

  broadcastOrderUpdated(order: Order): void {
    const publicPayload = {
      type: 'public:order:updated',
      order: toPublicOrderSummary(order),
    };
    const store = loadDb();
    const adminPayload = {
      type: 'admin:order:updated',
      order,
      customers: store.customers,
      products: store.products,
      stats: computeAdminStats(),
    };

    for (const client of this.clients) {
      this.sendTo(client.ws, publicPayload);
      if (client.isAdmin) {
        this.sendTo(client.ws, adminPayload);
      }
    }
  }

  broadcastProductsUpdated(): void {
    const store = loadDb();
    const publicPayload = {
      type: 'products:updated',
      products: store.products,
    };
    const adminPayload = {
      type: 'admin:products:updated',
      products: store.products,
      stats: computeAdminStats(),
    };
    for (const client of this.clients) {
      this.sendTo(client.ws, client.isAdmin ? adminPayload : publicPayload);
    }
  }

  broadcastCouriersUpdated(): void {
    const store = loadDb();
    const payload = {
      type: 'admin:couriers:updated',
      couriers: store.couriers,
    };
    for (const client of this.clients) {
      if (client.isAdmin) {
        this.sendTo(client.ws, payload);
      }
    }
  }

  broadcastBotLog(log: BotLogEntry): void {
    const payload = {
      type: 'admin:bot:log',
      log,
    };
    for (const client of this.clients) {
      if (client.isAdmin) {
        this.sendTo(client.ws, payload);
      }
    }
  }

  broadcastBotStatus(status: BotStatusInfo): void {
    const adminPayload = {
      type: 'admin:bot:status',
      status,
    };
    const publicPayload = {
      type: 'public:bot:updated',
      customerBotUsername: status.customerBot.connected
        ? status.customerBot.username || null
        : null,
    };
    for (const client of this.clients) {
      this.sendTo(client.ws, publicPayload);
      if (client.isAdmin) {
        this.sendTo(client.ws, adminPayload);
      }
    }
  }
}

export const wsHub = new WsHub();
