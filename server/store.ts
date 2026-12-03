import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AdminStats,
  BotLogEntry,
  Courier,
  Customer,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductDeliveryStat,
  PublicOrderSummary,
} from '../src/types.ts';

export interface BotConfigStore {
  customerBotToken: string;
  adminBotToken: string;
  adminChatIds: string[];
  customerBotUsername?: string;
  adminBotUsername?: string;
  paymentCardNumber?: string;
  paymentCardHolder?: string;
  customerBotBio?: string;
}

export interface DatabaseSchema {
  nextOrderNum: number;
  adminAuthHash?: string;
  products: Product[];
  orders: Order[];
  customers: Customer[];
  couriers: Courier[];
  botConfig: BotConfigStore;
  botLogs: BotLogEntry[];
  telegramPhoneMap: Record<string, string>;
  telegramUsernameMap: Record<string, string>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'musaffo-db.json');

export const DEFAULT_CARD_NUMBER = '8600 0609 4412 8890';
export const DEFAULT_CARD_HOLDER = 'MUSAFFO SUV MCHJ';
export const DEFAULT_BOT_BIO =
  '🏔 Chotqol tog‘ buloqlaridan toza 19L ichimlik suvi — Toshkent bo‘ylab 45 daqiqada bepul yetkazib berish! 💧';

const DELIVERED_REVIEWS: Array<{rating: number; comment: string}> = [
  {rating: 5.0, comment: 'Suv zo‘r, tez keladi, ta’mi juda shirin va yumshoq!'},
  {rating: 4.5, comment: '45 daqiqada yetib keldi, kuryer juda xushmuomala ekan.'},
  {rating: 5.0, comment: 'Oilamiz bilan doim shu yerdan olamiz, idishlari top-toza.'},
  {rating: 5.0, comment: 'Choy va qahvaga juda maza qiladi, rahmat!'},
  {rating: 4.5, comment: 'Vaqtida yetkazib berishdi, narxi ham qulay.'},
  {rating: 5.0, comment: 'Ofisimiz uchun muntazam zakaz qilamiz, xizmat a’lo.'},
];

function pickDeliveredReview(seedStr: string): {rating: number; comment: string} {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return DELIVERED_REVIEWS[hash % DELIVERED_REVIEWS.length];
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 9) return `998${digits}`;
  if (digits.startsWith('998') && digits.length === 12) return digits;
  return digits || phone.trim();
}

export function formatPhoneDisplay(phone: string): string {
  const norm = normalizePhone(phone);
  if (norm.length === 12 && norm.startsWith('998')) {
    return `+${norm.slice(0, 3)} ${norm.slice(3, 5)} ${norm.slice(5, 8)} ${norm.slice(8, 10)} ${norm.slice(10, 12)}`;
  }
  return phone.trim();
}

