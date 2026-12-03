import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import {
  createSessionToken,
  extractBearerToken,
  hashPassword,
  requireAdminAuth,
  verifyEnvPasscode,
  verifyPasswordHash,
  verifySessionToken,
} from './server/auth.ts';
import {
  addBotLog,
  computeAdminStats,
  createOrderRecord,
  loadDb,
  runHourlyMaintenance,
  saveDb,
  toPublicOrderSummary,
  updateOrderRecord,
} from './server/store.ts';
import {
  callTelegram,
  generateAdminPairingCode,
  getActivePairingCode,
  getBotStatus,
  getCustomerToken,
  getStatusLabelUz,
  notifyOrderCreated,
  notifyOrderStatusChanged,
  processAdminBotUpdate,
  processCustomerBotUpdate,
  restartTelegramBots,
  sendHourlyDeliveredReportToAdminBot,
  sendTestMessageToAdminBot,
  syncCustomerBotProfile,
} from './server/telegramEngine.ts';
import {wsHub} from './server/wsHub.ts';
import type {OrderStatus, PaymentMethod, ProductCategory} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const VALID_STATUSES: OrderStatus[] = ['new', 'confirmed', 'delivering', 'delivered', 'cancelled'];
const VALID_PAYMENTS: PaymentMethod[] = ['cash', 'card', 'click', 'payme', 'terminal'];
const VALID_CATEGORIES: ProductCategory[] = ['19l', 'combo', 'pack', 'equipment'];

