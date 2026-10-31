import { redirect } from 'next/navigation';

/**
 * /food is the legacy URL for the Food Vendors department — the dedicated
 * department page now lives at /food-vendors (department separation,
 * 2026-10-31). Old links keep working via this redirect.
 */
export default function FoodLegacyPage() {
  redirect('/food-vendors');
}