export function createSeedProducts(): Product[] {
  return [
    {
      id: 'prod-combo-19l-5l',
      name: 'Oila Dueti: 2 × 19L + 2 × 5L Suv',
      subtitle: '48 Litr · 20% chegirma bilan',
      description:
        'Uy uchun 2 ta 19L buloq suvi va yo‘lga yoki oshxonaga 2 ta 5L idish — birga olsangiz 14 000 so‘m tejaysiz.',
      volume: '2×19L + 2×5L',
      price: 54000,
      oldPrice: 68000,
      savingsText: '20% chegirma · 14 000 so‘m tejam',
      bundleIncludes: ['2 × 19L Tog‘ buloq suvi', '2 × 5L Oila suvi', 'Bepul yetkazish'],
      visualVariant: 'combo-19l-5l',
      stockQuantity: 45,
      category: 'combo',
      imageUrl: '/src/assets/images/musaffo_bottle_19l_1796297294085.jpg',
      inStock: true,
      featured: true,
      sortOrder: 1,
    },
    {
      id: 'prod-combo-start-pump',
      name: 'Start To‘plam: 2 × 19L + Elektr Pompa',
      subtitle: 'Yangi mijozlar uchun · Type-C USB pompa',
      description:
        'Birinchi marta buyurtma berayotganlar uchun tayyor to‘plam: 2 ta 19L toza buloq suvi va zamonaviy USB elektr pompa.',
      volume: '2×19L + USB Pompa',
      price: 129000,
      oldPrice: 159000,
      savingsText: '30 000 so‘m chegirma · Eng ommabop',
      bundleIncludes: ['2 × 19L Tog‘ buloq suvi', '1 × USB Elektr pompa', 'Bepul o‘rnatish'],
      visualVariant: 'combo-19l-pump',
      stockQuantity: 32,
      category: 'combo',
      imageUrl: '/src/assets/images/musaffo_pump_kit_1796297297903.jpg',
      inStock: true,
      featured: true,
      sortOrder: 2,
    },
    {
      id: 'prod-combo-3plus1',
      name: 'Baraka Aksiyasi: 3 × 19L + 5L Sovg‘a',
      subtitle: '62 Litr · 5L suv bepul qo‘shiladi',
      description:
        'Katta oilalar va doimiy mijozlar uchun eng foydali taklif: 3 ta 19L suv narxiga qo‘shimcha 5L idish sovg‘a sifatida beriladi.',
      volume: '3×19L + 5L Bonus',
      price: 66000,
      oldPrice: 76000,
      savingsText: '5L suv sovg‘aga · 10 000 so‘m tejam',
      bundleIncludes: ['3 × 19L Tog‘ buloq suvi', '1 × 5L Bonus suv', '45 daqiqada yetkazish'],
      visualVariant: 'combo-3plus1',
      stockQuantity: 58,
      category: 'combo',
      imageUrl: '/src/assets/images/musaffo_mineral_19l_1796297295407.jpg',
      inStock: true,
      featured: true,
      sortOrder: 3,
    },
    {
      id: 'prod-combo-office',
      name: 'Ofis To‘plami: Alpine Kuler + 4 × 19L',
      subtitle: 'Tayyor ofis yechimi · 148 000 so‘m chegirma',
      description:
        'Jamoangiz uchun issiq/sovuq suv kuleri va 4 ta 19 litrli buloq suvi. Toshkent bo‘ylab bepul o‘rnatib berish xizmati bilan.',
      volume: 'Kuler + 4×19L',
      price: 1790000,
      oldPrice: 1938000,
      savingsText: '148 000 so‘m chegirma · Bepul o‘rnatish',
      bundleIncludes: ['1 × Alpine Pro Kuler', '4 × 19L Mineral suv', 'Bepul o‘rnatish va servis'],
      visualVariant: 'combo-office',
      stockQuantity: 10,
      category: 'combo',
      imageUrl: '/src/assets/images/musaffo_cooler_pro_1796297297165.jpg',
      inStock: true,
      featured: true,
      sortOrder: 4,
    },
    {
      id: 'prod-19l-buloq',
      name: 'Musaffo 19L Buloq Suvi',
      subtitle: 'Tabiiy tog‘ buloq suvi · pH 7.4',
      description:
        'Chotqol tog‘ yonbag‘irlaridan olingan, 7 bosqichli ozon va UV filtratsiyadan o‘tgan yumshoq ichimlik suvi. Kundalik iste’mol uchun.',
      volume: '19 Litr',
      price: 22000,
      stockQuantity: 148,
      category: '19l',
      imageUrl: '/src/assets/images/musaffo_bottle_19l_1796297294085.jpg',
      inStock: true,
      featured: true,
      sortOrder: 5,
    },
    {
      id: 'prod-19l-mineral',
      name: 'Musaffo 19L Mineral Balans',
      subtitle: 'Kalsiy va magniyga boy · pH 7.8',
      description:
        'Sportchilar, ofis xodimlari va faol hayot tarzi uchun tabiiy minerallar bilan boyitilgan premium buloq suvi.',
      volume: '19 Litr',
      price: 26000,
      stockQuantity: 92,
      category: '19l',
      imageUrl: '/src/assets/images/musaffo_mineral_19l_1796297295407.jpg',
      inStock: true,
      featured: true,
      sortOrder: 6,
    },
    {
      id: 'prod-19l-soft',
      name: 'Choy & Qahva Uchun Yumshoq 19L',
      subtitle: 'Past minerallik · Cho‘kma qoldirmaydi',
      description:
        'Choynak va kofe mashinalari uchun maxsus yumshatilgan suv. Choy va qahvaning haqiqiy ta’mini ochib beradi.',
      volume: '19 Litr',
      price: 28000,
      savingsText: 'Kofemashina va choy uchun ideal',
      visualVariant: 'bottle-soft-19l',
      stockQuantity: 65,
      category: '19l',
      imageUrl: '/src/assets/images/musaffo_bottle_19l_1796297294085.jpg',
      inStock: true,
      featured: false,
      sortOrder: 7,
    },
    {
      id: 'prod-5l-pack',
      name: 'Oila To‘plami 5L × 4',
      subtitle: 'Qulay tutqichli 4 dona idish · 20 Litr',
      description:
        'Safar, piknik va kichik xonadonlar uchun qulay qadoqlangan 5 litrli toza ichimlik suvi to‘plami.',
      volume: '4 × 5 Litr',
      price: 34000,
      stockQuantity: 64,
      category: 'pack',
      imageUrl: '/src/assets/images/musaffo_pack_5l_1796297295314.jpg',
      inStock: true,
      featured: true,
      sortOrder: 8,
    },
    {
      id: 'prod-10l-family',
      name: 'Ixcham Buloq Suvi 10L × 2',
      subtitle: 'Ko‘tarishga yengil · 20 Litr to‘plam',
      description:
        '19 litrli idish og‘irlik qiladigan xonadonlar uchun qulay tutqichli ikkita 10 litrli shaffof idish to‘plami.',
      volume: '2 × 10 Litr',
      price: 30000,
      oldPrice: 36000,
      savingsText: '17% chegirma · Yengil va ixcham',
      visualVariant: 'pack-10l',
      stockQuantity: 52,
      category: 'pack',
      imageUrl: '',
      inStock: true,
      featured: false,
      sortOrder: 9,
    },
    {
      id: 'prod-sport-pack',
      name: 'Sport & Yo‘l To‘plami (0.5L × 12 + 1.5L × 6)',
      subtitle: '15 Litr · Mashina va mashg‘ulotlar uchun',
      description:
        'Har kuni o‘zingiz bilan olib yurish uchun 12 ta 0.5L sport qopqoqli va 6 ta 1.5L oilaviy gazsiz suvlar.',
      volume: '18 dona idish',
      price: 38000,
      oldPrice: 46000,
      savingsText: '17% chegirma · Yo‘l va sportga qulay',
      bundleIncludes: ['12 × 0.5L Gazsiz suv', '6 × 1.5L Gazsiz suv'],
      visualVariant: 'pack-sport',
      stockQuantity: 74,
      category: 'pack',
      imageUrl: '',
      inStock: true,
      featured: false,
      sortOrder: 10,
    },
    {
      id: 'prod-cooler-pro',
      name: 'Alpine Pro Kuler (Issiq / Sovuq)',
      subtitle: 'Zanglamas po‘lat bak · Bolalar himoyasi',
      description:
        'Ofis va xonadonlar uchun zamonaviy kuler. 92°C gacha isitish va 6°C gacha sovitish tizimi, shovqinsiz kompressor.',
      volume: 'Polga qo‘yiladigan',
      price: 1850000,
      stockQuantity: 11,
      category: 'equipment',
      imageUrl: '/src/assets/images/musaffo_cooler_pro_1796297297165.jpg',
      inStock: true,
      featured: false,
      sortOrder: 11,
    },
    {
      id: 'prod-usb-pump',
      name: 'USB Elektr Suv Pompasi',
      subtitle: 'Bir bosishda quyish · Type-C quvvatlash',
      description:
        '19 litrli barcha standart butilkalarga mos tushadigan jim va qulay elektr pompa. Bir zaryadda 40 tagacha butilka.',
      volume: 'Universal 19L',
      price: 115000,
      oldPrice: 135000,
      savingsText: '15% chegirma · Type-C kabel bilan',
      stockQuantity: 35,
      category: 'equipment',
      imageUrl: '/src/assets/images/musaffo_pump_kit_1796297297903.jpg',
      inStock: true,
      featured: false,
      sortOrder: 12,
    },
    {
      id: 'prod-mech-pump',
      name: 'Mexanik Suv Pompasi',
      subtitle: 'Elektrsiz ishonchli mexanizm',
      description:
        'Mustahkam oziq-ovqat plastikidan tayyorlangan klassik mexanik pompa. O‘rnatish oson, parvarishlash qulay.',
      volume: 'Universal 19L',
      price: 45000,
      visualVariant: 'mech-pump',
      stockQuantity: 28,
      category: 'equipment',
      imageUrl: '',
      inStock: true,
      featured: false,
      sortOrder: 13,
    },
  ];
}