async function startServer() {
  loadDb();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '1mb'}));

  // Public Storefront Endpoints (No PII exposed)
  app.get('/api/public/catalog', (_req, res) => {
    const store = loadDb();
    const botStatus = getBotStatus();
    res.json({
      products: [...store.products].sort((a, b) => a.sortOrder - b.sortOrder),
      customerBotUsername: botStatus.customerBot.username || null,
      customerBotConnected: botStatus.customerBot.connected,
    });
  });

  app.get('/api/public/orders', (_req, res) => {
    const store = loadDb();
    const summaries = store.orders.slice(0, 20).map(toPublicOrderSummary);
    res.json({orders: summaries});
  });

  app.get('/api/public/orders/track', (req, res) => {
    const code = String(req.query.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({error: 'Buyurtma kodini kiriting (masalan: SUV-1001)'});
      return;
    }
    const store = loadDb();
    const match = store.orders.find((o) => o.orderCode.toUpperCase() === code);
    if (!match) {
      res.status(404).json({error: 'Bunday kodli buyurtma topilmadi'});
      return;
    }
    res.json({order: toPublicOrderSummary(match)});
  });

  app.post('/api/public/orders', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const customerName = String(body.customerName || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const district = String(body.district || '').trim();
      const address = String(body.address || '').trim();
      const telegramUsername = body.telegramUsername
        ? String(body.telegramUsername).trim()
        : undefined;
      const notes = body.notes ? String(body.notes).trim() : '';
      const paymentMethodRaw = String(body.paymentMethod || 'cash') as PaymentMethod;
      const paymentMethod: PaymentMethod = VALID_PAYMENTS.includes(paymentMethodRaw)
        ? paymentMethodRaw
        : 'cash';

      if (customerName.length < 2) {
        res.status(400).json({error: 'Ismingizni kiriting'});
        return;
      }
      if (customerPhone.replace(/\D/g, '').length < 9) {
        res.status(400).json({error: 'Telefon raqamingizni to‘g‘ri kiriting'});
        return;
      }
      if (district.length < 2 || address.length < 4) {
        res.status(400).json({error: 'Tuman va aniq manzilni kiriting'});
        return;
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      const items = rawItems
        .map((item) => ({
          productId: String((item as Record<string, unknown>)?.productId || ''),
          quantity: Number((item as Record<string, unknown>)?.quantity || 1),
        }))
        .filter((item) => item.productId && item.quantity > 0);

      if (items.length === 0) {
        res.status(400).json({error: 'Savat bo‘sh'});
        return;
      }

      const order = createOrderRecord({
        customerName,
        customerPhone,
        telegramUsername,
        district,
        address,
        paymentMethod,
        notes,
        items,
        source: 'website',
      });

      wsHub.broadcastOrderCreated(order);
      const log = addBotLog({
        bot: 'sync',
        direction: 'out',
        summary: `Saytdan ${order.orderCode} buyurtma tushdi → Admin CRM va botga sinxronlandi`,
        orderCode: order.orderCode,
      });
      wsHub.broadcastBotLog(log);

      await notifyOrderCreated(order);

      res.status(201).json({order: toPublicOrderSummary(order)});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Buyurtma yaratishda xatolik';
      res.status(400).json({error: msg});
    }
  });

  // Optional Webhook endpoints for production Telegram Bot API webhooks
  app.post('/api/telegram/customer/webhook', async (req, res) => {
    try {
      await processCustomerBotUpdate(req.body);
      res.json({ok: true});
    } catch {
      res.status(200).json({ok: true});
    }
  });

  app.post('/api/telegram/admin/webhook', async (req, res) => {
    try {
      await processAdminBotUpdate(req.body);
      res.json({ok: true});
    } catch {
      res.status(200).json({ok: true});
    }
  });

  // Admin Auth Routes
  app.get('/api/admin/auth/status', (req, res) => {
    const store = loadDb();
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const configured = Boolean(envPass || store.adminAuthHash);
    const token = extractBearerToken(req);
    const authenticated = verifySessionToken(token);
    res.json({configured, authenticated});
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    const store = loadDb();
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass || store.adminAuthHash) {
      res.status(409).json({error: 'Admin paroli allaqachon o‘rnatilgan'});
      return;
    }
    const password = String((req.body as Record<string, unknown>)?.password || '');
    if (password.length < 6) {
      res.status(400).json({error: 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak'});
      return;
    }
    store.adminAuthHash = hashPassword(password);
    saveDb();
    const token = createSessionToken();
    res.status(201).json({token});
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const store = loadDb();
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const password = String((req.body as Record<string, unknown>)?.password || '');
    if (!envPass && !store.adminAuthHash) {
      res.status(400).json({error: 'Avval admin parolini o‘rnating'});
      return;
    }
    let valid = false;
    if (envPass) {
      valid = verifyEnvPasscode(password, envPass);
    } else if (store.adminAuthHash) {
      valid = verifyPasswordHash(password, store.adminAuthHash);
    }
    if (!valid) {
      res.status(401).json({error: 'Parol noto‘g‘ri'});
      return;
    }
    const token = createSessionToken();
    res.json({token});
  });

  // Protected Admin CRM Routes
  app.get('/api/admin/bootstrap', requireAdminAuth, (_req, res) => {
    const store = loadDb();
    res.json({
      orders: store.orders,
      customers: store.customers,
      products: [...store.products].sort((a, b) => a.sortOrder - b.sortOrder),
      couriers: store.couriers,
      stats: computeAdminStats(),
      botStatus: getBotStatus(),
      botLogs: store.botLogs,
      pairingCode: getActivePairingCode(),
    });
  });

  app.post('/api/admin/orders', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const customerName = String(body.customerName || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const district = String(body.district || '').trim();
      const address = String(body.address || '').trim();
      const telegramUsername = body.telegramUsername
        ? String(body.telegramUsername).trim()
        : undefined;
      const notes = body.notes ? String(body.notes).trim() : '';
      const paymentMethodRaw = String(body.paymentMethod || 'cash') as PaymentMethod;
      const paymentMethod: PaymentMethod = VALID_PAYMENTS.includes(paymentMethodRaw)
        ? paymentMethodRaw
        : 'cash';

      if (customerName.length < 2 || customerPhone.replace(/\D/g, '').length < 9) {
        res.status(400).json({error: 'Mijoz ismi va telefon raqamini kiriting'});
        return;
      }
      const rawItems = Array.isArray(body.items) ? body.items : [];
      const items = rawItems
        .map((item) => ({
          productId: String((item as Record<string, unknown>)?.productId || ''),
          quantity: Number((item as Record<string, unknown>)?.quantity || 1),
        }))
        .filter((i) => i.productId && i.quantity > 0);

      if (items.length === 0) {
        res.status(400).json({error: 'Kamida bitta mahsulot tanlang'});
        return;
      }

      const order = createOrderRecord({
        customerName,
        customerPhone,
        telegramUsername,
        district: district || 'Toshkent',
        address: address || district || 'Toshkent',
        paymentMethod,
        notes,
        items,
        source: 'crm',
      });

      wsHub.broadcastOrderCreated(order);
      await notifyOrderCreated(order);
      res.status(201).json({order});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Xatolik yuz berdi';
      res.status(400).json({error: msg});
    }
  });

  app.patch('/api/admin/orders/:id', requireAdminAuth, async (req, res) => {
    const store = loadDb();
    const body = req.body as Record<string, unknown>;
    const statusRaw = body.status !== undefined ? String(body.status) : undefined;
    if (statusRaw !== undefined && !VALID_STATUSES.includes(statusRaw as OrderStatus)) {
      res.status(400).json({error: 'Noto‘g‘ri buyurtma holati'});
      return;
    }

    const existingOrder = store.orders.find(
      (o) => o.id === req.params.id || o.orderCode === req.params.id,
    );
    if (
      existingOrder &&
      existingOrder.paymentMethod === 'card' &&
      existingOrder.status === 'new' &&
      (statusRaw === 'delivering' || statusRaw === 'delivered')
    ) {
      res.status(400).json({
        error: 'Karta orqali to‘lov qilingan buyurtmani yetkazishdan oldin chekni tasdiqlang!',
      });
      return;
    }

    const updated = updateOrderRecord(
      req.params.id,
      {
        status: statusRaw as OrderStatus | undefined,
        courierId:
          body.courierId === null
            ? null
            : body.courierId !== undefined
              ? String(body.courierId)
              : undefined,
        notes: body.notes !== undefined ? String(body.notes) : undefined,
      },
      'Admin CRM',
    );

    if (!updated) {
      res.status(404).json({error: 'Buyurtma topilmadi'});
      return;
    }

    wsHub.broadcastOrderUpdated(updated);
    if (statusRaw) {
      const log = addBotLog({
        bot: 'sync',
        direction: 'out',
        summary: `CRM da ${updated.orderCode} holati "${getStatusLabelUz(updated.status)}" ga o‘zgardi → Sayt va Botga uzatildi`,
        orderCode: updated.orderCode,
      });
      wsHub.broadcastBotLog(log);
      await notifyOrderStatusChanged(updated, 'Admin CRM');
    }

    res.json({order: updated});
  });

  // Products CRUD
  app.post('/api/admin/products', requireAdminAuth, (req, res) => {
    const store = loadDb();
    const body = req.body as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const subtitle = String(body.subtitle || '').trim();
    const description = String(body.description || '').trim();
    const volume = String(body.volume || '').trim();
    const price = Math.max(1000, Number(body.price) || 0);
    const categoryRaw = String(body.category || '19l') as ProductCategory;
    const category = VALID_CATEGORIES.includes(categoryRaw) ? categoryRaw : '19l';
    const imageUrl = String(body.imageUrl || '').trim();

    if (name.length < 2) {
      res.status(400).json({error: 'Mahsulot nomini kiriting'});
      return;
    }
    if (imageUrl && !imageUrl.startsWith('/') && !imageUrl.startsWith('https://')) {
      res.status(400).json({error: 'Rasm manzili noto‘g‘ri'});
      return;
    }

    const stockQuantity = Math.max(0, Math.floor(Number(body.stockQuantity) ?? 50));

    const newProduct = {
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      name,
      subtitle: subtitle || 'Toza ichimlik suvi',
      description: description || 'Sifatli suv yetkazib berish mahsuloti.',
      volume: volume || '19 Litr',
      price,
      stockQuantity,
      category,
      imageUrl,
      inStock: body.inStock !== false && stockQuantity > 0,
      featured: Boolean(body.featured),
      sortOrder: store.products.length + 1,
    };

    store.products.push(newProduct);
    saveDb();
    wsHub.broadcastProductsUpdated();
    res.status(201).json({product: newProduct});
  });

  app.patch('/api/admin/products/:id', requireAdminAuth, (req, res) => {
    const store = loadDb();
    const prod = store.products.find((p) => p.id === req.params.id);
    if (!prod) {
      res.status(404).json({error: 'Mahsulot topilmadi'});
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (body.name !== undefined) prod.name = String(body.name).trim();
    if (body.subtitle !== undefined) prod.subtitle = String(body.subtitle).trim();
    if (body.description !== undefined) prod.description = String(body.description).trim();
    if (body.volume !== undefined) prod.volume = String(body.volume).trim();
    if (body.price !== undefined) prod.price = Math.max(1000, Number(body.price) || prod.price);
    if (body.stockQuantity !== undefined) {
      prod.stockQuantity = Math.max(0, Math.floor(Number(body.stockQuantity) || 0));
      prod.inStock = prod.stockQuantity > 0;
    }
    if (body.inStock !== undefined) prod.inStock = Boolean(body.inStock);
    if (body.featured !== undefined) prod.featured = Boolean(body.featured);
    saveDb();
    wsHub.broadcastProductsUpdated();
    res.json({product: prod});
  });

  // Secure authenticated proxy for Telegram receipt photo/document
  app.get('/api/admin/orders/:id/receipt', requireAdminAuth, async (req, res) => {
    const store = loadDb();
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order || !order.receiptFileId) {
      res.status(404).json({error: 'Chek topilmadi'});
      return;
    }
    const token = getCustomerToken();
    if (!token) {
      res.status(400).json({error: 'Zakazchi bot tokeni ulanmagan'});
      return;
    }
    const fileMeta = await callTelegram(token, 'getFile', {file_id: order.receiptFileId});
    const filePath = (fileMeta.result as {file_path?: string} | undefined)?.file_path;
    if (!fileMeta.ok || !filePath) {
      res.status(404).json({error: 'Telegram fayli topilmadi'});
      return;
    }
    const upstream = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!upstream.ok) {
      res.status(502).json({error: 'Chekni yuklab bo‘lmadi'});
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.send(buf);
  });

  app.delete('/api/admin/products/:id', requireAdminAuth, (req, res) => {
    const store = loadDb();
    const idx = store.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Mahsulot topilmadi'});
      return;
    }
    store.products.splice(idx, 1);
    saveDb();
    wsHub.broadcastProductsUpdated();
    res.json({ok: true});
  });

  // Couriers
  app.post('/api/admin/couriers', requireAdminAuth, (req, res) => {
    const store = loadDb();
    const body = req.body as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const vehicle = String(body.vehicle || '').trim();
    const zone = String(body.zone || '').trim();
    if (name.length < 2 || phone.length < 7) {
      res.status(400).json({error: 'Kuryer ismi va telefon raqamini kiriting'});
      return;
    }
    const courier = {
      id: `cour-${crypto.randomUUID().slice(0, 8)}`,
      name,
      phone,
      vehicle: vehicle || 'Damas',
      zone: zone || 'Toshkent',
      active: true,
    };
    store.couriers.push(courier);
    saveDb();
    wsHub.broadcastCouriersUpdated();
    res.status(201).json({courier});
  });

  app.patch('/api/admin/couriers/:id', requireAdminAuth, (req, res) => {
    const store = loadDb();
    const courier = store.couriers.find((c) => c.id === req.params.id);
    if (!courier) {
      res.status(404).json({error: 'Kuryer topilmadi'});
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (body.active !== undefined) courier.active = Boolean(body.active);
    if (body.zone !== undefined) courier.zone = String(body.zone).trim();
    if (body.vehicle !== undefined) courier.vehicle = String(body.vehicle).trim();
    saveDb();
    wsHub.broadcastCouriersUpdated();
    res.json({courier});
  });

  // Customers CRM Notes
  app.patch('/api/admin/customers/:id', requireAdminAuth, (req, res) => {
    const store = loadDb();
    const customer = store.customers.find((c) => c.id === req.params.id);
    if (!customer) {
      res.status(404).json({error: 'Mijoz topilmadi'});
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (body.notes !== undefined) customer.notes = String(body.notes).trim();
    saveDb();
    res.json({customer});
  });

  // Telegram Bot Configuration & Live Testing
  app.post('/api/admin/bots/config', requireAdminAuth, async (req, res) => {
    const store = loadDb();
    const body = req.body as Record<string, unknown>;

    if (typeof body.customerBotToken === 'string') {
      const val = body.customerBotToken.trim();
      if (val === '__CLEAR__') {
        store.botConfig.customerBotToken = '';
        store.botConfig.customerBotUsername = undefined;
      } else if (val && !val.includes('••••')) {
        store.botConfig.customerBotToken = val;
      }
    }

    if (typeof body.adminBotToken === 'string') {
      const val = body.adminBotToken.trim();
      if (val === '__CLEAR__') {
        store.botConfig.adminBotToken = '';
        store.botConfig.adminBotUsername = undefined;
      } else if (val && !val.includes('••••')) {
        store.botConfig.adminBotToken = val;
      }
    }

    if (Array.isArray(body.adminChatIds)) {
      store.botConfig.adminChatIds = body.adminChatIds
        .map((id) => String(id).trim())
        .filter((id) => /^-?\d+$/.test(id));
    }

    if (typeof body.paymentCardNumber === 'string' && body.paymentCardNumber.trim()) {
      store.botConfig.paymentCardNumber = body.paymentCardNumber.trim();
    }
    if (typeof body.paymentCardHolder === 'string' && body.paymentCardHolder.trim()) {
      store.botConfig.paymentCardHolder = body.paymentCardHolder.trim();
    }
    if (typeof body.customerBotBio === 'string' && body.customerBotBio.trim()) {
      store.botConfig.customerBotBio = body.customerBotBio.trim();
    }

    saveDb();
    const botStatus = await restartTelegramBots();
    await syncCustomerBotProfile();
    const log = addBotLog({
      bot: 'sync',
      direction: 'out',
      summary: 'Telegram bot, karta va bio sozlamalari yangilandi',
    });
    wsHub.broadcastBotLog(log);
    res.json({botStatus});
  });

  app.post('/api/admin/bots/pair-code', requireAdminAuth, (_req, res) => {
    const pairing = generateAdminPairingCode();
    res.json({pairingCode: pairing});
  });

  app.post('/api/admin/bots/test', requireAdminAuth, async (_req, res) => {
    const result = await sendTestMessageToAdminBot();
    if (!result.ok) {
      res.status(400).json({error: result.error || 'Test xabar yuborilmadi'});
      return;
    }
    const log = addBotLog({
      bot: 'admin',
      direction: 'out',
      summary: 'Admin botiga test xabar muvaffaqiyatli yuborildi',
    });
    wsHub.broadcastBotLog(log);
    res.json({ok: true});
  });

  // Interactive Bot Flow Tester (uses the exact server Telegram engine)
  app.post('/api/admin/bots/test-customer-order', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const customerName = String(body.customerName || 'Telegram Mijoz').trim();
      const customerPhone = String(body.customerPhone || '+998 90 555 22 11').trim();
      const address = String(body.address || 'Chilonzor 5-kvartal, 12-uy').trim();
      const productId = String(body.productId || 'prod-19l-buloq');
      const quantity = Math.max(1, Math.min(50, Number(body.quantity) || 2));

      const order = createOrderRecord({
        customerName,
        customerPhone,
        telegramChatId: `tg-test-${Date.now()}`,
        telegramUsername: 'telegram_mijoz',
        district: address.split(',')[0]?.trim() || 'Chilonzor',
        address,
        paymentMethod: 'cash',
        notes: 'Zakazchi boti sinov buyurtmasi',
        items: [{productId, quantity}],
        source: 'customer_bot',
      });

      wsHub.broadcastOrderCreated(order);
      const log = addBotLog({
        bot: 'customer',
        direction: 'in',
        summary: `Zakazchi botidan ${order.orderCode} buyurtma keldi → Sayt va Admin botga uzatildi`,
        orderCode: order.orderCode,
      });
      wsHub.broadcastBotLog(log);
      await notifyOrderCreated(order);

      res.status(201).json({order});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Xatolik';
      res.status(400).json({error: msg});
    }
  });

  app.post('/api/admin/bots/test-admin-action', requireAdminAuth, async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const orderId = String(body.orderId || '');
    const status = String(body.status || 'confirmed') as OrderStatus;
    if (!orderId || !VALID_STATUSES.includes(status)) {
      res.status(400).json({error: 'Buyurtma yoki holat noto‘g‘ri'});
      return;
    }
    const result = await processAdminBotUpdate(
      {
        update_id: Date.now(),
        callback_query: {
          id: `sim-${Date.now()}`,
          from: {id: 1, first_name: 'Admin'},
          data: `status:${orderId}:${status}`,
        },
      },
      {captureReplies: true},
    );
    res.json({ok: true, replies: result.replies});
  });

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
