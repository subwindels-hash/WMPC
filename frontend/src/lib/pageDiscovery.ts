import routes from './pageRoutes.json';

export type PageAudience = 'public' | 'customer' | 'vendor' | 'delivery' | 'admin' | 'super-admin';
export type PageFeature = {
  name: string; route: string; description: string; audience: PageAudience[];
  auth: boolean; permissions: string[]; related: string[]; status: 'implemented' | 'restricted' | 'unavailable'; keywords: string[];
};

// Explanations and intent phrases are maintained here; destinations are constrained to
// the generated inventory of actual Next.js page.tsx routes.
const guidance: Array<Omit<PageFeature, 'status'> & {status?: PageFeature['status']}> = [
  {name:'Marketplace home',route:'/',description:'Browse the WMPC marketplace and discover products and stores.',audience:['public','customer'],auth:false,permissions:[],related:['/categories','/search','/deals'],keywords:['marketplace','shop','shopping','browse']},
  {name:'Product categories',route:'/categories',description:'Browse products by category, including electronics where that category is available.',audience:['public','customer'],auth:false,permissions:[],related:['/search'],keywords:['category','categories','electronics','department']},
  {name:'Marketplace search',route:'/search',description:'Search the marketplace for products and listings.',audience:['public','customer'],auth:false,permissions:[],related:['/categories','/deals'],keywords:['find','search','product','items']},
  {name:'Deals',route:'/deals',description:'Discover current marketplace deals and promotions.',audience:['public','customer'],auth:false,permissions:[],related:['/search'],keywords:['deal','discount','sale','promotion']},
  {name:'Cart',route:'/cart',description:'Review products you have added before checkout.',audience:['customer'],auth:false,permissions:[],related:['/checkout'],keywords:['cart','basket']},
  {name:'Checkout',route:'/checkout',description:'Submit an order and select available checkout options.',audience:['customer'],auth:true,permissions:[],related:['/cart','/orders'],keywords:['checkout','buy','purchase','pay']},
  {name:'Customer orders',route:'/orders',description:'View and manage your own orders and order details.',audience:['customer'],auth:true,permissions:[],related:['/returns','/delivery'],keywords:['order','orders','purchase history','tracking','track delivery','shipment']},
  {name:'Returns',route:'/returns',description:'Review the returns flow and find support for an eligible order.',audience:['customer'],auth:true,permissions:[],related:['/orders','/help'],keywords:['return','refund','exchange','send back']},
  {name:'Wallet',route:'/wallet',description:'View your wallet and available wallet actions.',audience:['customer'],auth:true,permissions:[],related:['/orders'],keywords:['wallet','balance','add money','fund wallet','top up']},
  {name:'Account profile',route:'/profile',description:'Manage your profile and account information.',audience:['customer','vendor'],auth:true,permissions:[],related:['/settings','/forgot-password'],keywords:['account','profile','manage account','personal details']},
  {name:'Account settings',route:'/settings',description:'Manage available account preferences and security settings.',audience:['customer','vendor'],auth:true,permissions:[],related:['/profile'],keywords:['settings','password','change password','security','preferences']},
  {name:'Sign in',route:'/login',description:'Sign in to access your account and its protected pages.',audience:['public'],auth:false,permissions:[],related:['/register','/forgot-password'],keywords:['login','log in','sign in']},
  {name:'Create account',route:'/register',description:'Register a customer account on WMPC.',audience:['public'],auth:false,permissions:[],related:['/login'],keywords:['register','sign up','create account']},
  {name:'Password recovery',route:'/forgot-password',description:'Start the password reset process for your account.',audience:['public'],auth:false,permissions:[],related:['/login'],keywords:['forgot password','reset password','recover password','change password']},
  {name:'Vendor onboarding',route:'/vendor/onboarding',description:'Start the vendor onboarding process to apply to sell on WMPC.',audience:['public','vendor'],auth:true,permissions:['vendor onboarding'],related:['/vendor/register','/dashboard/vendor'],keywords:['sell','selling','seller','vendor','open a store','create store','start business']},
  {name:'Vendor registration',route:'/vendor/register',description:'Register to become a WMPC vendor.',audience:['public'],auth:false,permissions:[],related:['/vendor/onboarding'],keywords:['vendor registration','become a seller','sell products']},
  {name:'Vendor dashboard',route:'/dashboard/vendor',description:'Vendor workspace for managing your store and sales; requires vendor access.',audience:['vendor'],auth:true,permissions:['vendor role'],related:['/vendor/products','/vendor/analytics'],keywords:['vendor dashboard','seller dashboard','store management']},
  {name:'Manage products',route:'/vendor/products',description:'Manage products in a vendor store; requires vendor access.',audience:['vendor'],auth:true,permissions:['vendor role'],related:['/vendor/products/new','/dashboard/vendor'],keywords:['list products','add product','inventory','catalog']},
  {name:'Delivery workspace',route:'/dashboard/delivery',description:'Delivery personnel workspace for assigned fulfilment tasks; requires delivery access.',audience:['delivery'],auth:true,permissions:['delivery role'],related:['/delivery'],keywords:['delivery job','deliveries','fulfilment','courier']},
  {name:'Help Center',route:'/help',description:'Find help content and support guidance.',audience:['public','customer','vendor','delivery'],auth:false,permissions:[],related:['/faq','/contact'],keywords:['help','support','assistance','customer care']},
  {name:'Frequently asked questions',route:'/faq',description:'Browse answers to common WMPC questions.',audience:['public','customer'],auth:false,permissions:[],related:['/help'],keywords:['faq','frequently asked questions','questions']},
  {name:'API documentation',route:'/developer/api',description:'Read WMPC API integration documentation for developers.',audience:['public'],auth:false,permissions:[],related:['/developer'],keywords:['developer','api','integrate','integration','documentation']},
  {name:'Bookings',route:'/bookings',description:'Explore the available booking experience.',audience:['public','customer'],auth:false,permissions:[],related:['/search'],keywords:['booking','book','appointment','reservation']},
  {name:'Courses',route:'/learning',description:'Explore learning and course content available on WMPC.',audience:['public','customer'],auth:false,permissions:[],related:['/search'],keywords:['course','courses','learning','class']},
  {name:'Admin area',route:'/dashboard/admin',description:'Restricted administration workspace; not available to ordinary customer accounts.',audience:['admin'],auth:true,permissions:['admin role'],related:[],keywords:[]},
  {name:'Super Admin area',route:'/dashboard/super-admin',description:'Restricted Super Admin workspace; not available to ordinary accounts.',audience:['super-admin'],auth:true,permissions:['super-admin role'],related:[],keywords:[]},
];

const actual = new Set<string>(routes as string[]);
export const pageRegistry: PageFeature[] = guidance.filter(p => actual.has(p.route)).map(p => ({...p, status: p.audience.some(r => ['admin','super-admin'].includes(r)) ? 'restricted' : 'implemented'}));

export function discoverPages(query: string, authenticated: boolean): PageFeature[] {
  const normalized = query.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').trim();
  const terms = normalized.split(/\s+/).filter(Boolean);
  return pageRegistry.map(page => {
    if (page.audience.includes('admin') || page.audience.includes('super-admin') || page.status !== 'implemented') return {...page, score: 0};
    if (page.auth && !authenticated) return {...page, score: 0};
    const haystack = `${page.name} ${page.description} ${page.keywords.join(' ')}`.toLowerCase();
    const score = terms.reduce((n, term) => n + (haystack.includes(term) ? (page.keywords.some(k => k.includes(term)) ? 3 : 1) : 0), 0);
    return {...page, score};
  }).filter((p: any) => p.score > 0).sort((a: any,b: any) => b.score-a.score).slice(0,3);
}

export function isRegisteredPage(path: string) { return actual.has(path); }