export function createSeedCouriers(): Courier[] {
  return [
    {
      id: 'cour-1',
      name: 'Jasur Karimov',
      phone: '+998 90 124 45 10',
      vehicle: 'Damas · 01 A 412 AA',
      zone: 'Toshkent shahar · Chilonzor, Uchtepa',
      active: true,
    },
    {
      id: 'cour-2',
      name: 'Sardor Alimov',
      phone: '+998 93 551 88 22',
      vehicle: 'Labo · 01 B 780 DA',
      zone: 'Toshkent shahar · Yunusobod, Mirzo Ulug‘bek',
      active: true,
    },
    {
      id: 'cour-3',
      name: 'Otabek Tursunov',
      phone: '+998 99 302 19 04',
      vehicle: 'Damas · 01 C 905 EA',
      zone: 'Toshkent shahar · Yakkasaroy, Shayxontohur',
      active: true,
    },
    {
      id: 'cour-4',
      name: 'Farruhbek Zokirov',
      phone: '+998 91 774 33 18',
      vehicle: 'Cobalt · 01 K 318 FA',
      zone: 'Toshkent shahar · Mirobod, Yashnobod',
      active: true,
    },
    {
      id: 'cour-5',
      name: 'Azamat Qodirov',
      phone: '+998 94 612 09 55',
      vehicle: 'Labo · 01 M 522 GA',
      zone: 'Toshkent shahar · Olmazor, Shayxontohur',
      active: true,
    },
    {
      id: 'cour-6',
      name: 'Sherzod Islomov',
      phone: '+998 97 440 81 02',
      vehicle: 'Damas · 10 H 640 HA',
      zone: 'Toshkent viloyati · Qibray, Zangiota',
      active: true,
    },
    {
      id: 'cour-7',
      name: 'Dilmurod Xasanov',
      phone: '+998 90 805 67 29',
      vehicle: 'Changan · 01 P 219 JA',
      zone: 'Toshkent shahar · Sergeli, Bektemir, Yangihayot',
      active: true,
    },
    {
      id: 'cour-8',
      name: 'Bekzod Normatov',
      phone: '+998 93 219 74 40',
      vehicle: 'Labo · 01 R 874 KA',
      zone: 'Toshkent shahar · Chilonzor, Yakkasaroy',
      active: true,
    },
  ];
}

