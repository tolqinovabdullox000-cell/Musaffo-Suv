import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowUpRight,
  Bot,
  Boxes,
  Check,
  Droplets,
  FileImage,
  Lock,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {AdminBotsPanel} from '../components/AdminBotsPanel.tsx';
import {ThemeSwitch} from '../components/ThemeSwitch.tsx';
import {useTheme} from '../hooks/useTheme.ts';
import {useRealtimeSocket} from '../hooks/useWebSocket.ts';
import type {
  AdminStats,
  BotLogEntry,
  BotStatusInfo,
  Courier,
  Customer,
  Order,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
} from '../types.ts';
import {
  formatClockTime,
  formatRelativeTime,
  formatSum,
  getPaymentLabel,
  getSourceLabel,
  getStatusMeta,
  TASHKENT_DISTRICTS,
} from '../utils/format.ts';

type AdminTab = 'orders' | 'inventory' | 'customers' | 'products' | 'couriers' | 'bots';

const ORDER_STATUS_OPTIONS: Array<{value: OrderStatus; label: string}> = [
  {value: 'new', label: 'Yangi'},
  {value: 'confirmed', label: 'Tasdiqlandi'},
  {value: 'delivering', label: 'Yo‘lda'},
  {value: 'delivered', label: 'Yetkazildi'},
  {value: 'cancelled', label: 'Bekor qilindi'},
];

const PLATE_REGION_CODES = [
  '01',
  '10',
  '20',
  '25',
  '30',
  '40',
  '50',
  '60',
  '70',
  '75',
  '80',
  '85',
  '90',
  '95',
];

const COURIER_ZONE_OPTIONS = [
  'Toshkent shahar',
  'Mirzo Ulug‘bek',
  'Chilonzor',
  'Yunusobod',
  'Yakkasaroy',
  'Shayxontohur',
  'Olmazor',
  'Sergeli',
  'Uchtepa',
  'Yashnobod',
  'Mirobod',
  'Bektemir',
  'Yangihayot',
  'Toshkent viloyati',
];

