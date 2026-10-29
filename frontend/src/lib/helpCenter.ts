/**
 * WMPC Help Center — public help content.
 *
 * This is the ONLY content source for the public `/help` pages. It is
 * hand-authored and deliberately separate from the engineering portal
 * (`docs/portal/index.html`), which holds internal build records, audits,
 * specifications and runbooks. Internal documentation is never published
 * here: it is not bundled, not routed, and not reachable from the website.
 *
 * Accuracy rule: every article below describes a feature that exists in the
 * product today, and every link points at a real route from
 * `src/lib/siteCatalog.ts`. No invented payment methods, refund windows,
 * delivery times or verification steps. Where behaviour varies (for example
 * payment availability by country), the article says so and points at the
 * live page that shows the user's actual options.
 */

export type HelpBlock =
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'note'; text: string };

export interface HelpLink {
  label: string;
  href: string;
}

export interface HelpArticle {
  slug: string;
  title: string;
  excerpt: string;
  keywords: string[];
  blocks: HelpBlock[];
  links: HelpLink[];
}

export interface HelpCategory {
  id: string;
  title: string;
  blurb: string;
  articles: HelpArticle[];
}

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    "id": "getting-started",
    "title": "Getting started",
    "blurb": "Create your account, sign in securely and learn how the marketplace is organised.",
    "articles": [
      {
        "slug": "creating-your-wmpc-account",
        "title": "Creating your WMPC account",
        "excerpt": "Choose an account type and complete the registration form.",
        "keywords": [
          "register",
          "sign up",
          "new account",
          "join",
          "create"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Create an account to place orders and use account services. You can browse products and build a cart before signing in."
          },
          {
            "kind": "ol",
            "items": [
              "Open Create account and select Customer, Vendor or Delivery, according to how you will use WMPC.",
              "Enter your name, email address, country and phone details. Choose and confirm a strong password.",
              "Vendors also choose a business type and provide the requested business and selling details.",
              "Submit the form. If a field needs attention, follow the message shown before trying again."
            ]
          },
          {
            "kind": "note",
            "text": "Use an email address you control. Do not share your password or verification codes with anyone."
          }
        ],
        "links": [
          {
            "label": "Create an account",
            "href": "/register"
          },
          {
            "label": "Open a vendor store",
            "href": "/sell"
          },
          {
            "label": "Contact support",
            "href": "/contact"
          }
        ]
      },
      {
        "slug": "signing-in-and-managing-your-profile",
        "title": "Signing in and managing your profile",
        "excerpt": "Sign in and update your editable profile details and newsletter preference.",
        "keywords": [
          "login",
          "sign in",
          "profile",
          "password",
          "email",
          "phone"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Open Sign in and enter the email address and password used to register.",
              "Once signed in, open Profile & settings to review your details.",
              "Use the profile edit form to update your name, phone number and country, then save.",
              "Use the newsletter subscription control on your profile to change that preference."
            ]
          },
          {
            "kind": "note",
            "text": "For help changing information not editable on your profile, open a support request. Changing your profile does not change delivery details on an existing order."
          }
        ],
        "links": [
          {
            "label": "Sign in",
            "href": "/login"
          },
          {
            "label": "Profile & settings",
            "href": "/profile"
          },
          {
            "label": "Notification centre",
            "href": "/notification-center"
          },
          {
            "label": "Consent centre",
            "href": "/consent-center"
          }
        ]
      },
      {
        "slug": "understanding-the-marketplace",
        "title": "Understanding the marketplace",
        "excerpt": "Find products from different vendors and review the details before you buy.",
        "keywords": [
          "how it works",
          "marketplace",
          "stores",
          "categories",
          "about"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "WMPC brings products from different vendors into one marketplace. Start with Products or Categories to explore what is currently listed."
          },
          {
            "kind": "ul",
            "items": [
              "Open a product to review its description, seller, available options and price.",
              "Review your cart before checkout, especially if it contains items from different vendors.",
              "Keep your order references so support can find the right purchase."
            ]
          },
          {
            "kind": "note",
            "text": "Features and stock vary by listing. A category or service page does not guarantee that a particular product or provider is available."
          }
        ],
        "links": [
          {
            "label": "Shop all products",
            "href": "/products"
          },
          {
            "label": "Browse categories",
            "href": "/categories"
          },
          {
            "label": "Stores & vendors",
            "href": "/store"
          },
          {
            "label": "About WMPC",
            "href": "/about"
          }
        ]
      },
      {
        "slug": "managing-account-security-and-notifications",
        "title": "Managing account security and notifications",
        "excerpt": "Keep your account protected and choose which marketplace updates you receive.",
        "keywords": [
          "security",
          "2fa",
          "notifications",
          "privacy",
          "safe",
          "scam"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in and open Security to review the available two-factor authentication options, login activity and devices.",
              "Use a unique password and sign out on shared devices.",
              "Visit Notification centre to read your notifications and review available preferences.",
              "Review newsletter preferences on your profile separately."
            ]
          },
          {
            "kind": "note",
            "text": "Never disclose passwords or one-time codes in messages. If something looks suspicious, use Support requests or Customer care."
          }
        ],
        "links": [
          {
            "label": "Security overview",
            "href": "/security"
          },
          {
            "label": "Notification centre",
            "href": "/notification-center"
          },
          {
            "label": "Report a problem",
            "href": "/support"
          }
        ]
      }
    ]
  },
  {
    "id": "shopping",
    "title": "Shopping on WMPC",
    "blurb": "Find products, compare sellers, order with confidence and track what you bought.",
    "articles": [
      {
        "slug": "finding-products-and-browsing-categories",
        "title": "Finding products and browsing categories",
        "excerpt": "Search, filter and browse the catalogue to find exactly what you need.",
        "keywords": [
          "search",
          "find",
          "browse",
          "categories",
          "filter",
          "product"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Open Products to browse the catalogue or use Search to enter a product name.",
              "Use the available category, price and sorting controls to narrow the list.",
              "Open a product to check its details, options and stock before adding it to your cart."
            ]
          },
          {
            "kind": "note",
            "text": "No results? Try a shorter product name, remove filters, or choose another category. Availability is based on current listings."
          }
        ],
        "links": [
          {
            "label": "Search products",
            "href": "/search"
          },
          {
            "label": "Browse categories",
            "href": "/categories"
          },
          {
            "label": "Deals & flash sales",
            "href": "/deals"
          },
          {
            "label": "Recommended for you",
            "href": "/recommendations"
          }
        ]
      },
      {
        "slug": "comparing-products-and-vendors",
        "title": "Comparing products and vendors",
        "excerpt": "Compare listing details, seller information and reviews where available.",
        "keywords": [
          "compare",
          "ratings",
          "reviews",
          "seller",
          "vendor",
          "trust",
          "reputation"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Open the product listings you are considering and compare the information shown on each one."
          },
          {
            "kind": "ul",
            "items": [
              "Compare product descriptions, options, quantities and displayed prices.",
              "Look at seller information and reviews where they are available.",
              "Consider delivery charges and the applicable return terms, not just the item price."
            ]
          },
          {
            "kind": "note",
            "text": "A rating or verification indicator is not a guarantee of quality or delivery. If important information is missing, ask for help before paying."
          }
        ],
        "links": [
          {
            "label": "Stores & vendors",
            "href": "/store"
          },
          {
            "label": "Trust & reputation",
            "href": "/trust-reputation"
          },
          {
            "label": "Shop all products",
            "href": "/products"
          }
        ]
      },
      {
        "slug": "understanding-product-prices-and-availability",
        "title": "Understanding product prices and availability",
        "excerpt": "What the listed price covers, how stock is shown, and where promotions apply.",
        "keywords": [
          "price",
          "cost",
          "stock",
          "availability",
          "currency",
          "discount",
          "deal"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Review the price and availability on the product listing, then check the amount shown at checkout. Delivery charges and applicable adjustments can change the order total."
          },
          {
            "kind": "ul",
            "items": [
              "Confirm the selected variant and quantity; different options can have different prices.",
              "Do not assume an item is reserved just because it is in your cart.",
              "Review any coupon or gift-card result before submitting the order."
            ]
          },
          {
            "kind": "note",
            "text": "Do not assume every listing supports the same payment options or promotions. If an amount is unclear, contact support before paying."
          }
        ],
        "links": [
          {
            "label": "Deals & flash sales",
            "href": "/deals"
          },
          {
            "label": "Live auctions",
            "href": "/auctions"
          },
          {
            "label": "Shop products",
            "href": "/products"
          }
        ]
      },
      {
        "slug": "adding-products-to-your-cart",
        "title": "Adding products to your cart",
        "excerpt": "Build a cart across multiple stores and review it before paying.",
        "keywords": [
          "cart",
          "basket",
          "add",
          "quantity",
          "save for later",
          "wishlist"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Open a product and choose the available options and quantity.",
              "Select Add to cart.",
              "Open Shopping cart to review the items, change quantities or remove items.",
              "Proceed to checkout when ready. Sign in if prompted."
            ]
          },
          {
            "kind": "note",
            "text": "The cart groups items by vendor. Review all groups before checkout. Items left in your cart are not a stock reservation."
          }
        ],
        "links": [
          {
            "label": "Shopping cart",
            "href": "/cart"
          },
          {
            "label": "Wishlist",
            "href": "/wishlist"
          },
          {
            "label": "Shop all products",
            "href": "/products"
          }
        ]
      },
      {
        "slug": "placing-and-tracking-orders",
        "title": "Placing and tracking orders",
        "excerpt": "From checkout to confirmation, and how to follow your order afterwards.",
        "keywords": [
          "order",
          "checkout",
          "track",
          "place order",
          "confirmation",
          "status"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Review your cart and proceed to checkout.",
              "Enter the delivery name, phone number and full address requested by the checkout form.",
              "Review the vendor groups, amounts and available payment choices.",
              "Submit the order and follow any payment instructions shown.",
              "Open My orders to review recorded order numbers, status and amounts. Use Track order for tracking information."
            ]
          },
          {
            "kind": "note",
            "text": "An order record is not by itself proof that a payment succeeded. Check the displayed order and payment status. If a payment is unclear, contact support before paying again."
          }
        ],
        "links": [
          {
            "label": "My orders",
            "href": "/orders"
          },
          {
            "label": "Track an order",
            "href": "/track-order"
          },
          {
            "label": "Shopping cart",
            "href": "/cart"
          }
        ]
      },
      {
        "slug": "cancelling-orders-and-return-eligibility",
        "title": "Cancelling orders and understanding return eligibility",
        "excerpt": "What you can cancel, when to contact the seller, and how returns work.",
        "keywords": [
          "cancel",
          "cancellation",
          "return",
          "eligible",
          "refund",
          "change of mind"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Whether an order can be cancelled or returned depends on its current status and applicable terms. Do not assume every order qualifies."
          },
          {
            "kind": "ol",
            "items": [
              "Find the order number and status in My orders.",
              "For returns, open Returns & refunds and review the current options and eligibility information.",
              "For cancellation or an option you cannot find, open a support request with the order reference and reason."
            ]
          },
          {
            "kind": "note",
            "text": "A support request does not automatically cancel an order or approve a refund. Keep the item and packaging while awaiting instructions. This guide does not set a universal return window."
          }
        ],
        "links": [
          {
            "label": "Returns & refunds",
            "href": "/returns"
          },
          {
            "label": "My orders",
            "href": "/orders"
          },
          {
            "label": "Customer care",
            "href": "/customer-care"
          }
        ]
      }
    ]
  },
  {
    "id": "payments",
    "title": "Payments and refunds",
    "blurb": "Pay your way, understand your balance and transactions, and get help when a payment fails.",
    "articles": [
      {
        "slug": "available-payment-methods",
        "title": "Available payment methods",
        "excerpt": "The payment options WMPC offers, and why they can differ between countries.",
        "keywords": [
          "payment",
          "pay",
          "card",
          "wallet",
          "paystack",
          "flutterwave",
          "installment",
          "methods"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "The checkout screen lists the payment choices for placing an order. Use the options shown there rather than sending a separate payment to a seller."
          },
          {
            "kind": "ul",
            "items": [
              "Checkout includes choices for wallet, Paystack, Flutterwave and gift card.",
              "Gateway completion depends on the provider and configuration. Follow the actual instructions or error messages presented.",
              "Check that a gift card is accepted and covers the required amount before proceeding."
            ]
          },
          {
            "kind": "note",
            "text": "A displayed provider is not a promise that every card, bank or country is supported. If a method fails or is unavailable, use support rather than retrying repeatedly."
          }
        ],
        "links": [
          {
            "label": "Go to checkout",
            "href": "/checkout"
          },
          {
            "label": "My wallet",
            "href": "/wallet"
          },
          {
            "label": "Gift cards",
            "href": "/gift-cards"
          }
        ]
      },
      {
        "slug": "understanding-your-balance-and-transactions",
        "title": "Understanding your balance and transactions",
        "excerpt": "How your WMPC balance works, and how to read your transaction history.",
        "keywords": [
          "wallet",
          "balance",
          "transaction",
          "ledger",
          "top up",
          "history"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in and open My wallet.",
              "Review your balance and Transaction History.",
              "If adding funds, enter an amount in the funding form and complete the payment instructions presented.",
              "After returning from payment, check the confirmation and updated balance before using the funds."
            ]
          },
          {
            "kind": "note",
            "text": "A pending top-up is not spendable until it is confirmed. If a transaction is missing or unfamiliar, report its amount, date and reference through Support requests. Never include full card details."
          }
        ],
        "links": [
          {
            "label": "My wallet",
            "href": "/wallet"
          },
          {
            "label": "Payment FAQs",
            "href": "/faq"
          },
          {
            "label": "Open a support request",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "payment-confirmation-and-failed-payments",
        "title": "Payment confirmation and failed payments",
        "excerpt": "What a confirmed payment looks like, and what to do when one does not go through.",
        "keywords": [
          "failed",
          "declined",
          "pending",
          "confirmation",
          "payment error",
          "retry"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "If a payment fails, remains pending or appears to be charged without a matching order, first check My orders and your wallet transaction history."
          },
          {
            "kind": "ol",
            "items": [
              "Save the payment reference, amount, date and error message.",
              "Check for an existing order or confirmed wallet credit before trying again.",
              "Open a support request if the status is still unclear. Include the reference, not your full card number or security code."
            ]
          },
          {
            "kind": "note",
            "text": "Do not assume no money moved simply because confirmation was delayed. Your payment provider may show a pending authorisation. Support can investigate, but this guide does not promise a resolution time."
          }
        ],
        "links": [
          {
            "label": "My orders",
            "href": "/orders"
          },
          {
            "label": "My wallet",
            "href": "/wallet"
          },
          {
            "label": "Open a support request",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "refunds-disputes-and-payment-support",
        "title": "Refunds, disputes and payment support",
        "excerpt": "How refunds are handled and how to escalate when a seller cannot resolve an issue.",
        "keywords": [
          "refund",
          "dispute",
          "chargeback",
          "escalate",
          "resolution",
          "not received"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Find your order reference in My orders.",
              "Open Returns & refunds to review available return and refund options.",
              "For a payment problem or an unresolved purchase issue, open Support requests and describe what happened.",
              "Use Customer care for a support conversation; human escalation is available there."
            ]
          },
          {
            "kind": "note",
            "text": "Refund eligibility, amount and timing depend on the order and applicable policy. Do not send the item back or assume a refund is approved until you receive instructions."
          }
        ],
        "links": [
          {
            "label": "Returns & refunds",
            "href": "/returns"
          },
          {
            "label": "Customer care",
            "href": "/customer-care"
          },
          {
            "label": "Support requests",
            "href": "/support"
          },
          {
            "label": "Marketplace policies",
            "href": "/policies"
          }
        ]
      },
      {
        "slug": "gift-cards-where-supported",
        "title": "Gift cards, where supported",
        "excerpt": "Buying, redeeming and checking the balance of WMPC and external gift cards.",
        "keywords": [
          "gift card",
          "voucher",
          "redeem",
          "balance",
          "external gift card"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Use Gift cards (/gift-cards) to review the live WMPC catalogue, issuing currencies, denominations, region restrictions and terms. Sign in to request a purchase quote. The card face value is not a final checkout total: review fees and tax before confirming. Digital cards can be personalised and delivered to a recipient email address. External gift cards have a separate marketplace and account area."
          },
          {
            "kind": "ol",
            "items": [
              "Check the specific card’s currency, restrictions and terms before purchase or redemption.",
              "To redeem an owned WMPC card or check its balance, sign in, open Gift cards and choose the secure card view. The redemption workflow validates ownership, card status and any required code or PIN. Never paste redemption secrets into chat.",
              "At checkout, enter and validate the gift card where offered.",
              "Review the validation result and amount before placing the order.",
              "For external cards already linked to your account, use My gift cards."
            ]
          },
          {
            "kind": "note",
            "text": "Support differs by card and programme. This guide does not promise cash withdrawal, cash refunds or acceptance of every brand. Never send a card code in a public message."
          }
        ],
        "links": [
          {
            "label": "Gift cards",
            "href": "/gift-cards"
          },
          {
            "label": "My gift cards",
            "href": "/account/external-gift-cards"
          },
          {
            "label": "Gift card marketplace",
            "href": "/gift-cards/external"
          }
        ]
      }
    ]
  },
  {
    "id": "shipping",
    "title": "Shipping and delivery",
    "blurb": "Addresses, delivery options, tracking and what to do when something goes wrong.",
    "articles": [
      {
        "slug": "adding-and-managing-delivery-addresses",
        "title": "Entering and checking your delivery address",
        "excerpt": "Enter accurate recipient and address details at checkout.",
        "keywords": [
          "address",
          "delivery address",
          "shipping address",
          "default address",
          "change address"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Open your cart and proceed to checkout.",
              "Enter the recipient’s full name, phone, street address, city, state or region and country.",
              "Check the details carefully before submitting the order.",
              "If an address is rejected or an existing order needs a change, open a support request with the order reference."
            ]
          },
          {
            "kind": "note",
            "text": "The current checkout uses an address form. Do not assume changing your profile updates an existing order or that support can change an address after dispatch."
          }
        ],
        "links": [
          {
            "label": "Profile & settings",
            "href": "/profile"
          },
          {
            "label": "Shopping cart",
            "href": "/cart"
          },
          {
            "label": "Shipping & delivery",
            "href": "/shipping"
          }
        ]
      },
      {
        "slug": "understanding-shipping-options-and-delivery-estimates",
        "title": "Understanding shipping options and delivery estimates",
        "excerpt": "Check shipping details for your purchase without assuming a guaranteed delivery date.",
        "keywords": [
          "shipping",
          "delivery",
          "estimate",
          "options",
          "courier",
          "logistics"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Shipping depends on the items, vendors and destination. Review the shipping information and charges shown for your purchase before placing the order."
          },
          {
            "kind": "ul",
            "items": [
              "Enter an accurate delivery address at checkout.",
              "Review charges and any delivery information on the listing and checkout.",
              "For an order containing several vendors, check each order reference and status."
            ]
          },
          {
            "kind": "note",
            "text": "This guide does not guarantee a delivery date or shipping service. If no estimate is shown, ask support rather than relying on a general marketplace timescale."
          }
        ],
        "links": [
          {
            "label": "Shipping & delivery",
            "href": "/shipping"
          },
          {
            "label": "Support requests",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "tracking-orders",
        "title": "Tracking orders",
        "excerpt": "Find recorded order status and tracking information. Sign-in may be required.",
        "keywords": [
          "track",
          "tracking",
          "where is my order",
          "status",
          "delivery status"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in and open My orders to review the recorded order status.",
              "Open Track order and enter the reference provided with your purchase.",
              "Follow the sign-in prompt if tracking requires account access.",
              "If tracking is unavailable or has not updated, open a support request with the reference."
            ]
          },
          {
            "kind": "note",
            "text": "Tracking depends on the information recorded for your shipment. The public tracking page does not guarantee access to private live tracking without signing in."
          }
        ],
        "links": [
          {
            "label": "Track an order",
            "href": "/track-order"
          },
          {
            "label": "My orders",
            "href": "/orders"
          },
          {
            "label": "Shipping & delivery",
            "href": "/shipping"
          }
        ]
      },
      {
        "slug": "reporting-missing-delayed-or-damaged-deliveries",
        "title": "Reporting missing, delayed or damaged deliveries",
        "excerpt": "What to do when an order is late, short, or arrives damaged.",
        "keywords": [
          "missing",
          "delayed",
          "damaged",
          "not delivered",
          "late",
          "broken",
          "problem"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Check My orders and Track order for the latest recorded status.",
              "Record the order number, expected items and what is missing or damaged.",
              "Keep photographs of damage and retain the packaging.",
              "Open a support request or Customer care conversation and provide the order reference. Review Returns & refunds for the available process."
            ]
          },
          {
            "kind": "note",
            "text": "Do not post private addresses or payment details publicly. A report starts an investigation; it does not automatically approve a replacement or refund."
          }
        ],
        "links": [
          {
            "label": "Track an order",
            "href": "/track-order"
          },
          {
            "label": "Customer care",
            "href": "/customer-care"
          },
          {
            "label": "Support requests",
            "href": "/support"
          },
          {
            "label": "Returns & refunds",
            "href": "/returns"
          }
        ]
      }
    ]
  },
  {
    "id": "selling",
    "title": "Selling on WMPC",
    "blurb": "Register as a vendor, complete onboarding and use your store tools.",
    "articles": [
      {
        "slug": "opening-a-vendor-store",
        "title": "Opening a vendor store",
        "excerpt": "What you need to start selling and how onboarding works.",
        "keywords": [
          "sell",
          "vendor",
          "store",
          "open shop",
          "onboarding",
          "become a seller"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Open Sell on WMPC to review the selling information and registration links.",
              "If registering as a vendor, select Vendor and complete the business and selling details requested.",
              "Sign in to the vendor account and open Vendor onboarding.",
              "Complete the store and settlement-account steps shown in the checklist, then add products using the vendor catalogue tools."
            ]
          },
          {
            "kind": "note",
            "text": "Onboarding requirements are those shown for your account. If you already have a customer account and need seller access, ask support rather than creating duplicate accounts."
          }
        ],
        "links": [
          {
            "label": "Sell on WMPC",
            "href": "/sell"
          },
          {
            "label": "Vendor onboarding",
            "href": "/vendor/onboarding"
          },
          {
            "label": "Vendor hub",
            "href": "/vendor"
          }
        ]
      },
      {
        "slug": "completing-vendor-verification",
        "title": "Completing your vendor onboarding checklist",
        "excerpt": "Review the store and account information requested during onboarding.",
        "keywords": [
          "verification",
          "verify",
          "identity",
          "kyc",
          "documents",
          "approved"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Follow the checklist in Vendor onboarding to see which steps are complete and which information is still needed."
          },
          {
            "kind": "ul",
            "items": [
              "Provide accurate store and business details in the fields provided.",
              "Complete the settlement-account form requested during onboarding.",
              "If a verification step is missing or unclear, ask support about your account’s requirements."
            ]
          },
          {
            "kind": "note",
            "text": "This guide does not promise automatic approval, a particular identity-check provider or a review time. Do not send passwords, identity documents or account credentials through public messages."
          }
        ],
        "links": [
          {
            "label": "Vendor onboarding",
            "href": "/vendor/onboarding"
          },
          {
            "label": "Support requests",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "adding-and-managing-product-listings",
        "title": "Adding and managing product listings",
        "excerpt": "Create listings that sell: accurate details, real stock and good imagery.",
        "keywords": [
          "listing",
          "product",
          "catalogue",
          "inventory",
          "bulk upload",
          "stock"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in with a vendor account and open Product catalogue tools.",
              "Create a listing with a clear name, accurate description, price, images and stock details.",
              "Review available listing options before saving.",
              "Use Bulk product upload for file-based imports, following the format and validation messages on that page."
            ]
          },
          {
            "kind": "note",
            "text": "Keep stock and descriptions current. Do not list products you cannot supply. Check the saved listing before relying on it being available to shoppers."
          }
        ],
        "links": [
          {
            "label": "Product catalogue tools",
            "href": "/vendor/products"
          },
          {
            "label": "Bulk product upload",
            "href": "/vendor/bulk-upload"
          },
          {
            "label": "Vendor hub",
            "href": "/vendor"
          }
        ]
      },
      {
        "slug": "managing-orders-and-customer-enquiries",
        "title": "Managing orders and customer enquiries",
        "excerpt": "Fulfil orders on time and keep buyer conversations inside WMPC.",
        "keywords": [
          "orders",
          "fulfil",
          "fulfillment",
          "messages",
          "enquiries",
          "customer service",
          "dispatch"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Sign in with the account that owns your store. Use the Vendor hub to review available order and store tools."
          },
          {
            "kind": "ul",
            "items": [
              "Check the recorded order status and fulfilment information before taking action.",
              "Use Messages for available customer conversations.",
              "Keep communications relevant to the purchase and avoid sharing customer information outside the platform.",
              "If a required order action is unavailable, contact support with the reference."
            ]
          },
          {
            "kind": "note",
            "text": "Only promise delivery or handling times you can meet. This guide does not establish automatic penalties, rankings or payout holds."
          }
        ],
        "links": [
          {
            "label": "Warehouse & fulfilment",
            "href": "/vendor/fulfillment"
          },
          {
            "label": "Messages",
            "href": "/messages"
          },
          {
            "label": "Vendor analytics",
            "href": "/vendor/analytics"
          },
          {
            "label": "Vendor hub",
            "href": "/vendor"
          }
        ]
      },
      {
        "slug": "vendor-commissions-payouts-and-settlement",
        "title": "Vendor commissions, payouts and settlement",
        "excerpt": "How commission is calculated and when money reaches your account.",
        "keywords": [
          "commission",
          "payout",
          "settlement",
          "fees",
          "get paid",
          "earnings",
          "wallet"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Commission and settlement are separate from the gross sale amount. Use your account’s recorded figures rather than calculating a payout from a general marketplace rate."
          },
          {
            "kind": "ol",
            "items": [
              "Open Commissions to review pending and paid records, rates and order amounts available to your role.",
              "Review your vendor dashboard and settlement information available to your account.",
              "For an unexplained deduction or delayed payout, open a support request with the order or settlement reference."
            ]
          },
          {
            "kind": "note",
            "text": "This guide does not promise a commission percentage, settlement destination or payout schedule. Follow the terms and status shown for your account; ask support if no timeline is provided."
          }
        ],
        "links": [
          {
            "label": "Commissions",
            "href": "/commissions"
          },
          {
            "label": "Vendor hub",
            "href": "/vendor"
          },
          {
            "label": "Support requests",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "managing-store-settings-and-promotions",
        "title": "Managing store settings and promotions",
        "excerpt": "Run promotions, coupons and flash sales without breaking your margins.",
        "keywords": [
          "promotion",
          "coupon",
          "flash sale",
          "discount",
          "store settings",
          "marketing"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in as a vendor and open the relevant promotion, coupon or flash-sale tool.",
              "Review the fields, eligible products and dates before creating an offer.",
              "Check the saved offer and its status before advertising it.",
              "Use Vendor analytics to review the information available for your store."
            ]
          },
          {
            "kind": "note",
            "text": "Do not assume every offer combines with other discounts. Review the actual checkout result and contact support if the calculation is not what you expected."
          }
        ],
        "links": [
          {
            "label": "Promotions engine",
            "href": "/vendor/promotions"
          },
          {
            "label": "Coupons",
            "href": "/vendor/coupons"
          },
          {
            "label": "Flash sales",
            "href": "/vendor/flash-sales"
          },
          {
            "label": "Vendor analytics",
            "href": "/vendor/analytics"
          }
        ]
      }
    ]
  },
  {
    "id": "digital",
    "title": "Digital products and services",
    "blurb": "Downloads, courses, appointments and events: check the access available for your purchase.",
    "articles": [
      {
        "slug": "purchasing-digital-products",
        "title": "Purchasing digital products",
        "excerpt": "Check format, download conditions and access details before buying.",
        "keywords": [
          "digital",
          "download",
          "course",
          "subscription",
          "buy digital",
          "library"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Read the listing before buying a digital item. Check the content format, access conditions and any download limits or expiry details provided."
          },
          {
            "kind": "ul",
            "items": [
              "Complete the purchase using the supported checkout process.",
              "For purchased downloadable items, sign in to the same account and open Digital library.",
              "For a course, use the specific course page provided by the listing to review curriculum and enrolment.",
              "For subscriptions, review the plan and its renewal terms before agreeing."
            ]
          },
          {
            "kind": "note",
            "text": "Digital access and returns can differ from physical products. This guide does not guarantee unlimited downloads, permanent access or a standard refund right."
          }
        ],
        "links": [
          {
            "label": "Digital library",
            "href": "/library"
          },
          {
            "label": "Subscriptions",
            "href": "/subscriptions"
          }
        ]
      },
      {
        "slug": "accessing-purchased-downloads",
        "title": "Accessing purchased downloads",
        "excerpt": "Open your digital library and check download allowances and expiry information.",
        "keywords": [
          "download",
          "access",
          "library",
          "file",
          "re-download",
          "link expired"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in with the account used for the purchase.",
              "Open Digital library and locate the item.",
              "Review any displayed expiry date and download allowance.",
              "Select Download. If it fails, note the message and contact support with your purchase reference."
            ]
          },
          {
            "kind": "note",
            "text": "Some items have download limits or an expiry date. Reopening the library does not override those restrictions. Do not share private download links or licence keys."
          }
        ],
        "links": [
          {
            "label": "Digital library",
            "href": "/library"
          },
          {
            "label": "My orders",
            "href": "/orders"
          },
          {
            "label": "Open a support request",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "booking-services-and-appointments",
        "title": "Booking services and appointments",
        "excerpt": "Find a service, choose a slot and manage your booking.",
        "keywords": [
          "booking",
          "appointment",
          "service",
          "schedule",
          "reschedule",
          "slot"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Review the service listing and any available booking options before confirming. Availability and cancellation terms depend on the provider and listing."
          },
          {
            "kind": "ol",
            "items": [
              "Check the service details and time information provided by the seller.",
              "Follow the booking options available on that listing.",
              "Sign in and open Appointments & bookings to see your upcoming appointments and any meeting link supplied.",
              "If you need to change a booking and no option is available, contact support with the booking reference."
            ]
          },
          {
            "kind": "note",
            "text": "Do not assume every service is instantly bookable or that every booking can be rescheduled. Confirm any payment and cancellation requirements before agreeing."
          }
        ],
        "links": [
          {
            "label": "Appointments & bookings",
            "href": "/bookings"
          },
          {
            "label": "All services",
            "href": "/services"
          },
          {
            "label": "My orders",
            "href": "/orders"
          }
        ]
      },
      {
        "slug": "accessing-courses-tickets-and-events",
        "title": "Accessing courses, tickets and events",
        "excerpt": "Find event tickets and return to the course page linked from your purchase.",
        "keywords": [
          "course",
          "ticket",
          "event",
          "live",
          "access",
          "entry",
          "certification"
        ],
        "blocks": [
          {
            "kind": "ul",
            "items": [
              "For courses, reopen the specific course page from the listing. It shows curriculum, enrolment and progress information where available.",
              "For event tickets, sign in and open Events & tickets. Purchased tickets are shown in My tickets when recorded on your account.",
              "Check the event information for the correct date, time and venue or access instructions."
            ]
          },
          {
            "kind": "note",
            "text": "A ticket or course must be available and correctly associated with your account. If access is missing, contact support with the purchase reference; do not purchase again just to regain access."
          }
        ],
        "links": [
          {
            "label": "Events & tickets",
            "href": "/events"
          },
          {
            "label": "Live shopping",
            "href": "/live"
          },
          {
            "label": "My orders",
            "href": "/orders"
          }
        ]
      },
      {
        "slug": "resolving-access-or-delivery-problems",
        "title": "Resolving access or delivery problems",
        "excerpt": "What to do when a digital purchase, course or booking does not work as expected.",
        "keywords": [
          "not working",
          "access denied",
          "problem",
          "broken",
          "missing access",
          "help"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Confirm you are signed in to the account used to make the purchase.",
              "Check My orders, Digital library or My tickets, as appropriate.",
              "Read any error, expiry or download-limit message before retrying.",
              "Open a support request with the order reference, item name and error message, or use Customer care."
            ]
          },
          {
            "kind": "note",
            "text": "Never post private download links, licence keys or payment credentials publicly. Support can investigate; this guide does not guarantee access to expired or restricted content."
          }
        ],
        "links": [
          {
            "label": "Support requests",
            "href": "/support"
          },
          {
            "label": "Customer care",
            "href": "/customer-care"
          },
          {
            "label": "My orders",
            "href": "/orders"
          }
        ]
      }
    ]
  },
  {
    "id": "account-safety",
    "title": "Account, safety and support",
    "blurb": "Keep your details current, stay safe, and reach a human when you need one.",
    "articles": [
      {
        "slug": "updating-account-information",
        "title": "Updating account information",
        "excerpt": "Change your name, contact details and preferences.",
        "keywords": [
          "update",
          "change",
          "details",
          "profile",
          "email",
          "phone",
          "settings"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in and open Profile & settings.",
              "Review your details and use the edit form for your name, phone and country.",
              "Save the changes and check the confirmation.",
              "Use the newsletter control for subscription preferences; visit Notification centre or Consent centre for the choices available there."
            ]
          },
          {
            "kind": "note",
            "text": "For information you cannot edit, contact support. Do not assume profile changes update orders already placed."
          }
        ],
        "links": [
          {
            "label": "Profile & settings",
            "href": "/profile"
          },
          {
            "label": "Notification centre",
            "href": "/notification-center"
          },
          {
            "label": "Consent centre",
            "href": "/consent-center"
          }
        ]
      },
      {
        "slug": "password-recovery-and-account-security",
        "title": "Password recovery and account security",
        "excerpt": "Reset your password and protect your account from unauthorised access.",
        "keywords": [
          "password",
          "reset",
          "forgot",
          "recovery",
          "locked",
          "2fa",
          "security"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "On Sign in, select the forgot-password link.",
              "Enter the email address associated with your account and follow the reset instructions.",
              "Choose a unique password and keep it private.",
              "After signing in, visit Security to review two-factor authentication and recorded login activity."
            ]
          },
          {
            "kind": "note",
            "text": "If you cannot access your email or do not receive a reset message, use Contact us or Customer care for the available support options. Recovery is subject to identity checks; access cannot be guaranteed."
          }
        ],
        "links": [
          {
            "label": "Sign in",
            "href": "/login"
          },
          {
            "label": "Reset your password",
            "href": "/forgot-password"
          },
          {
            "label": "Security overview",
            "href": "/security"
          },
          {
            "label": "Open a support request",
            "href": "/support"
          }
        ]
      },
      {
        "slug": "reporting-suspicious-listings-or-vendors",
        "title": "Reporting suspicious listings or vendors",
        "excerpt": "How to flag counterfeits, scams and unsafe products.",
        "keywords": [
          "report",
          "suspicious",
          "scam",
          "counterfeit",
          "fraud",
          "abuse",
          "unsafe"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Save the listing or store URL and note the concerning behaviour.",
              "Open Support requests or Customer care and explain what you saw.",
              "If a purchase is involved, include the order number and relevant messages.",
              "Review Marketplace policies for information about prohibited or restricted items."
            ]
          },
          {
            "kind": "note",
            "text": "Never send payment outside the agreed marketplace checkout to resolve a suspicious request. Do not share passwords, one-time codes or sensitive personal information."
          }
        ],
        "links": [
          {
            "label": "Trust & safety",
            "href": "/trust-reputation"
          },
          {
            "label": "Support requests",
            "href": "/support"
          },
          {
            "label": "Marketplace policies",
            "href": "/policies"
          }
        ]
      },
      {
        "slug": "opening-a-support-request",
        "title": "Opening a support request",
        "excerpt": "Create a tracked request or start a Customer care conversation.",
        "keywords": [
          "support",
          "contact",
          "help",
          "ticket",
          "case",
          "complaint",
          "escalate"
        ],
        "blocks": [
          {
            "kind": "ol",
            "items": [
              "Sign in and open Support requests.",
              "Enter a subject, select a priority and describe what happened.",
              "Include relevant order, booking or payment references, but not passwords or full card details.",
              "Submit the request. Your requests shows the recorded workflow status.",
              "For a conversation, use Customer care. Its assistant is labelled as AI and offers human escalation."
            ]
          },
          {
            "kind": "note",
            "text": "Support requests requires sign-in. If you cannot sign in, open Contact us or Customer care to see the available public support information. This guide does not promise a reply time."
          }
        ],
        "links": [
          {
            "label": "Support requests",
            "href": "/support"
          },
          {
            "label": "Customer care",
            "href": "/customer-care"
          },
          {
            "label": "Contact us",
            "href": "/contact"
          }
        ]
      },
      {
        "slug": "frequently-asked-questions",
        "title": "Frequently asked questions",
        "excerpt": "Short answers to the questions the support team hears most.",
        "keywords": [
          "faq",
          "questions",
          "answers",
          "common",
          "help"
        ],
        "blocks": [
          {
            "kind": "p",
            "text": "Use FAQs for short answers, or search this Help Center for a detailed guide."
          },
          {
            "kind": "ul",
            "items": [
              "Search with a product or problem word such as delivery, refund or password.",
              "Check the relevant order or transaction before contacting support.",
              "For an account-specific question, sign in and open Support requests."
            ]
          },
          {
            "kind": "note",
            "text": "Help articles are general guidance. The applicable listing, account status and current marketplace terms determine what is available for your purchase."
          }
        ],
        "links": [
          {
            "label": "Frequently asked questions",
            "href": "/faq"
          },
          {
            "label": "Support requests",
            "href": "/support"
          },
          {
            "label": "Contact us",
            "href": "/contact"
          }
        ]
      }
    ]
  }
];