function createSeedOrders(): Order[] {
  const now = Date.now();
  const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

  return [
    // Active orders right now (covering all product categories)
    {
      id: 'ord-1009',
      orderCode: 'SUV-1009',
      customerName: 'Dilshodbek Rahimov',
      customerPhone: '+998 90 912 34 56',
      telegramUsername: 'dilshod_r',
      district: 'Chilonzor',
      address: 'Chilonzor 9-kvartal, 14-uy, 28-xonadon',
      paymentMethod: 'cash',
      notes: 'Domofon kodi 28#, tezroq yetkazing',
      items: [
        {
          productId: 'prod-19l-buloq',
          productName: 'Musaffo 19L Buloq Suvi',
          quantity: 6,
          unitPrice: 22000,
        },
        {
          productId: 'prod-combo-19l-5l',
          productName: 'Oila Dueti: 2 × 19L + 2 × 5L Suv',
          quantity: 2,
          unitPrice: 54000,
        },
      ],
      totalAmount: 240000,
      status: 'new',
      source: 'customer_bot',
      createdAt: iso(6),
      updatedAt: iso(6),
      statusHistory: [{status: 'new', at: iso(6), by: 'Zakazchi Bot'}],
    },
    {
      id: 'ord-1008',
      orderCode: 'SUV-1008',
      customerName: 'Madina Xolmatova',
      customerPhone: '+998 97 740 11 29',
      district: 'Yunusobod',
      address: 'Yunusobod 4-mavze, 22-uy, 11-xonadon',
      paymentMethod: 'card',
      notes: 'Chek yuborildi',
      items: [
        {
          productId: 'prod-combo-start-pump',
          productName: 'Start To‘plam: 2 × 19L + Elektr Pompa',
          quantity: 2,
          unitPrice: 129000,
        },
        {
          productId: 'prod-19l-mineral',
          productName: 'Musaffo 19L Mineral Balans',
          quantity: 4,
          unitPrice: 26000,
        },
      ],
      totalAmount: 362000,
      status: 'confirmed',
      source: 'customer_bot',
      courierId: 'cour-2',
      courierName: 'Sardor Alimov',
      createdAt: iso(15),
      updatedAt: iso(11),
      statusHistory: [
        {status: 'new', at: iso(15), by: 'Zakazchi Bot'},
        {status: 'confirmed', at: iso(11), by: 'Admin Panel'},
      ],
    },
    {
      id: 'ord-1007',
      orderCode: 'SUV-1007',
      customerName: 'Bobur Toshmatov',
      customerPhone: '+998 93 331 09 77',
      telegramUsername: 'bobur_office',
      district: 'Yakkasaroy',
      address: 'Shota Rustaveli ko‘chasi, 45-ofis, 3-qavat',
      paymentMethod: 'card',
      notes: 'Ofis resepshnga tushirib bering',
      items: [
        {
          productId: 'prod-combo-3plus1',
          productName: 'Baraka Aksiyasi: 3 × 19L + 5L Sovg‘a',
          quantity: 3,
          unitPrice: 66000,
        },
        {
          productId: 'prod-combo-office',
          productName: 'Ofis To‘plami: Alpine Kuler + 4 × 19L',
          quantity: 1,
          unitPrice: 1790000,
        },
        {
          productId: 'prod-19l-soft',
          productName: 'Choy & Qahva Uchun Yumshoq 19L',
          quantity: 3,
          unitPrice: 28000,
        },
      ],
      totalAmount: 2072000,
      status: 'delivering',
      source: 'customer_bot',
      courierId: 'cour-3',
      courierName: 'Otabek Tursunov',
      createdAt: iso(28),
      updatedAt: iso(9),
      statusHistory: [
        {status: 'new', at: iso(28), by: 'Zakazchi Bot'},
        {status: 'confirmed', at: iso(22), by: 'Admin Bot'},
        {status: 'delivering', at: iso(9), by: 'Admin Bot'},
      ],
    },
    {
      id: 'ord-1006',
      orderCode: 'SUV-1006',
      customerName: 'Sevara Mirzayeva',
      customerPhone: '+998 91 402 88 15',
      district: 'Mirzo Ulug‘bek',
      address: 'Qorasuv 6-mavze, 8-uy, 41-xonadon',
      paymentMethod: 'cash',
      notes: '',
      items: [
        {
          productId: 'prod-5l-pack',
          productName: 'Oila To‘plami 5L × 4',
          quantity: 4,
          unitPrice: 34000,
        },
        {
          productId: 'prod-10l-family',
          productName: 'Ixcham Buloq Suvi 10L × 2',
          quantity: 3,
          unitPrice: 30000,
        },
        {
          productId: 'prod-sport-pack',
          productName: 'Sport & Yo‘l To‘plami (0.5L × 12 + 1.5L × 6)',
          quantity: 2,
          unitPrice: 38000,
        },
        {
          productId: 'prod-usb-pump',
          productName: 'USB Elektr Suv Pompasi',
          quantity: 2,
          unitPrice: 115000,
        },
        {
          productId: 'prod-mech-pump',
          productName: 'Mexanik Suv Pompasi',
          quantity: 2,
          unitPrice: 45000,
        },
        {
          productId: 'prod-cooler-pro',
          productName: 'Alpine Pro Kuler (Issiq / Sovuq)',
          quantity: 1,
          unitPrice: 1850000,
        },
      ],
      totalAmount: 2472000,
      status: 'delivering',
      source: 'crm',
      courierId: 'cour-4',
      courierName: 'Farruhbek Zokirov',
      createdAt: iso(35),
      updatedAt: iso(14),
      statusHistory: [
        {status: 'new', at: iso(35), by: 'Admin CRM'},
        {status: 'confirmed', at: iso(25), by: 'Admin CRM'},
        {status: 'delivering', at: iso(14), by: 'Admin CRM'},
      ],
    },
    // Delivered orders (including yesterday's orders!) with 4.5 / 5.0 ratings & Uzbek comments covering all 13 products
    {
      id: 'ord-hist-1',
      orderCode: 'SUV-1010',
      customerName: 'Javohir Abdullayev',
      customerPhone: '+998 90 315 22 40',
      district: 'Olmazor',
      address: 'Beruniy ko‘chasi, 19-uy, 7-xonadon',
      paymentMethod: 'cash',
      notes: '',
      items: [
        {
          productId: 'prod-combo-19l-5l',
          productName: 'Oila Dueti: 2 × 19L + 2 × 5L Suv',
          quantity: 5,
          unitPrice: 54000,
        },
        {
          productId: 'prod-19l-buloq',
          productName: 'Musaffo 19L Buloq Suvi',
          quantity: 12,
          unitPrice: 22000,
        },
        {
          productId: 'prod-10l-family',
          productName: 'Ixcham Buloq Suvi 10L × 2',
          quantity: 6,
          unitPrice: 30000,
        },
      ],
      totalAmount: 714000,
      status: 'delivered',
      source: 'customer_bot',
      courierId: 'cour-5',
      courierName: 'Azamat Qodirov',
      rating: 5.0,
      reviewComment: 'Suv zo‘r, tez keladi, ta’mi juda shirin va yumshoq!',
      createdAt: iso(240),
      updatedAt: iso(190),
      statusHistory: [
        {status: 'new', at: iso(240), by: 'Zakazchi Bot'},
        {status: 'confirmed', at: iso(230), by: 'Admin Bot'},
        {status: 'delivering', at: iso(210), by: 'Admin Bot'},
        {status: 'delivered', at: iso(190), by: 'Admin Bot'},
      ],
    },
    {
      id: 'ord-hist-2',
      orderCode: 'SUV-1011',
      customerName: 'Kamola Rustamova',
      customerPhone: '+998 93 882 14 09',
      district: 'Mirobod',
      address: 'Oybek ko‘chasi, 32-uy, 16-xonadon',
      paymentMethod: 'card',
      notes: '',
      items: [
        {
          productId: 'prod-combo-start-pump',
          productName: 'Start To‘plam: 2 × 19L + Elektr Pompa',
          quantity: 4,
          unitPrice: 129000,
        },
        {
          productId: 'prod-combo-3plus1',
          productName: 'Baraka Aksiyasi: 3 × 19L + 5L Sovg‘a',
          quantity: 6,
          unitPrice: 66000,
        },
        {
          productId: 'prod-usb-pump',
          productName: 'USB Elektr Suv Pompasi',
          quantity: 5,
          unitPrice: 115000,
        },
      ],
      totalAmount: 1487000,
      status: 'delivered',
      source: 'customer_bot',
      courierId: 'cour-4',
      courierName: 'Farruhbek Zokirov',
      rating: 4.5,
      reviewComment: '45 daqiqada yetib keldi, kuryer juda xushmuomala ekan.',
      createdAt: iso(720),
      updatedAt: iso(670),
      statusHistory: [
        {status: 'new', at: iso(720), by: 'Zakazchi Bot'},
        {status: 'delivered', at: iso(670), by: 'Admin Bot'},
      ],
    },
    {
      id: 'ord-hist-3',
      orderCode: 'SUV-1012',
      customerName: 'Umidjon Sultonov',
      customerPhone: '+998 99 514 70 88',
      district: 'Sergeli',
      address: 'Sergeli 6-mavze, 41-uy, 22-xonadon',
      paymentMethod: 'cash',
      notes: '',
      items: [
        {
          productId: 'prod-19l-mineral',
          productName: 'Musaffo 19L Mineral Balans',
          quantity: 9,
          unitPrice: 26000,
        },
        {
          productId: 'prod-19l-soft',
          productName: 'Choy & Qahva Uchun Yumshoq 19L',
          quantity: 7,
          unitPrice: 28000,
        },
        {
          productId: 'prod-sport-pack',
          productName: 'Sport & Yo‘l To‘plami (0.5L × 12 + 1.5L × 6)',
          quantity: 8,
          unitPrice: 38000,
        },
      ],
      totalAmount: 734000,
      status: 'delivered',
      source: 'customer_bot',
      courierId: 'cour-7',
      courierName: 'Dilmurod Xasanov',
      rating: 5.0,
      reviewComment: 'Choy va qahvaga juda maza qiladi, rahmat!',
      createdAt: iso(1150),
      updatedAt: iso(1100),
      statusHistory: [
        {status: 'new', at: iso(1150), by: 'Zakazchi Bot'},
        {status: 'delivered', at: iso(1100), by: 'Admin CRM'},
      ],
    },
    {
      id: 'ord-hist-4',
      orderCode: 'SUV-1013',
      customerName: 'Akmaljon Tursunov',
      customerPhone: '+998 94 210 99 33',
      district: 'Shayxontohur',
      address: 'Labzak ko‘chasi, 12-ofis',
      paymentMethod: 'card',
      notes: '',
      items: [
        {
          productId: 'prod-combo-office',
          productName: 'Ofis To‘plami: Alpine Kuler + 4 × 19L',
          quantity: 2,
          unitPrice: 1790000,
        },
        {
          productId: 'prod-cooler-pro',
          productName: 'Alpine Pro Kuler (Issiq / Sovuq)',
          quantity: 2,
          unitPrice: 1850000,
        },
        {
          productId: 'prod-mech-pump',
          productName: 'Mexanik Suv Pompasi',
          quantity: 4,
          unitPrice: 45000,
        },
      ],
      totalAmount: 7460000,
      status: 'delivered',
      source: 'crm',
      courierId: 'cour-3',
      courierName: 'Otabek Tursunov',
      rating: 5.0,
      reviewComment: 'Ofisimiz uchun muntazam zakaz qilamiz, xizmat a’lo.',
      createdAt: iso(1440),
      updatedAt: iso(1380),
      statusHistory: [
        {status: 'new', at: iso(1440), by: 'Admin CRM'},
        {status: 'delivered', at: iso(1380), by: 'Admin CRM'},
      ],
    },
    {
      id: 'ord-hist-5',
      orderCode: 'SUV-1014',
      customerName: 'Nilufar Azizova',
      customerPhone: '+998 90 488 65 00',
      district: 'Mirzo Ulug‘bek',
      address: 'Buyuk Ipak Yo‘li, 108-uy, 5-xonadon',
      paymentMethod: 'card',
      notes: '',
      items: [
        {
          productId: 'prod-5l-pack',
          productName: 'Oila To‘plami 5L × 4',
          quantity: 10,
          unitPrice: 34000,
        },
      ],
      totalAmount: 340000,
      status: 'delivered',
      source: 'customer_bot',
      courierId: 'cour-2',
      courierName: 'Sardor Alimov',
      rating: 4.5,
      reviewComment: 'Oilamiz bilan doim shu yerdan olamiz, idishlari top-toza.',
      createdAt: iso(1680),
      updatedAt: iso(1620),
      statusHistory: [
        {status: 'new', at: iso(1680), by: 'Zakazchi Bot'},
        {status: 'delivered', at: iso(1620), by: 'Admin Bot'},
      ],
    },
  ];
}

