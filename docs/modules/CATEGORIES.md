# Marketplace categories

The marketplace taxonomy is stored in `product_categories`. Fresh installations receive the 31 departments and their subcategories through `npm run db:seed` (and the local reference bootstrap). To add them to an existing installation without running the demo seed, run from `backend` with `DATABASE_URL` configured:

```sh
npm run categories:seed
```

The command is repeatable. It keeps existing IDs, products, custom labels and visibility settings; the original Fashion, Food & Drinks and Digital Products seed labels are upgraded in place. Subcategory slugs are scoped to their department, so similarly named subcategories can exist in more than one department. The public category cache expires within five minutes after an out-of-band seed.

Super Admins can create and edit departments and subcategories, move a subcategory, and hide or restore categories at **Dashboard → Categories**. Hiding a department also hides its children from the category tree; it does not delete categories or products. Restoring it preserves each child's individual visibility. Product filtering for a department includes its active immediate subcategories.


The Super Admin category screen supports search and filters, product and child counts, and choosing a colored icon or the automatic icon. Categories with the same name in the same department are rejected; the same name can be used in different departments. Management writes are recorded in the existing admin audit log. Removing a category from public navigation is a reversible hide, not a permanent delete, because products, commissions and other marketplace records may still refer to it. Existing IDs and slugs remain stable after a rename or move.

## Storefront category navigation

The premium marketplace homepage consumes the public `GET /products/categories` read model through `frontend/src/lib/homeCategories.ts`. The normalizer keeps the API's department order, merges nested and flat child rows without duplicates, filters inactive/orphaned rows, and resolves saved icons through the shared category-icon resolver. It never substitutes demo categories.

At every width — phones included — the white **Shop by Category** sidebar sits beside the hero slider in a compact shared-height row. The column is one fluid track, `clamp(112px, 23%, 320px)`, applied as an inline style so a stale cached stylesheet cannot collapse the row into a single stacked column; row height is 200px base, 220px at sm, 270px at md/lg and 300px at xl, with 26px phone / 28px md category rows so the shorter column still lists departments without clipping. Category names link to `/products?categoryId=<id>`; a separate chevron expands that department's active subcategories inside the independent category scroll area. **View All Categories** links to the existing `/categories` directory. On phones the column keeps its place to the left of the slider rather than stacking above it or collapsing: rows, type and icons scale down, and the column's own scroll area keeps every department and subcategory reachable without moving or resizing the hero. Departments draw stroked line icons resolved by `frontend/src/lib/categoryLineIcon.ts` (slug → slugified name → keyword, neutral tag last) rather than emoji glyphs. Phones show the curated short label to fit the narrow column while md+ shows the full catalog name; `title` always carries the full name, and slugs and destinations are never rewritten.

The server seeds the first paint and the client refreshes the catalog. A valid empty catalog shows the published-empty state; a failed refresh preserves server-seeded categories, or offers retry when none are available. The existing Popular Categories and category showcase discovery sections remain separate from this hero navigation.

Deploy the `20261030130000_category_icons` migration and regenerate the Prisma client before starting the updated API.
