import { PROFESSIONAL_SERVICE_GROUPS } from "../src/components/home/sections/data";
import {
  SERVICE_CATEGORIES,
  categoryForListing,
  categoryForServiceLabel,
  getServiceCategory,
  serviceCategoryForTile,
} from "../src/constants/serviceCategories";

describe("service categories", () => {
  it("has a unique, fully described category for every trade", () => {
    expect(SERVICE_CATEGORIES.length).toBeGreaterThanOrEqual(8);
    const slugs = SERVICE_CATEGORIES.map((category) => category.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    for (const category of SERVICE_CATEGORIES) {
      expect(category.slug).toMatch(/^[a-z0-9-]+$/);
      expect(category.name.length).toBeGreaterThan(3);
      expect(category.icon.length).toBeGreaterThan(0);
      expect(category.blurb.length).toBeGreaterThan(20);
      expect(category.keywords.length).toBeGreaterThan(0);
      expect(category.catalogSlug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("routes every home page professional service into a real category", () => {
    const items = PROFESSIONAL_SERVICE_GROUPS.flatMap((group) => group.items);
    expect(items.length).toBeGreaterThan(20);
    for (const item of items) {
      const category = getServiceCategory(item.category);
      expect({ label: item.label, category: item.category, found: Boolean(category) }).toEqual({
        label: item.label,
        category: item.category,
        found: true,
      });
      expect(category!.examples.length).toBeGreaterThan(0);
    }
  });

  it("resolves a free-text service to the category that fits it", () => {
    expect(categoryForServiceLabel("AC repair")?.slug).toBe("repairs");
    expect(categoryForServiceLabel("CAC company registration")?.slug).toBe("business-legal");
    expect(categoryForServiceLabel("home cleaning")?.slug).toBe("home-services");
    expect(categoryForServiceLabel("wedding photography")?.slug).toBe("tech-digital");
    expect(categoryForServiceLabel("")).toBeNull();
  });

  it("groups a posted listing by its service-category tag first, then by text", () => {
    expect(categoryForListing({ name: "Tile work", tags: ["construction"] }).slug).toBe(
      "construction",
    );
    expect(
      categoryForListing({ name: "Deep home cleaning", description: "crew of two", tags: [] }).slug,
    ).toBe("home-services");
    expect(categoryForListing({ name: "Something unusual", tags: [] }).slug).toBe("other-services");
  });

  it("keeps utility tiles on the purchase screen and sends provider tiles to a category", () => {
    for (const [type, label] of [
      ["AIRTIME", "Airtime"],
      ["DATA", "Data"],
      ["ELECTRICITY", "Electricity"],
      ["ESIM", "eSIM"],
    ]) {
      expect(serviceCategoryForTile(type, label)).toBeNull();
    }
    expect(serviceCategoryForTile("CAC", "CAC")?.slug).toBe("business-legal");
    expect(serviceCategoryForTile("TRADEMARK", "Trademark")?.slug).toBe("business-legal");
    expect(serviceCategoryForTile("NIN_BVN", "NIN / BVN")?.slug).toBe("business-legal");
  });
});