/** Every article, flattened, in category order. */
export const ALL_HELP_ARTICLES: HelpArticle[] = HELP_CATEGORIES.flatMap((c) => c.articles);

/** Curated starting points, not analytics-based popularity claims. */
export const POPULAR_HELP_SLUGS: string[] = [
  'placing-and-tracking-orders',
  'tracking-orders',
  'refunds-disputes-and-payment-support',
  'cancelling-orders-and-return-eligibility',
  'available-payment-methods',
  'opening-a-vendor-store',
  'password-recovery-and-account-security',
];

export function popularHelpArticles(): HelpArticle[] {
  return POPULAR_HELP_SLUGS.map((slug) => ALL_HELP_ARTICLES.find((a) => a.slug === slug)).filter(
    (a): a is HelpArticle => Boolean(a),
  );
}

export function findHelpArticle(slug: string): HelpArticle | undefined {
  return ALL_HELP_ARTICLES.find((a) => a.slug === slug);
}

export function categoryForArticle(slug: string): HelpCategory | undefined {
  return HELP_CATEGORIES.find((c) => c.articles.some((a) => a.slug === slug));
}

/** Flatten an article to the text search runs against. */
function searchableText(article: HelpArticle): string {
  const blocks = article.blocks
    .map((b) => {
      if (b.kind === 'ul' || b.kind === 'ol') return b.items.join(' ');
      return b.text;
    })
    .join(' ');
  return [article.title, article.excerpt, article.keywords.join(' '), blocks]
    .join(' ')
    .toLowerCase();
}

const SEARCH_INDEX: Array<{ article: HelpArticle; text: string }> = ALL_HELP_ARTICLES.map((article) => ({
  article,
  text: searchableText(article),
}));

/**
 * Search help articles. Every whitespace-separated term must appear
 * somewhere in the article, so adding words narrows results instead of
 * widening them. Title matches are ranked above body matches.
 */
export function searchHelpArticles(query: string): HelpArticle[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  return SEARCH_INDEX.filter(({ text }) => terms.every((t) => text.includes(t)))
    .map(({ article }) => {
      const title = article.title.toLowerCase();
      const excerpt = article.excerpt.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (title.includes(t)) score += 4;
        else if (excerpt.includes(t)) score += 2;
        else score += 1;
      }
      return { article, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((r) => r.article);
}