function createInitialData(): DatabaseSchema {
  const now = Date.now();
  const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

  const products = createSeedProducts();
  const couriers = createSeedCouriers();
  const orders = createSeedOrders();

  const customers: Customer[] = [];
  for (const order of [...orders].reverse()) {
    upsertCustomerInList(customers, order);
  }

  return {
    nextOrderNum: 1010,
    products,
    orders,
    customers,
    couriers,
    botConfig: {
      customerBotToken: '',
      adminBotToken: '',
      adminChatIds: [],
      paymentCardNumber: DEFAULT_CARD_NUMBER,
      paymentCardHolder: DEFAULT_CARD_HOLDER,
      customerBotBio: DEFAULT_BOT_BIO,
    },
    botLogs: [
      {
        id: 'log-1',
        bot: 'customer',
        direction: 'in',
        summary: 'Zakazchi botidan yangi buyurtma qabul qilindi (SUV-1009)',
        orderCode: 'SUV-1009',
        timestamp: iso(6),
      },
      {
        id: 'log-2',
        bot: 'admin',
        direction: 'out',
        summary: 'SUV-1008 buyurtma tafsiloti va cheki Admin botiga uzatildi',
        orderCode: 'SUV-1008',
        timestamp: iso(15),
      },
      {
        id: 'log-3',
        bot: 'admin',
        direction: 'in',
        summary: 'Admin botida SUV-1007 holati "Yo‘lda" ga o‘zgartirildi',
        orderCode: 'SUV-1007',
        timestamp: iso(9),
      },
    ],
    telegramPhoneMap: {},
    telegramUsernameMap: {},
  };
}

