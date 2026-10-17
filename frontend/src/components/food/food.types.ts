/**
 * Public food-vendor shape shared by the homepage quick-order rail and the
 * /food directory. Mirrors `GET /api/v1/food/vendors`, which only returns
 * vendors with an active menu and at least one available dish.
 */
export interface FoodDish {
  productId: number;
  name: string;
  price: number;
  image: string | null;
  stock: number;
  prepTimeMinutes: number;
  spicyLevel: number;
}

export interface FoodVendor {
  id: number;
  name: string;
  logo: string | null;
  isVerified: boolean;
  description: string | null;
  vendorType: string;
  cuisines: string[];
  rating: number;
  reviews: number;
  prepTimeMinutes: number;
  dishCount: number;
  isOpen: boolean;
  dishes: FoodDish[];
  /**
   * Client-only. True for the built-in sample kitchens rendered when the API
   * has no live food vendors yet — sample dishes are never added to a cart
   * because their product ids do not exist in the catalogue.
   */
  sample?: boolean;
}
