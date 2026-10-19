'use client';

import { formatMoney, loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';
import {
  FAMILY_FALLBACK,
  normalizeCopyKey,
  resolveUiCopy,
  UI_COPY_TRANSLATIONS,
} from './uiCopy';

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

type LangMap = Record<string, string>;

/**
 * Full-sentence and UI phrase translations across the marketplace.
 */
const PHRASE_TRANSLATIONS: Record<string, LangMap> = {
  'Global marketplace · Verified vendors · Secure worldwide checkout': {
    fr: 'Marché mondial · Vendeurs vérifiés · Paiement mondial sécurisé',
    es: 'Mercado global · Vendedores verificados · Pago seguro mundial',
    pt: 'Mercado global · Vendedores verificados · Checkout seguro mundial',
    de: 'Globaler Marktplatz · Verifizierte Händler · Sicherer weltweiter Checkout',
    it: 'Mercato globale · Venditori verificati · Pagamento sicuro nel mondo',
    nl: 'Wereldwijde marktplaats · Geverifieerde verkopers · Veilig wereldwijd afrekenen',
    ru: 'Глобальный маркетплейс · Проверенные продавцы · Безопасная оплата по всему миру',
    tr: 'Küresel pazar yeri · Doğrulanmış satıcılar · Güvenli dünya çapında ödeme',
    ar: 'سوق عالمي · بائعون موثوقون · دفع آمن حول العالم',
    ur: 'عالمی مارکیٹ پلیس · تصدیق شدہ فروش · محفوظ عالمی چیک آؤٹ',
    fa: 'بازار جهانی · فروشندگان تأییدشده · پرداخت امن در سراسر جهان',
    he: 'שוק עולמי · מוכרים מאומתים · תשלום מאובטח בכל העולם',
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
    tw: 'Wiase gua · Aguadifoɔ a wɔagye wɔn atom · Tua ka dwoodwoo',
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
    id: 'Lacak pesanan', vi: 'Theo dõi đơn hàng', ha: 'Bincika oda', yo: 'Tọpinpin aṣẹ', ig: 'Ịchọpụta ngwongwo',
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
  'Sign in': {
    fr: 'Connexion', es: 'Iniciar sesión', pt: 'Entrar', de: 'Anmelden',
    it: 'Accedi', nl: 'Inloggen', ru: 'Войти', tr: 'Giriş yap',
    ar: 'تسجيل الدخول', ur: 'سائن ان', fa: 'ورود', he: 'התחברות',
    hi: 'साइन इन', bn: 'সাইন ইন', zh: '登录', ja: 'ログイン', ko: '로그인',
    id: 'Masuk', vi: 'Đăng nhập', ha: 'Shiga', yo: 'Wọlé', ig: 'Banye',
    pcm: 'Enter account', sw: 'Ingia', am: 'ይግቡ', zu: 'Ngena', xh: 'Ngena',
    af: 'Meld aan', so: 'Soo gal', rw: 'Injira', tw: 'Hyɛ mu', wo: 'Dugg',
  },
  'Join free': {
    fr: 'Inscription gratuite', es: 'Únete gratis', pt: 'Cadastre-se grátis', de: 'Kostenlos registrieren',
    it: 'Iscriviti gratis', nl: 'Gratis aanmelden', ru: 'Регистрация', tr: 'Ücretsiz katıl',
    ar: 'انضم مجاناً', ur: 'مفت شامل ہوں', fa: 'عضویت رایگان', he: 'הצטרפות חינם',
    hi: 'मुफ़्त जुड़ें', bn: 'বিনামূল্যে যোগ দিন', zh: '免费注册', ja: '無料登録', ko: '무료 가입',
    id: 'Daftar gratis', vi: 'Đăng ký miễn phí', ha: 'Shiga kyauta', yo: 'Darapọ̀ ọ̀fẹ́', ig: 'Sonye n’efu',
    pcm: 'Join free', sw: 'Jiunge bure', am: 'በነጻ ይቀላቀሉ', zu: 'Joyina mahhala', xh: 'Joyina simahla',
    af: 'Sluit gratis aan', so: 'Ku biir bilaash', rw: 'Iyandikishe ku buntu', tw: 'Dɔm kwa', wo: 'Bokk ci',
  },
  Dashboard: {
    fr: 'Tableau de bord', es: 'Panel', pt: 'Painel', de: 'Dashboard', it: 'Pannello', nl: 'Dashboard',
    ru: 'Панель', tr: 'Panel', ar: 'لوحة التحكم', ur: 'ڈیش بورڈ', fa: 'داشبورد', he: 'לוח בקרה',
    hi: 'डैशबोर्ड', bn: 'ড্যাশবোর্ড', zh: '控制台', ja: 'ダッシュボード', ko: '대시보드',
    id: 'Dasbor', vi: 'Bảng điều khiển', ha: 'Shafin kulawa', yo: 'Pátákó ìṣàkóso', ig: 'Ibe njikwa',
    pcm: 'Dashboard', sw: 'Dashibodi', am: 'ዳሽቦርድ', zu: 'Ideshibhodi', xh: 'Ideshibhodi',
    af: 'Paneelbord', so: 'Dashboard', rw: 'Imbonerahamwe', tw: 'Dashboard', wo: 'Dashboard',
  },
  'Product pick for you': {
    fr: 'Sélection de produits pour vous', es: 'Selección de productos para ti', pt: 'Seleção de produtos para você',
    de: 'Produktauswahl für Sie', it: 'Prodotti scelti per te', nl: 'Productselectie voor jou',
    ru: 'Подборка товаров для вас', tr: 'Sizin için ürün seçimi', ar: 'منتجات مختارة لك',
    ur: 'آپ کے لیے منتخب مصنوعات', fa: 'محصولات برگزیده برای شما', he: 'מוצרים שנבחרו עבורך',
    hi: 'आपके लिए चुने गए उत्पाद', bn: 'আপনার জন্য বাছাই করা পণ্য', zh: '为您精选商品',
    ja: 'あなたへのおすすめ商品', ko: '회원님을 위한 추천 상품', id: 'Pilihan produk untuk Anda',
    vi: 'Sản phẩm chọn lọc cho bạn', ha: 'Zaɓaɓɓun kayayyaki don ku', yo: 'Àwọn ọjà tí a yàn fún ọ',
    ig: 'Ngwaahịa ahọpụtara maka gị', pcm: 'Product wey we pick for you', sw: 'Bidhaa zilizochaguliwa kwako',
    am: 'ለእርስዎ የተመረጡ ምርቶች', zu: 'Imikhiqizo ekhethelwe wena', xh: 'Iimveliso ezikhethelwe wena',
    af: 'Produkkeuse vir jou', so: 'Alaabo laguu xulay', rw: 'Ibicuruzwa byatoranyirijwe wowe',
    tw: 'Nneɛma a yɛayi ama wo', wo: 'Njur yi ñu la tànnal',
  },
  'curated for you': {
    fr: 'sélectionné pour vous', es: 'seleccionado para ti', pt: 'selecionado para você',
    de: 'für Sie kuratiert', it: 'curato per te', nl: 'speciaal voor jou',
    ru: 'подобрано для вас', tr: 'sizin için seçildi', ar: 'مختارة خصيصاً لك',
    ur: 'آپ کے لیے خاص', fa: 'ویژه شما', he: 'נבחר עבורך',
    hi: 'आपके लिए विशेष', bn: 'আপনার জন্য বাছাইকৃত', zh: '为您甄选',
    ja: '厳選アイテム', ko: '맞춤 큐레이션', id: 'dipilih untuk Anda', vi: 'dành riêng cho bạn',
    ha: 'an zaɓa muku', yo: 'a yàn fún ọ', ig: 'ahọpụtara maka gị', pcm: 'picked specially for you',
    sw: 'imeandaliwa kwako', am: 'ለእርስዎ የተዘጋጀ', zu: 'okukhethelwe wena', xh: 'okukhethelwe wena',
    af: 'gekies vir jou', so: 'laguu diyaariyay', rw: 'byateguriwe wowe', tw: 'yɛasiesie ama wo', wo: 'ñu jagleel la ko',
  },
  'Handpicked marketplace highlights tailored to your browsing': {
    fr: 'Sélection phare du marché adaptée à votre navigation',
    es: 'Destacados del mercado seleccionados según tu navegación',
    pt: 'Destaques do mercado selecionados para sua navegação',
    de: 'Handverlesene Marktplatz-Highlights passend zu Ihrem Verlauf',
    it: 'Prodotti in evidenza selezionati in base alla tua navigazione',
    nl: 'Handgeselecteerde hoogtepunten afgestemd op jouw zoekgedrag',
    ru: 'Избранные товары маркетплейса на основе ваших просмотров',
    tr: 'Gezinmenize göre özenle seçilmiş pazar yeri fırsatları',
    ar: 'أبرز منتجات السوق المختارة بعناية حسب تصفحك',
    zh: '根据您的浏览量身定制的商城精选好物',
    ja: '閲覧履歴に合わせて厳選された注目アイテム',
    ko: '최근 둘러본 상품을 기반으로 엄선한 추천 상품',
    hi: 'आपकी ब्राउज़िंग के अनुसार चुने गए विशेष उत्पाद',
    ha: 'Zaɓaɓɓun kayayyaki na musamman bisa ga abubuwan da kuke duba',
    yo: 'Àwọn ọjà pàtàkì tí a ṣàkójọpọ̀ fún ìwádìí rẹ',
    ig: 'Ngwaahịa pụrụ iche ahọpụtara dịka ihe ị na-achọ si dị',
    pcm: 'Correct marketplace products wey match wetin you dey check',
    sw: 'Bidhaa bora za sokoni zilizochaguliwa kulingana na unavyovinjari',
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
    am: 'ተጨማሪ ምርቶችን ያስሱ', zu: 'eminye imikhiqizo yokuhlola', xh: 'Ezinye iimveliso zokuphonononga',
    af: 'Meer produkte om te verken', so: 'Alaabo badan oo aad sahamin karto', rw: 'Ibindi bicuruzwa byo gusura',
    tw: 'Nneɛma foforɔ a wobɛhwɛ', wo: 'Yeneen njur ngir seet',
  },
  'Big Deals.\nBigger Savings.': {
    fr: 'Grandes Offres.\nPlus d’Économies.', es: 'Grandes Ofertas.\nMayores Ahorros.',
    pt: 'Grandes Ofertas.\nMaiores Economias.', de: 'Große Angebote.\nGrößere Ersparnisse.',
    it: 'Grandi Offerte.\nRisparmi Maggiori.', nl: 'Grote Deals.\nGrotere Besparingen.',
    ru: 'Большие Скидки.\nБольшая Выгода.', tr: 'Büyük Fırsatlar.\nDaha Büyük Tasarruf.',
    ar: 'عروض كبرى.\nتوفير أكبر.', zh: '超值钜惠\n省得更多', ja: 'ビッグディール\nもっとお得に', ko: '빅딜 특가\n더 큰 할인 혜택',
    hi: 'बड़े ऑफ़र।\nबड़ी बचत।', ha: 'Manyan Rangwame.\nBabban Tattali.', yo: 'Àdínkù Nlá.\nÌfowópamọ́ Púpọ̀.',
    ig: 'Nnukwu Ego Mbụdala.\nNnukwu Nchekwa.', pcm: 'Bigasha Deals.\nBetter Savings.', sw: 'Ofa Kubwa.\nAkiba Zaidi.',
  },
  'Fresh Finds.\nEvery Day.': {
    fr: 'Nouveautés.\nChaque Jour.', es: 'Novedades.\nCada Día.', pt: 'Novidades.\nTodos os Dias.',
    de: 'Frische Entdeckungen.\nJeden Tag.', ar: 'منتجات جديدة.\nكل يوم.', zh: '每日新发现\n好物上新',
    ha: 'Sabbin Kayayyaki.\nKowace Rana.', yo: 'Ọjà Tuntun.\nOjoojúmọ́.', ig: 'Ngwaahịa Ọhụrụ.\nKwa Ụbọchị.',
    pcm: 'Fresh Things.\nEvery Day.', sw: 'Bidhaa Mpya.\nKila Siku.',
  },
  'Shop Better.\nLive Smarter.': {
    fr: 'Achetez Mieux.\nVivez Mieux.', es: 'Compra Mejor.\nVive Mejor.', pt: 'Compre Melhor.\nViva Melhor.',
    de: 'Besser Einkaufen.\nSmarter Leben.', ar: 'تسوق أفضل.\nحياة أذكى.', zh: '品质购物\n智慧生活',
    ha: 'Sayi Mai Kyau.\nRayuwa Cikin Sauƙi.', yo: 'Ra Tí Ó Dára.\nGbé Ìgbé Ayé Ọlọ́gbọ́n.',
    ig: 'Zụọ Ahịa Nke Ọma.\nBie Ndụ Karia.', pcm: 'Shop Better.\nLive Smarter.', sw: 'Nunua Bora.\nIshi kwa Akili.',
  },
};

/**
 * Multi-language vocabulary dictionary for compositional phrase and word translation across all 33 languages.
 * Ordered longest-first at runtime so multi-word phrases translate before individual words.
 */
const VOCABULARY_BY_LANG: Record<string, Record<string, string>> = {
  fr: {
    'Shop all products': 'Voir tous les produits', 'Shop by Category': 'Acheter par catégorie', 'View All Categories': 'Voir toutes les catégories',
    'All Categories': 'Toutes les catégories', 'Popular Categories': 'Catégories populaires', 'Discover Best Sellers': 'Découvrir les meilleures ventes',
    'Featured Products': 'Produits en vedette', 'Featured Marketplace': 'Marché en vedette', 'Top Rated Vendors': 'Vendeurs les mieux notés',
    'Upcoming events': 'Événements à venir', 'View all events': 'Voir tous les événements', 'Events & tickets': 'Événements et billets',
    'Professional services': 'Services professionnels', 'Request for Quotation': 'Demande de devis', 'Explore all': 'Tout explorer',
    'View All': 'Tout voir', 'See All': 'Tout voir', 'Shop Now': 'Acheter maintenant', 'New Arrivals': 'Nouveautés',
    'Your brand here': 'Votre marque ici', 'Reach more buyers': 'Touchez plus d’acheteurs', 'Learn more': 'En savoir plus', 'Learn More': 'En savoir plus',
    'Advertise': 'Publier une annonce', 'Sponsored': 'Sponsorisé', 'Live Now': 'En direct', 'No one is live right now': 'Personne n’est en direct',
    'See upcoming streams': 'Voir les prochains directs', 'Add to cart': 'Ajouter au panier', 'Buy now': 'Acheter maintenant',
    'Out of stock': 'Rupture de stock', 'OUT OF STOCK': 'RUPTURE', 'Fast Delivery': 'Livraison rapide', 'Secure Payments': 'Paiements sécurisés',
    'Flexible Payments': 'Paiements flexibles', 'Easy Returns': 'Retours faciles', 'Vendor Support': 'Support vendeur',
    'Quality Guarantee': 'Garantie qualité', 'Worldwide': 'Mondial', '100% Protected': '100% protégé',
    'Order food from local kitchens': 'Commander des plats des cuisines locales', 'See all kitchens': 'Voir toutes les cuisines',
    'Matching Vendor Stores': 'Boutiques vendeurs correspondantes', 'Visit Store': 'Visiter la boutique', 'More to love': 'Plus à aimer',
    'Today\'s Deals': 'Offres du jour', 'Flash Sales': 'Ventes flash', 'Gift Cards': 'Cartes cadeaux', 'Subscriptions': 'Abonnements',
    'Vendors': 'Vendeurs', 'Vendor': 'Vendeur', 'Products': 'Produits', 'Product': 'Produit', 'Categories': 'Catégories', 'Category': 'Catégorie',
    'Services': 'Services', 'Deals': 'Offres', 'Search': 'Rechercher', 'Orders': 'Commandes', 'Order': 'Commande',
    'Messages': 'Messages', 'Wallet': 'Portefeuille', 'Wishlist': 'Favoris', 'Cart': 'Panier', 'Account': 'Compte',
    'Home': 'Accueil', 'Store': 'Boutique', 'Stores': 'Boutiques', 'Food': 'Repas', 'Live': 'Direct', 'Events': 'Événements',
    'Blog': 'Blog', 'Forum': 'Forum', 'Flights': 'Vols', 'Airtime': 'Crédit d’appel', 'Data': 'Données', 'Electricity': 'Électricité',
    'Water': 'Eau', 'Gas': 'Gaz', 'Internet': 'Internet', 'School fees': 'Frais scolaires', 'Follow': 'Suivre', 'Following': 'Abonné',
    'Showing': 'Affichage de', 'of': 'sur', 'products': 'produits', 'available': 'disponible', 'sold': 'vendus', 'reviews': 'avis',
    'Price': 'Prix', 'Sort': 'Trier', 'Filters': 'Filtres', 'Filter': 'Filtrer', 'Newest': 'Plus récents', 'Relevance': 'Pertinence',
    'Loading': 'Chargement', 'Checkout': 'Paiement', 'Delivery': 'Livraison', 'Returns': 'Retours', 'Security': 'Sécurité',
  },
  es: {
    'Shop all products': 'Comprar todos los productos', 'Shop by Category': 'Comprar por categoría', 'View All Categories': 'Ver todas las categorías',
    'All Categories': 'Todas las categorías', 'Popular Categories': 'Categorías populares', 'Discover Best Sellers': 'Descubre los más vendidos',
    'Featured Products': 'Productos destacados', 'Featured Marketplace': 'Mercado destacado', 'Top Rated Vendors': 'Vendedores mejor valorados',
    'Upcoming events': 'Próximos eventos', 'View all events': 'Ver todos los eventos', 'Events & tickets': 'Eventos y entradas',
    'Professional services': 'Servicios profesionales', 'Request for Quotation': 'Solicitud de cotización', 'Explore all': 'Explorar todo',
    'View All': 'Ver todo', 'See All': 'Ver todo', 'Shop Now': 'Comprar ahora', 'New Arrivals': 'Novedades',
    'Your brand here': 'Tu marca aquí', 'Reach more buyers': 'Llega a más compradores', 'Learn more': 'Más información', 'Learn More': 'Más información',
    'Advertise': 'Anunciar', 'Sponsored': 'Patrocinado', 'Live Now': 'En vivo ahora', 'No one is live right now': 'Nadie está en vivo ahora',
    'See upcoming streams': 'Ver próximas transmisiones', 'Add to cart': 'Añadir al carrito', 'Buy now': 'Comprar ahora',
    'Out of stock': 'Agotado', 'OUT OF STOCK': 'AGOTADO', 'Fast Delivery': 'Entrega rápida', 'Secure Payments': 'Pagos seguros',
    'Flexible Payments': 'Pagos flexibles', 'Easy Returns': 'Devoluciones fáciles', 'Vendor Support': 'Soporte al vendedor',
    'Quality Guarantee': 'Garantía de calidad', 'Worldwide': 'Mundial', '100% Protected': '100% Protegido',
    'Order food from local kitchens': 'Pide comida de cocinas locales', 'See all kitchens': 'Ver todas las cocinas',
    'Matching Vendor Stores': 'Tiendas de vendedores coincidentes', 'Visit Store': 'Visitar tienda', 'More to love': 'Más para amar',
    'Today\'s Deals': 'Ofertas de hoy', 'Flash Sales': 'Ventas flash', 'Gift Cards': 'Tarjetas de regalo', 'Subscriptions': 'Suscripciones',
    'Vendors': 'Vendedores', 'Vendor': 'Vendedor', 'Products': 'Productos', 'Product': 'Producto', 'Categories': 'Categorías', 'Category': 'Categoría',
    'Services': 'Servicios', 'Deals': 'Ofertas', 'Search': 'Buscar', 'Orders': 'Pedidos', 'Order': 'Pedido',
    'Messages': 'Mensajes', 'Wallet': 'Billetera', 'Wishlist': 'Favoritos', 'Cart': 'Carrito', 'Account': 'Cuenta',
    'Home': 'Inicio', 'Store': 'Tienda', 'Stores': 'Tiendas', 'Food': 'Comida', 'Live': 'En vivo', 'Events': 'Eventos',
    'Flights': 'Vuelos', 'Airtime': 'Tiempo aire', 'Data': 'Datos', 'Electricity': 'Electricidad', 'Water': 'Agua', 'Gas': 'Gas',
    'Follow': 'Seguir', 'Following': 'Siguiendo', 'Showing': 'Mostrando', 'of': 'de', 'products': 'productos', 'available': 'disponibles',
    'sold': 'vendidos', 'reviews': 'reseñas', 'Price': 'Precio', 'Sort': 'Ordenar', 'Filters': 'Filtros', 'Newest': 'Más recientes',
    'Loading': 'Cargando', 'Checkout': 'Pagar', 'Delivery': 'Entrega', 'Returns': 'Devoluciones', 'Security': 'Seguridad',
  },
  pt: {
    'Shop all products': 'Ver todos os produtos', 'Shop by Category': 'Comprar por categoria', 'View All Categories': 'Ver todas as categorias',
    'All Categories': 'Todas as categorias', 'Popular Categories': 'Categorias populares', 'Discover Best Sellers': 'Descubra os mais vendidos',
    'Featured Products': 'Produtos em destaque', 'Featured Marketplace': 'Mercado em destaque', 'Top Rated Vendors': 'Vendedores mais bem avaliados',
    'Upcoming events': 'Próximos eventos', 'View all events': 'Ver todos os eventos', 'Events & tickets': 'Eventos e ingressos',
    'Professional services': 'Serviços profissionais', 'Request for Quotation': 'Pedido de cotação', 'Explore all': 'Explorar tudo',
    'View All': 'Ver tudo', 'See All': 'Ver tudo', 'Shop Now': 'Comprar agora', 'New Arrivals': 'Novidades',
    'Your brand here': 'Sua marca aqui', 'Reach more buyers': 'Alcance mais compradores', 'Learn more': 'Saiba mais', 'Learn More': 'Saiba mais',
    'Advertise': 'Anunciar', 'Sponsored': 'Patrocinado', 'Live Now': 'Ao vivo agora', 'Add to cart': 'Adicionar ao carrinho',
    'Buy now': 'Comprar agora', 'Out of stock': 'Esgotado', 'OUT OF STOCK': 'ESGOTADO', 'Fast Delivery': 'Entrega rápida',
    'Secure Payments': 'Pagamentos seguros', 'Flexible Payments': 'Pagamentos flexíveis', 'Easy Returns': 'Devoluções fáceis',
    'Vendor Support': 'Suporte ao vendedor', 'Quality Guarantee': 'Garantia de qualidade', 'Worldwide': 'Mundial',
    'Matching Vendor Stores': 'Lojas de vendedores correspondentes', 'Visit Store': 'Visitar loja', 'More to love': 'Mais para amar',
    'Vendors': 'Vendedores', 'Vendor': 'Vendedor', 'Products': 'Produtos', 'Product': 'Produto', 'Categories': 'Categorias',
    'Services': 'Serviços', 'Deals': 'Ofertas', 'Search': 'Pesquisar', 'Orders': 'Pedidos', 'Messages': 'Mensagens',
    'Wallet': 'Carteira', 'Wishlist': 'Favoritos', 'Cart': 'Carrinho', 'Account': 'Conta', 'Home': 'Início', 'Store': 'Loja',
    'Food': 'Comida', 'Events': 'Eventos', 'Follow': 'Seguir', 'Following': 'Seguindo', 'Showing': 'Mostrando', 'of': 'de', 'products': 'produtos',
  },
  de: {
    'Shop all products': 'Alle Produkte kaufen', 'Shop by Category': 'Nach Kategorie kaufen', 'View All Categories': 'Alle Kategorien ansehen',
    'All Categories': 'Alle Kategorien', 'Popular Categories': 'Beliebte Kategorien', 'Discover Best Sellers': 'Bestseller entdecken',
    'Featured Products': 'Empfohlene Produkte', 'Featured Marketplace': 'Empfohlener Marktplatz', 'Top Rated Vendors': 'Top-bewertete Händler',
    'Upcoming events': 'Kommende Veranstaltungen', 'View all events': 'Alle Events ansehen', 'Events & tickets': 'Events & Tickets',
    'Professional services': 'Professionelle Dienstleistungen', 'Request for Quotation': ' Angebotsanfrage', 'Explore all': 'Alle entdecken',
    'View All': 'Alle ansehen', 'See All': 'Alle ansehen', 'Shop Now': 'Jetzt einkaufen', 'New Arrivals': 'Neuheiten',
    'Your brand here': 'Ihre Marke hier', 'Reach more buyers': 'Mehr Käufer erreichen', 'Learn more': 'Mehr erfahren', 'Learn More': 'Mehr erfahren',
    'Advertise': 'Werben', 'Sponsored': 'Gesponsert', 'Live Now': 'Jetzt live', 'Add to cart': 'In den Warenkorb', 'Buy now': 'Jetzt kaufen',
    'Out of stock': 'Nicht vorrätig', 'OUT OF STOCK': 'AUSVERKAUFT', 'Fast Delivery': 'Schnelle Lieferung', 'Secure Payments': 'Sichere Zahlungen',
    'Flexible Payments': 'Flexible Zahlungen', 'Easy Returns': 'Einfache Rückgabe', 'Vendor Support': 'Händler-Support',
    'Quality Guarantee': 'Qualitätsgarantie', 'Worldwide': 'Weltweit', 'More to love': 'Mehr zum Verlieben',
    'Vendors': 'Händler', 'Vendor': 'Händler', 'Products': 'Produkte', 'Product': 'Produkt', 'Categories': 'Kategorien',
    'Services': 'Dienste', 'Deals': 'Angebote', 'Search': 'Suchen', 'Orders': 'Bestellungen', 'Messages': 'Nachrichten',
    'Wallet': 'Geldbörse', 'Wishlist': 'Wunschliste', 'Cart': 'Warenkorb', 'Account': 'Konto', 'Home': 'Startseite', 'Store': 'Shop',
    'Food': 'Essen', 'Events': 'Events', 'Follow': 'Folgen', 'Following': 'Folge ich', 'Showing': 'Zeige', 'of': 'von', 'products': 'Produkten',
  },
  ar: {
    'Shop all products': 'تسوق جميع المنتجات', 'Shop by Category': 'تسوق حسب الفئة', 'View All Categories': 'عرض جميع الفئات',
    'All Categories': 'جميع الفئات', 'Popular Categories': 'الفئات الشائعة', 'Discover Best Sellers': 'اكتشف الأكثر مبيعاً',
    'Featured Products': 'المنتجات المميزة', 'Featured Marketplace': 'السوق المميز', 'Top Rated Vendors': 'البائعون الأعلى تقييماً',
    'Upcoming events': 'الفعاليات القادمة', 'View all events': 'عرض جميع الفعاليات', 'Events & tickets': 'الفعاليات والتذاكر',
    'Professional services': 'الخدمات المهنية', 'Request for Quotation': 'طلب عرض سعر', 'Explore all': 'استكشاف الكل',
    'View All': 'عرض الكل', 'See All': 'عرض الكل', 'Shop Now': 'تسوق الآن', 'New Arrivals': 'وصل حديثاً',
    'Your brand here': 'علامتك التجارية هنا', 'Reach more buyers': 'وصول إلى مشترين أكثر', 'Learn more': 'اعرف المزيد', 'Learn More': 'اعرف المزيد',
    'Advertise': 'أعلن معنا', 'Sponsored': 'مُموَّل', 'Live Now': 'مباشر الآن', 'Add to cart': 'أضف إلى السلة', 'Buy now': 'اشتر الآن',
    'Out of stock': 'نفد المخزون', 'OUT OF STOCK': 'نفد المخزون', 'Fast Delivery': 'توصيل سريع', 'Secure Payments': 'دفع آمن',
    'Flexible Payments': 'دفع مرن', 'Easy Returns': 'إرجاع سهل', 'Vendor Support': 'دعم البائعين', 'Quality Guarantee': 'ضمان الجودة',
    'Worldwide': 'حول العالم', 'More to love': 'المزيد مما ستحبه', 'Visit Store': 'زيارة المتجر',
    'Vendors': 'البائعون', 'Vendor': 'بائع', 'Products': 'المنتجات', 'Product': 'منتج', 'Categories': 'الفئات', 'Category': 'فئة',
    'Services': 'الخدمات', 'Deals': 'العروض', 'Search': 'بحث', 'Orders': 'الطلبات', 'Messages': 'الرسائل',
    'Wallet': 'المحفظة', 'Wishlist': 'المفضلة', 'Cart': 'السلة', 'Account': 'الحساب', 'Home': 'الرئيسية', 'Store': 'المتجر',
    'Food': 'طعام', 'Events': 'فعاليات', 'Flights': 'رحلات طيران', 'Airtime': 'رصيد اتصال', 'Data': 'بيانات', 'Electricity': 'كهرباء',
    'Follow': 'متابعة', 'Following': 'تتابعه', 'Showing': 'عرض', 'of': 'من', 'products': 'منتجات',
  },
  zh: {
    'Shop all products': '选购全部商品', 'Shop by Category': '按分类选购', 'View All Categories': '查看全部分类',
    'All Categories': '所有分类', 'Popular Categories': '热门分类', 'Discover Best Sellers': '发现畅销好物',
    'Featured Products': '精选商品', 'Featured Marketplace': '精选商城', 'Top Rated Vendors': '高分认证商家',
    'Upcoming events': '即将举行的活动', 'View all events': '查看全部活动', 'Events & tickets': '活动与门票',
    'Professional services': '专业服务', 'Request for Quotation': '询价采购 (RFQ)', 'Explore all': '浏览全部',
    'View All': '查看全部', 'See All': '查看全部', 'Shop Now': '立即选购', 'New Arrivals': '新品上市',
    'Your brand here': '您的品牌展位', 'Reach more buyers': '触达更多全球买家', 'Learn more': '了解更多', 'Learn More': '了解更多',
    'Advertise': '投放广告', 'Sponsored': '广告推广', 'Live Now': '正在直播', 'Add to cart': '加入购物车', 'Buy now': '立即购买',
    'Out of stock': '暂时缺货', 'OUT OF STOCK': '已售罄', 'Fast Delivery': '极速配送', 'Secure Payments': '安全支付',
    'Flexible Payments': '灵活付款', 'Easy Returns': '无忧退换', 'Vendor Support': '商家支持', 'Quality Guarantee': '品质保障',
    'Worldwide': '全球直达', 'More to love': '猜你喜欢', 'Visit Store': '进店逛逛',
    'Vendors': '商家', 'Vendor': '商家', 'Products': '商品', 'Product': '商品', 'Categories': '分类', 'Category': '分类',
    'Services': '服务', 'Deals': '特惠', 'Search': '搜索', 'Orders': '订单', 'Messages': '消息',
    'Wallet': '钱包', 'Wishlist': '心愿单', 'Cart': '购物车', 'Account': '账户', 'Home': '首页', 'Store': '店铺',
    'Food': '美食外卖', 'Events': '活动', 'Flights': '机票', 'Airtime': '话费充值', 'Data': '流量充值', 'Electricity': '电费',
    'Follow': '关注', 'Following': '已关注', 'Showing': '显示', 'of': '/', 'products': '件商品',
  },
  ha: {
    'Shop all products': 'Sayi dukkan kayayyaki', 'Shop by Category': 'Sayi ta rukuni', 'View All Categories': 'Duba dukkan rukunoni',
    'All Categories': 'Duk Rukunoni', 'Popular Categories': 'Shahararrun Rukunoni', 'Discover Best Sellers': 'Gano mafi yawan sayarwa',
    'Featured Products': 'Fitattun Kayayyaki', 'Featured Marketplace': 'Fitaccen Kasuwa', 'Top Rated Vendors': 'Manyan Dillalai',
    'Upcoming events': 'Abubuwan da ke tafe', 'View all events': 'Duba dukkan taruka', 'Events & tickets': 'Taruka da Tikiti',
    'Professional services': 'Ayyukan ƙwararru', 'Request for Quotation': 'Neman farashi (RFQ)', 'Explore all': 'Duba duka',
    'View All': 'Duba Duka', 'See All': 'Gani Duka', 'Shop Now': 'Saya Yanzu', 'New Arrivals': 'Sabbin Kaya',
    'Your brand here': 'Tambari naku a nan', 'Reach more buyers': 'Isa ga masu saye da yawa', 'Learn more': 'Ƙarin bayani', 'Learn More': 'Ƙarin bayani',
    'Advertise': 'Tallata', 'Sponsored': 'Talla', 'Live Now': 'Kai Tsaye Yanzu', 'Add to cart': 'Saka a kwando', 'Buy now': 'Saya yanzu',
    'Out of stock': 'Ya ƙare', 'OUT OF STOCK': 'YA ƘARE', 'Fast Delivery': 'Isarwa da Wuri', 'Secure Payments': 'Biyan Kuɗi Amintacce',
    'Flexible Payments': 'Hanyoyin Biya Masu Sauƙi', 'Easy Returns': 'Mayar da Kaya Cikin Sauƙi', 'Vendor Support': 'Tallafin Dillalai',
    'Quality Guarantee': 'Tabbacin Inganci', 'Worldwide': 'A Duk Duniya', 'More to love': 'Ƙarin abubuwan so', 'Visit Store': 'Ziyarci Shago',
    'Vendors': 'Dillalai', 'Vendor': 'Dillali', 'Products': 'Kayayyaki', 'Product': 'Kaya', 'Categories': 'Rukunoni', 'Category': 'Rukuni',
    'Services': 'Ayyuka', 'Deals': 'Rangwame', 'Search': 'Bincika', 'Orders': 'Ododi', 'Messages': 'Saƙonni',
    'Wallet': 'Jakar kuɗi', 'Wishlist': 'Abubuwan so', 'Cart': 'Kwando', 'Account': 'Asusu', 'Home': 'Gida', 'Store': 'Shago',
    'Food': 'Abinci', 'Events': 'Taruka', 'Flights': 'Jirgin sama', 'Airtime': 'Katin waya', 'Data': 'Data', 'Electricity': 'Wutar lantarki',
    'Follow': 'Bi', 'Following': 'Ana bi', 'Showing': 'Ana nuna', 'of': 'daga', 'products': 'kayayyaki',
  },
  yo: {
    'Shop all products': 'Ra gbogbo àwọn ọjà', 'Shop by Category': 'Ra nípasẹ̀ ìsọ̀rí', 'View All Categories': 'Wo gbogbo ìsọ̀rí',
    'All Categories': 'Gbogbo Ìsọ̀rí', 'Popular Categories': 'Àwọn Ìsọ̀rí Gbajúmọ̀', 'Discover Best Sellers': 'Ṣàwárí àwọn tó tà jùlọ',
    'Featured Products': 'Àwọn Ọjà Pàtàkì', 'Featured Marketplace': 'Ọjà Pàtàkì', 'Top Rated Vendors': 'Àwọn Olùtà Tó Dára Jùlọ',
    'Upcoming events': 'Àwọn ìṣẹ̀lẹ̀ tó ń bọ̀', 'View all events': 'Wo gbogbo ìṣẹ̀lẹ̀', 'Events & tickets': 'Ìṣẹ̀lẹ̀ àti Tíkẹ́tì',
    'Professional services': 'Àwọn iṣẹ́ ọ̀jọ̀gbọ́n', 'Request for Quotation': 'Ìbéèrè fún iye owó (RFQ)', 'Explore all': 'Wo gbogbo rẹ̀',
    'View All': 'Wo Gbogbo Rẹ̀', 'See All': 'Wo Gbogbo Rẹ̀', 'Shop Now': 'Rà Báyìí', 'New Arrivals': 'Ọjà Tuntun',
    'Your brand here': 'Àmì ìṣòwò rẹ níbí', 'Reach more buyers': 'Dé ọ̀dọ̀ àwọn olùrà púpọ̀ sí i', 'Learn more': 'Kọ́ sí i', 'Learn More': 'Kọ́ sí i',
    'Advertise': 'Polówó ọjà', 'Sponsored': 'Ìpolówó', 'Live Now': 'Lọ́wọ́lọ́wọ́ Báyìí', 'Add to cart': 'Fi sí apẹ̀rẹ̀', 'Buy now': 'Rà báyìí',
    'Out of stock': 'Kò sí nílé', 'OUT OF STOCK': 'KÒ SÍ NÍLÉ', 'Fast Delivery': 'Ìfijiṣẹ́ Yára', 'Secure Payments': 'Ìsanwó Àìléwu',
    'Flexible Payments': 'Ìsanwó Rọrùn', 'Easy Returns': 'Ìpadàbọ̀ Rọrùn', 'Vendor Support': 'Ìrànlọ́wọ́ Olùtà',
    'Quality Guarantee': 'Ìdánilójú Didara', 'Worldwide': 'Káríayé', 'More to love': 'Àwọn míràn tí o máa fẹ́ràn', 'Visit Store': 'abẹwo Ile-itaja',
    'Vendors': 'Àwọn Olùtà', 'Vendor': 'Olùtà', 'Products': 'Àwọn Ọjà', 'Product': 'Ọjà', 'Categories': 'Àwọn Ìsọ̀rí', 'Category': 'Ìsọ̀rí',
    'Services': 'Àwọn Iṣẹ́', 'Deals': 'Àdínkù', 'Search': 'Wá', 'Orders': 'Àwọn Aṣẹ', 'Messages': 'Àwọn Ìránṣẹ́',
    'Wallet': 'Àpò Owó', 'Wishlist': 'Àkójọ Ìfẹ́', 'Cart': 'Apẹ̀rẹ̀', 'Account': 'Àkọọ́lẹ̀', 'Home': 'Ilé', 'Store': 'Ilé Ìtàjà',
    'Food': 'Oúnjẹ', 'Events': 'Ìṣẹ̀lẹ̀', 'Flights': 'Ọkọ̀ òfurufú', 'Airtime': 'Káàdì ìpè', 'Data': 'Dátà', 'Electricity': 'Iná mànàmáná',
    'Follow': 'Tẹ̀lé', 'Following': 'Ń tẹ̀lé', 'Showing': 'Ń fi hàn', 'of': 'nínú', 'products': 'àwọn ọjà',
  },
  ig: {
    'Shop all products': 'Zụta ngwaahịa niile', 'Shop by Category': 'Zụta site n’ụdị', 'View All Categories': 'Lee ụdị niile',
    'All Categories': 'Ụdị Niile', 'Popular Categories': 'Ụdị A Ma Ama', 'Discover Best Sellers': 'Chọpụta ndị kacha ere',
    'Featured Products': 'Ngwaahịa Pụrụ Iche', 'Featured Marketplace': 'Ahịa Pụrụ Iche', 'Top Rated Vendors': 'Ndị Na-ere Ahịa Kachasị Mma',
    'Upcoming events': 'Mmemme na-abịa', 'View all events': 'Lee mmemme niile', 'Events & tickets': 'Mmemme na Tiketi',
    'Professional services': 'Ọrụ ndị ọkachamara', 'Request for Quotation': 'Arịrịọ maka ọnụahịa (RFQ)', 'Explore all': 'Chọpụta ha niile',
    'View All': 'Lee Ha Niile', 'See All': 'Lee Ha Niile', 'Shop Now': 'Zụta Ugbu a', 'New Arrivals': 'Ngwaahịa Ọhụrụ',
    'Your brand here': 'Aha ahịa gị ebe a', 'Reach more buyers': 'Ruo ọtụtụ ndị na-azụ ahịa', 'Learn more': 'Mụtakwuo', 'Learn More': 'Mụtakwuo',
    'Advertise': 'Mee mgbasa ozi', 'Sponsored': 'Nkwado', 'Live Now': 'Na-eme Ugbu a', 'Add to cart': 'Tinye n’ụgbọ', 'Buy now': 'Zụta ugbu a',
    'Out of stock': 'Ọ gwụla', 'OUT OF STOCK': 'Ọ GWỤLA', 'Fast Delivery': 'Nnyefe Ngwa Ngwa', 'Secure Payments': 'Ịkwụ Ụgwọ Echedoro',
    'Flexible Payments': 'Ịkwụ Ụgwọ Dị Mfe', 'Easy Returns': 'Nweghachi Dị Mfe', 'Vendor Support': 'Nkwado Ndị Na-ere Ahịa',
    'Quality Guarantee': 'Nkwa Ọdịmma', 'Worldwide': 'N’ụwa Niile', 'More to love': 'Ndị ọzọ ị ga-ahụ n’anya', 'Visit Store': 'Gaa n’ụlọ ahịa',
    'Vendors': 'Ndị Na-ere Ahịa', 'Vendor': 'Onye Na-ere Ahịa', 'Products': 'Ngwaahịa', 'Product': 'Ngwaahịa', 'Categories': 'Ụdị',
    'Services': 'Ọrụ', 'Deals': 'Ego Mbụdala', 'Search': 'Chọọ', 'Orders': 'Ịzụ Ahịa', 'Messages': 'Ozi',
    'Wallet': 'Obere Akpa Ego', 'Wishlist': 'Ndepụta Ọchịchọ', 'Cart': 'Ụgbọ Ahịa', 'Account': 'Akaụntụ', 'Home': 'Ụlọ', 'Store': 'Ụlọ Ahịa',
    'Food': 'Nri', 'Events': 'Mmemme', 'Flights': 'Ụgbọelu', 'Airtime': 'Ego ekwentị', 'Data': 'Data', 'Electricity': 'Ọkụ latrik',
    'Follow': 'chụọ', 'Following': 'Na-eso', 'Showing': 'Na-egosi', 'of': 'n’ime', 'products': 'ngwaahịa',
  },
  pcm: {
    'Shop all products': 'Buy all products', 'Shop by Category': 'Shop by Category', 'View All Categories': 'See All Categories',
    'All Categories': 'All Categories', 'Popular Categories': 'Popular Categories', 'Discover Best Sellers': 'See Wetin People Dey Buy Pass',
    'Featured Products': 'Correct Featured Products', 'Featured Marketplace': 'Featured Market', 'Top Rated Vendors': 'Top Correct Vendors',
    'Upcoming events': 'Events wey dey come', 'View all events': 'See all events', 'Events & tickets': 'Events & Tickets',
    'Professional services': 'Original Professional Services', 'Request for Quotation': 'Ask for Bulk Price (RFQ)', 'Explore all': 'See everything',
    'View All': 'See All', 'See All': 'See All', 'Shop Now': 'Buy Now', 'New Arrivals': 'New Things Wey Just Land',
    'Your brand here': 'Put your brand here', 'Reach more buyers': 'Reach plenty buyers', 'Learn more': 'Sabii more', 'Learn More': 'Sabii more',
    'Advertise': 'Run Advert', 'Sponsored': 'Sponsored', 'Live Now': 'Live Now', 'Add to cart': 'Put for cart', 'Buy now': 'Buy am now',
    'Out of stock': 'Don finish', 'OUT OF STOCK': 'DON FINISH', 'Fast Delivery': 'Sharp Delivery', 'Secure Payments': 'Safe Payment',
    'More to love': 'More things wey go sweet you', 'Visit Store': 'Enter Store',
    'Showing': 'Dey show', 'of': 'out of', 'products': 'products',
  },
  sw: {
    'Shop all products': 'Nunua bidhaa zote', 'Shop by Category': 'Nunua kwa Kategoria', 'View All Categories': 'Tazama Kategoria Zote',
    'All Categories': 'Kategoria Zote', 'Popular Categories': 'Kategoria Maarufu', 'Discover Best Sellers': 'Gundua Zinazouzwa Zaidi',
    'Featured Products': 'Bidhaa Maalum', 'Featured Marketplace': 'Soko Maarufu', 'Top Rated Vendors': 'Wauzaji Bora Zaidi',
    'Upcoming events': 'Matukio Yanayokuja', 'View all events': 'Tazama matukio yote', 'Events & tickets': 'Matukio na Tiketi',
    'Professional services': 'Huduma za Kitaalamu', 'Request for Quotation': 'Ombi la Bei (RFQ)', 'Explore all': 'Chunguza zote',
    'View All': 'Tazama Zote', 'See All': 'Ona Zote', 'Shop Now': 'Nunua Sasa', 'New Arrivals': 'Bidhaa Mpya',
    'Your brand here': 'Chapa yako hapa', 'Reach more buyers': 'Fikia wanunuzi zaidi', 'Learn more': 'Jifunze zaidi', 'Learn More': 'Jifunze zaidi',
    'Advertise': 'Tangaza', 'Sponsored': 'Imedhaminiwa', 'Live Now': 'Mubashara Sasa', 'Add to cart': 'Weka kwenye kikapu', 'Buy now': 'Nunua sasa',
    'Out of stock': 'Imeisha', 'OUT OF STOCK': 'IMEISHA', 'Fast Delivery': 'Usafirishaji wa Haraka', 'Secure Payments': 'Malipo Salama',
    'Flexible Payments': 'Malipo Rahisi', 'Easy Returns': 'Kurudisha Rahisi', 'Vendor Support': 'Msaada kwa Wauzaji',
    'Quality Guarantee': 'Dhamana ya Ubora', 'Worldwide': 'Duniani Kote', 'More to love': 'Zaidi za kupenda', 'Visit Store': 'Tembelea Duka',
    'Vendors': 'Wauzaji', 'Vendor': 'Muuzaji', 'Products': 'Bidhaa', 'Product': 'Bidhaa', 'Categories': 'Kategoria',
    'Services': 'Huduma', 'Deals': 'Ofa', 'Search': 'Tafuta', 'Orders': 'Oda', 'Messages': 'Ujumbe',
    'Wallet': 'Pochi', 'Wishlist': 'Matamanio', 'Cart': 'Kikapu', 'Account': 'Akaunti', 'Home': 'Nyumbani', 'Store': 'Duka',
    'Food': 'Chakula', 'Events': 'Matukio', 'Flights': 'Ndege', 'Airtime': 'Salio la simu', 'Data': 'Data', 'Electricity': 'Umeme',
    'Follow': 'Fuata', 'Following': 'Unamfuata', 'Showing': 'Inaonyesha', 'of': 'kati ya', 'products': 'bidhaa',
  },
};

// Map remaining languages to their closest supported language so all 33
// languages translate the whole storefront. Shared with the copy catalogue
// (lib/uiCopy) so there is exactly one fallback table in the app.
const FALLBACK_VOCAB_FAMILY: Record<string, string> = FAMILY_FALLBACK;

/**
 * Exact-phrase catalogue: normalized English → { language: translation }.
 *
 * Three sources are merged here, later entries winning on conflicts:
 *   1. the legacy short vocabulary (`VOCABULARY_BY_LANG`),
 *   2. the legacy sentence table (`PHRASE_TRANSLATIONS`),
 *   3. the storefront copy catalogue (`lib/uiCopy`), which covers every
 *      string the marketplace chrome and homepage render.
 *
 * Lookups fall back to the language's family (e.g. `it` → `es`) when a
 * language has no entry of its own, so a sentence never silently stays in
 * English just because one language file is complete and another is not.
 */
const EXACT_PHRASES: Map<string, LangMap> = new Map();

function registerPhrase(english: string, translations: LangMap): void {
  const key = normalizeCopyKey(english);
  if (!key) return;
  EXACT_PHRASES.set(key, { ...(EXACT_PHRASES.get(key) ?? {}), ...translations });
}

for (const [english, translations] of Object.entries(PHRASE_TRANSLATIONS)) {
  registerPhrase(english, translations);
}
for (const [english, translations] of Object.entries(UI_COPY_TRANSLATIONS)) {
  registerPhrase(english, translations);
}

/** Translation of a complete phrase, or null when the catalogue has no entry. */
function phraseFor(normalizedEnglish: string, lang: string): string | null {
  const entry = EXACT_PHRASES.get(normalizedEnglish);
  if (!entry) return null;
  return entry[lang] ?? (FALLBACK_VOCAB_FAMILY[lang] ? entry[FALLBACK_VOCAB_FAMILY[lang]] ?? null : null);
}

/**
 * One alternation regex per language plus a lookup table, instead of one regex
 * per vocabulary entry. A busy page has thousands of text nodes and the DOM
 * sync runs on every mutation, so ~500 individual `String.replace` passes per
 * node was measurable jank; a single pass per node is ~10x cheaper.
 */
interface CompiledVocab {
  regex: RegExp;
  /** Cheap pre-check: any phrase's first word present in the text. */
  trigger: RegExp;
  lookup: Map<string, string>;
}

const compiledVocabRegexCache = new Map<string, CompiledVocab>();

/** Longest phrase the substring pass will substitute (in words). */
const MAX_SUBSTRING_PHRASE_WORDS = 4;

function isShortPhrase(english: string): boolean {
  const words = english.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= MAX_SUBSTRING_PHRASE_WORDS;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getCompiledVocab(lang: string): CompiledVocab {
  const cached = compiledVocabRegexCache.get(lang);
  if (cached) return cached;

  const baseLang = VOCABULARY_BY_LANG[lang] ? lang : (FALLBACK_VOCAB_FAMILY[lang] || 'fr');
  const vocab: Record<string, string> = { ...(VOCABULARY_BY_LANG[baseLang] ?? {}) };

  // Single/short phrases from PHRASE_TRANSLATIONS, using the family fallback so
  // a language without its own sentence still translates it.
  for (const [eng, map] of Object.entries(PHRASE_TRANSLATIONS)) {
    if (eng.includes('\n') || !isShortPhrase(eng)) continue;
    const target = map[lang] ?? (FALLBACK_VOCAB_FAMILY[lang] ? map[FALLBACK_VOCAB_FAMILY[lang]] : undefined);
    if (target) vocab[eng] = target;
  }

  // The curated storefront catalogue wins over the legacy vocabulary. Only
  // short entries join the substring pass: whole sentences are matched exactly
  // (or sentence by sentence) by `translateText`, and substituting their words
  // inside an unknown string is what used to produce half-English copy. It also
  // keeps the per-node regex walk short enough to stay cheap on big pages.
  for (const [eng, target] of Object.entries(resolveUiCopy(lang))) {
    if (isShortPhrase(eng)) vocab[eng] = target;
  }

  const entries = Object.entries(vocab)
    .filter(([eng, target]) => eng && target && eng.toLowerCase() !== target.toLowerCase())
    .sort((a, b) => b[0].length - a[0].length);

  const lookup = new Map<string, string>();
  const alternatives: string[] = [];
  for (const [eng, replacement] of entries) {
    // Longest-first ordering means the alternation prefers the longer phrase,
    // so `first`-wins on the lookup table keeps that preference.
    if (!lookup.has(eng.toLowerCase())) lookup.set(eng.toLowerCase(), replacement);
    alternatives.push(/^[a-zA-Z0-9\s']+$/i.test(eng) ? `\\b${escapeRegExp(eng)}\\b` : escapeRegExp(eng));
  }

  // A text node that contains none of these words cannot match any phrase, so
  // the expensive alternation is skipped entirely for most of the page.
  const firstWords = [...new Set(
    entries.map(([eng]) => eng.split(/\s+/)[0].toLowerCase()).filter((word) => word.length > 1),
  )].sort((a, b) => b.length - a.length).map(escapeRegExp);

  const compiled: CompiledVocab = {
    // Alternation is ordered longest-first; `gi` keeps the previous
    // case-insensitive behaviour of the per-entry regexes.
    regex: alternatives.length > 0 ? new RegExp(alternatives.join('|'), 'gi') : /$^/,
    trigger: firstWords.length > 0 ? new RegExp(`(?:${firstWords.join('|')})`, 'i') : /$^/,
    lookup,
  };

  compiledVocabRegexCache.set(lang, compiled);
  return compiled;
}

/**
 * Split a text node into sentences so a paragraph made of several known
 * sentences still translates even when the paragraph as a whole is not in the
 * catalogue. Deliberately avoids a lookbehind regex: an unsupported regex
 * literal would break the entire bundle in older Safari.
 */
function splitIntoSentences(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char !== '.' && char !== '!' && char !== '?' && char !== '…') continue;
    const next = text[i + 1];
    if (next === undefined || /\s/.test(next)) {
      parts.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

function applyVocab(text: string, { regex, trigger, lookup }: CompiledVocab): string {
  if (!trigger.test(text)) return text;
  return text.replace(regex, (matched) => {
    const replacement = lookup.get(matched.toLowerCase());
    if (replacement === undefined) return matched;
    const first = matched.charAt(0);
    if (first && first === first.toLowerCase() && first !== first.toUpperCase()) {
      return replacement.charAt(0).toLowerCase() + replacement.slice(1);
    }
    return replacement;
  });
}

export function translateText(text: string, lang: string = loadLanguage()): string {
  const code = (lang || 'en').toLowerCase();
  if (code === 'en' || !text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  // 1. Exact full-phrase match (case- and whitespace-insensitive)
  const direct = phraseFor(normalizeCopyKey(trimmed), code);
  if (direct) {
    return text.replace(trimmed, direct);
  }

  const rules = getCompiledVocab(code);

  // 2. Sentence-by-sentence match. Only used when every sentence resolves, so
  //    a partially-known paragraph is never reflowed or half-translated.
  const sentences = splitIntoSentences(text);
  if (sentences.length > 1) {
    const translated = sentences.map((sentence) => {
      const leading = sentence.match(/^\s*/)?.[0] ?? '';
      const core = sentence.trim();
      if (!core) return sentence;
      const hit = phraseFor(normalizeCopyKey(core), code);
      return hit ? `${leading}${hit}${sentence.slice(leading.length + core.length)}` : null;
    });
    if (translated.every((part) => part !== null)) {
      return translated.join('');
    }
  }

  // 3. Compositional multi-phrase & word-boundary replacement across the string
  return applyVocab(text, rules);
}

const textNodeState = new WeakMap<Text, { original: string; lastTranslated: string }>();
const originalNgnAmounts = new WeakMap<Text, { prefix: string; amount: number; suffix: string }>();
const originalPlaceholders = new WeakMap<Element, string>();
const originalAttributes = new WeakMap<Element, Record<string, string>>();

const NGN_PRICE_REGEX = /^(.*?)₦\s*([0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SELECT', 'OPTION', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);

/** Elements marked with any of these opt out of DOM translation entirely. */
const NO_TRANSLATE_SELECTOR = '[data-no-translate], .notranslate, [translate="no"]';

/** Visible attributes that carry copy (tooltips, accessible labels, alt text). */
const TRANSLATABLE_ATTRIBUTES = ['title', 'aria-label', 'alt'] as const;

function isTranslationExcluded(element: Element | null): boolean {
  return Boolean(element?.closest?.(NO_TRANSLATE_SELECTOR));
}

/**
 * Synchronize the rendered DOM with the active language and currency preferences.
 * Preserves original English text and original NGN amounts in WeakMaps so
 * switching between any number of languages/currencies is reversible and exact,
 * while also detecting when React writes new English text into an existing node.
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
    if (parent && !SKIP_TAGS.has(parent.tagName) && !isTranslationExcluded(parent)) {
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
      } else if (val.trim().length > 0) {
        // 2. Track & translate UI text nodes when language changes
        const existing = textNodeState.get(current);
        let original = val;
        if (!existing) {
          textNodeState.set(current, { original: val, lastTranslated: val });
        } else if (val !== existing.lastTranslated && val !== existing.original) {
          // React updated this text node with new source text
          original = val;
          existing.original = val;
        } else {
          original = existing.original;
        }

        const nextText = lang === 'en' ? original : translateText(original, lang);
        const stateEntry = textNodeState.get(current)!;
        stateEntry.lastTranslated = nextText;
        if (current.nodeValue !== nextText) {
          current.nodeValue = nextText;
        }
      }
    }
    current = walker.nextNode() as Text | null;
  }

  if ('querySelectorAll' in scope) {
    const inputs = scope.querySelectorAll('input[placeholder], textarea[placeholder]');
    inputs.forEach((el) => {
      if (isTranslationExcluded(el)) return;
      if (!originalPlaceholders.has(el)) {
        originalPlaceholders.set(el, el.getAttribute('placeholder') || '');
      }
      const orig = originalPlaceholders.get(el) || '';
      const next = lang === 'en' ? orig : translateText(orig, lang);
      if (el.getAttribute('placeholder') !== next) {
        el.setAttribute('placeholder', next);
      }
    });

    // Tooltips, accessible names and image alt text are copy too — they used
    // to stay English while the visible label next to them translated.
    const attributeSelector = TRANSLATABLE_ATTRIBUTES.map((attr) => `[${attr}]`).join(',');
    scope.querySelectorAll(attributeSelector).forEach((el) => {
      if (isTranslationExcluded(el)) return;
      let originals = originalAttributes.get(el);
      if (!originals) {
        originals = {};
        originalAttributes.set(el, originals);
      }
      for (const attr of TRANSLATABLE_ATTRIBUTES) {
        if (!el.hasAttribute(attr)) continue;
        if (originals[attr] === undefined) originals[attr] = el.getAttribute(attr) || '';
        const orig = originals[attr];
        if (!orig) continue;
        const next = lang === 'en' ? orig : translateText(orig, lang);
        if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
      }
    });
  }
}
