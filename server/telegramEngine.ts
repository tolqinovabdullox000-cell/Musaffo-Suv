import crypto from 'node:crypto';
import {verifyEnvPasscode, verifyPasswordHash} from './auth.ts';
import {
  addBotLog,
  computeAdminStats,
  createOrderRecord,
  DEFAULT_BOT_BIO,
  DEFAULT_CARD_HOLDER,
  DEFAULT_CARD_NUMBER,
  loadDb,
  normalizePhone,
  saveDb,
  updateOrderRecord,
} from './store.ts';
import {wsHub} from './wsHub.ts';
import type {BotStatusInfo, Order, OrderStatus, PaymentMethod} from '../src/types.ts';

interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramPhotoSize {
  file_id: string;
  width: number;
  height: number;
}

interface TelegramDocument {
  file_id: string;
  file_name?: string;
  mime_type?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: {id: number; type: string};
  text?: string;
  caption?: string;
  contact?: {phone_number: string; first_name?: string};
  location?: {latitude: number; longitude: number};
  photo?: TelegramPhotoSize[];
  document?: TelegramDocument;
}

interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

interface CustomerDraftSession {
  step:
    | 'idle'
    | 'choose_product'
    | 'choose_qty'
    | 'enter_phone'
    | 'enter_address'
    | 'choose_payment'
    | 'wait_receipt'
    | 'confirm';
  productId?: string;
  quantity?: number;
  phone?: string;
  address?: string;
  district?: string;
  paymentMethod?: PaymentMethod;
  receiptFileId?: string;
  receiptType?: 'photo' | 'document';
  customerName?: string;
  telegramUsername?: string;
}

const customerSessions = new Map<string, CustomerDraftSession>();

let activePairingCode: {code: string; expiresAt: number} | null = null;

export function generateAdminPairingCode(): {code: string; expiresAt: number} {
  const code = crypto.randomInt(100000, 999999).toString();
  activePairingCode = {
    code,
    expiresAt: Date.now() + 10 * 60_000,
  };
  return activePairingCode;
}

export function getActivePairingCode(): {code: string; expiresAt: number} | null {
  if (!activePairingCode) return null;
  if (activePairingCode.expiresAt < Date.now()) {
    activePairingCode = null;
    return null;
  }
  return activePairingCode;
}

export function getCustomerToken(): string {
  const store = loadDb();
  return store.botConfig.customerBotToken?.trim() || process.env.CUSTOMER_BOT_TOKEN?.trim() || '';
}

function getAdminToken(): string {
  const store = loadDb();
  return store.botConfig.adminBotToken?.trim() || process.env.ADMIN_BOT_TOKEN?.trim() || '';
}

export function getAdminChatIds(): string[] {
  const store = loadDb();
  const envIds = (process.env.ADMIN_CHAT_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const storedIds = store.botConfig.adminChatIds || [];
  return Array.from(new Set([...envIds, ...storedIds]));
}

function getPaymentCardInfo() {
  const store = loadDb();
  return {
    cardNumber: store.botConfig.paymentCardNumber?.trim() || DEFAULT_CARD_NUMBER,
    cardHolder: store.botConfig.paymentCardHolder?.trim() || DEFAULT_CARD_HOLDER,
  };
}

function getCustomerBioText(): string {
  const store = loadDb();
  return store.botConfig.customerBotBio?.trim() || DEFAULT_BOT_BIO;
}

function maskToken(token: string): string | undefined {
  if (!token) return undefined;
  if (token.length <= 10) return '••••••';
  return `${token.slice(0, 6)}••••••${token.slice(-4)}`;
}

function formatSum(amount: number): string {
  return `${amount.toLocaleString('uz-UZ').replace(/,/g, ' ')} so‘m`;
}

export function getStatusLabelUz(status: OrderStatus): string {
  switch (status) {
    case 'new':
      return '🆕 Yangi buyurtma';
    case 'confirmed':
      return '✅ Tasdiqlandi';
    case 'delivering':
      return '🚚 Yo‘lga chiqdi';
    case 'delivered':
      return '✨ Yetkazib berildi';
    case 'cancelled':
      return '❌ Bekor qilindi';
  }
}

export function getSourceLabelUz(source: Order['source']): string {
  switch (source) {
    case 'website':
      return '🌐 Sayt';
    case 'customer_bot':
      return '🤖 Zakazchi Bot';
    case 'crm':
      return '🖥 Admin CRM';
  }
}

function getPaymentLabelUz(method: PaymentMethod): string {
  switch (method) {
    case 'cash':
      return '💵 Naqd pul';
    case 'card':
      return '💳 Karta orqali (Chek ilova qilingan)';
    case 'click':
      return '💳 Click';
    case 'payme':
      return '💳 Payme';
    case 'terminal':
      return '💳 Terminal';
  }
}

interface BotRuntimeState {
  connected: boolean;
  username?: string;
  error?: string;
  mode: 'polling' | 'webhook' | 'idle';
  offset: number;
  abortController?: AbortController;
  timer?: NodeJS.Timeout;
}

const customerState: BotRuntimeState = {connected: false, mode: 'idle', offset: 0};
const adminState: BotRuntimeState = {connected: false, mode: 'idle', offset: 0};

export async function callTelegram(
  token: string,
  method: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ok: boolean; result?: unknown; description?: string}> {
  if (!token) return {ok: false, description: 'Token kiritilmagan'};
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
    const json = (await res.json()) as {ok: boolean; result?: unknown; description?: string};
    return json;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Tarmoq xatosi';
    return {ok: false, description: message};
  }
}

export async function syncCustomerBotProfile(): Promise<void> {
  const token = getCustomerToken();
  if (!token) return;
  const bio = getCustomerBioText();
  const fullDesc = [
    bio,
    '',
    '✨ Nima uchun Musaffo Suv?',
    '• Chotqol tog‘ bulog‘idan tabiiy pH 7.4–7.8 suv',
    '• 45 daqiqada eshigingizgacha bepul yetkazish',
    '• Naqd yoki karta orqali qulay to‘lov',
    '',
    '👇 Buyurtma berish uchun /start tugmasini bosing!',
  ].join('\n');

  await Promise.all([
    callTelegram(token, 'setMyShortDescription', {
      short_description: bio.slice(0, 120),
    }),
    callTelegram(token, 'setMyDescription', {
      description: fullDesc.slice(0, 512),
    }),
    callTelegram(token, 'setMyCommands', {
      commands: [
        {command: 'start', description: '🏠 Bosh menyu'},
        {command: 'order', description: '💧 Suv buyurtma qilish'},
        {command: 'orders', description: '📦 Buyurtmalarim holati'},
        {command: 'about', description: '🏔 Suv sifati va afzalliklar'},
      ],
    }),
  ]);
}

