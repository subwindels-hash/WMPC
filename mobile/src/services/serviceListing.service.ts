/**
 * Service listings — the catalogue side of the WMPC service marketplace.
 *
 * A service listing is a normal catalogue product with
 * `product_type = "SERVICE"`, tagged with its service-category slug. Reads use
 * the existing search contract (`GET /search?productType=SERVICE`), writes use
 * the existing product contract (`POST /products`), so services live in the same
 * catalogue, vendor and checkout system as the rest of the marketplace — there
 * is no second marketplace and no second listing table.
 */
import { getData, postData, apiErrorMessage } from "../api/client";
import type { Product } from "../types";
import {
  SERVICE_CATEGORIES,
  categoryForListing,
  getServiceCategory,
  type ServiceCategoryDef,
} from "../constants/serviceCategories";

export type ServiceListing = Product;

/** Raised when a shopper tries to publish without a service-provider profile. */
export class ServiceProviderRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServiceProviderRequiredError";
  }
}

function productsFrom(payload: unknown): ServiceListing[] {
  if (Array.isArray(payload)) return payload as ServiceListing[];
  const record = payload as { items?: ServiceListing[] } | null;
  return Array.isArray(record?.items) ? record.items : [];
}

export function isServiceListing(product: Product): boolean {
  const type = String(
    product.product_type ?? (product as { productType?: string }).productType ?? "",
  ).toUpperCase();
  if (!type) return false;
  return type === "SERVICE";
}

/** All published service listings (one catalogue query, cached per screen). */
export async function listAllServiceListings(): Promise<ServiceListing[]> {
  const data = await getData<unknown>("/search", {
    params: { productType: "SERVICE", limit: 100, page: 1 },
  });
  return productsFrom(data).filter(isServiceListing);
}

/** Service listings that belong to one category. */
export async function listServiceListings(
  category: ServiceCategoryDef,
): Promise<ServiceListing[]> {
  if (category.slug === "other-services") {
    const all = await listAllServiceListings();
    return all.filter((listing) => categoryForListing(listing).slug === category.slug);
  }
  // One authoritative query; grouping happens on the client so the category
  // page, the index counts and the home rail always agree.
  const all = await listAllServiceListings();
  return all.filter((listing) => categoryForListing(listing).slug === category.slug);
}

export type CategoryListings = {
  category: ServiceCategoryDef;
  listings: ServiceListing[];
};

/** Every category with its listings — powers the service-category index. */
export async function listServiceCategoriesWithListings(): Promise<CategoryListings[]> {
  const all = await listAllServiceListings();
  return SERVICE_CATEGORIES.map((category) => ({
    category,
    listings: all.filter((listing) => categoryForListing(listing).slug === category.slug),
  }));
}

export type CreateServiceListingInput = {
  categorySlug: string;
  /** Service as the provider describes it, e.g. "AC installation & servicing". */
  title: string;
  description: string;
  /** Price in NGN (whole naira). */
  price: number;
  /** City / state the provider covers. */
  location?: string;
  /** Extra searchable keywords ("inverter", "24hr callout"). */
  keywords?: string[];
};

/**
 * Resolves the catalogue category id for a service category. Categories are
 * platform-global (`GET /products/categories`); when the deployment has not
 * seeded a matching slug the listing is still created and relies on its
 * service-category tag for grouping.
 */
async function resolveCatalogCategoryId(category: ServiceCategoryDef): Promise<number | undefined> {
  try {
    const data = await getData<{ id: number; slug?: string; children?: unknown[] }[]>(
      "/products/categories",
    );
    // The catalogue arrives as a tree (department → subcategory → child), so
    // every tier is walked: a flat two-level spread misses tier-3 slugs.
    const flat: { id: number; slug?: string }[] = [];
    const visit = (rows: unknown) => {
      if (!Array.isArray(rows)) return;
      for (const row of rows as { id: number; slug?: string; children?: unknown[] }[]) {
        flat.push(row);
        visit(row.children);
      }
    };
    visit(data ?? []);
    const match = flat.find(
      (entry) => String(entry.slug ?? "").toLowerCase() === category.catalogSlug,
    );
    return match?.id;
  } catch {
    return undefined;
  }
}

/**
 * Publishes a service listing into the category that fits the service.
 * Requires a signed-in account with a service-provider (vendor) profile.
 */
export async function createServiceListing(
  input: CreateServiceListingInput,
): Promise<ServiceListing> {
  const category = getServiceCategory(input.categorySlug);
  if (!category) throw new Error("Choose the category that fits your service");

  const categoryId = await resolveCatalogCategoryId(category);
  const tags = Array.from(
    new Set([
      category.slug,
      ...(input.keywords ?? []).map((keyword) => keyword.trim().toLowerCase()).filter(Boolean),
    ]),
  ).slice(0, 20);

  const descriptionParts = [input.description.trim()];
  if (input.location?.trim()) descriptionParts.push(`Service area: ${input.location.trim()}`);
  descriptionParts.push(`Category: ${category.name}`);

  try {
    return await postData<ServiceListing>("/products", {
      name: input.title.trim(),
      description: descriptionParts.join("\n\n").slice(0, 5000),
      price: input.price,
      productType: "SERVICE",
      status: "ACTIVE",
      ...(categoryId ? { categoryId } : {}),
      tags,
      stock: 0,
    });
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const code = (error as { response?: { data?: { error?: { code?: string } } } })?.response?.data
      ?.error?.code;
    if (status === 403 && (code === "NOT_VENDOR" || code === "FORBIDDEN")) {
      throw new ServiceProviderRequiredError(
        "Posting a service needs a service-provider profile on your WMPC account.",
      );
    }
    throw new Error(apiErrorMessage(error, "Could not publish your service"));
  }
}
