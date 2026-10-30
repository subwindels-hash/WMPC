/** Short labels are presentation-only. Names, slugs and destinations remain untouched. */
const SHORT_LABELS: Record<string, string> = {
  'mobile phones & accessories': 'Phones',
  'computers & laptops': 'Computers',
  'fashion & clothing': 'Fashion',
  'shoes & footwear': 'Shoes',
  'bags, luggage & accessories': 'Bags & Luggage',
  'watches & jewellery': 'Watches',
  'beauty & personal care': 'Beauty',
  'home & living': 'Home',
  'kitchen & dining': 'Kitchen',
  'grocery & food': 'Groceries',
  'food & grocery': 'Groceries',
  'baby, kids & toys': 'Baby & Toys',
  'sports & outdoors': 'Sports',
  'health & wellness': 'Health',
  'automotive & vehicles': 'Automotive',
  'books, education & stationery': 'Books',
  'art, crafts & collectibles': 'Arts & Crafts',
  'industrial, commercial & scientific equipment': 'Industrial',
  'garden, outdoor & agriculture': 'Garden',
  'music, movies & entertainment': 'Entertainment',
  'digital products & software': 'Digital Products',
  'services & professional services': 'Services',
  'food, restaurants & catering': 'Food',
  'property & real estate': 'Real Estate',
  'travel & tourism': 'Travel',
  'baby, maternity & family': 'Maternity',
  'security & safety': 'Security',
  'gifts, parties & occasions': 'Gifts',
  'energy, solar & electrical': 'Solar & Electrical',
  'religious & spiritual products': 'Religious',
  'wholesale & bulk products': 'Wholesale',
  'second-hand & refurbished products': 'Second-Hand',
  'second-hand products': 'Second-Hand',
};

export function homepageCategoryLabel(name: string): string {
  const key = name.trim().replace(/&amp;/gi, '&').replace(/\s+/g, ' ').toLowerCase();
  // Unknown or admin-edited names must not be guessed: layouts truncate safely.
  return Object.prototype.hasOwnProperty.call(SHORT_LABELS, key) ? SHORT_LABELS[key] : name;
}