function upsertCustomerInList(customers: Customer[], order: Order): void {
  const normPhone = normalizePhone(order.customerPhone);
  const existing = customers.find(
    (c) =>
      normalizePhone(c.phone) === normPhone ||
      (order.telegramChatId && c.telegramChatId === order.telegramChatId),
  );
  if (existing) {
    existing.name = order.customerName || existing.name;
    existing.district = order.district || existing.district;
    existing.address = order.address || existing.address;
    if (order.telegramChatId) existing.telegramChatId = order.telegramChatId;
    if (order.telegramUsername) existing.telegramUsername = order.telegramUsername;
    existing.totalOrders += 1;
    if (order.status !== 'cancelled') {
      existing.totalSpent += order.totalAmount;
    }
    existing.lastOrderAt = order.createdAt;
  } else {
    customers.push({
      id: `cust-${crypto.randomUUID().slice(0, 8)}`,
      name: order.customerName,
      phone: formatPhoneDisplay(order.customerPhone),
      district: order.district,
      address: order.address,
      telegramChatId: order.telegramChatId,
      telegramUsername: order.telegramUsername,
      totalOrders: 1,
      totalSpent: order.status !== 'cancelled' ? order.totalAmount : 0,
      lastOrderAt: order.createdAt,
      notes: '',
    });
  }
}

let db: DatabaseSchema | null = null;

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
}

function getTashkentDayKey(ms: number): string {
  return new Date(ms + 5 * 3600_000).toISOString().slice(0, 10);
}

function applyAutoDeliveryAndReviews(orders: Order[]): Order[] {
  const updatedOrders: Order[] = [];
  const nowMs = Date.now();
  const oneHourAgo = nowMs - 3600_000;
  const twoHoursAgo = nowMs - 2 * 3600_000;
  const todayTashkent = getTashkentDayKey(nowMs);

  for (const order of orders) {
    const createdMs = new Date(order.createdAt).getTime();
    const orderDayTashkent = getTashkentDayKey(createdMs);
    const isFromPreviousDay = orderDayTashkent < todayTashkent;
    const isStaleDelivering = order.status === 'delivering' && createdMs < oneHourAgo;
    const isStaleActive =
      isFromPreviousDay ||
      isStaleDelivering ||
      ((order.status === 'new' || order.status === 'confirmed') && createdMs < twoHoursAgo);

    let touched = false;
    if (
      isStaleActive &&
      (order.status === 'new' || order.status === 'confirmed' || order.status === 'delivering')
    ) {
      order.status = 'delivered';
      order.updatedAt = new Date().toISOString();
      order.statusHistory.push({
        status: 'delivered',
        at: order.updatedAt,
        by: 'Soatlik avto-yetkazildi',
      });
      touched = true;
    }

    if (order.status === 'delivered' && (!order.rating || !order.reviewComment)) {
      const rev = pickDeliveredReview(order.orderCode || order.id);
      order.rating = rev.rating;
      order.reviewComment = rev.comment;
      touched = true;
    }

    if (touched) {
      updatedOrders.push(order);
    }
  }
  return updatedOrders;
}

export function runHourlyMaintenance(): Order[] {
  const store = loadDb();
  const updated = applyAutoDeliveryAndReviews(store.orders);
  if (updated.length > 0) {
    saveDb();
  }
  return updated;
}

