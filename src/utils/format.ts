import type {OrderSource, OrderStatus, PaymentMethod} from '../types.ts';

export const TASHKENT_DISTRICTS = [
  'Chilonzor',
  'Yunusobod',
  'Mirzo Ulug‘bek',
  'Yakkasaroy',
  'Shayxontohur',
  'Olmazor',
  'Sergeli',
  'Uchtepa',
  'Yashnobod',
  'Mirobod',
  'Bektemir',
  'Yangihayot',
];

export function formatSum(amount: number): string {
  return `${Math.round(amount).toLocaleString('uz-UZ').replace(/,/g, ' ')} so‘m`;
}

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Hozirgina';
  if (mins < 60) return `${mins} daq oldin`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} soat oldin`;
  const days = Math.floor(hours / 24);
  return `${days} kun oldin`;
}

export function formatClockTime(isoString: string): string {
  return new Date(isoString).toLocaleTimeString('uz-UZ', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface StatusMeta {
  label: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  stepIndex: number;
}

export function getStatusMeta(status: OrderStatus): StatusMeta {
  switch (status) {
    case 'new':
      return {
        label: 'Yangi',
        textClass: 'text-sky-700 dark:text-sky-300',
        bgClass: 'bg-sky-50 dark:bg-sky-950/60',
        borderClass: 'border-sky-200 dark:border-sky-700/60',
        stepIndex: 0,
      };
    case 'confirmed':
      return {
        label: 'Tasdiqlandi',
        textClass: 'text-indigo-700 dark:text-indigo-300',
        bgClass: 'bg-indigo-50 dark:bg-indigo-950/60',
        borderClass: 'border-indigo-200 dark:border-indigo-700/60',
        stepIndex: 1,
      };
    case 'delivering':
      return {
        label: 'Yo‘lda',
        textClass: 'text-amber-700 dark:text-amber-300',
        bgClass: 'bg-amber-50 dark:bg-amber-950/60',
        borderClass: 'border-amber-200 dark:border-amber-700/60',
        stepIndex: 2,
      };
    case 'delivered':
      return {
        label: 'Yetkazildi',
        textClass: 'text-emerald-700 dark:text-emerald-300',
        bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
        borderClass: 'border-emerald-200 dark:border-emerald-700/60',
        stepIndex: 3,
      };
    case 'cancelled':
      return {
        label: 'Bekor qilindi',
        textClass: 'text-rose-700 dark:text-rose-300',
        bgClass: 'bg-rose-50 dark:bg-rose-950/60',
        borderClass: 'border-rose-200 dark:border-rose-700/60',
        stepIndex: -1,
      };
  }
}

export function getSourceLabel(source: OrderSource): string {
  switch (source) {
    case 'website':
      return 'Sayt';
    case 'customer_bot':
      return 'Zakazchi Bot';
    case 'crm':
      return 'Admin CRM';
  }
}

export function getPaymentLabel(method: PaymentMethod): string {
  switch (method) {
    case 'cash':
      return 'Naqd pul';
    case 'card':
      return 'Karta (Chek bilan)';
    case 'click':
      return 'Click';
    case 'payme':
      return 'Payme';
    case 'terminal':
      return 'Terminal';
  }
}