export function getBotStatus(): BotStatusInfo {
  const store = loadDb();
  const cToken = getCustomerToken();
  const aToken = getAdminToken();
  const card = getPaymentCardInfo();
  return {
    customerBot: {
      configured: Boolean(cToken),
      connected: customerState.connected,
      username: customerState.username || store.botConfig.customerBotUsername,
      maskedToken: maskToken(cToken),
      error: customerState.error,
      mode: customerState.mode,
    },
    adminBot: {
      configured: Boolean(aToken),
      connected: adminState.connected,
      username: adminState.username || store.botConfig.adminBotUsername,
      maskedToken: maskToken(aToken),
      error: adminState.error,
      mode: adminState.mode,
      registeredChatIds: getAdminChatIds(),
    },
    paymentCardNumber: card.cardNumber,
    paymentCardHolder: card.cardHolder,
    customerBotBio: getCustomerBioText(),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildAdminOrderMessage(order: Order): {
  text: string;
  reply_markup: {inline_keyboard: Array<Array<{text: string; callback_data: string}>>};
} {
  const itemsText = order.items
    .map((item) => `• ${item.productName} × ${item.quantity} = ${formatSum(item.unitPrice * item.quantity)}`)
    .join('\n');

  const needsCardApproval = order.paymentMethod === 'card' && order.status === 'new';

  const lines = [
    `💧 <b>Buyurtma #${order.orderCode}</b>`,
    needsCardApproval ? `⏳ <b>KARTA TO‘LOVI — CHEK TASDIQLASH KUTILMOQDA</b>` : '',
    `Manba: ${getSourceLabelUz(order.source)}`,
    `Holat: <b>${getStatusLabelUz(order.status)}</b>`,
    ``,
    `👤 Mijoz: <b>${escapeHtml(order.customerName)}</b>`,
    `📞 Telefon: <code>${escapeHtml(order.customerPhone)}</code>`,
    order.telegramUsername ? `✈️ Telegram: @${escapeHtml(order.telegramUsername)}` : '',
    `📍 Manzil: ${escapeHtml(order.district)}, ${escapeHtml(order.address)}`,
    `💳 To‘lov: ${getPaymentLabelUz(order.paymentMethod)}`,
    order.receiptFileId ? `🧾 Chek: Ilova qilingan ✅` : '',
    order.courierName ? `🚚 Kuryer: ${escapeHtml(order.courierName)}` : '',
    order.notes ? `📝 Izoh: ${escapeHtml(order.notes)}` : '',
    ``,
    `<b>Mahsulotlar:</b>`,
    itemsText,
    ``,
    `💰 Jami: <b>${formatSum(order.totalAmount)}</b>`,
  ].filter((l) => l !== '');

  const buttons: Array<Array<{text: string; callback_data: string}>> = [];
  if (needsCardApproval) {
    // Card orders MUST have receipt confirmed by admin before delivery can proceed
    buttons.push([
      {text: '✅ Chekni tasdiqlash', callback_data: `status:${order.id}:confirmed`},
    ]);
    buttons.push([
      {text: '❌ Rad etish / Bekor qilish', callback_data: `status:${order.id}:cancelled`},
    ]);
  } else if (order.status === 'new') {
    buttons.push([
      {text: '✅ Tasdiqlash', callback_data: `status:${order.id}:confirmed`},
      {text: '🚚 Yo‘lga chiqdi', callback_data: `status:${order.id}:delivering`},
    ]);
    buttons.push([
      {text: '✨ Yetkazildi', callback_data: `status:${order.id}:delivered`},
      {text: '❌ Bekor qilish', callback_data: `status:${order.id}:cancelled`},
    ]);
  } else if (order.status === 'confirmed') {
    buttons.push([
      {text: '🚚 Yo‘lga chiqdi', callback_data: `status:${order.id}:delivering`},
      {text: '✨ Yetkazildi', callback_data: `status:${order.id}:delivered`},
    ]);
    buttons.push([{text: '❌ Bekor qilish', callback_data: `status:${order.id}:cancelled`}]);
  } else if (order.status === 'delivering') {
    buttons.push([
      {text: '✨ Yetkazildi', callback_data: `status:${order.id}:delivered`},
      {text: '❌ Bekor qilish', callback_data: `status:${order.id}:cancelled`},
    ]);
  }

  return {
    text: lines.join('\n'),
    reply_markup: {inline_keyboard: buttons},
  };
}

export async function syncAdminBotOrderCards(order: Order): Promise<void> {
  const adminToken = getAdminToken();
  if (!adminToken || !order.adminMessages || order.adminMessages.length === 0) return;

  const msgPayload = buildAdminOrderMessage(order);
  for (const ref of order.adminMessages) {
    if (ref.hasMedia) {
      await callTelegram(adminToken, 'editMessageCaption', {
        chat_id: ref.chatId,
        message_id: ref.messageId,
        caption: msgPayload.text,
        parse_mode: 'HTML',
        reply_markup: msgPayload.reply_markup,
      });
    } else {
      await callTelegram(adminToken, 'editMessageText', {
        chat_id: ref.chatId,
        message_id: ref.messageId,
        text: msgPayload.text,
        parse_mode: 'HTML',
        reply_markup: msgPayload.reply_markup,
      });
    }
  }
}

export async function notifyOrderCreated(order: Order): Promise<void> {
  const adminToken = getAdminToken();
  const adminChatIds = getAdminChatIds();
  const payload = buildAdminOrderMessage(order);

  if (adminToken && adminChatIds.length > 0) {
    const sentRefs: Array<{chatId: string; messageId: number; hasMedia?: boolean}> = [];
    for (const chatId of adminChatIds) {
      if (order.receiptFileId && order.receiptType === 'photo') {
        const res = await callTelegram(adminToken, 'sendPhoto', {
          chat_id: chatId,
          photo: order.receiptFileId,
          caption: payload.text,
          parse_mode: 'HTML',
          reply_markup: payload.reply_markup,
        });
        const msgId = (res.result as {message_id?: number} | undefined)?.message_id;
        if (res.ok && msgId) {
          sentRefs.push({chatId, messageId: msgId, hasMedia: true});
        } else {
          const fallbackRes = await callTelegram(adminToken, 'sendMessage', {
            chat_id: chatId,
            text: payload.text,
            parse_mode: 'HTML',
            reply_markup: payload.reply_markup,
          });
          const fMsgId = (fallbackRes.result as {message_id?: number} | undefined)?.message_id;
          if (fallbackRes.ok && fMsgId) {
            sentRefs.push({chatId, messageId: fMsgId, hasMedia: false});
          }
        }
      } else if (order.receiptFileId && order.receiptType === 'document') {
        await callTelegram(adminToken, 'sendDocument', {
          chat_id: chatId,
          document: order.receiptFileId,
          caption: `🧾 #${order.orderCode} to‘lov cheki`,
        });
        const msgRes = await callTelegram(adminToken, 'sendMessage', {
          chat_id: chatId,
          text: payload.text,
          parse_mode: 'HTML',
          reply_markup: payload.reply_markup,
        });
        const msgId = (msgRes.result as {message_id?: number} | undefined)?.message_id;
        if (msgRes.ok && msgId) {
          sentRefs.push({chatId, messageId: msgId, hasMedia: false});
        }
      } else {
        const msgRes = await callTelegram(adminToken, 'sendMessage', {
          chat_id: chatId,
          text: payload.text,
          parse_mode: 'HTML',
          reply_markup: payload.reply_markup,
        });
        const msgId = (msgRes.result as {message_id?: number} | undefined)?.message_id;
        if (msgRes.ok && msgId) {
          sentRefs.push({chatId, messageId: msgId, hasMedia: false});
        }
      }
    }

    if (sentRefs.length > 0) {
      const store = loadDb();
      const target = store.orders.find((o) => o.id === order.id);
      if (target) {
        target.adminMessages = sentRefs;
        saveDb();
      }
    }

    const log = addBotLog({
      bot: 'admin',
      direction: 'out',
      summary: `${order.orderCode} (${getSourceLabelUz(order.source)}) Admin botiga yuborildi`,
      orderCode: order.orderCode,
    });
    wsHub.broadcastBotLog(log);
  }
}

export async function notifyOrderStatusChanged(order: Order, actorLabel: string): Promise<void> {
  const customerToken = getCustomerToken();
  if (
    customerToken &&
    order.telegramChatId &&
    actorLabel !== 'Mijoz (Zakazchi Bot)'
  ) {
    const customMsg =
      order.status === 'confirmed' && order.paymentMethod === 'card'
        ? `✅ <b>To‘lov chekingiz va #${order.orderCode} buyurtmangiz tasdiqlandi!</b>\nKuryerimiz tez orada yo‘lga chiqadi.`
        : [
            `🔔 <b>Buyurtmangiz holati yangilandi!</b>`,
            ``,
            `📦 Buyurtma: <b>#${order.orderCode}</b>`,
            `📍 Holat: <b>${getStatusLabelUz(order.status)}</b>`,
            order.courierName ? `🚚 Kuryeringiz: <b>${escapeHtml(order.courierName)}</b>` : '',
            order.status === 'delivered'
              ? `\n🙏 Xaridingiz uchun rahmat! Yana suv kerak bo‘lsa, «💧 Suv buyurtma qilish» tugmasini bosing.`
              : '',
          ]
            .filter(Boolean)
            .join('\n');

    await callTelegram(customerToken, 'sendMessage', {
      chat_id: order.telegramChatId,
      text: customMsg,
      parse_mode: 'HTML',
    });
    const log = addBotLog({
      bot: 'customer',
      direction: 'out',
      summary: `${order.orderCode} holati (${getStatusLabelUz(order.status)}) Zakazchi botiga yuborildi`,
      orderCode: order.orderCode,
    });
    wsHub.broadcastBotLog(log);
  }

  await syncAdminBotOrderCards(order);

  const adminToken = getAdminToken();
  const adminChatIds = getAdminChatIds();
  if (adminToken && adminChatIds.length > 0 && actorLabel !== 'Admin Bot') {
    const adminText =
      actorLabel === 'Mijoz (Zakazchi Bot)' && order.status === 'cancelled'
        ? [
            `❌ <b>Mijoz buyurtmani bekor qildi!</b>`,
            `📦 Buyurtma: <b>#${order.orderCode}</b>`,
            `👤 Mijoz: <b>${escapeHtml(order.customerName)}</b> (<code>${escapeHtml(order.customerPhone)}</code>)`,
            `💰 Summa: <b>${formatSum(order.totalAmount)}</b>`,
          ].join('\n')
        : `🔄 <b>#${order.orderCode}</b> holati (${escapeHtml(actorLabel)}) → <b>${getStatusLabelUz(order.status)}</b>`;

    for (const chatId of adminChatIds) {
      await callTelegram(adminToken, 'sendMessage', {
        chat_id: chatId,
        text: adminText,
        parse_mode: 'HTML',
      });
    }
    const log = addBotLog({
      bot: 'admin',
      direction: 'out',
      summary: `${order.orderCode} (${actorLabel}) yangilanishi Admin botiga yuborildi`,
      orderCode: order.orderCode,
    });
    wsHub.broadcastBotLog(log);
  }
}

export async function sendHourlyDeliveredReportToAdminBot(
  autoCompleted: Order[],
): Promise<void> {
  const adminToken = getAdminToken();
  const adminChatIds = getAdminChatIds();
  if (!adminToken || adminChatIds.length === 0) return;

  const store = loadDb();
  const deliveredOrders = store.orders.filter((o) => o.status === 'delivered');
  const activeCount = store.orders.filter(
    (o) => o.status === 'new' || o.status === 'confirmed' || o.status === 'delivering',
  ).length;

  const recentDeliveredLines = deliveredOrders
    .slice(0, 6)
    .map(
      (o) =>
        `• <b>#${o.orderCode}</b> — ${escapeHtml(o.customerName)} — ${formatSum(o.totalAmount)} (✨ Yetkazildi${o.rating ? ` · ★ ${o.rating.toFixed(1)}` : ''})`,
    );

  const lines = [
    `🕐 <b>Soatlik hisobot: Yetkazilgan buyurtmalar</b>`,
    ``,
    autoCompleted.length > 0
      ? `✅ Shu soatda yakunlangan: <b>${autoCompleted.length} ta</b> (${autoCompleted.map((o) => `#${o.orderCode}`).join(', ')})`
      : `✅ Jami yetkazilgan buyurtmalar: <b>${deliveredOrders.length} ta</b>`,
    `🚚 Hozir jarayonda: <b>${activeCount} ta</b>`,
    ``,
    recentDeliveredLines.length > 0 ? `<b>Yetkazilganlar ro‘yxati:</b>` : '',
    ...recentDeliveredLines,
  ].filter(Boolean);

  for (const chatId of adminChatIds) {
    await callTelegram(adminToken, 'sendMessage', {
      chat_id: chatId,
      text: lines.join('\n'),
      parse_mode: 'HTML',
    });
  }

  const log = addBotLog({
    bot: 'admin',
    direction: 'out',
    summary: `Soatlik yetkazilgan buyurtmalar hisoboti (${deliveredOrders.length} ta) Admin botiga yuborildi`,
  });
  wsHub.broadcastBotLog(log);
}

function getCustomerMainKeyboard() {
  return {
    keyboard: [
      [{text: '💧 Suv buyurtma qilish'}, {text: '📦 Mening buyurtmalarim'}],
      [{text: '🏔 Suv sifati haqida'}, {text: '📞 Aloqa va Ish vaqti'}],
    ],
    resize_keyboard: true,
  };
}

async function finalizeCustomerBotOrder(
  chatId: string,
  session: CustomerDraftSession,
  sendReply: (chatId: string, text: string, extra?: Record<string, unknown>) => Promise<void>,
): Promise<void> {
  const store = loadDb();
  const product = store.products.find((p) => p.id === session.productId);
  if (!product || !session.phone || !session.address) {
    await sendReply(chatId, 'Ma’lumotlar to‘liq emas. Iltimos, qaytadan boshlang.', {
      reply_markup: getCustomerMainKeyboard(),
    });
    customerSessions.delete(chatId);
    return;
  }

  if (session.paymentMethod === 'card' && !session.receiptFileId) {
    await sendReply(
      chatId,
      '❌ <b>Cheksiz buyurtma qabul qilinmaydi!</b>\nIltimos, avval to‘lov chekini yuboring yoki naqd to‘lovni tanlang.',
    );
    return;
  }

  const order = createOrderRecord({
    customerName: session.customerName || 'Telegram Mijoz',
    customerPhone: session.phone,
    telegramChatId: chatId,
    telegramUsername: session.telegramUsername,
    district: session.district || 'Toshkent',
    address: session.address,
    paymentMethod: session.paymentMethod || 'cash',
    receiptFileId: session.receiptFileId,
    receiptType: session.receiptType,
    notes:
      session.paymentMethod === 'card'
        ? 'Karta orqali to‘langan · Chek ilova qilingan'
        : 'Zakazchi boti · Naqd to‘lov',
    items: [{productId: product.id, quantity: session.quantity || 1}],
    source: 'customer_bot',
  });

  customerSessions.delete(chatId);
  wsHub.broadcastOrderCreated(order);

  const log = addBotLog({
    bot: 'customer',
    direction: 'in',
    summary: `Zakazchi botidan ${order.orderCode} (${getPaymentLabelUz(order.paymentMethod)}) qabul qilindi`,
    orderCode: order.orderCode,
  });
  wsHub.broadcastBotLog(log);

  await notifyOrderCreated(order);

  await sendReply(
    chatId,
    [
      `🎉 <b>Buyurtmangiz muvaffaqiyatli qabul qilindi!</b>`,
      ``,
      `🔖 Buyurtma kodi: <b>#${order.orderCode}</b>`,
      `💧 Mahsulot: <b>${escapeHtml(product.name)}</b> × ${order.items[0]?.quantity} dona`,
      `💳 To‘lov usuli: ${getPaymentLabelUz(order.paymentMethod)}`,
      `💰 Jami summa: <b>${formatSum(order.totalAmount)}</b>`,
      `📍 Manzil: ${escapeHtml(order.address)}`,
      ``,
      `⏱ Taxminiy yetkazib berish vaqti: <b>45 daqiqa</b>.`,
      `Operator tasdiqlashi va kuryer yo‘lga chiqishi bilan sizga shu botda xabar beramiz!`,
    ].join('\n'),
    {reply_markup: getCustomerMainKeyboard()},
  );
}

export async function processCustomerBotUpdate(
  update: TelegramUpdate,
  options?: {captureReplies?: boolean},
): Promise<{replies: string[]}> {
  const replies: string[] = [];
  const token = getCustomerToken();

  const sendReply = async (
    chatId: string,
    text: string,
    extra?: Record<string, unknown>,
  ) => {
    replies.push(text.replace(/<[^>]+>/g, ''));
    if (!options?.captureReplies && token) {
      await callTelegram(token, 'sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        ...extra,
      });
    }
  };

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat.id || cq.from.id);
    const data = cq.data || '';
    const session = customerSessions.get(chatId) || {step: 'idle'};
    session.customerName =
      [cq.from.first_name, cq.from.last_name].filter(Boolean).join(' ') || 'Telegram Mijoz';
    if (cq.from.username) session.telegramUsername = cq.from.username;

    if (token && !options?.captureReplies) {
      await callTelegram(token, 'answerCallbackQuery', {callback_query_id: cq.id});
    }

    const store = loadDb();

    if (data.startsWith('c_prod:')) {
      const productId = data.slice(7);
      const product = store.products.find((p) => p.id === productId && p.inStock);
      if (!product) {
        await sendReply(chatId, 'Kechirasiz, bu mahsulot hozircha omborda tugagan.');
        return {replies};
      }
      session.step = 'choose_qty';
      session.productId = product.id;
      customerSessions.set(chatId, session);

      await sendReply(
        chatId,
        [
          `💧 Tanlandi: <b>${escapeHtml(product.name)}</b>`,
          `📦 Hajm: ${escapeHtml(product.volume)} · Narx: <b>${formatSum(product.price)}</b>`,
          ``,
          `Nechta dona buyurtma qilmoqchisiz? 👇`,
        ].join('\n'),
        {
          reply_markup: {
            inline_keyboard: [
              [
                {text: '1 dona', callback_data: 'c_qty:1'},
                {text: '2 dona', callback_data: 'c_qty:2'},
                {text: '3 dona', callback_data: 'c_qty:3'},
              ],
              [
                {text: '5 dona', callback_data: 'c_qty:5'},
                {text: '10 dona', callback_data: 'c_qty:10'},
                {text: '❌ Bekor qilish', callback_data: 'c_cancel'},
              ],
            ],
          },
        },
      );
      return {replies};
    }

    if (data.startsWith('c_qty:')) {
      const qty = Math.max(1, Math.min(50, Number(data.slice(6)) || 1));
      session.quantity = qty;
      session.step = 'enter_phone';
      customerSessions.set(chatId, session);

      await sendReply(
        chatId,
        `📞 Ajoyib! Endi kuryer bog‘lanishi uchun telefon raqamingizni yuboring:\n(Masalan: <code>+998 90 123 45 67</code> yoki pastdagi tugmani bosing)`,
        {
          reply_markup: {
            keyboard: [
              [{text: '📱 Raqamni yuborish', request_contact: true}],
              [{text: '❌ Bekor qilish'}],
            ],
            resize_keyboard: true,
            one_time_keyboard: true,
          },
        },
      );
      return {replies};
    }

    if (data === 'c_pay:cash') {
      session.paymentMethod = 'cash';
      session.receiptFileId = undefined;
      session.receiptType = undefined;
      session.step = 'confirm';
      customerSessions.set(chatId, session);

      const product = store.products.find((p) => p.id === session.productId);
      const total = (product?.price || 0) * (session.quantity || 1);

      await sendReply(
        chatId,
        [
          `📋 <b>Buyurtmangizni tekshiring:</b>`,
          ``,
          `💧 Mahsulot: <b>${escapeHtml(product?.name || '')}</b> × ${session.quantity} dona`,
          `📞 Telefon: <code>${escapeHtml(session.phone || '')}</code>`,
          `📍 Manzil: ${escapeHtml(session.address || '')}`,
          `💵 To‘lov: <b>Naqd pul (yetkazib berganda)</b>`,
          `💰 Jami: <b>${formatSum(total)}</b>`,
        ].join('\n'),
        {
          reply_markup: {
            inline_keyboard: [
              [
                {text: '✅ Buyurtmani tasdiqlash', callback_data: 'c_confirm'},
                {text: '❌ Bekor qilish', callback_data: 'c_cancel'},
              ],
            ],
          },
        },
      );
      return {replies};
    }

    if (data === 'c_pay:card') {
      session.paymentMethod = 'card';
      session.step = 'wait_receipt';
      customerSessions.set(chatId, session);

      const product = store.products.find((p) => p.id === session.productId);
      const total = (product?.price || 0) * (session.quantity || 1);
      const card = getPaymentCardInfo();

      await sendReply(
        chatId,
        [
          `💳 <b>Karta orqali to‘lov ma’lumotlari:</b>`,
          ``,
          `Karta raqami: <code>${escapeHtml(card.cardNumber)}</code>`,
          `Karta egasi: <b>${escapeHtml(card.cardHolder)}</b>`,
          `To‘lov summasi: <b>${formatSum(total)}</b>`,
          ``,
          `🧾 <b>To‘lovni amalga oshirgach, chekni (rasm/skrinshot yoki PDF) shu yerga tashlang, iltimos!</b>`,
          `⚠️ <i>Diqqat: Chek yuborilmasa, buyurtma qabul qilinmaydi.</i>`,
        ].join('\n'),
        {
          reply_markup: {
            inline_keyboard: [
              [
                {text: '💵 Naqd pulga o‘tish', callback_data: 'c_pay:cash'},
                {text: '❌ Bekor qilish', callback_data: 'c_cancel'},
              ],
            ],
          },
        },
      );
      return {replies};
    }

    if (data === 'c_confirm') {
      if (session.step !== 'confirm' && session.step !== 'wait_receipt') {
        return {replies};
      }
      await finalizeCustomerBotOrder(chatId, session, sendReply);
      return {replies};
    }

    if (data.startsWith('c_abort_order:')) {
      const orderId = data.slice('c_abort_order:'.length).trim();
      const target = store.orders.find((o) => o.id === orderId);
      const userPhones = Object.entries(store.telegramPhoneMap)
        .filter(([, mappedChatId]) => mappedChatId === chatId)
        .map(([phone]) => phone);

      const isOwner =
        target &&
        (target.telegramChatId === chatId ||
          (cq.from.username &&
            target.telegramUsername?.toLowerCase() === cq.from.username.toLowerCase()) ||
          userPhones.includes(normalizePhone(target.customerPhone)));

      if (!target || !isOwner) {
        await sendReply(chatId, 'Buyurtma topilmadi.', {
          reply_markup: getCustomerMainKeyboard(),
        });
        return {replies};
      }

      if (target.status === 'delivered' || target.status === 'cancelled') {
        await sendReply(
          chatId,
          `ℹ️ <b>#${target.orderCode}</b> buyurtmasi allaqachon yakunlangan yoki bekor qilingan.`,
          {reply_markup: getCustomerMainKeyboard()},
        );
        return {replies};
      }

      const updated = updateOrderRecord(target.id, {status: 'cancelled'}, 'Mijoz (Zakazchi Bot)');
      if (!updated) {
        await sendReply(chatId, 'Buyurtmani bekor qilishda xatolik.', {
          reply_markup: getCustomerMainKeyboard(),
        });
        return {replies};
      }

      wsHub.broadcastOrderUpdated(updated);
      const log = addBotLog({
        bot: 'customer',
        direction: 'in',
        summary: `Mijoz Zakazchi botida #${updated.orderCode} buyurtmasini bekor qildi → Admin bot va panelga uzatildi`,
        orderCode: updated.orderCode,
      });
      wsHub.broadcastBotLog(log);

      await notifyOrderStatusChanged(updated, 'Mijoz (Zakazchi Bot)');

      if (token && !options?.captureReplies && cq.message) {
        await callTelegram(token, 'editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: cq.message.message_id,
          reply_markup: {inline_keyboard: []},
        });
      }

      await sendReply(
        chatId,
        [
          `❌ <b>#${updated.orderCode} buyurtmangiz bekor qilindi.</b>`,
          `Admin bot va boshqaruv panelida ham holat bekor qilindi.`,
          ``,
          `Yana suv buyurtma berish uchun menyudan foydalaning 👇`,
        ].join('\n'),
        {reply_markup: getCustomerMainKeyboard()},
      );
      return {replies};
    }

    if (data === 'c_cancel') {
      customerSessions.delete(chatId);
      await sendReply(chatId, 'Buyurtma bekor qilindi. Kerak bo‘lsa, yana menyudan foydalanishingiz mumkin.', {
        reply_markup: getCustomerMainKeyboard(),
      });
      return {replies};
    }

    return {replies};
  }

  const msg = update.message;
  if (!msg) return {replies};
  const chatId = String(msg.chat.id);
  const text = (msg.text || '').trim();
  const store = loadDb();

  if (msg.from?.username) {
    store.telegramUsernameMap[msg.from.username.toLowerCase()] = chatId;
    saveDb();
  }

  const session = customerSessions.get(chatId) || {step: 'idle'};
  session.customerName =
    [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || 'Telegram Mijoz';
  if (msg.from?.username) session.telegramUsername = msg.from.username;

  if (text.startsWith('/start prod_')) {
    const productId = text.slice('/start prod_'.length).trim();
    const product = store.products.find((p) => p.id === productId && p.inStock);
    if (product) {
      session.step = 'choose_qty';
      session.productId = product.id;
      customerSessions.set(chatId, session);

      await sendReply(
        chatId,
        [
          `Assalomu alaykum, <b>${escapeHtml(session.customerName)}</b>! 👋`,
          ``,
          `💧 Tanlangan mahsulot: <b>${escapeHtml(product.name)}</b>`,
          `💰 Narxi: <b>${formatSum(product.price)}</b> · Bepul yetkazish`,
          ``,
          `Nechta dona buyurtma qilasiz? 👇`,
        ].join('\n'),
        {
          reply_markup: {
            inline_keyboard: [
              [
                {text: '1 dona', callback_data: 'c_qty:1'},
                {text: '2 dona', callback_data: 'c_qty:2'},
                {text: '3 dona', callback_data: 'c_qty:3'},
              ],
              [
                {text: '5 dona', callback_data: 'c_qty:5'},
                {text: '10 dona', callback_data: 'c_qty:10'},
                {text: '❌ Bekor qilish', callback_data: 'c_cancel'},
              ],
            ],
          },
        },
      );
      return {replies};
    }
  }

  if (text === '/start' || text === '/menu' || text === '❌ Bekor qilish') {
    customerSessions.delete(chatId);
    await sendReply(
      chatId,
      [
        `Assalomu alaykum, <b>${escapeHtml(session.customerName)}</b>! 💧`,
        ``,
        `🏔 <b>Musaffo Suv</b> — Chotqol tog‘ buloqlaridan toza ichimlik suvi yetkazib berish xizmatiga xush kelibsiz!`,
        ``,
        `✨ <b>Biz bilan qulay:</b>`,
        `• 45 daqiqada eshigingizgacha bepul yetkazish`,
        `• pH 7.4–7.8 tabiiy mineral muvozanat`,
        `• Naqd yoki karta (chek orqali) qulay to‘lov`,
        ``,
        `Buyurtma berish uchun pastdagi <b>«💧 Suv buyurtma qilish»</b> tugmasini bosing 👇`,
      ].join('\n'),
      {reply_markup: getCustomerMainKeyboard()},
    );
    return {replies};
  }

  if (text === '💧 Suv buyurtma qilish' || text === '/order') {
    const activeProducts = store.products
      .filter((p) => p.inStock && p.stockQuantity > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (activeProducts.length === 0) {
      await sendReply(chatId, 'Hozirda barcha mahsulotlar vaqtincha tugagan. Tez orada yangilanadi.');
      return {replies};
    }
    session.step = 'choose_product';
    customerSessions.set(chatId, session);

    const keyboard = activeProducts.map((p) => [
      {
        text: `${p.category === 'combo' ? '🔥' : '💧'} ${p.name} — ${formatSum(p.price)}`,
        callback_data: `c_prod:${p.id}`,
      },
    ]);

    await sendReply(
      chatId,
      '💧 <b>Katalogimizdan kerakli suv yoki jihozni tanlang:</b>\n<i>Barcha buyurtmalar Toshkent bo‘ylab bepul yetkaziladi.</i>',
      {reply_markup: {inline_keyboard: keyboard}},
    );
    return {replies};
  }

  if (text === '📦 Mening buyurtmalarim' || text === '/orders') {
    const userPhones = Object.entries(store.telegramPhoneMap)
      .filter(([, mappedChatId]) => mappedChatId === chatId)
      .map(([phone]) => phone);

    const myOrders = store.orders
      .filter(
        (o) =>
          o.telegramChatId === chatId ||
          (msg.from?.username &&
            o.telegramUsername?.toLowerCase() === msg.from.username.toLowerCase()) ||
          userPhones.includes(normalizePhone(o.customerPhone)),
      )
      .slice(0, 6);

    if (myOrders.length === 0) {
      await sendReply(
        chatId,
        'Sizda hozircha buyurtmalar yo‘q. Birinchi buyurtmangizni berish uchun <b>«💧 Suv buyurtma qilish»</b> tugmasini bosing!',
        {reply_markup: getCustomerMainKeyboard()},
      );
      return {replies};
    }

    const cancellableOrders = myOrders.filter(
      (o) => o.status === 'new' || o.status === 'confirmed' || o.status === 'delivering',
    );

    const summary = myOrders
      .map(
        (o) =>
          `🔖 <b>#${o.orderCode}</b>\n  Holat: ${getStatusLabelUz(o.status)}\n  To‘lov: ${getPaymentLabelUz(o.paymentMethod)}\n  Manzil: ${escapeHtml(o.address)}\n  Summa: <b>${formatSum(o.totalAmount)}</b>`,
      )
      .join('\n\n');

    if (cancellableOrders.length > 0) {
      // Remove main keyboard buttons cleanly when showing order details & cancel button
      await sendReply(chatId, '📦 <b>Buyurtmalaringiz ma’lumotlari:</b>', {
        reply_markup: {remove_keyboard: true},
      });

      const cancelButtons =
        cancellableOrders.length === 1
          ? [[{text: '❌ Buyurtmani bekor qilish', callback_data: `c_abort_order:${cancellableOrders[0].id}`}]]
          : cancellableOrders.map((o) => [
              {
                text: `❌ Buyurtmani bekor qilish (#${o.orderCode})`,
                callback_data: `c_abort_order:${o.id}`,
              },
            ]);

      await sendReply(
        chatId,
        `${summary}\n\n<i>Asosiy menyuga qaytish uchun /start bosing.</i>`,
        {
          reply_markup: {
            inline_keyboard: cancelButtons,
          },
        },
      );
    } else {
      await sendReply(chatId, `📦 <b>Oxirgi buyurtmalaringiz:</b>\n\n${summary}`, {
        reply_markup: getCustomerMainKeyboard(),
      });
    }
    return {replies};
  }

  if (text === '🏔 Suv sifati haqida' || text === '/about') {
    await sendReply(
      chatId,
      [
        `🏔 <b>Musaffo Suv sifati va afzalliklari</b>`,
        ``,
        `• <b>Manba:</b> Chotqol tog‘ tizmasidagi tabiiy artezian buloq`,
        `• <b>Filtratsiya:</b> 7 bosqichli mexanik, ko‘mir, ozon va UV tozalash`,
        `• <b>Tarkib:</b> pH 7.4–7.8 · Yumshoq mineral balans`,
        `• <b>Idish gigiyenasi:</b> Har bir 19L idish avtomat liniyada 75°C da dezinfeksiya qilinadi`,
        `• <b>Yetkazib berish:</b> Toshkent bo‘ylab 45 daqiqada bepul`,
      ].join('\n'),
    );
    return {replies};
  }

  if (text === '📞 Aloqa va Ish vaqti') {
    await sendReply(
      chatId,
      [
        `📞 <b>Operator va qo‘llab-quvvatlash</b>`,
        ``,
        `Telefon: <code>+998 71 200 45 45</code>`,
        `Ish vaqti: Har kuni 08:00 — 22:00`,
        `Hudud: Toshkent shahrining barcha 12 tumani`,
      ].join('\n'),
    );
    return {replies};
  }

  // Step: waiting for payment receipt photo or document
  if (session.step === 'wait_receipt') {
    const largestPhoto =
      msg.photo && msg.photo.length > 0 ? msg.photo[msg.photo.length - 1] : undefined;
    if (largestPhoto) {
      session.receiptFileId = largestPhoto.file_id;
      session.receiptType = 'photo';
      session.paymentMethod = 'card';
      customerSessions.set(chatId, session);
      await finalizeCustomerBotOrder(chatId, session, sendReply);
      return {replies};
    }

    if (msg.document) {
      session.receiptFileId = msg.document.file_id;
      session.receiptType = 'document';
      session.paymentMethod = 'card';
      customerSessions.set(chatId, session);
      await finalizeCustomerBotOrder(chatId, session, sendReply);
      return {replies};
    }

    // No receipt provided -> explicitly reject and ask for receipt
    const card = getPaymentCardInfo();
    await sendReply(
      chatId,
      [
        `❌ <b>Chek yuborilmadi! Chek bo‘lmasa buyurtma qabul qilinmaydi.</b>`,
        ``,
        `Iltimos, to‘lov chekining <b>rasmini (skrinshotini)</b> yoki <b>PDF faylini</b> shu chatga tashlang.`,
        `Karta raqami: <code>${escapeHtml(card.cardNumber)}</code>`,
      ].join('\n'),
      {
        reply_markup: {
          inline_keyboard: [
            [
              {text: '💵 Naqd pulga o‘tish', callback_data: 'c_pay:cash'},
              {text: '❌ Bekor qilish', callback_data: 'c_cancel'},
            ],
          ],
        },
      },
    );
    return {replies};
  }

  // Step: enter_phone
  if (session.step === 'enter_phone') {
    const phoneRaw = msg.contact?.phone_number || text;
    const norm = normalizePhone(phoneRaw);
    if (norm.length < 9) {
      await sendReply(
        chatId,
        'Iltimos, to‘g‘ri telefon raqamini kiriting (masalan: <code>+998 90 123 45 67</code>).',
      );
      return {replies};
    }
    store.telegramPhoneMap[norm] = chatId;
    saveDb();
    session.phone = phoneRaw;
    session.step = 'enter_address';
    customerSessions.set(chatId, session);
    await sendReply(
      chatId,
      '📍 Endi yetkazib berish manzilini yozing (tuman, ko‘cha, uy va xonadon raqami) yoki lokatsiya yuboring:',
      {
        reply_markup: {
          keyboard: [
            [{text: '📍 Joylashuvni yuborish', request_location: true}],
            [{text: '❌ Bekor qilish'}],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      },
    );
    return {replies};
  }

  // Step: enter_address -> move to choose_payment (Cash vs Card!)
  if (session.step === 'enter_address') {
    const addressText = msg.location
      ? `Lokatsiya: ${msg.location.latitude.toFixed(5)}, ${msg.location.longitude.toFixed(5)}`
      : text;
    if (addressText.length < 4) {
      await sendReply(chatId, 'Iltimos, manzilni batafsilroq kiriting (masalan: Chilonzor 9, 14-uy).');
      return {replies};
    }
    session.address = addressText;
    session.district = addressText.split(',')[0]?.trim() || 'Toshkent';
    session.step = 'choose_payment';
    customerSessions.set(chatId, session);

    const product = store.products.find((p) => p.id === session.productId);
    const total = (product?.price || 0) * (session.quantity || 1);

    await sendReply(
      chatId,
      [
        `💳 <b>To‘lov turini tanlang:</b>`,
        ``,
        `Mahsulot: <b>${escapeHtml(product?.name || '')}</b> × ${session.quantity} dona`,
        `Jami summa: <b>${formatSum(total)}</b>`,
        ``,
        `Qanday usulda to‘lashni xohlaysiz? 👇`,
      ].join('\n'),
      {
        reply_markup: {
          inline_keyboard: [
            [{text: '💵 Naqd pul (yetkazib berganda)', callback_data: 'c_pay:cash'}],
            [{text: '💳 Karta orqali (Click / Payme / Uzcard)', callback_data: 'c_pay:card'}],
            [{text: '❌ Bekor qilish', callback_data: 'c_cancel'}],
          ],
        },
      },
    );
    return {replies};
  }

  await sendReply(chatId, 'Buyurtma berish uchun «💧 Suv buyurtma qilish» tugmasini bosing.', {
    reply_markup: getCustomerMainKeyboard(),
  });
  return {replies};
}

function verifyAdminPasscodeInput(passcode: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return verifyEnvPasscode(passcode, envPass);
  }
  const store = loadDb();
  if (store.adminAuthHash) {
    return verifyPasswordHash(passcode, store.adminAuthHash);
  }
  return false;
}

export async function processAdminBotUpdate(
  update: TelegramUpdate,
  options?: {captureReplies?: boolean},
): Promise<{replies: string[]}> {
  const replies: string[] = [];
  const token = getAdminToken();
  const store = loadDb();

  const sendReply = async (
    chatId: string,
    text: string,
    extra?: Record<string, unknown>,
  ) => {
    replies.push(text.replace(/<[^>]+>/g, ''));
    if (!options?.captureReplies && token) {
      await callTelegram(token, 'sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        ...extra,
      });
    }
  };

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat.id || cq.from.id);
    const adminIds = getAdminChatIds();

    if (!options?.captureReplies && !adminIds.includes(chatId)) {
      if (token) {
        await callTelegram(token, 'answerCallbackQuery', {
          callback_query_id: cq.id,
          text: 'Ruxsat berilmagan. /auth orqali kiring.',
          show_alert: true,
        });
      }
      return {replies};
    }

    const data = cq.data || '';
    if (data.startsWith('status:')) {
      const [, orderId, newStatusRaw] = data.split(':');
      const newStatus = newStatusRaw as OrderStatus;
      const existingOrder = store.orders.find((o) => o.id === orderId || o.orderCode === orderId);
      if (!existingOrder) {
        await sendReply(chatId, 'Buyurtma topilmadi.');
        return {replies};
      }
      if (
        existingOrder.paymentMethod === 'card' &&
        existingOrder.status === 'new' &&
        (newStatus === 'delivering' || newStatus === 'delivered')
      ) {
        if (token && !options?.captureReplies) {
          await callTelegram(token, 'answerCallbackQuery', {
            callback_query_id: cq.id,
            text: '⚠️ Avval karta to‘lovi chekini tasdiqlang!',
            show_alert: true,
          });
        }
        return {replies};
      }

      if (token && !options?.captureReplies) {
        await callTelegram(token, 'answerCallbackQuery', {callback_query_id: cq.id});
      }

      const updated = updateOrderRecord(orderId, {status: newStatus}, 'Admin Bot');
      if (!updated) {
        await sendReply(chatId, 'Buyurtma topilmadi.');
        return {replies};
      }

      wsHub.broadcastOrderUpdated(updated);
      const log = addBotLog({
        bot: 'admin',
        direction: 'in',
        summary: `Admin botida ${updated.orderCode} holati "${getStatusLabelUz(newStatus)}" ga o‘zgardi`,
        orderCode: updated.orderCode,
      });
      wsHub.broadcastBotLog(log);

      await notifyOrderStatusChanged(updated, 'Admin Bot');

      if (token && !options?.captureReplies && cq.message) {
        const msgPayload = buildAdminOrderMessage(updated);
        if (cq.message.photo || cq.message.document) {
          await callTelegram(token, 'editMessageCaption', {
            chat_id: chatId,
            message_id: cq.message.message_id,
            caption: msgPayload.text,
            parse_mode: 'HTML',
            reply_markup: msgPayload.reply_markup,
          });
        } else {
          await callTelegram(token, 'editMessageText', {
            chat_id: chatId,
            message_id: cq.message.message_id,
            text: msgPayload.text,
            parse_mode: 'HTML',
            reply_markup: msgPayload.reply_markup,
          });
        }
      } else {
        await sendReply(
          chatId,
          `✅ #${updated.orderCode} holati yangilandi: ${getStatusLabelUz(newStatus)}`,
        );
      }
    }
    return {replies};
  }

  const msg = update.message;
  if (!msg) return {replies};
  const chatId = String(msg.chat.id);
  const text = (msg.text || '').trim();
  const adminIds = getAdminChatIds();

  if (text.startsWith('/auth ')) {
    const pass = text.slice(6).trim();
    if (verifyAdminPasscodeInput(pass)) {
      if (!store.botConfig.adminChatIds.includes(chatId)) {
        store.botConfig.adminChatIds.push(chatId);
        saveDb();
        wsHub.broadcastBotStatus(getBotStatus());
      }
      await sendReply(
        chatId,
        `✅ Admin tasdiqlandi! Chat ID (<code>${chatId}</code>) ro‘yxatga qo‘shildi.\nEndi zakazchi botidagi barcha buyurtmalar va cheklar shu yerga keladi.`,
      );
    } else {
      await sendReply(chatId, '❌ Admin paroli noto‘g‘ri.');
    }
    return {replies};
  }

  if (text.startsWith('/pair ')) {
    const code = text.slice(6).trim();
    const active = getActivePairingCode();
    if (active && active.code === code) {
      if (!store.botConfig.adminChatIds.includes(chatId)) {
        store.botConfig.adminChatIds.push(chatId);
        saveDb();
        wsHub.broadcastBotStatus(getBotStatus());
      }
      activePairingCode = null;
      await sendReply(
        chatId,
        `✅ Admin Bot muvaffaqiyatli bog‘landi! (Chat ID: <code>${chatId}</code>)`,
      );
    } else {
      await sendReply(chatId, '❌ Bog‘lash kodi noto‘g‘ri yoki muddati tugagan.');
    }
    return {replies};
  }

  const isAuthorized = options?.captureReplies || adminIds.includes(chatId);
  if (!isAuthorized) {
    await sendReply(
      chatId,
      `🔐 Bu Admin boshqaruv boti.\nSizning Chat ID: <code>${chatId}</code>\n\nFaollashtirish uchun Admin Panel parolini yuboring: <code>/auth PAROL</code> yoki Admin Paneldagi bog‘lash kodini yuboring: <code>/pair KOD</code>`,
    );
    return {replies};
  }

  if (text === '/start' || text === '/stats') {
    const stats = computeAdminStats();
    await sendReply(
      chatId,
      [
        `📊 <b>Musaffo Suv — Admin Boti</b>`,
        ``,
        `📦 Jami buyurtmalar: <b>${stats.totalOrders}</b>`,
        `🚚 Faol (jarayonda): <b>${stats.activeOrders}</b>`,
        `✨ Yetkazilgan: <b>${stats.deliveredOrders}</b>`,
        `🏭 Omborda qoldi: <b>${stats.totalStockRemaining} dona</b>`,
        `🔄 Yetkazilmoqda: <b>${stats.totalUnitsDelivering} dona</b>`,
        `💰 Umumiy tushum: <b>${formatSum(stats.totalRevenue)}</b>`,
        ``,
        `Buyruqlar: /orders — Faol buyurtmalar`,
      ].join('\n'),
    );
    return {replies};
  }

  if (text === '/orders') {
    const active = store.orders
      .filter((o) => o.status === 'new' || o.status === 'confirmed' || o.status === 'delivering')
      .slice(0, 5);
    if (active.length === 0) {
      await sendReply(chatId, 'Hozirda faol buyurtmalar yo‘q.');
      return {replies};
    }
    for (const order of active) {
      const payload = buildAdminOrderMessage(order);
      await sendReply(chatId, payload.text, {reply_markup: payload.reply_markup});
    }
    return {replies};
  }

  await sendReply(chatId, 'Mavjud buyruqlar: /orders (faol buyurtmalar) va /stats (ombor va statistika).');
  return {replies};
}

