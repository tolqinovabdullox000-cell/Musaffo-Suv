import {useEffect, useState} from 'react';
import {
  Bot,
  CheckCircle2,
  CreditCard,
  KeyRound,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {BotLogEntry, BotStatusInfo, Order, Product} from '../types.ts';
import {formatClockTime, getStatusMeta} from '../utils/format.ts';

interface AdminBotsPanelProps {
  authToken: string;
  botStatus: BotStatusInfo | null;
  botLogs: BotLogEntry[];
  pairingCode: {code: string; expiresAt: number} | null;
  products: Product[];
  orders: Order[];
  onBotStatusUpdated: (status: BotStatusInfo) => void;
  onPairingCodeGenerated: (pairing: {code: string; expiresAt: number}) => void;
}

export function AdminBotsPanel({
  authToken,
  botStatus,
  botLogs,
  pairingCode,
  products,
  orders,
  onBotStatusUpdated,
  onPairingCodeGenerated,
}: AdminBotsPanelProps) {
  const [customerToken, setCustomerToken] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const [chatIdsText, setChatIdsText] = useState(
    botStatus?.adminBot.registeredChatIds.join(', ') || '',
  );
  const [cardNumber, setCardNumber] = useState(botStatus?.paymentCardNumber || '');
  const [cardHolder, setCardHolder] = useState(botStatus?.paymentCardHolder || '');
  const [botBio, setBotBio] = useState(botStatus?.customerBotBio || '');

  const [saving, setSaving] = useState(false);
  const [testingMsg, setTestingMsg] = useState(false);
  const [simulatingBotOrder, setSimulatingBotOrder] = useState(false);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  useEffect(() => {
    if (!botStatus) return;
    setChatIdsText((prev) => prev || botStatus.adminBot.registeredChatIds.join(', '));
    setCardNumber((prev) => prev || botStatus.paymentCardNumber);
    setCardHolder((prev) => prev || botStatus.paymentCardHolder);
    setBotBio((prev) => prev || botStatus.customerBotBio);
  }, [botStatus]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const adminChatIds = chatIdsText
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: Record<string, unknown> = {
        adminChatIds,
        paymentCardNumber: cardNumber.trim(),
        paymentCardHolder: cardHolder.trim(),
        customerBotBio: botBio.trim(),
      };
      if (customerToken.trim()) payload.customerBotToken = customerToken.trim();
      if (adminToken.trim()) payload.adminBotToken = adminToken.trim();

      const res = await fetch('/api/admin/bots/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {botStatus?: BotStatusInfo; error?: string};
      if (!res.ok || !data.botStatus) {
        setFeedback({type: 'err', text: data.error || 'Sozlamalarni saqlashda xatolik'});
        return;
      }
      onBotStatusUpdated(data.botStatus);
      setCustomerToken('');
      setAdminToken('');
      setFeedback({
        type: 'ok',
        text: 'Bot tokenlari, karta raqami va Telegram Bio muvaffaqiyatli saqlandi.',
      });
    } catch {
      setFeedback({type: 'err', text: 'Server bilan aloqa xatosi'});
    } finally {
      setSaving(false);
    }
  };

  const handleClearBot = async (which: 'customer' | 'admin') => {
    setSaving(true);
    setFeedback(null);
    try {
      const payload =
        which === 'customer' ? {customerBotToken: '__CLEAR__'} : {adminBotToken: '__CLEAR__'};
      const res = await fetch('/api/admin/bots/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {botStatus?: BotStatusInfo};
      if (res.ok && data.botStatus) {
        onBotStatusUpdated(data.botStatus);
        setFeedback({type: 'ok', text: 'Bot tokeni uzildi.'});
      }
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePairing = async () => {
    const res = await fetch('/api/admin/bots/pair-code', {
      method: 'POST',
      headers: {Authorization: `Bearer ${authToken}`},
    });
    if (res.ok) {
      const data = (await res.json()) as {pairingCode: {code: string; expiresAt: number}};
      onPairingCodeGenerated(data.pairingCode);
    }
  };

  const handleTestAdminMessage = async () => {
    setTestingMsg(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/bots/test', {
        method: 'POST',
        headers: {Authorization: `Bearer ${authToken}`},
      });
      const data = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok) {
        setFeedback({type: 'err', text: data.error || 'Test xabar yuborilmadi'});
        return;
      }
      setFeedback({type: 'ok', text: 'Admin botiga test xabar yuborildi!'});
    } finally {
      setTestingMsg(false);
    }
  };

  const handleTestCustomerBotOrder = async () => {
    setSimulatingBotOrder(true);
    setFeedback(null);
    try {
      const firstProd = products.find((p) => p.inStock) || products[0];
      const res = await fetch('/api/admin/bots/test-customer-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          customerName: 'Bot Sinov Mijoz',
          customerPhone: '+998 90 555 44 33',
          address: 'Yunusobod 7-mavze, 18-uy',
          productId: firstProd?.id,
          quantity: 2,
        }),
      });
      const data = (await res.json()) as {order?: Order; error?: string};
      if (res.ok && data.order) {
        setFeedback({
          type: 'ok',
          text: `Zakazchi botidan #${data.order.orderCode} sinov buyurtmasi yaratildi. CRM va Ombor hisoboti darhol yangilandi!`,
        });
      } else {
        setFeedback({type: 'err', text: data.error || 'Xatolik'});
      }
    } finally {
      setSimulatingBotOrder(false);
    }
  };

  const latestActiveOrder = orders.find(
    (o) => o.status === 'new' || o.status === 'confirmed' || o.status === 'delivering',
  );

  const handleTestAdminCallback = async () => {
    if (!latestActiveOrder) return;
    const nextStatus =
      latestActiveOrder.status === 'new'
        ? 'confirmed'
        : latestActiveOrder.status === 'confirmed'
          ? 'delivering'
          : 'delivered';
    const res = await fetch('/api/admin/bots/test-admin-action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({orderId: latestActiveOrder.id, status: nextStatus}),
    });
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: `Admin boti orqali #${latestActiveOrder.orderCode} holati "${getStatusMeta(nextStatus).label}" ga o‘zgartirildi.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Two-Bot Configuration Form */}
      <form onSubmit={handleSaveConfig} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Customer Bot Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#183d66] dark:bg-[#081e36]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  1. Zakazchi Boti (Mijozlar uchun)
                </h3>
                <p className="text-xs text-slate-500 dark:text-sky-300/65">
                  Naqd / Karta tanlovi · Chek talab qiladi · Telegram Bio bilan
                </p>
              </div>
            </div>

            <span
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                botStatus?.customerBot.connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-200/75'
              }`}
            >
              {botStatus?.customerBot.connected
                ? `Faol: @${botStatus.customerBot.username}`
                : botStatus?.customerBot.configured
                  ? 'Xatolik'
                  : 'Ulanmagan'}
            </span>
          </div>

          {botStatus?.customerBot.error && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
              {botStatus.customerBot.error}
            </p>
          )}

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-sky-200">
                Zakazchi Bot API Token (BotFather)
              </label>
              <input
                type="password"
                value={customerToken}
                onChange={(e) => setCustomerToken(e.target.value)}
                placeholder={
                  botStatus?.customerBot.maskedToken || 'Masalan: 7482910412:AAH...'
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
              />
              {botStatus?.customerBot.configured && (
                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-sky-300/65">
                  <span>Saqlangan token: {botStatus.customerBot.maskedToken}</span>
                  <button
                    type="button"
                    onClick={() => handleClearBot('customer')}
                    className="text-rose-600 hover:underline cursor-pointer dark:text-rose-300"
                  >
                    Uzish
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-sky-200">
                Bot Telegram Bio (Profil tavsifi, max 120 belgi)
              </label>
              <textarea
                rows={2}
                maxLength={120}
                value={botBio}
                onChange={(e) => setBotBio(e.target.value)}
                placeholder="🏔 Chotqol tog‘ buloqlaridan toza 19L ichimlik suvi..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
              />
              <p className="mt-1 text-[11px] text-slate-400 dark:text-sky-300/55">
                Saqlanganda Telegramdagi bot Bio va Tavsifi avtomatik yangilanadi.
              </p>
            </div>
          </div>
        </div>

        {/* Admin Bot Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#183d66] dark:bg-[#081e36]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-900 text-white dark:border-sky-500/35 dark:bg-sky-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  2. Admin Boti (Operator va Kuryerlar)
                </h3>
                <p className="text-xs text-slate-500 dark:text-sky-300/65">
                  Buyurtmalar + To‘lov cheklari shu botga tushadi
                </p>
              </div>
            </div>

            <span
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                botStatus?.adminBot.connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-200/75'
              }`}
            >
              {botStatus?.adminBot.connected
                ? `Faol: @${botStatus.adminBot.username}`
                : botStatus?.adminBot.configured
                  ? 'Xatolik'
                  : 'Ulanmagan'}
            </span>
          </div>

          {botStatus?.adminBot.error && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
              {botStatus.adminBot.error}
            </p>
          )}

          <div className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-sky-200">
                Admin Bot API Token (BotFather)
              </label>
              <input
                type="password"
                value={adminToken}
                onChange={(e) => setAdminToken(e.target.value)}
                placeholder={
                  botStatus?.adminBot.maskedToken || 'Masalan: 7190441200:AAF...'
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
              />
              {botStatus?.adminBot.configured && (
                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-sky-300/65">
                  <span>Saqlangan token: {botStatus.adminBot.maskedToken}</span>
                  <button
                    type="button"
                    onClick={() => handleClearBot('admin')}
                    className="text-rose-600 hover:underline cursor-pointer dark:text-rose-300"
                  >
                    Uzish
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-sky-200">
                Admin Telegram Chat ID lar (vergul bilan)
              </label>
              <input
                type="text"
                value={chatIdsText}
                onChange={(e) => setChatIdsText(e.target.value)}
                placeholder="Masalan: 123456789, 987654321"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-[#143457]">
            <button
              type="button"
              onClick={handleGeneratePairing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-[#1c4673] dark:text-sky-100 dark:hover:bg-[#0c2845]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Telegramdan bog‘lash kodi olish</span>
            </button>
            {pairingCode && (
              <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                Botga yuboring: /pair {pairingCode.code}
              </span>
            )}
          </div>
        </div>

        {/* Card Payment Settings */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-[#183d66] dark:bg-[#081e36]">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-sky-700 dark:text-sky-300" />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Karta orqali to‘lov sozlamalari (Zakazchi botida chiqadi)
              </h3>
              <p className="text-xs text-slate-500 dark:text-sky-300/65">
                Mijoz «Karta orqali» ni tanlasa ushbu karta raqami chiqadi va chek yuborishni
                talab qiladi (cheksiz zakaz qabul qilinmaydi). Chek Admin botida tasdiqlangach
                yetkazishga chiqariladi.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-sky-200">
                Karta raqami (Uzcard / Humo)
              </label>
              <input
                type="text"
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="8600 0609 4412 8890"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-sky-200">
                Karta egasi (F.I.Sh yoki MChJ)
              </label>
              <input
                type="text"
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                placeholder="MUSAFFO SUV MCHJ"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:focus:border-sky-400"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4 lg:col-span-2 dark:border-[#183d66] dark:bg-[#081e36]">
          <p className="text-xs text-slate-600 dark:text-sky-200/75">
            Saqlash tugmasini bosgach ikkala bot ham yangilanadi va zakazchi botining Bio matni
            Telegramda darhol o‘zgaradi.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTestAdminMessage}
              disabled={testingMsg || !botStatus?.adminBot.connected}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-[#1c4673] dark:text-sky-100 dark:hover:bg-[#0c2845]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{testingMsg ? 'Yuborilmoqda...' : 'Admin botga test xabar'}</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />
              <span>{saving ? 'Saqlanmoqda...' : 'Saqlash va Botlarni Ulash'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Two-way Sync Verification & Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-[#183d66] dark:bg-[#081e36]">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Sinxronizatsiyani tekshirish
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-sky-200/75">
            Bot mexanizmi orqali buyurtma yaratib, CRM va Ombor hisoboti bilan almashinuvni
            tekshiring.
          </p>

          <div className="mt-5 space-y-3">
            <button
              type="button"
              onClick={handleTestCustomerBotOrder}
              disabled={simulatingBotOrder}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-100 dark:hover:bg-[#0c2845]"
            >
              <span>1. Zakazchi botidan sinov zakaz yuborish</span>
              <Send className="h-4 w-4 text-sky-700 dark:text-sky-300" />
            </button>

            <button
              type="button"
              onClick={handleTestAdminCallback}
              disabled={!latestActiveOrder}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50 cursor-pointer dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-100 dark:hover:bg-[#0c2845]"
            >
              <span>
                2. Admin botida holatni o‘zgartirish (
                {latestActiveOrder ? `#${latestActiveOrder.orderCode}` : 'Faol zakaz yo‘q'})
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7 dark:border-[#183d66] dark:bg-[#081e36]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#183d66]">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-slate-500 dark:text-sky-300/70" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Jonli Sinxronizatsiya Jurnali
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-sky-300/65">
              {botLogs.length} ta yozuv
            </span>
          </div>

          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-[#143457]">
            {botLogs.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500 dark:text-sky-300/65">
                Hozircha yozuvlar yo‘q
              </p>
            ) : (
              botLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-sky-300/65">
                      <span className="font-semibold text-slate-800 dark:text-sky-100">
                        {log.bot === 'customer'
                          ? 'Zakazchi Bot'
                          : log.bot === 'admin'
                            ? 'Admin Bot'
                            : 'CRM ↔ Bot'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{log.direction === 'in' ? 'Kiruvchi' : 'Chiquvchi'}</span>
                      {log.orderCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-sky-700 dark:text-sky-300">
                            #{log.orderCode}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-0.5 text-slate-700 dark:text-sky-200/85">{log.summary}</p>
                  </div>
                  <span className="font-mono text-slate-400 tabular-nums shrink-0 dark:text-sky-300/50">
                    {formatClockTime(log.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
