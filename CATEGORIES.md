# Marketplace categories

The marketplace taxonomy is stored in `product_categories`. Fresh installations receive the 31 departments and their subcategories through `npm run db:seed` (and the local reference bootstrap). To add them to an existing installation without running the demo seed, run from `backend` with `DATABASE_URL` configured:

```sh
npm run categories:seed
```

The command is repeatable. It keeps existing IDs, products, custom labels and visibility settings; the original Fashion, Food & Drinks and Digital Products seed labels are upgraded in place. Subcategory slugs are scoped to their department, so similarly named subcategories can exist in more than one department. The public category cache expires within five minutes after an out-of-band seed.

Super Admins can create and edit departments and subcategories, move a subcategory, and hide or restore categories at **Dashboard → Categories**. Hiding a department also hides its children from the category tree; it does not delete categories or products. Restoring it preserves each child's individual visibility. Product filtering for a department includes its active immediate subcategories.


The Super Admin category screen supports search and filters, product and child counts, and choosing a colored icon or the automatic icon. Categories with the same name in the same department are rejected; the same name can be used in different departments. Management writes are recorded in the existing admin audit log. Removing a category from public navigation is a reversible hide, not a permanent delete, because products, commissions and other marketplace records may still refer to it. Existing IDs and slugs remain stable after a rename or move.

Deploy the `20261030130000_category_icons` migration and regenerate the Prisma client before starting the updated API.