function stopPoller(state: BotRuntimeState): void {
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = undefined;
  }
  if (state.abortController) {
    state.abortController.abort();
    state.abortController = undefined;
  }
  state.connected = false;
  state.mode = 'idle';
}

async function runPollLoop(
  kind: 'customer' | 'admin',
  getToken: () => string,
  state: BotRuntimeState,
  handler: (update: TelegramUpdate) => Promise<unknown>,
): Promise<void> {
  const token = getToken();
  if (!token) {
    stopPoller(state);
    state.error = undefined;
    wsHub.broadcastBotStatus(getBotStatus());
    return;
  }

  const meRes = await callTelegram(token, 'getMe');
  if (!meRes.ok) {
    state.connected = false;
    state.mode = 'idle';
    state.error = meRes.description || 'Token tekshiruvdan o‘tmadi';
    wsHub.broadcastBotStatus(getBotStatus());
    return;
  }

  const me = meRes.result as TelegramUser;
  state.username = me.username;
  state.connected = true;
  state.error = undefined;
  state.mode = 'polling';

  const store = loadDb();
  if (kind === 'customer') {
    store.botConfig.customerBotUsername = me.username;
    saveDb();
    await syncCustomerBotProfile();
  } else {
    store.botConfig.adminBotUsername = me.username;
    saveDb();
  }

  if (process.env.VERCEL) {
    state.mode = 'webhook';
    wsHub.broadcastBotStatus(getBotStatus());
    return;
  }

  await callTelegram(token, 'deleteWebhook', {drop_pending_updates: false});
  wsHub.broadcastBotStatus(getBotStatus());

  const poll = async () => {
    const currentToken = getToken();
    if (!currentToken || currentToken !== token) return;

    state.abortController = new AbortController();
    const res = await callTelegram(
      token,
      'getUpdates',
      {offset: state.offset, timeout: 25},
      state.abortController.signal,
    );

    if (res.ok && Array.isArray(res.result)) {
      state.connected = true;
      state.error = undefined;
      for (const upd of res.result as TelegramUpdate[]) {
        state.offset = Math.max(state.offset, upd.update_id + 1);
        try {
          await handler(upd);
        } catch (err) {
          console.error(`[${kind} bot update error]`, err);
        }
      }
      state.timer = setTimeout(poll, 300);
    } else if (state.abortController?.signal.aborted) {
      return;
    } else {
      state.error = res.description || 'Polling xatosi';
      state.timer = setTimeout(poll, 4000);
    }
  };

  void poll();
}

