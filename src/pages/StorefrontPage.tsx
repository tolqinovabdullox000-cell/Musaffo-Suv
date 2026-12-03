import {useCallback, useEffect, useMemo, useState} from 'react';
import {AnimatePresence} from 'motion/react';
import {Search, Send} from 'lucide-react';
import {MountainSpringIntro} from '../components/MountainSpringIntro.tsx';
import {ProductImage} from '../components/ProductImage.tsx';
import {ThemeSwitch} from '../components/ThemeSwitch.tsx';
import {DEFAULT_SEED_PRODUCTS} from '../data/seedProducts.ts';
import {useTheme} from '../hooks/useTheme.ts';
import {useRealtimeSocket} from '../hooks/useWebSocket.ts';
import type {Product, ProductCategory} from '../types.ts';
import {formatSum} from '../utils/format.ts';

const ENV_BOT_USERNAME =
  (import.meta.env.VITE_CUSTOMER_BOT_USERNAME as string | undefined)?.trim() || null;

export function StorefrontPage() {
  const {theme, setTheme} = useTheme();
  const [showIntro, setShowIntro] = useState(true);
  const [products, setProducts] = useState<Product[]>(DEFAULT_SEED_PRODUCTS);
  const [customerBotUsername, setCustomerBotUsername] = useState<string | null>(ENV_BOT_USERNAME);
  const [loading, setLoading] = useState(false);
  const [botNotice, setBotNotice] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const res = await fetch('/api/public/catalog');
        if (!active || !res.ok) return;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return;
        const data = (await res.json()) as {
          products?: Product[];
          customerBotUsername?: string | null;
        };
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
        if (data.customerBotUsername) {
          setCustomerBotUsername(data.customerBotUsername);
        }
      } catch {
        // Keep DEFAULT_SEED_PRODUCTS visible on static/serverless hosting when /api is unreachable
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const handleWsEvent = useCallback((evt: Record<string, unknown>) => {
    if (evt.type === 'products:updated' && Array.isArray(evt.products)) {
      setProducts(evt.products as Product[]);
    } else if (evt.type === 'public:bot:updated') {
      setCustomerBotUsername((evt.customerBotUsername as string | null) || null);
    }
  }, []);

  useRealtimeSocket(handleWsEvent);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.subtitle.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, categoryFilter, searchQuery]);

  const getBotUrl = (productId?: string): string | null => {
    if (!customerBotUsername) return null;
    const clean = customerBotUsername.replace(/^@/, '');
    if (productId) {
      return `https://t.me/${clean}?start=prod_${encodeURIComponent(productId)}`;
    }
    return `https://t.me/${clean}`;
  };

  const handleTelegramRedirect = (e: React.MouseEvent, productId?: string) => {
    const url = getBotUrl(productId);
    if (!url) {
      e.preventDefault();
      setBotNotice(
        'Telegram zakazchi boti hozircha sozlanmoqda. Iltimos, +998 71 200 45 45 raqami orqali bog‘laning.',
      );
      window.setTimeout(() => setBotNotice(null), 5000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#041324] dark:text-sky-50">
      <AnimatePresence>
        {showIntro && <MountainSpringIntro onComplete={() => setShowIntro(false)} />}
      </AnimatePresence>

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md transition-colors dark:border-[#183d66] dark:bg-[#06182c]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#bosh-sahifa"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            Musaffo Suv
          </a>

          {/* Zone 2: Clean single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-sky-200/80">
            <a
              href="#bosh-sahifa"
              className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0 dark:hover:text-sky-300"
            >
              Bosh sahifa
            </a>
            <a
              href="#mahsulotlar"
              className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0 dark:hover:text-sky-300"
            >
              Mahsulotlar
            </a>
            <a
              href="#afzalliklar"
              className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0 dark:hover:text-sky-300"
            >
              Afzalliklar
            </a>
            <a
              href="#telegram-bot"
              className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0 dark:hover:text-sky-300"
            >
              Telegram Bot
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action -> Telegram Bot */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={getBotUrl() || '#telegram-bot'}
              target={customerBotUsername ? '_blank' : undefined}
              rel={customerBotUsername ? 'noopener noreferrer' : undefined}
              onClick={(e) => handleTelegramRedirect(e)}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Send className="h-4 w-4" />
              <span>Telegramdan buyurtma</span>
            </a>
          </div>
        </div>
      </header>

      {botNotice && (
        <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-center text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-200">
          {botNotice}
        </div>
      )}

      <main>
        {/* Section 1: Hero Split + 4-Column Service Strip */}
        <section
          id="bosh-sahifa"
          className="border-b border-slate-200 bg-white transition-colors dark:border-[#183d66] dark:bg-[#06182c]"
        >
          <div className="mx-auto max-w-7xl px-6 py-10 lg:py-14">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-[#133355]">
              <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-300">
                Toshkent · Chotqol tog‘ bulog‘i · Har kuni 08:00 — 22:00
              </p>
              <ThemeSwitch theme={theme} onChange={setTheme} />
            </div>

            <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6 lg:pr-6">
                <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900 [text-wrap:balance] dark:text-white">
                  Tog‘ buloqlaridan toza suv — 45 daqiqada uyingizgacha
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-sky-200/80">
                  Tabiiy minerallarga boy 19L idishlar, tejamkor 19L + 5L aksiya
                  to‘plamlari, zamonaviy kuler va pompalar. Istalgan variantni tanlang va
                  Telegram botimiz orqali buyurtma bering.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <a
                    href={getBotUrl() || '#telegram-bot'}
                    target={customerBotUsername ? '_blank' : undefined}
                    rel={customerBotUsername ? 'noopener noreferrer' : undefined}
                    onClick={(e) => handleTelegramRedirect(e)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    <Send className="h-4 w-4" />
                    <span>Telegramdan buyurtma berish</span>
                  </a>
                  <a
                    href="#mahsulotlar"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-100 dark:hover:bg-[#0c2845]"
                  >
                    To‘plamlar va aksiyalar
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-72 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-96 lg:h-full lg:min-h-[420px] dark:border-[#183d66] dark:bg-[#081e36]">
                  <img
                    src="/src/assets/images/musaffo_hero_alpine_1796297293641.jpg"
                    alt="Musaffo Suv — Tog‘ buloq suvi va shisha grafin"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* 4-column Service Strip directly below Hero Split */}
            <div
              id="afzalliklar"
              className="mt-12 grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/70 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x dark:divide-[#183d66] dark:border-[#183d66] dark:bg-[#081e36]"
            >
              <div className="p-5">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
                  45 daqiqa
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-sky-200/75">
                  Toshkentning barcha tumanlariga tezkor yetkazib berish
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
                  20% gacha
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-sky-200/75">
                  19L + 5L va Pompa kombo to‘plamlarida maxsus chegirmalar
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
                  0 so‘m yetkazish
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-sky-200/75">
                  Eshik oldigacha bepul yetkazish va bo‘sh idishni almashtirish
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
                  pH 7.4 — 7.8
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-sky-200/75">
                  Ozon va UV filtratsiyadan o‘tgan tabiiy mineral muvozanat
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Rich Products & Combo Bundles Catalog */}
        <section id="mahsulotlar" className="mx-auto max-w-7xl px-6 py-16">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Suv, kombo to‘plamlar va jihozlar
              </h2>
              <p className="mt-2 text-base text-slate-600 dark:text-sky-200/75">
                13 xil foydali variant — oilaviy chegirmalar, sovg‘ali to‘plamlar va alohida
                idishlar. Tugmani bosing va Telegramda darhol buyurtma bering.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-sky-300/50" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Mahsulot qidirish..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none sm:w-48 dark:border-[#1c4673] dark:bg-[#081e36] dark:text-sky-50 dark:placeholder:text-sky-300/45 dark:focus:border-sky-400"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 overflow-x-auto dark:border-[#1c4673] dark:bg-[#081e36]">
                {[
                  {id: 'all', label: 'Barchasi'},
                  {id: 'combo', label: 'Aksiya va Kombo'},
                  {id: '19l', label: '19L Butilka'},
                  {id: 'pack', label: '5L / 10L / Sport'},
                  {id: 'equipment', label: 'Kuler va Pompa'},
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id as 'all' | ProductCategory)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryFilter === tab.id
                        ? 'bg-sky-700 text-white dark:bg-sky-600'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-sky-200/75 dark:hover:bg-[#0c2845] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white p-4 dark:border-[#183d66] dark:bg-[#081e36]"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="mt-8 rounded-xl border border-slate-200 bg-white p-12 text-center dark:border-[#183d66] dark:bg-[#081e36]">
              <p className="text-base font-medium text-slate-700 dark:text-sky-100">
                So‘rovingiz bo‘yicha mahsulot topilmadi
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-[#1c4673] dark:text-sky-100 dark:hover:bg-[#0c2845]"
              >
                Filtrni tozalash
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const botProductUrl = getBotUrl(product.id);
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 dark:border-[#183d66] dark:bg-[#081e36] dark:hover:border-sky-500/50"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-100 bg-slate-100 dark:border-[#143457] dark:bg-[#06182c]">
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.name}
                        title={product.name}
                        visualVariant={product.visualVariant}
                        className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-sky-300/70">
                        <span className="font-medium text-slate-700 dark:text-sky-200">
                          {product.volume}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{product.subtitle}</span>
                      </div>

                      <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {product.name}
                      </h3>

                      {product.savingsText && (
                        <p className="mt-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
                          {product.savingsText}
                        </p>
                      )}

                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-sky-200/80">
                        {product.description}
                      </p>

                      {product.bundleIncludes && product.bundleIncludes.length > 0 && (
                        <p className="mt-2.5 text-xs text-slate-500 dark:text-sky-300/70">
                          Tarkibi: {product.bundleIncludes.join(' · ')}
                        </p>
                      )}

                      <div className="mt-5 flex items-end justify-between gap-4 border-t border-slate-100 pt-4 mt-auto dark:border-[#143457]">
                        <div>
                          {product.oldPrice && (
                            <p className="font-mono text-xs text-slate-400 line-through tabular-nums dark:text-sky-300/45">
                              {formatSum(product.oldPrice)}
                            </p>
                          )}
                          <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
                            {formatSum(product.price)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-sky-300/65">
                            {product.inStock ? 'Mavjud · Bepul yetkazish' : 'Vaqtincha tugagan'}
                          </p>
                        </div>

                        {!product.inStock ? (
                          <span className="text-xs font-medium text-slate-400 dark:text-sky-300/50">
                            Tugagan
                          </span>
                        ) : (
                          <a
                            href={botProductUrl || '#telegram-bot'}
                            target={botProductUrl ? '_blank' : undefined}
                            rel={botProductUrl ? 'noopener noreferrer' : undefined}
                            onClick={(e) => handleTelegramRedirect(e, product.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Buyurtma berish</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 3: Telegram Bot Order Banner */}
        <section
          id="telegram-bot"
          className="border-t border-slate-200 bg-white transition-colors dark:border-[#183d66] dark:bg-[#06182c]"
        >
          <div className="mx-auto max-w-7xl px-6 py-16">
            <div className="flex flex-col justify-between gap-8 rounded-2xl border border-transparent bg-slate-900 p-8 text-white sm:p-10 lg:flex-row lg:items-center dark:border-[#1c4673] dark:bg-[#0a2340]">
              <div className="max-w-xl">
                <p className="text-xs font-medium text-sky-300">
                  Tezkor va qulay · Telegram Zakazchi Boti
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                  Telegram orqali buyurtma bering
                </h2>
                <p className="mt-3 text-base leading-relaxed text-slate-300 dark:text-sky-200/80">
                  Botimiz orqali kerakli suv yoki kombo to‘plamni tanlang, naqd yoki karta
                  orqali to‘lovni belgilang va manzilingizni yuboring — 45 daqiqada
                  eshigingizda bo‘lamiz.
                </p>
              </div>

              <div className="flex flex-col items-start gap-3 shrink-0 lg:items-end">
                <a
                  href={getBotUrl() || '#telegram-bot'}
                  target={customerBotUsername ? '_blank' : undefined}
                  rel={customerBotUsername ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleTelegramRedirect(e)}
                  className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-sky-500 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-sky-400 whitespace-nowrap"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {customerBotUsername
                      ? `Telegramdan buyurtma berish (@${customerBotUsername})`
                      : 'Telegramdan buyurtma berish'}
                  </span>
                </a>
                <span className="text-xs text-slate-400 dark:text-sky-300/65">
                  Har kuni 08:00 — 22:00 · Toshkent bo‘ylab bepul yetkazish
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 transition-colors dark:border-[#183d66] dark:bg-[#041324]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-6 py-10 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-base font-bold text-slate-900 dark:text-white">
              Musaffo Suv
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-sky-300/65">
              Toshkent shahri bo‘ylab toza ichimlik suvi yetkazib berish xizmati · +998 71 200 45 45
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600 dark:text-sky-200/80">
            <a href="#bosh-sahifa" className="hover:text-slate-900 dark:hover:text-white">
              Bosh sahifa
            </a>
            <a href="#mahsulotlar" className="hover:text-slate-900 dark:hover:text-white">
              Mahsulotlar
            </a>
            <a href="#afzalliklar" className="hover:text-slate-900 dark:hover:text-white">
              Afzalliklar
            </a>
            <a
              href={getBotUrl() || '#telegram-bot'}
              target={customerBotUsername ? '_blank' : undefined}
              rel={customerBotUsername ? 'noopener noreferrer' : undefined}
              onClick={(e) => handleTelegramRedirect(e)}
              className="font-semibold text-sky-700 hover:text-sky-800 dark:text-sky-300 dark:hover:text-sky-200"
            >
              Telegramdan buyurtma berish
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