export function AdminPage() {
  const {theme, setTheme} = useTheme();
  // Auth State (token stored strictly in React memory)
  const [authLoading, setAuthLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard State
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [botStatus, setBotStatus] = useState<BotStatusInfo | null>(null);
  const [botLogs, setBotLogs] = useState<BotLogEntry[]>([]);
  const [pairingCode, setPairingCode] = useState<{code: string; expiresAt: number} | null>(null);

  // Orders Filters & Selection
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSourceFilter, setOrderSourceFilter] = useState<'all' | OrderSource>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderActionError, setOrderActionError] = useState<string | null>(null);
  const [receiptBlobUrl, setReceiptBlobUrl] = useState<string | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);

  // Customer CRM Search & Drawer
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerNoteDraft, setCustomerNoteDraft] = useState('');

  // Create Manual Order Modal
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newOrderName, setNewOrderName] = useState('');
  const [newOrderPhone, setNewOrderPhone] = useState('+998 ');
  const [newOrderDistrict, setNewOrderDistrict] = useState(TASHKENT_DISTRICTS[0]);
  const [newOrderAddress, setNewOrderAddress] = useState('');
  const [newOrderProductId, setNewOrderProductId] = useState('');
  const [newOrderQty, setNewOrderQty] = useState(1);
  const [newOrderPayment, setNewOrderPayment] = useState<PaymentMethod>('cash');
  const [newOrderError, setNewOrderError] = useState<string | null>(null);

  // Add Product Modal
  const [newProductOpen, setNewProductOpen] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodSubtitle, setProdSubtitle] = useState('');
  const [prodVolume, setProdVolume] = useState('19 Litr');
  const [prodPrice, setProdPrice] = useState('25000');
  const [prodStock, setProdStock] = useState('50');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('19l');

  // Add Courier Modal
  const [newCourierOpen, setNewCourierOpen] = useState(false);
  const [courName, setCourName] = useState('');
  const [courPhone, setCourPhone] = useState('');
  const [courVehicleModel, setCourVehicleModel] = useState('');
  const [courPlateRegion, setCourPlateRegion] = useState('01');
  const [courPlateCode, setCourPlateCode] = useState('');
  const [courZones, setCourZones] = useState<string[]>(['Toshkent shahar']);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await fetch('/api/admin/auth/status');
        if (res.ok) {
          const data = (await res.json()) as {configured: boolean; authenticated: boolean};
          setAuthConfigured(data.configured);
        }
      } finally {
        setAuthLoading(false);
      }
    };
    void checkAuth();
  }, []);

  const loadBootstrap = useCallback(
    async (token: string) => {
      const res = await fetch('/api/admin/bootstrap', {
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        orders: Order[];
        customers: Customer[];
        products: Product[];
        couriers: Courier[];
        stats: AdminStats;
        botStatus: BotStatusInfo;
        botLogs: BotLogEntry[];
        pairingCode: {code: string; expiresAt: number} | null;
      };
      setOrders(data.orders);
      setCustomers(data.customers);
      setProducts(data.products);
      setCouriers(data.couriers);
      setStats(data.stats);
      setBotStatus(data.botStatus);
      setBotLogs(data.botLogs);
      setPairingCode(data.pairingCode);
      setLastRefreshedAt(new Date().toISOString());
      if (data.products.length > 0 && !newOrderProductId) {
        setNewOrderProductId(data.products[0].id);
      }
    },
    [newOrderProductId],
  );

  useEffect(() => {
    if (!authToken) return;
    void loadBootstrap(authToken);
    const hourlyTimer = window.setInterval(() => {
      void loadBootstrap(authToken);
    }, 3600_000);
    return () => window.clearInterval(hourlyTimer);
  }, [authToken, loadBootstrap]);

  // Load receipt image securely when inspecting a card-paid order
  useEffect(() => {
    let revokeUrl: string | null = null;
    if (!selectedOrder?.receiptFileId || !authToken) {
      setReceiptBlobUrl(null);
      return;
    }
    if (selectedOrder.receiptType === 'document') {
      setReceiptBlobUrl(null);
      return;
    }

    const loadReceipt = async () => {
      setReceiptLoading(true);
      try {
        const res = await fetch(`/api/admin/orders/${selectedOrder.id}/receipt`, {
          headers: {Authorization: `Bearer ${authToken}`},
        });
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          revokeUrl = url;
          setReceiptBlobUrl(url);
        }
      } finally {
        setReceiptLoading(false);
      }
    };
    void loadReceipt();

    return () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [selectedOrder, authToken]);

  const handleWsEvent = useCallback((evt: Record<string, unknown>) => {
    if (evt.type === 'admin:order:created' && evt.order) {
      const order = evt.order as Order;
      setOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]));
      if (Array.isArray(evt.customers)) setCustomers(evt.customers as Customer[]);
      if (Array.isArray(evt.products)) setProducts(evt.products as Product[]);
      if (evt.stats) setStats(evt.stats as AdminStats);
    } else if (evt.type === 'admin:order:updated' && evt.order) {
      const order = evt.order as Order;
      setOrders((prev) => prev.map((o) => (o.id === order.id ? order : o)));
      setSelectedOrder((prev) => (prev && prev.id === order.id ? order : prev));
      if (Array.isArray(evt.customers)) setCustomers(evt.customers as Customer[]);
      if (Array.isArray(evt.products)) setProducts(evt.products as Product[]);
      if (evt.stats) setStats(evt.stats as AdminStats);
    } else if (
      (evt.type === 'admin:products:updated' || evt.type === 'products:updated') &&
      Array.isArray(evt.products)
    ) {
      setProducts(evt.products as Product[]);
      if (evt.stats) setStats(evt.stats as AdminStats);
    } else if (evt.type === 'admin:couriers:updated' && Array.isArray(evt.couriers)) {
      setCouriers(evt.couriers as Courier[]);
    } else if (evt.type === 'admin:bot:log' && evt.log) {
      const log = evt.log as BotLogEntry;
      setBotLogs((prev) =>
        prev.some((l) => l.id === log.id) ? prev : [log, ...prev].slice(0, 60),
      );
    } else if (evt.type === 'admin:bot:status' && evt.status) {
      setBotStatus(evt.status as BotStatusInfo);
    }
  }, []);

  useRealtimeSocket(handleWsEvent, authToken);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const endpoint = authConfigured ? '/api/admin/auth/login' : '/api/admin/auth/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({password: passwordInput}),
      });
      const data = (await res.json()) as {token?: string; error?: string};
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Kirishda xatolik');
        return;
      }
      setAuthConfigured(true);
      setAuthToken(data.token);
      setPasswordInput('');
    } catch {
      setAuthError('Server bilan aloqa xatosi');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleOrderPatch = async (
    orderId: string,
    patch: {status?: OrderStatus; courierId?: string | null},
  ) => {
    if (!authToken) return;
    setOrderActionError(null);
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as {order: Order};
      setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
      setSelectedOrder((prev) => (prev && prev.id === data.order.id ? data.order : prev));
    } else {
      const errData = (await res.json().catch(() => ({}))) as {error?: string};
      setOrderActionError(errData.error || 'Buyurtma holatini o‘zgartirib bo‘lmadi.');
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setNewOrderError(null);
    const res = await fetch('/api/admin/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        customerName: newOrderName,
        customerPhone: newOrderPhone,
        district: newOrderDistrict,
        address: newOrderAddress,
        paymentMethod: newOrderPayment,
        items: [{productId: newOrderProductId || products[0]?.id, quantity: newOrderQty}],
      }),
    });
    const data = (await res.json()) as {order?: Order; error?: string};
    if (!res.ok) {
      setNewOrderError(data.error || 'Buyurtma yaratilmadi');
      return;
    }
    setNewOrderOpen(false);
    setNewOrderName('');
    setNewOrderAddress('');
    setNewOrderQty(1);
  };

  const handleToggleProductStock = async (prod: Product) => {
    if (!authToken) return;
    await fetch(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({inStock: !prod.inStock}),
    });
  };

  const handleUpdateProductField = async (
    prodId: string,
    payload: {price?: number; stockQuantity?: number},
  ) => {
    if (!authToken) return;
    await fetch(`/api/admin/products/${prodId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        name: prodName,
        subtitle: prodSubtitle,
        volume: prodVolume,
        price: Number(prodPrice),
        stockQuantity: Number(prodStock) || 0,
        category: prodCategory,
      }),
    });
    if (res.ok) {
      setNewProductOpen(false);
      setProdName('');
      setProdSubtitle('');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!authToken) return;
    await fetch(`/api/admin/products/${productId}`, {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${authToken}`},
    });
  };

  const handleCreateCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    const model = courVehicleModel.trim() || 'Damas';
    const plate = courPlateCode.trim()
      ? `${courPlateRegion} ${courPlateCode.trim().toUpperCase()}`
      : courPlateRegion;
    const vehicleStr = `${model} · ${plate}`;
    const zoneStr = courZones.length > 0 ? courZones.join(', ') : 'Toshkent shahar';

    const res = await fetch('/api/admin/couriers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        name: courName,
        phone: courPhone,
        vehicle: vehicleStr,
        zone: zoneStr,
      }),
    });
    if (res.ok) {
      setNewCourierOpen(false);
      setCourName('');
      setCourPhone('');
      setCourVehicleModel('');
      setCourPlateRegion('01');
      setCourPlateCode('');
      setCourZones(['Toshkent shahar']);
    }
  };

  const handleToggleCourZone = (zoneName: string) => {
    setCourZones((prev) =>
      prev.includes(zoneName) ? prev.filter((z) => z !== zoneName) : [...prev, zoneName],
    );
  };

  const handleToggleCourier = async (c: Courier) => {
    if (!authToken) return;
    await fetch(`/api/admin/couriers/${c.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({active: !c.active}),
    });
  };

  const handleSaveCustomerNote = async () => {
    if (!authToken || !selectedCustomer) return;
    const res = await fetch(`/api/admin/customers/${selectedCustomer.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({notes: customerNoteDraft}),
    });
    if (res.ok) {
      const data = (await res.json()) as {customer: Customer};
      setCustomers((prev) =>
        prev.map((c) => (c.id === data.customer.id ? data.customer : c)),
      );
      setSelectedCustomer(data.customer);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (orderSourceFilter !== 'all' && o.source !== orderSourceFilter) return false;
      if (
        q &&
        !o.orderCode.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q) &&
        !o.customerPhone.toLowerCase().includes(q) &&
        !o.address.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderSourceFilter, orderSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        (c.telegramUsername && c.telegramUsername.toLowerCase().includes(q))
      );
    });
  }, [customers, customerSearch]);

  // Compute live productStats fallback if stats haven't arrived yet
  const productStats = useMemo(() => {
    if (stats?.productStats) return stats.productStats;
    return products.map((p) => ({
      productId: p.id,
      productName: p.name,
      volume: p.volume,
      category: p.category,
      inStock: p.inStock,
      stockQuantity: p.stockQuantity,
      deliveringQuantity: 0,
      deliveredQuantity: 0,
    }));
  }, [stats, products]);

  // Auth Gate Screen
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-[#041324] dark:text-sky-200/75">
        Yuklanmoqda...
      </div>
    );
  }

  if (!authToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-6 py-12 transition-colors dark:bg-[#041324]">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 dark:border-[#183d66] dark:bg-[#081e36]">
          <div className="mb-5 flex items-center justify-end">
            <ThemeSwitch theme={theme} onChange={setTheme} />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-700 text-white dark:bg-sky-600">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Musaffo Suv · Admin CRM
              </h1>
              <p className="text-xs text-slate-500 dark:text-sky-300/70">
                {authConfigured
                  ? 'Boshqaruv paneliga kirish uchun parolni kiriting'
                  : 'Birinchi ishga tushirish: Admin parolini o‘rnating'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-sky-200">
                {authConfigured ? 'Admin paroli' : 'Yangi Admin paroli (kamida 6 ta belgi)'}
              </label>
              <input
                required
                minLength={authConfigured ? 1 : 6}
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
              />
            </div>

            {authError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-800 disabled:opacity-60 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              {authSubmitting
                ? 'Tekshirilmoqda...'
                : authConfigured
                  ? 'Panelga kirish'
                  : 'Parolni saqlash va kirish'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4 text-center dark:border-[#143457]">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-sky-700 dark:text-sky-200/80 dark:hover:text-sky-300"
            >
              <span>Mijozlar saytiga qaytish</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{id: AdminTab; label: string; icon: typeof ShoppingCart; count?: number}> = [
    {id: 'orders', label: 'Buyurtmalar', icon: ShoppingCart, count: stats?.activeOrders},
    {
      id: 'inventory',
      label: 'Ombor va Yetkazish',
      icon: Boxes,
      count: stats?.totalUnitsDelivering,
    },
    {id: 'customers', label: 'Mijozlar CRM', icon: Users, count: customers.length},
    {id: 'products', label: 'Mahsulotlar', icon: Package, count: products.length},
    {id: 'couriers', label: 'Kuryerlar', icon: Truck, count: couriers.filter((c) => c.active).length},
    {id: 'bots', label: 'Telegram Botlar', icon: Bot},
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || 'Buyurtmalar';
  const lowStockCount = productStats.filter((p) => p.stockQuantity <= 15).length;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#041324] dark:text-sky-50">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex dark:border-[#183d66] dark:bg-[#06182c]">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-6 py-5 dark:border-[#183d66]">
          <Droplets className="h-5 w-5 text-sky-700 dark:text-sky-300" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Musaffo CRM
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-sky-200/75 dark:hover:bg-[#0c2845] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-sky-300/70">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4 dark:border-[#183d66]">
          <div className="flex items-center justify-center">
            <ThemeSwitch theme={theme} onChange={setTheme} />
          </div>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1c4673] dark:text-sky-100 dark:hover:bg-[#0c2845]"
          >
            <span>Saytni ochish</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={() => setAuthToken(null)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-rose-700 cursor-pointer dark:text-sky-300/70 dark:hover:bg-[#0c2845] dark:hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Chiqish</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/50 dark:bg-black/65">
          <div className="flex w-64 flex-col bg-white p-4 dark:border-r dark:border-[#183d66] dark:bg-[#06182c]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#183d66]">
              <span className="font-display text-lg font-bold dark:text-white">Musaffo CRM</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 dark:text-sky-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      activeTab === item.id
                        ? 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200'
                        : 'text-slate-600 dark:text-sky-200/75'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </nav>
            <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-[#183d66]">
              <div className="flex justify-center">
                <ThemeSwitch theme={theme} onChange={setTheme} />
              </div>
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-[#1c4673] dark:text-sky-100"
              >
                <span>Saytni ochish</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 transition-colors dark:border-[#183d66] dark:bg-[#06182c]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden dark:border-[#1c4673] dark:text-sky-200"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-400 dark:text-sky-300/60">Boshqaruv</span>
              <span className="text-slate-300 dark:text-sky-400/40">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">{activeNavLabel}</span>
              {lastRefreshedAt && (
                <span className="hidden md:inline-block pl-2 font-mono text-[11px] text-slate-400 tabular-nums dark:text-sky-300/55">
                  · Har soatda yangilanadi ({formatClockTime(lastRefreshedAt)})
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-100 dark:hover:bg-[#0c2845]"
            >
              <span>Sayt (alohida oyna)</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setNewOrderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Yangi buyurtma</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6">
          {/* TAB 1: ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* KPI Grid */}
              <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x dark:divide-[#183d66] dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Jami buyurtmalar
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                    {stats?.totalOrders ?? orders.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    Bot: {stats?.botOrders ?? 0} · CRM: {stats?.crmOrders ?? 0}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Yetkazib berilmoqda
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-sky-700 tabular-nums dark:text-sky-300">
                    {stats?.totalUnitsDelivering ?? 0} dona
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    {stats?.activeOrders ?? 0} ta faol buyurtma tarkibida
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Omborda qoldi
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                    {stats?.totalStockRemaining ?? 0} dona
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    Barcha mahsulotlar bo‘yicha qoldiq
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Umumiy tushum
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatSum(stats?.totalRevenue ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    Bekor qilinmagan buyurtmalar
                  </p>
                </div>
              </div>

              {orderActionError && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
                  <span>{orderActionError}</span>
                  <button
                    type="button"
                    onClick={() => setOrderActionError(null)}
                    className="rounded p-1 hover:bg-rose-100 cursor-pointer dark:hover:bg-rose-500/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Filter Toolbar */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {id: 'all', label: 'Barchasi'},
                    ...ORDER_STATUS_OPTIONS.map((s) => ({id: s.value, label: s.label})),
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setOrderStatusFilter(tab.id as 'all' | OrderStatus)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        orderStatusFilter === tab.id
                          ? 'bg-slate-900 text-white dark:bg-sky-600'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#06182c] dark:text-sky-200/75 dark:hover:bg-[#0c2845]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={orderSourceFilter}
                    onChange={(e) => setOrderSourceFilter(e.target.value as 'all' | OrderSource)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-100 dark:focus:border-sky-400"
                  >
                    <option value="all" className="dark:bg-[#081e36] dark:text-sky-50">
                      Barcha manbalar
                    </option>
                    <option value="customer_bot" className="dark:bg-[#081e36] dark:text-sky-50">
                      Zakazchi Botdan
                    </option>
                    <option value="crm" className="dark:bg-[#081e36] dark:text-sky-50">
                      Admin CRMdan
                    </option>
                  </select>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-sky-300/50" />
                    <input
                      type="search"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Kod, ism, telefon..."
                      className="rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
                    />
                  </div>
                </div>
              </div>

              {/* Orders Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-[#183d66] dark:bg-[#06182c] dark:text-sky-200/80">
                        <th className="px-4 py-3">Kod / Manba</th>
                        <th className="px-4 py-3">Mijoz</th>
                        <th className="px-4 py-3">Manzil</th>
                        <th className="px-4 py-3">Mahsulotlar / To‘lov</th>
                        <th className="px-4 py-3 text-right">Summa</th>
                        <th className="px-4 py-3">Kuryer</th>
                        <th className="px-4 py-3">Holat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#143457]">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-10 text-center text-sm text-slate-500 dark:text-sky-300/65"
                          >
                            Filtrga mos buyurtmalar topilmadi
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((order) => {
                          const st = getStatusMeta(order.status);
                          return (
                            <tr
                              key={order.id}
                              className="transition-colors hover:bg-slate-50/80 dark:hover:bg-[#0c2845]"
                            >
                              <td className="px-4 py-3 align-top">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrder(order)}
                                  className="font-mono text-xs font-bold text-sky-700 hover:underline cursor-pointer dark:text-sky-300"
                                >
                                  #{order.orderCode}
                                </button>
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-sky-300/65">
                                  {getSourceLabel(order.source)} ·{' '}
                                  {formatRelativeTime(order.createdAt)}
                                </p>
                              </td>
                              <td className="px-4 py-3 align-top">
                                <p className="font-medium text-slate-900 dark:text-white">
                                  {order.customerName}
                                </p>
                                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-sky-300/70">
                                  {order.customerPhone}
                                </p>
                              </td>
                              <td className="px-4 py-3 align-top max-w-xs">
                                <p className="text-xs font-medium text-slate-800 dark:text-sky-100">
                                  {order.district}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-sky-300/65">
                                  {order.address}
                                </p>
                              </td>
                              <td className="px-4 py-3 align-top">
                                <p className="text-xs text-slate-800 dark:text-sky-100">
                                  {order.items
                                    .map((i) => `${i.productName} × ${i.quantity}`)
                                    .join(', ')}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-sky-300/65">
                                  {getPaymentLabel(order.paymentMethod)}
                                  {order.receiptFileId ? ' · Chek ilova qilingan' : ''}
                                </p>
                              </td>
                              <td className="px-4 py-3 align-top text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap dark:text-white">
                                {formatSum(order.totalAmount)}
                              </td>
                              <td className="px-4 py-3 align-top">
                                <select
                                  value={order.courierId || ''}
                                  onChange={(e) =>
                                    handleOrderPatch(order.id, {
                                      courierId: e.target.value || null,
                                    })
                                  }
                                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-100"
                                >
                                  <option value="" className="dark:bg-[#081e36] dark:text-sky-50">
                                    Biriktirilmagan
                                  </option>
                                  {couriers.map((c) => (
                                    <option
                                      key={c.id}
                                      value={c.id}
                                      className="dark:bg-[#081e36] dark:text-sky-50"
                                    >
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-4 py-3 align-top">
                                <select
                                  value={order.status}
                                  onChange={(e) =>
                                    handleOrderPatch(order.id, {
                                      status: e.target.value as OrderStatus,
                                    })
                                  }
                                  className={`rounded-md border px-2 py-1 text-xs font-semibold focus:outline-none cursor-pointer ${st.bgClass} ${st.textClass} ${st.borderClass}`}
                                >
                                  {ORDER_STATUS_OPTIONS.map((opt) => (
                                    <option
                                      key={opt.value}
                                      value={opt.value}
                                      className="bg-white text-slate-900 dark:bg-[#081e36] dark:text-sky-50"
                                    >
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {order.status === 'delivered' && order.rating && (
                                  <div className="mt-1.5 max-w-[200px]" title={order.reviewComment || ''}>
                                    <div className="flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-600 tabular-nums dark:text-amber-300">
                                      <Star className="h-3 w-3 fill-amber-400 text-amber-500 shrink-0" />
                                      <span>{order.rating.toFixed(1)}</span>
                                    </div>
                                    {order.reviewComment && (
                                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-sky-300/65">
                                        “{order.reviewComment}”
                                      </p>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INVENTORY & DELIVERY TRACKING PANEL */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Ombor qoldig‘i va Yetkazib berish hisoboti
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                  Har bir mahsulotdan omborda qancha qolgani va hozirda kuryerlar qo‘lida nechta
                  yetkazib berilayotgani real vaqtda hisoblanadi
                </p>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x dark:divide-[#183d66] dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Omborda qoldi (jami)
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                    {stats?.totalStockRemaining ?? 0} dona
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    Sotuvga tayyor zaxira
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Hozir yetkazib berilmoqda
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-300">
                    {stats?.totalUnitsDelivering ?? 0} dona
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    Yangi, tasdiqlangan va yo‘ldagi zakazlar
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Yetkazib berilgan (jami)
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                    {stats?.totalUnitsDelivered ?? 0} dona
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    Mijozlarga topshirilgan
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-sky-300/70">
                    Kam qolgan turlar
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-rose-700 tabular-nums dark:text-rose-300">
                    {lowStockCount} ta
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
                    15 donadan kam qolgan mahsulotlar
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-[#183d66] dark:bg-[#06182c] dark:text-sky-200/80">
                        <th className="px-5 py-3.5">Mahsulot</th>
                        <th className="px-5 py-3.5">Hajmi</th>
                        <th className="px-5 py-3.5">Omborda qoldi (dona)</th>
                        <th className="px-5 py-3.5 text-right">Yetkazilmoqda</th>
                        <th className="px-5 py-3.5 text-right">Yetkazildi</th>
                        <th className="px-5 py-3.5 text-right">Holat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#143457]">
                      {productStats.map((item) => {
                        const statusText =
                          item.stockQuantity === 0
                            ? 'Tugagan'
                            : item.stockQuantity <= 15
                              ? 'Kam qoldi'
                              : 'Yetarli';
                        const statusStyle =
                          item.stockQuantity === 0
                            ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300'
                            : item.stockQuantity <= 15
                              ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300';

                        return (
                          <tr
                            key={item.productId}
                            className="hover:bg-slate-50/70 dark:hover:bg-[#0c2845]"
                          >
                            <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-white">
                              {item.productName}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-sky-200/75">
                              {item.volume}
                            </td>
                            <td className="px-5 py-3.5">
                              <input
                                type="number"
                                min={0}
                                defaultValue={item.stockQuantity}
                                key={`${item.productId}-${item.stockQuantity}`}
                                onBlur={(e) =>
                                  handleUpdateProductField(item.productId, {
                                    stockQuantity: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-28 rounded-md border border-slate-200 px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:focus:border-sky-400"
                              />
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs font-bold text-amber-700 tabular-nums dark:text-amber-300">
                              {item.deliveringQuantity} dona
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                              {item.deliveredQuantity} dona
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <span
                                className={`inline-block rounded-md border px-2.5 py-0.5 text-xs font-semibold ${statusStyle}`}
                              >
                                {statusText}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CUSTOMERS CRM */}
          {activeTab === 'customers' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Mijozlar bazasi (CRM)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-sky-300/65">
                    Zakazchi botidan va CRMdan tushgan barcha mijozlar avtomatik birlashtiriladi
                  </p>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-sky-300/50" />
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Mijoz qidirish..."
                    className="rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none sm:w-64 dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-[#183d66] dark:bg-[#06182c] dark:text-sky-200/80">
                        <th className="px-4 py-3">Mijoz</th>
                        <th className="px-4 py-3">Telefon / Telegram</th>
                        <th className="px-4 py-3">Tuman va Manzil</th>
                        <th className="px-4 py-3 text-right">Buyurtmalar</th>
                        <th className="px-4 py-3 text-right">Jami xarid</th>
                        <th className="px-4 py-3 text-right">Oxirgi zakaz</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#143457]">
                      {filteredCustomers.map((cust) => (
                        <tr
                          key={cust.id}
                          onClick={() => {
                            setSelectedCustomer(cust);
                            setCustomerNoteDraft(cust.notes || '');
                          }}
                          className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#0c2845]"
                        >
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                            {cust.name}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs text-slate-800 tabular-nums dark:text-sky-100">
                              {cust.phone}
                            </p>
                            {cust.telegramUsername && (
                              <p className="text-[11px] text-sky-700 dark:text-sky-300">
                                @{cust.telegramUsername}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            <p className="text-xs font-medium text-slate-800 dark:text-sky-100">
                              {cust.district}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-sky-300/65">
                              {cust.address}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums dark:text-sky-100">
                            {cust.totalOrders}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                            {formatSum(cust.totalSpent)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-500 tabular-nums dark:text-sky-300/65">
                            {formatRelativeTime(cust.lastOrderAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PRODUCTS */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Mahsulotlar va Narxlar
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-sky-300/65">
                    Narx, zaxira yoki mavjudlik o‘zgarsa sayt va Zakazchi botida darhol yangilanadi
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewProductOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Mahsulot qo‘shish</span>
                </button>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#183d66] dark:bg-[#081e36]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-[#183d66] dark:bg-[#06182c] dark:text-sky-200/80">
                        <th className="px-4 py-3">Nomi</th>
                        <th className="px-4 py-3">Hajmi</th>
                        <th className="px-4 py-3">Narxi (so‘m)</th>
                        <th className="px-4 py-3">Qoldiq (dona)</th>
                        <th className="px-4 py-3">Holati</th>
                        <th className="px-4 py-3 text-right">Amal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#143457]">
                      {products.map((prod) => (
                        <tr
                          key={prod.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-[#0c2845]"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">{prod.name}</p>
                            <p className="text-xs text-slate-500 dark:text-sky-300/65">
                              {prod.subtitle}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700 dark:text-sky-200">
                            {prod.volume}
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              defaultValue={prod.price}
                              step={1000}
                              onBlur={(e) =>
                                handleUpdateProductField(prod.id, {price: Number(e.target.value)})
                              }
                              className="w-32 rounded-md border border-slate-200 px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:focus:border-sky-400"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              min={0}
                              defaultValue={prod.stockQuantity}
                              key={`${prod.id}-stock-${prod.stockQuantity}`}
                              onBlur={(e) =>
                                handleUpdateProductField(prod.id, {
                                  stockQuantity: Number(e.target.value) || 0,
                                })
                              }
                              className="w-24 rounded-md border border-slate-200 px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:focus:border-sky-400"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => handleToggleProductStock(prod)}
                              className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                                prod.inStock
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-300/60'
                              }`}
                            >
                              {prod.inStock ? 'Sotuvda' : 'Tugagan'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(prod.id)}
                              aria-label="O‘chirish"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:text-sky-300/50 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: COURIERS */}
          {activeTab === 'couriers' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Kuryerlar jamoasi
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-sky-300/65">
                    Buyurtmalarni yetkazib beruvchi haydovchilar va hududlar
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewCourierOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Kuryer qo‘shish</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {couriers.map((courier) => {
                  const activeCount = orders.filter(
                    (o) =>
                      o.courierId === courier.id &&
                      (o.status === 'confirmed' || o.status === 'delivering'),
                  ).length;
                  return (
                    <div
                      key={courier.id}
                      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#183d66] dark:bg-[#081e36]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {courier.name}
                          </h3>
                          <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-sky-300/70">
                            {courier.phone}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleCourier(courier)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                            courier.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-300/60'
                          }`}
                        >
                          {courier.active ? 'Faol' : 'Dam olishda'}
                        </button>
                      </div>
                      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#143457] dark:text-sky-200/80">
                        <p>Transport: {courier.vehicle}</p>
                        <p>Hudud: {courier.zone}</p>
                        <p className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                          Faol yetkazishlar: {activeCount} ta
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 6: TELEGRAM BOTS */}
          {activeTab === 'bots' && (
            <AdminBotsPanel
              authToken={authToken}
              botStatus={botStatus}
              botLogs={botLogs}
              pairingCode={pairingCode}
              products={products}
              orders={orders}
              onBotStatusUpdated={setBotStatus}
              onPairingCodeGenerated={setPairingCode}
            />
          )}
        </main>
      </div>

      {/* Order Detail Slide-Over */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 dark:bg-black/65">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-xl dark:border-l dark:border-[#183d66] dark:bg-[#06182c]">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-[#183d66]">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Buyurtma #{selectedOrder.orderCode}
                </h3>
                <p className="text-xs text-slate-500 dark:text-sky-300/65">
                  {getSourceLabel(selectedOrder.source)} · {formatClockTime(selectedOrder.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 cursor-pointer dark:border-[#1c4673] dark:text-sky-200 dark:hover:bg-[#0c2845]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
              <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-[#183d66] dark:bg-[#081e36]">
                <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/70">Mijoz</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {selectedOrder.customerName}
                </p>
                <p className="font-mono text-xs text-slate-700 dark:text-sky-200">
                  {selectedOrder.customerPhone}
                </p>
                {selectedOrder.telegramUsername && (
                  <p className="text-xs text-sky-700 dark:text-sky-300">
                    @{selectedOrder.telegramUsername}
                  </p>
                )}
                <p className="pt-1 text-xs text-slate-600 dark:text-sky-200/80">
                  {selectedOrder.district}, {selectedOrder.address}
                </p>
                <p className="text-xs font-medium text-slate-700 dark:text-sky-200">
                  To‘lov: {getPaymentLabel(selectedOrder.paymentMethod)}
                </p>
                {selectedOrder.notes && (
                  <p className="rounded bg-slate-50 p-2 text-xs text-slate-600 dark:bg-[#06182c] dark:text-sky-200/80">
                    Izoh: {selectedOrder.notes}
                  </p>
                )}
              </div>

              {selectedOrder.receiptFileId && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-[#183d66] dark:bg-[#081e36]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-sky-200">
                    <FileImage className="h-4 w-4 text-sky-700 dark:text-sky-300" />
                    <span>Mijoz yuborgan to‘lov cheki</span>
                  </div>
                  {receiptLoading ? (
                    <p className="text-xs text-slate-500 dark:text-sky-300/65">
                      Chek yuklanmoqda...
                    </p>
                  ) : receiptBlobUrl ? (
                    <img
                      src={receiptBlobUrl}
                      alt="To‘lov cheki"
                      className="max-h-72 w-full rounded-lg border border-slate-200 object-contain bg-slate-50 dark:border-[#183d66] dark:bg-[#041324]"
                    />
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-sky-300/65">
                      Chek Telegram fayl ko‘rinishida (Admin botida ko‘rishingiz mumkin).
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-[#183d66] dark:bg-[#081e36]">
                <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/70">
                  Tarkibi
                </p>
                {selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs dark:text-sky-100">
                    <span>
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatSum(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold dark:border-[#143457] dark:text-white">
                  <span>Jami</span>
                  <span className="font-mono tabular-nums">
                    {formatSum(selectedOrder.totalAmount)}
                  </span>
                </div>
              </div>

              {selectedOrder.status === 'delivered' &&
                (selectedOrder.rating || selectedOrder.reviewComment) && (
                  <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-500/35 dark:bg-amber-500/10">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-700 dark:text-amber-200">
                        Mijoz bahosi
                      </p>
                      {selectedOrder.rating && (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-700 tabular-nums dark:text-amber-300">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                          <span>{selectedOrder.rating.toFixed(1)} / 5.0</span>
                        </span>
                      )}
                    </div>
                    {selectedOrder.reviewComment && (
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-sky-100">
                        “{selectedOrder.reviewComment}”
                      </p>
                    )}
                  </div>
                )}

              <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-[#183d66] dark:bg-[#081e36]">
                <p className="text-xs font-semibold text-slate-500 dark:text-sky-300/70">
                  Holat tarixi
                </p>
                <div className="space-y-2">
                  {selectedOrder.statusHistory.map((h, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-sky-100">
                        {getStatusMeta(h.status).label} ({h.by})
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums dark:text-sky-300/55">
                        {formatClockTime(h.at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Detail Slide-Over */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 dark:bg-black/65">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-xl dark:border-l dark:border-[#183d66] dark:bg-[#06182c]">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-[#183d66]">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {selectedCustomer.name}
                </h3>
                <p className="font-mono text-xs text-slate-500 dark:text-sky-300/65">
                  {selectedCustomer.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 cursor-pointer dark:border-[#1c4673] dark:text-sky-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-[#183d66] dark:bg-[#081e36]">
                  <p className="text-xs text-slate-500 dark:text-sky-300/70">Buyurtmalar</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums dark:text-white">
                    {selectedCustomer.totalOrders}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-[#183d66] dark:bg-[#081e36]">
                  <p className="text-xs text-slate-500 dark:text-sky-300/70">Jami xarid</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums dark:text-white">
                    {formatSum(selectedCustomer.totalSpent)}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-sky-200">
                  CRM Eslatma (Mijoz haqida)
                </label>
                <textarea
                  rows={3}
                  value={customerNoteDraft}
                  onChange={(e) => setCustomerNoteDraft(e.target.value)}
                  placeholder="Masalan: Har seshanba 3 ta butilka oladi..."
                  className="w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomerNote}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Izohni saqlash</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual CRM Order Modal */}
      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 dark:bg-black/65">
          <form
            onSubmit={handleCreateManualOrder}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4 dark:border-[#183d66] dark:bg-[#081e36]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Yangi buyurtma (Telefon / CRM)
              </h3>
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer dark:text-sky-300/65 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              required
              type="text"
              value={newOrderName}
              onChange={(e) => setNewOrderName(e.target.value)}
              placeholder="Mijoz ismi"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
            />
            <input
              required
              type="tel"
              value={newOrderPhone}
              onChange={(e) => setNewOrderPhone(e.target.value)}
              placeholder="+998 90 123 45 67"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newOrderDistrict}
                onChange={(e) => setNewOrderDistrict(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
              >
                {TASHKENT_DISTRICTS.map((d) => (
                  <option key={d} value={d} className="dark:bg-[#081e36] dark:text-sky-50">
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={newOrderPayment}
                onChange={(e) => setNewOrderPayment(e.target.value as PaymentMethod)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
              >
                <option value="cash" className="dark:bg-[#081e36] dark:text-sky-50">
                  Naqd
                </option>
                <option value="card" className="dark:bg-[#081e36] dark:text-sky-50">
                  Karta
                </option>
              </select>
            </div>
            <input
              required
              type="text"
              value={newOrderAddress}
              onChange={(e) => setNewOrderAddress(e.target.value)}
              placeholder="Aniq manzil"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
            />
            <div className="grid grid-cols-3 gap-3">
              <select
                value={newOrderProductId || products[0]?.id || ''}
                onChange={(e) => setNewOrderProductId(e.target.value)}
                className="col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id} className="dark:bg-[#081e36] dark:text-sky-50">
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={50}
                value={newOrderQty}
                onChange={(e) => setNewOrderQty(Number(e.target.value) || 1)}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
              />
            </div>

            {newOrderError && <p className="text-xs text-rose-600 dark:text-rose-300">{newOrderError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer dark:border-[#1c4673] dark:text-sky-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                Saqlash
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Product Modal */}
      {newProductOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 dark:bg-black/65">
          <form
            onSubmit={handleCreateProduct}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4 dark:border-[#183d66] dark:bg-[#081e36]"
          >
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Yangi mahsulot
            </h3>
            <input
              required
              type="text"
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Mahsulot nomi"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
            />
            <input
              type="text"
              value={prodSubtitle}
              onChange={(e) => setProdSubtitle(e.target.value)}
              placeholder="Qisqa tavsif (masalan: pH 7.4)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={prodVolume}
                onChange={(e) => setProdVolume(e.target.value)}
                placeholder="19 Litr"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
              />
              <select
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
              >
                <option value="combo" className="dark:bg-[#081e36] dark:text-sky-50">
                  Aksiya / Kombo
                </option>
                <option value="19l" className="dark:bg-[#081e36] dark:text-sky-50">
                  19L
                </option>
                <option value="pack" className="dark:bg-[#081e36] dark:text-sky-50">
                  To‘plam
                </option>
                <option value="equipment" className="dark:bg-[#081e36] dark:text-sky-50">
                  Jihoz
                </option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-600 dark:text-sky-200">
                  Narxi (so‘m)
                </label>
                <input
                  required
                  type="number"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600 dark:text-sky-200">
                  Ombordagi soni
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewProductOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold cursor-pointer dark:border-[#1c4673] dark:text-sky-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                Qo‘shish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Courier Modal */}
      {newCourierOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto dark:bg-black/65">
          <form
            onSubmit={handleCreateCourier}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4 dark:border-[#183d66] dark:bg-[#081e36]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Yangi kuryer qo‘shish
              </h3>
              <button
                type="button"
                onClick={() => setNewCourierOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer dark:text-sky-300/65 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-sky-200">
                  F.I.Sh
                </label>
                <input
                  required
                  type="text"
                  value={courName}
                  onChange={(e) => setCourName(e.target.value)}
                  placeholder="Masalan: Jasur Karimov"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-sky-200">
                  Telefon raqami
                </label>
                <input
                  required
                  type="tel"
                  value={courPhone}
                  onFocus={() => {
                    if (!courPhone.trim()) {
                      setCourPhone('+998 ');
                    }
                  }}
                  onClick={() => {
                    if (!courPhone.trim()) {
                      setCourPhone('+998 ');
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val.startsWith('+998')) {
                      const digits = val.replace(/\D/g, '').replace(/^998/, '');
                      setCourPhone(`+998 ${digits}`);
                    } else {
                      setCourPhone(val);
                    }
                  }}
                  placeholder="+998 90 123 45 67"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#06182c] dark:text-sky-50 dark:placeholder:text-sky-300/45"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-[#183d66] dark:bg-[#06182c]">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-sky-200">
                  Avtomobil nomi / modeli
                </label>
                <input
                  required
                  type="text"
                  value={courVehicleModel}
                  onChange={(e) => setCourVehicleModel(e.target.value)}
                  placeholder="Masalan: Damas, Labo, Cobalt, Changan"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-50 dark:placeholder:text-sky-300/45"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-sky-200">
                  Avtomobil davlat raqami (Hudud kodi 01 — 95)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={courPlateRegion}
                    onChange={(e) => setCourPlateRegion(e.target.value)}
                    aria-label="Viloyat kodi"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-50"
                  >
                    {PLATE_REGION_CODES.map((code) => (
                      <option
                        key={code}
                        value={code}
                        className="dark:bg-[#081e36] dark:text-sky-50"
                      >
                        {code}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="text"
                    value={courPlateCode}
                    onChange={(e) => setCourPlateCode(e.target.value.toUpperCase())}
                    placeholder="A 777 AA"
                    maxLength={10}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase tracking-wider focus:border-sky-600 focus:outline-none dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-50 dark:placeholder:text-sky-300/45"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-sky-200">
                  Yetkazish hududlari (Toshkent shahri va tumanlari)
                </label>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-sky-300/65">
                  {courZones.length} ta tanlandi
                </span>
              </div>
              <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 dark:border-[#183d66] dark:bg-[#06182c]">
                {COURIER_ZONE_OPTIONS.map((zoneName) => {
                  const selected = courZones.includes(zoneName);
                  return (
                    <button
                      key={zoneName}
                      type="button"
                      onClick={() => handleToggleCourZone(zoneName)}
                      className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-500/20 dark:text-sky-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-200/80 dark:hover:bg-[#0c2845]'
                      }`}
                    >
                      <span className="truncate">{zoneName}</span>
                      {selected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewCourierOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer dark:border-[#1c4673] dark:text-sky-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                Kuryerni saqlash
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
