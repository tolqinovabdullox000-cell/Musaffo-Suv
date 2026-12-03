export type OrderStatus = 'new' | 'confirmed' | 'delivering' | 'delivered' | 'cancelled';

export type OrderSource = 'website' | 'customer_bot' | 'crm';

export type PaymentMethod = 'cash' | 'card' | 'click' | 'payme' | 'terminal';

export type ProductCategory = '19l' | 'combo' | 'pack' | 'equipment';

export interface Product {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  volume: string;
  price: number;
  oldPrice?: number;
  savingsText?: string;
  bundleIncludes?: string[];
  visualVariant?: string;
  stockQuantity: number;
  category: ProductCategory;
  imageUrl: string;
  inStock: boolean;
  featured: boolean;
  sortOrder: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  at: string;
  by: string;
}

export interface Order {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  telegramChatId?: string;
  telegramUsername?: string;
  district: string;
  address: string;
  paymentMethod: PaymentMethod;
  receiptFileId?: string;
  receiptType?: 'photo' | 'document';
  notes: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  source: OrderSource;
  courierId?: string;
  courierName?: string;
  rating?: number;
  reviewComment?: string;
  adminMessages?: Array<{chatId: string; messageId: number; hasMedia?: boolean}>;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface PublicOrderSummary {
  id: string;
  orderCode: string;
  district: string;
  itemsSummary: string;
  totalQuantity: number;
  totalAmount: number;
  status: OrderStatus;
  source: OrderSource;
  courierName?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  district: string;
  address: string;
  telegramChatId?: string;
  telegramUsername?: string;
  totalOrders: number;
  totalSpent: number;
  lastOrderAt: string;
  notes: string;
}

export interface Courier {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  zone: string;
  active: boolean;
}

export interface BotSingleStatus {
  configured: boolean;
  connected: boolean;
  username?: string;
  maskedToken?: string;
  error?: string;
  mode: 'polling' | 'webhook' | 'idle';
}

export interface BotStatusInfo {
  customerBot: BotSingleStatus;
  adminBot: BotSingleStatus & {
    registeredChatIds: string[];
  };
  paymentCardNumber: string;
  paymentCardHolder: string;
  customerBotBio: string;
}

export interface BotLogEntry {
  id: string;
  bot: 'customer' | 'admin' | 'sync';
  direction: 'in' | 'out';
  summary: string;
  orderCode?: string;
  timestamp: string;
}

export interface ProductDeliveryStat {
  productId: string;
  productName: string;
  volume: string;
  category: ProductCategory;
  inStock: boolean;
  stockQuantity: number;
  deliveringQuantity: number;
  deliveredQuantity: number;
}

export interface AdminStats {
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  totalRevenue: number;
  websiteOrders: number;
  botOrders: number;
  crmOrders: number;
  totalCustomers: number;
  totalStockRemaining: number;
  totalUnitsDelivering: number;
  totalUnitsDelivered: number;
  productStats: ProductDeliveryStat[];
}
