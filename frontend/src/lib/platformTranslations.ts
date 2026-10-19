'use client';

import { formatMoney, loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';

const RTL_LANGUAGES = new Set(['ar', 'ur', 'fa', 'he']);

export function isRtlLanguage(code: string): boolean {
  return RTL_LANGUAGES.has((code || 'en').toLowerCase());
}

export function applyDocumentLanguage(code: string): void {
  if (typeof document === 'undefined') return;
  const normalized = (code || 'en').toLowerCase();
  document.documentElement.lang = normalized;
  document.documentElement.dir = isRtlLanguage(normalized) ? 'rtl' : 'ltr';
}

/**
 * Core UI phrase dictionary keyed by English source text -> language code -> translation.
 */
const PHRASE_TRANSLATIONS: Record<string, Record<string, string>> = {
  'Global marketplace · Verified vendors · Secure worldwide checkout': {
    fr: 'Marché mondial · Vendeurs vérifiés · Paiement mondial sécurisé',
    es: 'Mercado global · Vendedores verificados · Pago seguro mundial',
    pt: 'Mercado global · Vendedores verificados · Checkout seguro mundial',
    de: 'Globaler Marktplatz · Verifizierte Händler · Sicherer weltweiter Checkout',
    it: 'Mercato globale · Venditori verificati · Pagamento sicuro in tutto il mondo',
    nl: 'Wereldwijde marktplaats · Geverifieerde verkopers · Veilig wereldwijd afrekenen',
    ru: 'Глобальный маркетплейс · Проверенные продавцы · Безопасная оплата по всему миру',
    tr: 'Küresel pazar yeri · Doğrulanmış satıcılar · Güvenli dünya çapında ödeme',
    ar: 'سوق عالمي · بائعون موثوقون · دفع آمن حول العالم',
    ur: 'عالمی مارکیٹ پلیس · تصدیق شدہ فروش · محفوظ عالمی چیک آؤٹ',
    fa: 'بازار جهانی · فروشندگان تأییدشده · پرداخت امن در سراسر جهان',
    he: 'שוק عالمי · מוכרים מאומתים · תשלום מאובטח בכל העולם',
    hi: 'वैश्विक बाज़ार · सत्यापित विक्रेता · सुरक्षित विश्वव्यापी चेकआउट',
    bn: 'গ্লোবাল মার্কেটপ্লেস · যাচাইকৃত বিক্রেতা · নিরাপদ বিশ্বব্যাপী চেকআউট',
    zh: '全球商城 · 认证商家 · 全球安全结账',
    ja: 'グローバルマーケット · 認証済み販売者 · 世界中どこでも安全決済',
    ko: '글로벌 마켓플레이스 · 인증된 판매자 · 안전한 글로벌 결제',
    id: 'Pasar global · Vendor terverifikasi · Checkout aman di seluruh dunia',
    vi: 'Thị trường toàn cầu · Nhà bán đã xác minh · Thanh toán an toàn toàn cầu',
    ha: 'Kasuwar duniya · Dillalai tabbatattu · Biyan kuɗi amintacce a duniya',
    yo: 'Ọjà agbaye · Àwọn olùtà tí a fọwọ́sí · Isanwo ailewu kakiri agbaye',
    ig: 'Ahịa ụwa · Ndị na-ere ahịa akwadoro · Ịkwụ ụgwọ echedoro n’ụwa niile',
    pcm: 'Global market · Verified sellers · Safe payment worldwide',
    sw: 'Soko la kimataifa · Wauzaji waliothibitishwa · Malipo salama duniani kote',
    am: 'ዓለም አቀፍ ገበያ · የተረጋገጡ ነጋዴዎች · አስተማማኝ ክፍያ',
    zu: 'Imakethe yomhlaba · Abathengisi abaqinisekisiwe · Ukukhokha okuphephile',
    xh: 'Imarike yehlabathi · Abathengisi abaqinisekisiweyo · Intlawulo ekhuselekileyo',
    af: 'Globale mark · Geverifieerde verkopers · Veilige wêreldwye betaling',
    so: 'Suuqa caalamiga · Ganacsato la xaqiijiyay · Lacag bixin ammaan ah',
    rw: 'Isoko mpuzamahanga · Abacuruzi bemejwe · Kwishyura mutekanye',
    tw: 'Wiase gua · Aguadifoɔ a wɔagye wɔn atom · Tergua a ɛyɛ dwoodwoo',
    wo: 'Jaayum àdduna · Jaaykat yu wóor · Fey gu mucc ayib',
  },
  Help: {
    fr: 'Aide', es: 'Ayuda', pt: 'Ajuda', de: 'Hilfe', it: 'Aiuto', nl: 'Hulp',
    ru: 'Помощь', tr: 'Yardım', ar: 'مساعدة', ur: 'مدد', fa: 'راهنما', he: 'עזרה',
    hi: 'सहायता', bn: 'সহায়তা', zh: '帮助', ja: 'ヘルプ', ko: '고객센터',
    id: 'Bantuan', vi: 'Trợ giúp', ha: 'Taimako', yo: 'Ìrànlọ́wọ́', ig: 'Enyemaka',
    pcm: 'Help', sw: 'Msaada', am: 'እገዛ', zu: 'Usizo', xh: 'Uncedo',
    af: 'Hulp', so: 'Caawinaad', rw: 'Ubufasha', tw: 'Mmoa', wo: 'Ndimbal',
  },
  'Track order': {
    fr: 'Suivre la commande', es: 'Rastrear pedido', pt: 'Rastrear pedido', de: 'Bestellung verfolgen',
    it: 'Traccia ordine', nl: 'Bestelling volgen', ru: 'Отследить заказ', tr: 'Siparişi takip et',
    ar: 'تتبع الطلب', ur: 'آرڈر ٹریک کریں', fa: 'پیگیری سفارش', he: 'מעקב הזמנה',
    hi: 'ऑर्डर ट्रैक करें', bn: 'অর্ডার ট্র্যাক করুন', zh: '追踪订单', ja: '注文追跡', ko: '주문 조회',
    id: 'Lacak pesanan', vi: 'Theo dõi đơn hàng', ha: 'Bincika oda', yo: 'Tọpinpin aṣẹ', ig: 'ịchọpụta ngwongwo',
    pcm: 'Track your order', sw: 'Fuatilia oda', am: 'ትዕዛዝ ይከታተሉ', zu: 'Landela i-oda',
    xh: 'Landela i-odolo', af: 'Volg bestelling', so: 'Raac dalabka', rw: 'Kurikirana komande',
    tw: 'Di wo nneɛma akyi', wo: 'Topp sa ndigal',
  },
  'Sell on WMPC': {
    fr: 'Vendre sur WMPC', es: 'Vender en WMPC', pt: 'Vender na WMPC', de: 'Auf WMPC verkaufen',
    it: 'Vendi su WMPC', nl: 'Verkopen op WMPC', ru: 'Продавать на WMPC', tr: 'WMPC’de Satış Yap',
    ar: 'البيع على WMPC', ur: 'WMPC پر فروخت کریں', fa: 'فروش در WMPC', he: 'מכירה ב-WMPC',
    hi: 'WMPC पर बेचें', bn: 'WMPC-তে বিক্রি করুন', zh: '在 WMPC 开店', ja: 'WMPCで出品', ko: 'WMPC 입점하기',
    id: 'Jual di WMPC', vi: 'Bán hàng trên WMPC', ha: 'Sayar a WMPC', yo: 'Tà lórí WMPC', ig: 'Ree na WMPC',
    pcm: 'Sell for WMPC', sw: 'Uza kwenye WMPC', am: 'በWMPC ላይ ይሽጡ', zu: 'Thengisa ku-WMPC',
    xh: 'Thengisa ku-WMPC', af: 'Verkoop op WMPC', so: 'Ku iibi WMPC', rw: 'Gurisha kuri WMPC',
    tw: 'Tɔn adeɛ wɔ WMPC', wo: 'Jaay ci WMPC',
  },
  Menu: {
    fr: 'Menu', es: 'Menú', pt: 'Menu', de: 'Menü', it: 'Menu', nl: 'Menu',
    ru: 'Меню', tr: 'Menü', ar: 'القائمة', ur: 'مینو', fa: 'منو', he: 'תפריט',
    hi: 'मेनू', bn: 'মেনু', zh: '菜单', ja: 'メニュー', ko: '메뉴',
    id: 'Menu', vi: 'Danh mục', ha: 'Menu', yo: 'Àkójọ', ig: 'Ndepụta',
    pcm: 'Menu', sw: 'Menyu', am: 'ማውጫ', zu: 'Imenyu', xh: 'Imenyu',
    af: 'Spyskaart', so: 'Liiska', rw: 'Ibikubiyemo', tw: 'Menu', wo: 'Menu',
  },
  'Sign in': {
    fr: 'Connexion', es: 'Iniciar sesión', pt: 'Entrar', de: 'Anmelden',
    it: 'Accedi', nl: 'Inloggen', ru: 'Войти', tr: 'Giriş yap',
    ar: 'تسجيل الدخول', ur: 'سائن ان', fa: 'ورود', he: 'התחברות',
    hi: 'साइन इन', bn: 'সাইন ইন', zh: '登录', ja: 'ログイン', ko: '로그인',
    id: 'Masuk', vi: 'Đăng nhập', ha: 'Shiga', yo: 'Wọlé', ig: 'Banye',
    pcm: 'Sign in', sw: 'Ingia', am: 'ይግቡ', zu: 'Ngena', xh: 'Ngena',
    af: 'Meld aan', so: 'Soo gal', rw: 'Injira', tw: 'Hyɛ mu', wo: 'Dugg',
  },
  'Join free': {
    fr: 'Inscription gratuite', es: 'Únete gratis', pt: 'Cadastre-se grátis', de: 'Kostenlos registrieren',
    it: 'Iscriviti gratis', nl: 'Gratis aanmelden', ru: 'Регистрация', tr: 'Ücretsiz katıl',
    ar: 'انضم مجاناً', ur: 'مفت شامل ہوں', fa: 'عضویت رایگان', he: 'הצטרפות חינם',
    hi: 'मुफ़्त जुड़ें', bn: 'বিনামূল্যে যোগ দিন', zh: '免费注册', ja: '無料登録', ko: '무료 가입',
    id: 'Daftar gratis', vi: 'Đăng ký miễn phí', ha: 'Shiga kyauta', yo: 'Darapọ̀ ọ̀fẹ́', ig: 'Sonye n’efu',
    pcm: 'Join free', sw: 'Jiunge bure', am: 'በነጻ ይቀላቀሉ', zu: 'Joyina mahhala', xh: 'Joyina simahla',
    af: 'Sluit gratis aan', so: 'Ku biir bilaash', rw: 'Iyandikishe ku buntu', tw: 'Dɔm kwa', wo: 'Bokk ci باطل',
  },
  Dashboard: {
    fr: 'Tableau de bord', es: 'Panel', pt: 'Painel', de: 'Dashboard', it: 'Pannello', nl: 'Dashboard',
    ru: 'Панель', tr: 'Panel', ar: 'لوحة التحكم', ur: 'ڈیش بورڈ', fa: 'داشبورد', he: 'לוח בקרה',
    hi: 'डैशबोर्ड', bn: 'ড্যাশবোর্ড', zh: '控制台', ja: 'ダッシュボード', ko: '대시보드',
    id: 'Dasbor', vi: 'Bảng điều khiển', ha: 'Shafin kulawa', yo: 'Pátákó ìṣàkóso', ig: 'ibe njikwa',
    pcm: 'Dashboard', sw: 'Dashibodi', am: 'ዳሽቦርድ', zu: 'Ideshibhodi', xh: 'Ideshibhodi',
    af: 'Paneelbord', so: 'Dashboard', rw: 'Imbonerahamwe', tw: 'Dashboard', wo: 'Dashboard',
  },
  'Product pick for you': {
    fr: 'Sélection de produits pour vous', es: 'Selección de productos para ti', pt: 'Seleção de produtos para você',
    de: 'Produktauswahl für Sie', it: ' Prodotti scelti per te', nl: 'Productselectie voor jou',
    ru: 'Подборка товаров для вас', tr: 'Sizin için ürün seçimi', ar: 'منتجات مختارة لك',
    ur: 'آپ کے لیے منتخب مصنوعات', fa: 'محصولات برگزیده برای شما', he: 'מוצרים שנבחרו עבורך',
    hi: 'आपके लिए चुने गए उत्पाद', bn: 'আপনার জন্য বাছাই করা পণ্য', zh: '为您精选商品',
    ja: 'あなたへのおすすめ商品', ko: '회원님을 위한 추천 상품', id: 'Pilihan produk untuk Anda',
    vi: 'Sản phẩm chọn lọc cho bạn', ha: 'Zaɓaɓɓun kayayyaki don ku', yo: 'Àwọn ọjà tí a yàn fún ọ',
    ig: 'Ngwaahịa ahọpụtara maka gị', pcm: 'Product wey we pick for you', sw: 'Bidhaa zilizochaguliwa kwako',
    am: 'ለእርስዎ የተመረጡ ምርቶች', zu: 'Imikhiqizooyakhethelwe wena', xh: 'Iimveliso ezikhethelwe wena',
    af: 'Produkkeuse vir jou', so: 'Alaabo laguu xulay', rw: 'Ibicuruzwa byatoranyirijwe wowe',
    tw: 'Nneɛma a yɛayi ama wo', wo: 'Njur yi ñu la tànnal',
  },
  'curated for you': {
    fr: 'sélectionné pour vous', es: 'seleccionado para ti', pt: 'selecionado para você',
    de: 'für Sie kuratiert', it: 'curato per te', nl: 'speciaal voor jou',
    ru: 'подобрано для вас', tr: 'sizin için seçildi', ar: 'مختارة خصيصاً لك',
    zh: '为您甄选', ja: '厳選アイテム', ko: '맞춤 큐레이션', hi: 'आपके लिए विशेष',
    ha: 'an zaɓa muku', yo: 'a yàn fún ọ', ig: 'ahọpụtara maka gị', pcm: 'picked specially for you',
    sw: 'imeandaliwa kwako',
  },
  'Handpicked marketplace highlights tailored to your browsing': {
    fr: 'Sélection phare du marché adaptée à votre navigation',
    es: 'Destacados del mercado seleccionados según tu navegación',
    pt: 'Destaques do mercado selecionados para sua navegação',
    de: 'Handverlesene Marktplatz-Highlights passend zu Ihrem Verlauf',
    ar: 'أبرز منتجات السوق المختارة بعناية حسب تصفحك',
    zh: '根据您的浏览量身定制的商城精选好物',
    ha: 'Zaɓaɓɓun kayayyaki na musamman bisa ga abubuwan da kuke duba',
    yo: 'Àwọn ọjà pàtàkì tí a ṣàkójọpọ̀ fún ìwádìí rẹ',
    ig: 'Ngwaahịa pụrụ iche ahọpụtara dịka ihe ị na-achọ si dị',
    pcm: 'Correct marketplace products wey match wetin you dey check',
    sw: 'Bidhaa bora za sokoni zilizochaguliwa kulingana na unavyovinjari',
  },
  'Explore all': {
    fr: 'Tout explorer', es: 'Explorar todo', pt: 'Explorar tudo', de: 'Alle entdecken',
    it: 'Esplora tutto', nl: 'Alles bekijken', ru: 'Смотреть все', tr: 'Tümünü keşfet',
    ar: 'استكشاف الكل', zh: '浏览全部', ja: 'すべて見る', ko: '전체 보기',
    ha: 'Duba duka', yo: 'Wo gbogbo rẹ̀', ig: 'Chọpụta ha niile', pcm: 'See everything', sw: 'Chunguza zote',
  },
  'More products to explore': {
    fr: 'Plus de produits à découvrir', es: 'Más productos para explorar', pt: 'Mais produtos para explorar',
    de: 'Weitere Produkte entdecken', it: 'Altri prodotti da esplorare', nl: 'Meer producten om te ontdekken',
    ru: 'Больше товаров для обзора', tr: 'Keşfedilecek daha fazla ürün', ar: 'المزيد من المنتجات لاستكشافها',
    ur: 'دریافت کرنے کے لیے مزید مصنوعات', fa: 'محصولات بیشتر برای کاوش', he: 'מוצרים נוספים לגילוי',
    hi: 'खोजने के लिए और उत्पाद', bn: 'অন্বেষণ করার জন্য আরও পণ্য', zh: '更多精选商品',
    ja: 'さらに商品を探索', ko: '더 많은 상품 둘러보기', id: 'Lebih banyak produk untuk dijelajahi',
    vi: 'Thêm sản phẩm để khám phá', ha: 'Ƙarin kayayyaki don dubawa', yo: 'Àwọn ọjà míràn láti ṣàwárí',
    ig: 'Ngwaahịa ndị ọzọ ị ga-achọpụta', pcm: 'More products wey you fit check', sw: 'Bidhaa zaidi za kuchunguza',
  },
  'Featured Marketplace': {
    fr: 'Marché en vedette', es: 'Mercado destacado', pt: 'Mercado em destaque',
    de: 'Empfohlener Marktplatz', ar: 'السوق المميز', zh: '精选商城',
    ha: 'fitaccen kasuwa', yo: 'Ọjà Pàtàkì', ig: 'Ahịa Pụrụ Iche', pcm: 'Featured Market', sw: 'Soko Maarufu',
  },
  'Discover Best Sellers': {
    fr: 'Découvrir les meilleures ventes', es: 'Descubre los más vendidos', pt: 'Descubra os mais vendidos',
    de: 'Bestseller entdecken', ar: 'اكتشف الأكثر مبيعاً', zh: '发现畅销好物',
    ha: 'Gano mafi yawan sayarwa', yo: 'Ṣàwárí àwọn tó tà jùlọ', ig: 'Chọpụta ndị kacha ere',
    pcm: 'See Wetin People Dey Buy Pass', sw: 'Gundua Zinazouzwa Zaidi',
  },
  'All Categories': {
    fr: 'Toutes les catégories', es: 'Todas las categorías', pt: 'Todas as categorias',
    de: 'Alle Kategorien', it: 'Tutte le categorie', nl: 'Alle categorieën',
    ru: 'Все категории', tr: 'Tüm Kategoriler', ar: 'جميع الفئات',
    zh: '所有分类', ja: 'すべてのカテゴリー', ko: '전체 카테고리',
    ha: 'Duk Rukunoni', yo: 'Gbogbo Ìsọ̀rí', ig: 'Ụdị Niile', pcm: 'All Categories', sw: 'Kategoria Zote',
  },
  'Add to cart': {
    fr: 'Ajouter au panier', es: 'Añadir al carrito', pt: 'Adicionar ao carrinho',
    de: 'In den Warenkorb', it: 'Aggiungi al carrello', nl: 'In winkelwagen',
    ru: 'В корзину', tr: 'Sepete ekle', ar: 'أضف إلى السلة',
    zh: '加入购物车', ja: 'カートに追加', ko: '장바구니 담기',
    ha: 'Saka a kwando', yo: 'Fi sí apẹ̀rẹ̀', ig: 'Tinye n’ụgbọ', pcm: 'Put for cart', sw: 'Weka kwenye kikapu',
  },
  'Buy now': {
    fr: 'Acheter maintenant', es: 'Comprar ahora', pt: 'Comprar agora',
    de: 'Jetzt kaufen', it: 'Acquista ora', nl: 'Nu kopen',
    ru: 'Купить сейчас', tr: 'Şimdi satın al', ar: 'اشتر الآن',
    zh: '立即购买', ja: '今すぐ購入', ko: '바로 구매',
    ha: 'Saya yanzu', yo: 'Rà báyìí', ig: 'Zụta ugbu a', pcm: 'Buy am now', sw: 'Nunua sasa',
  },
  'More to love': {
    fr: 'Plus à aimer', es: 'Más para amar', pt: 'Mais para amar',
    de: 'Mehr zum Verlieben', ar: 'المزيد مما ستحبه', zh: '猜你喜欢',
    ha: 'Ƙarin abubuwan so', yo: 'Àwọn míràn tí o máa fẹ́ràn', ig: 'Ndị ọzọ ị ga-ahụ n’anya',
    pcm: 'More things wey go sweet you', sw: 'Zaidi za kupenda',
  },
  Orders: {
    fr: 'Commandes', es: 'Pedidos', pt: 'Pedidos', de: 'Bestellungen',
    ar: 'الطلبات', zh: '订单', ha: 'Ododi', yo: 'Àwọn aṣẹ', ig: 'Ịzụ ahịa', sw: 'Oda',
  },
  Messages: {
    fr: 'Messages', es: 'Mensajes', pt: 'Mensagens', de: 'Nachrichten',
    ar: 'الرسائل', zh: '消息', ha: 'Saƙonni', yo: 'Àwọn ìránṣẹ́', ig: 'Ozi', sw: 'Ujumbe',
  },
  Wallet: {
    fr: 'Portefeuille', es: 'Billetera', pt: 'Carteira', de: 'Geldbörse',
    ar: 'المحفظة', zh: '钱包', ha: 'Jakar kuɗi', yo: 'Àpò owó', ig: 'Obere akpa ego', sw: 'Pochi',
  },
  Wishlist: {
    fr: 'Favoris', es: 'Lista de deseos', pt: 'Lista de desejos', de: 'Wunschliste',
    ar: 'المفضلة', zh: '心愿单', ha: 'Abubuwan so', yo: 'Àkójọ ìfẹ́', ig: 'Ndepụta ọchịchọ', sw: 'Orodha ya matamanio',
  },
  Cart: {
    fr: 'Panier', es: 'Carrito', pt: 'Carrinho', de: 'Warenkorb',
    ar: 'السلة', zh: '购物车', ha: 'Kwando', yo: 'Apẹ̀rẹ̀', ig: 'Ụgbọ ahịa', sw: 'Kikapu',
  },
};

const LOWERCASE_INDEX: Map<string, Record<string, string>> = new Map(
  Object.entries(PHRASE_TRANSLATIONS).map(([eng, map]) => [eng.toLowerCase(), map])
);

export function translateText(text: string, lang: string = loadLanguage()): string {
  const code = (lang || 'en').toLowerCase();
  if (code === 'en' || !text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  const direct = PHRASE_TRANSLATIONS[trimmed]?.[code] ?? LOWERCASE_INDEX.get(trimmed.toLowerCase())?.[code];
  if (direct) {
    return text.replace(trimmed, direct);
  }
  return text;
}

const originalTextNodes = new WeakMap<Text, string>();
const originalNgnAmounts = new WeakMap<Text, { prefix: string; amount: number; suffix: string }>();
const originalPlaceholders = new WeakMap<Element, string>();

const NGN_PRICE_REGEX = /^(.*?)₦\s*([0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SELECT', 'OPTION', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);

/**
 * Synchronize the rendered DOM with the active language and currency preferences.
 * Preserves original English text and original NGN amounts in WeakMaps so
 * switching between any number of languages/currencies is reversible and exact.
 */
export function syncPlatformDomPreferences(root?: ParentNode | null): void {
  if (typeof document === 'undefined') return;
  const lang = loadLanguage();
  const currency = loadCurrency();
  applyDocumentLanguage(lang);

  const scope = root ?? document.body;
  if (!scope) return;

  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode() as Text | null;

  while (current) {
    const parent = current.parentElement;
    if (parent && !SKIP_TAGS.has(parent.tagName)) {
      const val = current.nodeValue ?? '';

      // 1. Track & convert NGN price nodes across any page when currency changes
      if (!originalNgnAmounts.has(current)) {
        const match = val.match(NGN_PRICE_REGEX);
        if (match) {
          const numeric = Number(match[2].replace(/,/g, ''));
          if (Number.isFinite(numeric)) {
            originalNgnAmounts.set(current, { prefix: match[1], amount: numeric, suffix: match[3] });
          }
        }
      }
      const ngnEntry = originalNgnAmounts.get(current);
      if (ngnEntry) {
        const formatted =
          currency === 'NGN'
            ? `₦${ngnEntry.amount.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
            : formatMoney(ngnEntry.amount, currency);
        const nextPriceText = `${ngnEntry.prefix}${formatted}${ngnEntry.suffix}`;
        if (current.nodeValue !== nextPriceText) {
          current.nodeValue = nextPriceText;
        }
      } else {
        // 2. Track & translate UI text nodes when language changes
        if (!originalTextNodes.has(current)) {
          originalTextNodes.set(current, val);
        }
        const original = originalTextNodes.get(current) ?? val;
        const nextText = lang === 'en' ? original : translateText(original, lang);
        if (current.nodeValue !== nextText) {
          current.nodeValue = nextText;
        }
      }
    }
    current = walker.nextNode() as Text | null;
  }

  if ('querySelectorAll' in scope) {
    const inputs = scope.querySelectorAll('input[placeholder]');
    inputs.forEach((el) => {
      if (!originalPlaceholders.has(el)) {
        originalPlaceholders.set(el, el.getAttribute('placeholder') || '');
      }
      const orig = originalPlaceholders.get(el) || '';
      const next = lang === 'en' ? orig : translateText(orig, lang);
      if (el.getAttribute('placeholder') !== next) {
        el.setAttribute('placeholder', next);
      }
    });
  }
}