export async function restartTelegramBots(): Promise<BotStatusInfo> {
  stopPoller(customerState);
  stopPoller(adminState);
  customerState.error = undefined;
  adminState.error = undefined;

  await Promise.all([
    runPollLoop('customer', getCustomerToken, customerState, (u) => processCustomerBotUpdate(u)),
    runPollLoop('admin', getAdminToken, adminState, (u) => processAdminBotUpdate(u)),
  ]);

  const status = getBotStatus();
  wsHub.broadcastBotStatus(status);
  return status;
}

export async function sendTestMessageToAdminBot(): Promise<{ok: boolean; error?: string}> {
  const token = getAdminToken();
  const chatIds = getAdminChatIds();
  if (!token) return {ok: false, error: 'Admin bot tokeni kiritilmagan'};
  if (chatIds.length === 0) {
    return {ok: false, error: 'Kamida bitta Admin Chat ID kiriting yoki botga /pair kodi yuboring'};
  }
  const results = await Promise.all(
    chatIds.map((chatId) =>
      callTelegram(token, 'sendMessage', {
        chat_id: chatId,
        text: '💧 <b>Musaffo Suv</b> — Admin bot aloqasi muvaffaqiyatli tekshirildi!',
        parse_mode: 'HTML',
      }),
    ),
  );
  const failed = results.find((r) => !r.ok);
  if (failed) return {ok: false, error: failed.description || 'Xabar yuborilmadi'};
  return {ok: true};
}