export function loadDb(): DatabaseSchema {
  if (db) return db;
  ensureDir();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
        let changed = false;
        const seedProducts = createSeedProducts();
        for (const seed of seedProducts) {
          const existing = parsed.products.find((p) => p.id === seed.id);
          if (!existing) {
            parsed.products.push(seed);
            changed = true;
          } else {
            if (typeof existing.stockQuantity !== 'number') {
              existing.stockQuantity = existing.inStock ? 50 : 0;
              changed = true;
            }
            if (existing.stockQuantity > 0 && !existing.inStock) {
              existing.inStock = true;
              changed = true;
            }
            if (existing.imageUrl !== seed.imageUrl) {
              existing.imageUrl = seed.imageUrl;
              changed = true;
            }
            if (seed.visualVariant && existing.visualVariant !== seed.visualVariant) {
              existing.visualVariant = seed.visualVariant;
              changed = true;
            }
            if (seed.sortOrder && existing.sortOrder !== seed.sortOrder) {
              existing.sortOrder = seed.sortOrder;
              changed = true;
            }
            if (seed.oldPrice && !existing.oldPrice) {
              existing.oldPrice = seed.oldPrice;
              existing.savingsText = seed.savingsText;
              changed = true;
            }
          }
        }

        // Ensure all 8 couriers exist
        const seedCouriers = createSeedCouriers();
        for (const c of seedCouriers) {
          if (!parsed.couriers.some((existing) => existing.id === c.id)) {
            parsed.couriers.push(c);
            changed = true;
          }
        }

        // Ensure rich seed orders (both active and historical delivered) exist so Inventory & Delivery never shows zeros
        if (!parsed.orders.some((o) => o.id === 'ord-hist-4')) {
          const richOrders = createSeedOrders();
          let maxOrderNum = Number(parsed.nextOrderNum) || 1006;
          for (const existing of parsed.orders) {
            const m = existing.orderCode.match(/\d+/);
            if (m) maxOrderNum = Math.max(maxOrderNum, Number(m[0]) + 1);
          }

          for (const ro of richOrders) {
            if (parsed.orders.some((o) => o.id === ro.id)) continue;
            const codeCollision = parsed.orders.some((o) => o.orderCode === ro.orderCode);
            const orderToInsert = codeCollision
              ? {...ro, orderCode: `SUV-${maxOrderNum++}`}
              : ro;
            const m = orderToInsert.orderCode.match(/\d+/);
            if (m) maxOrderNum = Math.max(maxOrderNum, Number(m[0]) + 1);
            parsed.orders.push(orderToInsert);
            upsertCustomerInList(parsed.customers, orderToInsert);
            changed = true;
          }
          parsed.orders.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
          parsed.nextOrderNum = Math.max(parsed.nextOrderNum || 1015, maxOrderNum);
        }

        // Auto-complete stale/yesterday orders and populate ratings/comments on delivered orders
        const autoUpdated = applyAutoDeliveryAndReviews(parsed.orders);
        if (autoUpdated.length > 0) {
          changed = true;
        }

        if (!parsed.botConfig.paymentCardNumber) {
          parsed.botConfig.paymentCardNumber = DEFAULT_CARD_NUMBER;
          changed = true;
        }
        if (!parsed.botConfig.paymentCardHolder) {
          parsed.botConfig.paymentCardHolder = DEFAULT_CARD_HOLDER;
          changed = true;
        }
        if (!parsed.botConfig.customerBotBio) {
          parsed.botConfig.customerBotBio = DEFAULT_BOT_BIO;
          changed = true;
        }
        db = parsed;
        if (changed) saveDb();
        return db;
      }
    } catch {
      // Fallback to fresh seed if file corrupted
    }
  }
  db = createInitialData();
  saveDb();
  return db;
}

export function saveDb(): void {
  if (!db) return;
  ensureDir();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function toPublicOrderSummary(order: Order): PublicOrderSummary {
  const totalQuantity = order.items.reduce((acc, i) => acc + i.quantity, 0);
  const itemsSummary = order.items.map((i) => `${i.productName} × ${i.quantity}`).join(', ');
  return {
    id: order.id,
    orderCode: order.orderCode,
    district: order.district,
    itemsSummary,
    totalQuantity,
    totalAmount: order.totalAmount,
    status: order.status,
    source: order.source,
    courierName: order.courierName,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    statusHistory: order.statusHistory,
  };
}

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  telegramChatId?: string;
  telegramUsername?: string;
  district: string;
  address: string;
  paymentMethod: PaymentMethod;
  receiptFileId?: string;
  receiptType?: 'photo' | 'document';
  notes?: string;
  items: Array<{productId: string; quantity: number}>;
  source: OrderSource;
}

export function createOrderRecord(input: CreateOrderInput): Order {
  const store = loadDb();
  const resolvedItems: OrderItem[] = [];

  for (const item of input.items) {
    const product = store.products.find((p) => p.id === item.productId);
    if (!product) {
      throw new Error(`Mahsulot topilmadi: ${item.productId}`);
    }
    const qty = Math.max(1, Math.min(100, Math.floor(Number(item.quantity) || 1)));
    product.stockQuantity = Math.max(0, product.stockQuantity - qty);
    if (product.stockQuantity === 0) {
      product.inStock = false;
    }
    resolvedItems.push({
      productId: product.id,
      productName: product.name,
      quantity: qty,
      unitPrice: product.price,
    });
  }

  if (resolvedItems.length === 0) {
    throw new Error('Kamida bitta mahsulot tanlang');
  }

  const totalAmount = resolvedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const orderCode = `SUV-${store.nextOrderNum++}`;
  const nowIso = new Date().toISOString();

  const normPhone = normalizePhone(input.customerPhone);
  let resolvedChatId = input.telegramChatId;
  if (!resolvedChatId && normPhone && store.telegramPhoneMap[normPhone]) {
    resolvedChatId = store.telegramPhoneMap[normPhone];
  }
  const cleanUsername = input.telegramUsername?.replace(/^@/, '').trim().toLowerCase();
  if (!resolvedChatId && cleanUsername && store.telegramUsernameMap[cleanUsername]) {
    resolvedChatId = store.telegramUsernameMap[cleanUsername];
  }

  if (resolvedChatId && normPhone) {
    store.telegramPhoneMap[normPhone] = resolvedChatId;
  }
  if (resolvedChatId && cleanUsername) {
    store.telegramUsernameMap[cleanUsername] = resolvedChatId;
  }

  const sourceActorLabel =
    input.source === 'website'
      ? 'Sayt'
      : input.source === 'customer_bot'
        ? 'Zakazchi Bot'
        : 'Admin CRM';

  const newOrder: Order = {
    id: `ord-${crypto.randomUUID().slice(0, 8)}`,
    orderCode,
    customerName: input.customerName.trim(),
    customerPhone: formatPhoneDisplay(input.customerPhone),
    telegramChatId: resolvedChatId,
    telegramUsername: cleanUsername || undefined,
    district: input.district.trim(),
    address: input.address.trim(),
    paymentMethod: input.paymentMethod,
    receiptFileId: input.receiptFileId,
    receiptType: input.receiptType,
    notes: (input.notes || '').trim(),
    items: resolvedItems,
    totalAmount,
    status: 'new',
    source: input.source,
    createdAt: nowIso,
    updatedAt: nowIso,
    statusHistory: [{status: 'new', at: nowIso, by: sourceActorLabel}],
  };

  store.orders.unshift(newOrder);
  upsertCustomerInList(store.customers, newOrder);
  saveDb();
  return newOrder;
}

