import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_STREAMS,
  DEMO_TRENDING_SEARCHES,
} from '@/components/enterprise-home/demoData';
import type { Product } from '@/types/product.types';
import type { CommerceStore, CommerceStory } from './types';

export { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_STREAMS, DEMO_TRENDING_SEARCHES };

export const DEMO_STORIES: CommerceStory[] = [
  { id: -1, vendorName: 'StyleHub Studio', initials: 'SH', image: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=700', caption: 'New season drop is here 🎉 Tap through for the full lookbook.', live: false },
  { id: -2, vendorName: 'Gadget World', initials: 'GW', image: '/images/demo-products/samsung-galaxy-s24-ultra.jpg', caption: 'Unboxing the new flagship phone — live at 6pm!', live: true },
  { id: -3, vendorName: 'Glow Beauty', initials: 'GB', image: 'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=700', caption: 'Skincare routine for harmattan season 🌿', live: false },
  { id: -4, vendorName: 'Chef Zone', initials: 'CZ', image: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=700', caption: 'Today’s special: party jollof + grilled chicken 🍗', live: false },
  { id: -5, vendorName: 'FitNation', initials: 'FN', image: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=700', caption: 'Home workout gear that actually works 💪', live: false },
  { id: -6, vendorName: 'AgroVet Farms', initials: 'AF', image: 'https://images.unsplash.com/photo-1500595046743-cd271d694d30?w=700', caption: 'From our farm to your table — fresh produce weekly 🥬', live: false },
];