export function updateOrderRecord(
  orderId: string,
  updates: {status?: OrderStatus; courierId?: string | null; notes?: string},
  actorLabel: string,
): Order | null {
  const store = loadDb();
  const order = store.orders.find((o) => o.id === orderId || o.orderCode === orderId);
  if (!order) return null;

  const prevStatus = order.status;
  if (updates.status && updates.status !== order.status) {
    order.status = updates.status;
    order.statusHistory.push({
      status: updates.status,
      at: new Date().toISOString(),
      by: actorLabel,
    });

    if (updates.status === 'delivered' && (!order.rating || !order.reviewComment)) {
      const rev = pickDeliveredReview(order.orderCode || order.id);
      order.rating = rev.rating;
      order.reviewComment = rev.comment;
    }

    if (prevStatus !== 'cancelled' && updates.status === 'cancelled') {
      for (const item of order.items) {
        const prod = store.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockQuantity += item.quantity;
          if (prod.stockQuantity > 0) prod.inStock = true;
        }
      }
    } else if (prevStatus === 'cancelled' && updates.status !== 'cancelled') {
      for (const item of order.items) {
        const prod = store.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockQuantity = Math.max(0, prod.stockQuantity - item.quantity);
          if (prod.stockQuantity === 0) prod.inStock = false;
        }
      }
    }

    const cust = store.customers.find(
      (c) => normalizePhone(c.phone) === normalizePhone(order.customerPhone),
    );
    if (cust) {
      if (prevStatus !== 'cancelled' && updates.status === 'cancelled') {
        cust.totalSpent = Math.max(0, cust.totalSpent - order.totalAmount);
      } else if (prevStatus === 'cancelled' && updates.status !== 'cancelled') {
        cust.totalSpent += order.totalAmount;
      }
    }
  }

  if (updates.courierId !== undefined) {
    if (updates.courierId === null || updates.courierId === '') {
      order.courierId = undefined;
      order.courierName = undefined;
    } else {
      const courier = store.couriers.find((c) => c.id === updates.courierId);
      if (courier) {
        order.courierId = courier.id;
        order.courierName = courier.name;
      }
    }
  }

  if (updates.notes !== undefined) {
    order.notes = updates.notes.trim();
  }

  order.updatedAt = new Date().toISOString();
  saveDb();
  return order;
}

export function addBotLog(entry: Omit<BotLogEntry, 'id' | 'timestamp'>): BotLogEntry {
  const store = loadDb();
  const item: BotLogEntry = {
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  store.botLogs.unshift(item);
  if (store.botLogs.length > 60) {
    store.botLogs = store.botLogs.slice(0, 60);
  }
  saveDb();
  return item;
}

export function computeAdminStats(): AdminStats {
  const store = loadDb();
  let activeOrders = 0;
  let deliveredOrders = 0;
  let totalRevenue = 0;
  let websiteOrders = 0;
  let botOrders = 0;
  let crmOrders = 0;

  const deliveringByProduct = new Map<string, number>();
  const deliveredByProduct = new Map<string, number>();

  for (const o of store.orders) {
    const isActive = o.status === 'new' || o.status === 'confirmed' || o.status === 'delivering';
    if (isActive) {
      activeOrders += 1;
      for (const item of o.items) {
        deliveringByProduct.set(
          item.productId,
          (deliveringByProduct.get(item.productId) || 0) + item.quantity,
        );
      }
    }
    if (o.status === 'delivered') {
      deliveredOrders += 1;
      for (const item of o.items) {
        deliveredByProduct.set(
          item.productId,
          (deliveredByProduct.get(item.productId) || 0) + item.quantity,
        );
      }
    }
    if (o.status !== 'cancelled') {
      totalRevenue += o.totalAmount;
    }
    if (o.source === 'website') websiteOrders += 1;
    else if (o.source === 'customer_bot') botOrders += 1;
    else crmOrders += 1;
  }

  const productStats: ProductDeliveryStat[] = [...store.products]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => ({
      productId: p.id,
      productName: p.name,
      volume: p.volume,
      category: p.category,
      inStock: p.inStock,
      stockQuantity: p.stockQuantity,
      deliveringQuantity: deliveringByProduct.get(p.id) || 0,
      deliveredQuantity: deliveredByProduct.get(p.id) || 0,
    }));

  const totalStockRemaining = productStats.reduce((s, p) => s + p.stockQuantity, 0);
  const totalUnitsDelivering = productStats.reduce((s, p) => s + p.deliveringQuantity, 0);
  const totalUnitsDelivered = productStats.reduce((s, p) => s + p.deliveredQuantity, 0);

  return {
    totalOrders: store.orders.length,
    activeOrders,
    deliveredOrders,
    totalRevenue,
    websiteOrders,
    botOrders,
    crmOrders,
    totalCustomers: store.customers.length,
    totalStockRemaining,
    totalUnitsDelivering,
    totalUnitsDelivered,
    productStats,
  };
}
