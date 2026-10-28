import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import GiftCardStore from '@/components/giftCardStore/GiftCardStore';

// ============================================================
// WMPC Gift Cards — automatic card preview and premium finish
// selection. Fixtures are real API payloads captured from the
// store catalogue and quote endpoints, trimmed to two
// denominations: $5 (Premium Black, with Real Gold and Black &
// Gold approved as alternatives) and $10 (Real Silver, no
// approved alternatives).
// ============================================================

const CATALOGUE = {
  "product": {
    "id": 1,
    "code": "WMPC-GIFT-CARD",
    "name": "WMPC Gift Card",
    "tagline": "One card. The whole marketplace.",
    "description": "A premium digital gift card issued by WINDELS Marketplace Community. Spend it on eligible products, services and WMPC experiences in the currency and region shown on the card.",
    "issuer": "WINDELS Marketplace Community (WMPC)",
    "redemption_url": "https://app.windels.com/gift-cards",
    "support_url": "https://app.windels.com/help",
    "terms": {
      "cash": "Not redeemable for cash except where required by law.",
      "refunds": "Refunds are returned to the card balance where eligible.",
      "eligible": "Eligible WMPC marketplace products, services and experiences in the card's issuing region."
    }
  },
  "buyer": {
    "country": "US",
    "country_name": "United States",
    "region": "North America",
    "detected_currency": "USD",
    "selected_currency": "USD",
    "display_currency": "USD",
    "purchase_enabled": true,
    "redemption_enabled": true
  },
  "regions": [
    {
      "country_code": "NG",
      "country_name": "Nigeria",
      "region": "Africa",
      "currency": "NGN",
      "purchase_enabled": true,
      "redemption_enabled": true,
      "restriction_note": "Redeemable on the WMPC marketplace and at participating WMPC merchants in Nigeria."
    },
    {
      "country_code": "US",
      "country_name": "United States",
      "region": "North America",
      "currency": "USD",
      "purchase_enabled": true,
      "redemption_enabled": true,
      "restriction_note": "Redeemable on the WMPC marketplace for US-region purchases."
    }
  ],
  "currencies": [
    {
      "code": "NGN",
      "symbol": "₦",
      "precision": 2,
      "denominations": [
        "7750",
        "15500",
        "31000",
        "77500",
        "155000",
        "775000",
        "1550000"
      ],
      "supported": true,
      "countries": [
        "NG"
      ],
      "available": true,
      "fx": {
        "from": "USD",
        "to": "NGN",
        "rate": "1550.00000000",
        "provider": "manual-admin:system",
        "source": "manual",
        "retrieved_at": "2026-10-26T14:04:57.158Z"
      }
    },
    {
      "code": "USD",
      "symbol": "$",
      "precision": 2,
      "denominations": [
        "5",
        "10",
        "20",
        "50",
        "100",
        "500",
        "1000"
      ],
      "supported": true,
      "countries": [
        "US"
      ],
      "available": true,
      "fx": {
        "from": "USD",
        "to": "USD",
        "rate": "1",
        "provider": "identity",
        "source": "identity",
        "retrieved_at": null
      }
    }
  ],
  "denominations": [
    {
      "id": 1,
      "product_id": 1,
      "currency": "USD",
      "face_value": "5.00",
      "face_value_number": 5,
      "formatted_value": "$5",
      "value": {
        "amount": "5.00",
        "minor_units": "500",
        "currency": "USD",
        "digits": 2,
        "formatted": "$5",
        "symbol": "$"
      },
      "display": {
        "status": "IDENTITY",
        "currency": "USD",
        "value": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "fx": null,
        "notice": null
      },
      "price": {
        "currency": "USD",
        "face_value": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "platform_fee": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "tax": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "conversion_charge": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "total": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "lines": [
          {
            "key": "FACE_VALUE",
            "label": "Card value (USD)",
            "amount": {
              "amount": "5.00",
              "minor_units": "500",
              "currency": "USD",
              "digits": 2,
              "formatted": "$5",
              "symbol": "$"
            },
            "bps": null
          }
        ],
        "tax_status": "RESOLVED_AT_CHECKOUT",
        "has_additional_charges": false,
        "note": "Card value $5; tax is calculated at checkout. You pay the total shown before you confirm."
      },
      "derivation": {
        "derivation": "LEGACY_SEED",
        "base_currency": null,
        "base_face_value": null,
        "tier_index": null,
        "fx_rate": null,
        "fx_provider": null,
        "fx_source": null,
        "fx_retrieved_at": null,
        "fx_derived_at": null,
        "note": "Seeded before rate provenance was recorded. Still sellable; the next ladder refresh re-derives it from the audited rate."
      },
      "region_code": "GLOBAL",
      "label": "$5 — Premium Black",
      "theme": {
        "key": "PREMIUM_BLACK",
        "name": "Premium Black",
        "description": "Matte black finish with restrained silver detailing and elegant low-value entry styling.",
        "tier": 1,
        "foil": false,
        "colors": {
          "base": "#0B0B0D",
          "gradient": [
            "#050506",
            "#1C1D21",
            "#0A0A0C",
            "#26272B",
            "#101114"
          ],
          "sheen": "rgba(255,255,255,0.10)",
          "edge": "#2E3036",
          "ink": "#F5F6F7",
          "mutedInk": "#B7BBC2",
          "accent": "#C9CDD4",
          "accentAlt": "#8E939B",
          "panelInk": "#111214",
          "panelMutedInk": "#4A4D54",
          "chip": "#C9CDD4"
        }
      },
      "default_theme_key": "PREMIUM_BLACK",
      "alternate_themes": [
        {
          "key": "REAL_GOLD",
          "name": "Real Gold",
          "description": "Rich metallic gold with premium embossed detailing and warm reflected highlights.",
          "tier": 3,
          "foil": true,
          "colors": {
            "base": "#C9A227",
            "gradient": [
              "#FBF0C4",
              "#D9B24A",
              "#F7E39A",
              "#B08A1E",
              "#E8C86A"
            ],
            "sheen": "rgba(255,250,225,0.55)",
            "edge": "#7A5E10",
            "ink": "#2A2106",
            "mutedInk": "#54430D",
            "accent": "#3A2C05",
            "accentAlt": "#6B5312",
            "panelInk": "#2A2106",
            "panelMutedInk": "#5E4B10",
            "chip": "#C9A227"
          }
        },
        {
          "key": "BLACK_GOLD",
          "name": "Black & Gold",
          "description": "Deep black base with metallic gold lettering, gold foil borders and fine gold rules.",
          "tier": 4,
          "foil": true,
          "colors": {
            "base": "#0A0A0B",
            "gradient": [
              "#08080A",
              "#1E1B14",
              "#0B0B0C",
              "#2A2416",
              "#101010"
            ],
            "sheen": "rgba(212,175,55,0.22)",
            "edge": "#3A3120",
            "ink": "#F6E7B0",
            "mutedInk": "#C9B47A",
            "accent": "#D4AF37",
            "accentAlt": "#8C7420",
            "panelInk": "#14110A",
            "panelMutedInk": "#4A3E22",
            "chip": "#D4AF37"
          }
        }
      ],
      "finish_choice": true,
      "preview_url": "/api/v1/gift-cards/store/designs/1/front.png",
      "back_preview_url": "/api/v1/gift-cards/store/designs/1/back.png"
    },
    {
      "id": 2,
      "product_id": 1,
      "currency": "USD",
      "face_value": "10.00",
      "face_value_number": 10,
      "formatted_value": "$10",
      "value": {
        "amount": "10.00",
        "minor_units": "1000",
        "currency": "USD",
        "digits": 2,
        "formatted": "$10",
        "symbol": "$"
      },
      "display": {
        "status": "IDENTITY",
        "currency": "USD",
        "value": {
          "amount": "10.00",
          "minor_units": "1000",
          "currency": "USD",
          "digits": 2,
          "formatted": "$10",
          "symbol": "$"
        },
        "fx": null,
        "notice": null
      },
      "price": {
        "currency": "USD",
        "face_value": {
          "amount": "10.00",
          "minor_units": "1000",
          "currency": "USD",
          "digits": 2,
          "formatted": "$10",
          "symbol": "$"
        },
        "platform_fee": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "tax": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "conversion_charge": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "total": {
          "amount": "10.00",
          "minor_units": "1000",
          "currency": "USD",
          "digits": 2,
          "formatted": "$10",
          "symbol": "$"
        },
        "lines": [
          {
            "key": "FACE_VALUE",
            "label": "Card value (USD)",
            "amount": {
              "amount": "10.00",
              "minor_units": "1000",
              "currency": "USD",
              "digits": 2,
              "formatted": "$10",
              "symbol": "$"
            },
            "bps": null
          }
        ],
        "tax_status": "RESOLVED_AT_CHECKOUT",
        "has_additional_charges": false,
        "note": "Card value $10; tax is calculated at checkout. You pay the total shown before you confirm."
      },
      "derivation": {
        "derivation": "LEGACY_SEED",
        "base_currency": null,
        "base_face_value": null,
        "tier_index": null,
        "fx_rate": null,
        "fx_provider": null,
        "fx_source": null,
        "fx_retrieved_at": null,
        "fx_derived_at": null,
        "note": "Seeded before rate provenance was recorded. Still sellable; the next ladder refresh re-derives it from the audited rate."
      },
      "region_code": "GLOBAL",
      "label": "$10 — Real Silver",
      "theme": {
        "key": "REAL_SILVER",
        "name": "Real Silver",
        "description": "Brushed silver metallic finish with polished highlights and a cool satin sheen.",
        "tier": 2,
        "foil": true,
        "colors": {
          "base": "#C9CDD4",
          "gradient": [
            "#F7F8FA",
            "#C3C8D0",
            "#EDEFF2",
            "#A7ADB6",
            "#DDE0E5"
          ],
          "sheen": "rgba(255,255,255,0.55)",
          "edge": "#7E848D",
          "ink": "#15171A",
          "mutedInk": "#3F444B",
          "accent": "#5B616A",
          "accentAlt": "#2A2E34",
          "panelInk": "#15171A",
          "panelMutedInk": "#4B5057",
          "chip": "#9BA1AA"
        }
      },
      "default_theme_key": "REAL_SILVER",
      "alternate_themes": [],
      "finish_choice": false,
      "preview_url": "/api/v1/gift-cards/store/designs/2/front.png",
      "back_preview_url": "/api/v1/gift-cards/store/designs/2/back.png"
    }
  ],
  "themes": [
    {
      "key": "PREMIUM_BLACK",
      "name": "Premium Black",
      "description": "Matte black finish with restrained silver detailing and elegant low-value entry styling.",
      "tier": 1,
      "foil": false,
      "colors": {
        "base": "#0B0B0D",
        "gradient": [
          "#050506",
          "#1C1D21",
          "#0A0A0C",
          "#26272B",
          "#101114"
        ],
        "sheen": "rgba(255,255,255,0.10)",
        "edge": "#2E3036",
        "ink": "#F5F6F7",
        "mutedInk": "#B7BBC2",
        "accent": "#C9CDD4",
        "accentAlt": "#8E939B",
        "panelInk": "#111214",
        "panelMutedInk": "#4A4D54",
        "chip": "#C9CDD4"
      }
    },
    {
      "key": "REAL_SILVER",
      "name": "Real Silver",
      "description": "Brushed silver metallic finish with polished highlights and a cool satin sheen.",
      "tier": 2,
      "foil": true,
      "colors": {
        "base": "#C9CDD4",
        "gradient": [
          "#F7F8FA",
          "#C3C8D0",
          "#EDEFF2",
          "#A7ADB6",
          "#DDE0E5"
        ],
        "sheen": "rgba(255,255,255,0.55)",
        "edge": "#7E848D",
        "ink": "#15171A",
        "mutedInk": "#3F444B",
        "accent": "#5B616A",
        "accentAlt": "#2A2E34",
        "panelInk": "#15171A",
        "panelMutedInk": "#4B5057",
        "chip": "#9BA1AA"
      }
    },
    {
      "key": "REAL_GOLD",
      "name": "Real Gold",
      "description": "Rich metallic gold with premium embossed detailing and warm reflected highlights.",
      "tier": 3,
      "foil": true,
      "colors": {
        "base": "#C9A227",
        "gradient": [
          "#FBF0C4",
          "#D9B24A",
          "#F7E39A",
          "#B08A1E",
          "#E8C86A"
        ],
        "sheen": "rgba(255,250,225,0.55)",
        "edge": "#7A5E10",
        "ink": "#2A2106",
        "mutedInk": "#54430D",
        "accent": "#3A2C05",
        "accentAlt": "#6B5312",
        "panelInk": "#2A2106",
        "panelMutedInk": "#5E4B10",
        "chip": "#C9A227"
      }
    },
    {
      "key": "BLACK_GOLD",
      "name": "Black & Gold",
      "description": "Deep black base with metallic gold lettering, gold foil borders and fine gold rules.",
      "tier": 4,
      "foil": true,
      "colors": {
        "base": "#0A0A0B",
        "gradient": [
          "#08080A",
          "#1E1B14",
          "#0B0B0C",
          "#2A2416",
          "#101010"
        ],
        "sheen": "rgba(212,175,55,0.22)",
        "edge": "#3A3120",
        "ink": "#F6E7B0",
        "mutedInk": "#C9B47A",
        "accent": "#D4AF37",
        "accentAlt": "#8C7420",
        "panelInk": "#14110A",
        "panelMutedInk": "#4A3E22",
        "chip": "#D4AF37"
      }
    },
    {
      "key": "PLATINUM_SILVER",
      "name": "Platinum Silver",
      "description": "Premium platinum and black with a sophisticated cool metallic finish and crisp detailing.",
      "tier": 5,
      "foil": true,
      "colors": {
        "base": "#D7DBE0",
        "gradient": [
          "#FFFFFF",
          "#C6CBD2",
          "#8E959E",
          "#E6E9ED",
          "#B3B9C1"
        ],
        "sheen": "rgba(255,255,255,0.65)",
        "edge": "#5F656D",
        "ink": "#101215",
        "mutedInk": "#3C4147",
        "accent": "#1A1C1F",
        "accentAlt": "#6C737C",
        "panelInk": "#101215",
        "panelMutedInk": "#464C53",
        "chip": "#8E959E"
      }
    },
    {
      "key": "SIGNATURE_GOLD",
      "name": "Signature Gold",
      "description": "Rich 24-karat gold metallic finish with black accents and distinctive embossed detailing.",
      "tier": 6,
      "foil": true,
      "colors": {
        "base": "#B8860B",
        "gradient": [
          "#F9E79F",
          "#D4AF37",
          "#A67C00",
          "#F3DC8A",
          "#8C6508"
        ],
        "sheen": "rgba(255,248,214,0.60)",
        "edge": "#5C4405",
        "ink": "#1B1503",
        "mutedInk": "#4A3A08",
        "accent": "#0B0B0C",
        "accentAlt": "#3B2E06",
        "panelInk": "#1B1503",
        "panelMutedInk": "#57430A",
        "chip": "#D4AF37"
      }
    },
    {
      "key": "BLACK_GOLD_VIP",
      "name": "Black Gold VIP",
      "description": "Exclusive black, gold and silver tri-tone detailing with a distinguished VIP appearance.",
      "tier": 7,
      "foil": true,
      "colors": {
        "base": "#08080A",
        "gradient": [
          "#050506",
          "#231D10",
          "#0C0C0E",
          "#3A3020",
          "#0A0A0B",
          "#1B1D21"
        ],
        "sheen": "rgba(233,214,144,0.30)",
        "edge": "#4A3D22",
        "ink": "#F8EDC9",
        "mutedInk": "#D8C894",
        "accent": "#E9D690",
        "accentAlt": "#C0C7D0",
        "panelInk": "#0E0C08",
        "panelMutedInk": "#4E4326",
        "chip": "#E9D690"
      }
    }
  ],
  "design": {
    "customer_finish_choice": true,
    "unavailable_themes": [],
    "note": "Each denomination is offered in its configured premium finish; approved alternatives can be chosen before checkout and the preview, order summary and issued card all follow that choice."
  },
  "cross_currency": {
    "enabled_pairs": [],
    "policy": "Cards can only be redeemed in their issuing currency. No automatic currency conversion is performed."
  },
  "fx": {
    "base_currency": "USD",
    "display_currency": "USD",
    "display_rate": null,
    "provider": "open-er-api",
    "cache_ttl_minutes": 15,
    "max_rate_age_minutes": 1440,
    "conversion_markup_bps": 0,
    "platform_fee_bps": 0,
    "unavailable_currencies": [
      "GBP",
      "EUR",
      "CAD",
      "AUD",
      "GHS",
      "KES",
      "ZAR",
      "AED",
      "INR"
    ],
    "notice": "No current exchange rate is available for GBP, EUR, CAD, AUD, GHS, KES, ZAR, AED, INR. Those ladders are not published rather than guessed — WMPC never derives a card value from a hardcoded rate."
  },
  "restrictions": [
    "Issued and redeemable in USD.",
    "Redeemable on the WMPC marketplace in United States.",
    "This card cannot be exchanged for cash and is not automatically converted into another currency."
  ],
  "formatting": {
    "sample": "$5",
    "symbol": "$",
    "precision": 2
  }
};

const QUOTE_DEFAULT = {
  "denomination": {
    "id": 1,
    "product_id": 1,
    "product_name": "WMPC Gift Card",
    "product_code": "WMPC-GIFT-CARD",
    "currency": "USD",
    "face_value": "5.00",
    "face_value_number": 5,
    "face_value_minor_units": "500",
    "region_code": "GLOBAL",
    "theme_key": "PREMIUM_BLACK",
    "theme_is_default": true,
    "label": "$5 — Premium Black",
    "issuer": "WINDELS Marketplace Community (WMPC)",
    "derivation": {
      "derivation": "LEGACY_SEED",
      "base_currency": null,
      "base_face_value": null,
      "tier_index": null,
      "fx_rate": null,
      "fx_provider": null,
      "fx_source": null,
      "fx_retrieved_at": null,
      "fx_derived_at": null,
      "note": "Seeded before rate provenance was recorded. Still sellable; the next ladder refresh re-derives it from the audited rate."
    },
    "theme": {
      "key": "PREMIUM_BLACK",
      "name": "Premium Black",
      "description": "Matte black finish with restrained silver detailing and elegant low-value entry styling.",
      "tier": 1,
      "foil": false,
      "colors": {
        "base": "#0B0B0D",
        "gradient": [
          "#050506",
          "#1C1D21",
          "#0A0A0C",
          "#26272B",
          "#101114"
        ],
        "sheen": "rgba(255,255,255,0.10)",
        "edge": "#2E3036",
        "ink": "#F5F6F7",
        "mutedInk": "#B7BBC2",
        "accent": "#C9CDD4",
        "accentAlt": "#8E939B",
        "panelInk": "#111214",
        "panelMutedInk": "#4A4D54",
        "chip": "#C9CDD4"
      }
    },
    "finishes": {
      "default_key": "PREMIUM_BLACK",
      "default": {
        "key": "PREMIUM_BLACK",
        "name": "Premium Black",
        "description": "Matte black finish with restrained silver detailing and elegant low-value entry styling.",
        "tier": 1,
        "foil": false,
        "colors": {
          "base": "#0B0B0D",
          "gradient": [
            "#050506",
            "#1C1D21",
            "#0A0A0C",
            "#26272B",
            "#101114"
          ],
          "sheen": "rgba(255,255,255,0.10)",
          "edge": "#2E3036",
          "ink": "#F5F6F7",
          "mutedInk": "#B7BBC2",
          "accent": "#C9CDD4",
          "accentAlt": "#8E939B",
          "panelInk": "#111214",
          "panelMutedInk": "#4A4D54",
          "chip": "#C9CDD4"
        }
      },
      "alternatives": [
        {
          "key": "REAL_GOLD",
          "name": "Real Gold",
          "description": "Rich metallic gold with premium embossed detailing and warm reflected highlights.",
          "tier": 3,
          "foil": true,
          "colors": {
            "base": "#C9A227",
            "gradient": [
              "#FBF0C4",
              "#D9B24A",
              "#F7E39A",
              "#B08A1E",
              "#E8C86A"
            ],
            "sheen": "rgba(255,250,225,0.55)",
            "edge": "#7A5E10",
            "ink": "#2A2106",
            "mutedInk": "#54430D",
            "accent": "#3A2C05",
            "accentAlt": "#6B5312",
            "panelInk": "#2A2106",
            "panelMutedInk": "#5E4B10",
            "chip": "#C9A227"
          }
        },
        {
          "key": "BLACK_GOLD",
          "name": "Black & Gold",
          "description": "Deep black base with metallic gold lettering, gold foil borders and fine gold rules.",
          "tier": 4,
          "foil": true,
          "colors": {
            "base": "#0A0A0B",
            "gradient": [
              "#08080A",
              "#1E1B14",
              "#0B0B0C",
              "#2A2416",
              "#101010"
            ],
            "sheen": "rgba(212,175,55,0.22)",
            "edge": "#3A3120",
            "ink": "#F6E7B0",
            "mutedInk": "#C9B47A",
            "accent": "#D4AF37",
            "accentAlt": "#8C7420",
            "panelInk": "#14110A",
            "panelMutedInk": "#4A3E22",
            "chip": "#D4AF37"
          }
        }
      ],
      "customer_selectable": true,
      "selectable_keys": [
        "PREMIUM_BLACK",
        "REAL_GOLD",
        "BLACK_GOLD"
      ]
    },
    "formatted_value": "$5",
    "preview_url": "/api/v1/gift-cards/store/designs/1/front.png",
    "back_preview_url": "/api/v1/gift-cards/store/designs/1/back.png"
  },
  "region": {
    "country_code": "US",
    "country_name": "United States",
    "region": "North America",
    "currency": "USD",
    "restriction_note": "Redeemable on the WMPC marketplace for US-region purchases."
  },
  "value": {
    "amount": "5.00",
    "minor_units": "500",
    "currency": "USD",
    "digits": 2,
    "formatted": "$5",
    "symbol": "$"
  },
  "display": {
    "status": "CONVERTED",
    "currency": "NGN",
    "value": {
      "amount": "7750.00",
      "minor_units": "775000",
      "currency": "NGN",
      "digits": 2,
      "formatted": "₦7,750",
      "symbol": "₦"
    },
    "fx": {
      "from": "USD",
      "to": "NGN",
      "rate": "1550.00000000",
      "market_rate": "1550.00000000",
      "markup_bps": 0,
      "provider": "manual-admin:system",
      "source": "manual",
      "retrieved_at": "2026-10-26T14:04:57.158Z",
      "converted_at": "2026-10-26T14:10:29.262Z",
      "age_minutes": 6,
      "max_rate_age_minutes": 1440,
      "via": null
    },
    "notice": "Indicative value at 1550.00000000 NGN per USD (rate from manual-admin:system, retrieved 2026-10-26T14:04:57.158Z). The card’s value stays $5 USD."
  },
  "price": {
    "currency": "USD",
    "face_value": {
      "amount": "5.00",
      "minor_units": "500",
      "currency": "USD",
      "digits": 2,
      "formatted": "$5",
      "symbol": "$"
    },
    "platform_fee": {
      "amount": "0.00",
      "minor_units": "0",
      "currency": "USD",
      "digits": 2,
      "formatted": "$0",
      "symbol": "$"
    },
    "tax": {
      "amount": "0.00",
      "minor_units": "0",
      "currency": "USD",
      "digits": 2,
      "formatted": "$0",
      "symbol": "$"
    },
    "conversion_charge": {
      "amount": "0.00",
      "minor_units": "0",
      "currency": "USD",
      "digits": 2,
      "formatted": "$0",
      "symbol": "$"
    },
    "total": {
      "amount": "5.00",
      "minor_units": "500",
      "currency": "USD",
      "digits": 2,
      "formatted": "$5",
      "symbol": "$"
    },
    "lines": [
      {
        "key": "FACE_VALUE",
        "label": "Card value (USD)",
        "amount": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "bps": null
      },
      {
        "key": "TAX",
        "label": "Tax",
        "amount": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "bps": null
      }
    ],
    "tax_status": "RESOLVED",
    "has_additional_charges": false,
    "note": "You pay $5 (USD). The card keeps its $5 value."
  },
  "fx": {
    "from": "USD",
    "to": "NGN",
    "rate": "1550.00000000",
    "provider": "manual-admin:system",
    "source": "manual",
    "retrieved_at": "2026-10-26T14:04:57.158Z",
    "age_minutes": 6,
    "max_rate_age_minutes": 1440
  },
  "quote": {
    "token": "MXxVU0R8NTAwfDUwMHwxNTUwLjAwMDAwMDAwfDE3OTMwMjU2MjkyNjY.Vz69V54y9NbBPOruZlsQrAKyR9X2MuP2stPXJTaKCIM",
    "expires_at": "2026-10-26T14:40:29.266Z",
    "ttl_minutes": 30,
    "revalidation": "The purchase re-computes this exact total server-side and refuses to charge more than quoted."
  },
  "charge": {
    "amount": 5,
    "amount_minor_units": "500",
    "formatted_amount": "$5",
    "currency": "USD",
    "face_value": 5,
    "face_value_minor_units": "500",
    "wallet_currency": "NGN",
    "wallet_balance": 92250,
    "wallet_balance_minor_units": "9225000",
    "currency_matches_wallet": false,
    "can_purchase": false,
    "reason": "Your WMPC Wallet is in NGN. Purchase this USD card from a USD wallet, or choose a NGN card."
  },
  "restrictions": [
    "Issued and redeemable in USD.",
    "Redeemable on the WMPC marketplace in United States.",
    "This card cannot be exchanged for cash and is not automatically converted into another currency.",
    "Redeemable on the WMPC marketplace for US-region purchases."
  ],
  "expires_in_months": 12
};

const QUOTE_ALTERNATIVE = {
  "denomination": {
    "id": 1,
    "product_id": 1,
    "product_name": "WMPC Gift Card",
    "product_code": "WMPC-GIFT-CARD",
    "currency": "USD",
    "face_value": "5.00",
    "face_value_number": 5,
    "face_value_minor_units": "500",
    "region_code": "GLOBAL",
    "theme_key": "REAL_GOLD",
    "theme_is_default": false,
    "label": "$5 — Premium Black",
    "issuer": "WINDELS Marketplace Community (WMPC)",
    "derivation": {
      "derivation": "LEGACY_SEED",
      "base_currency": null,
      "base_face_value": null,
      "tier_index": null,
      "fx_rate": null,
      "fx_provider": null,
      "fx_source": null,
      "fx_retrieved_at": null,
      "fx_derived_at": null,
      "note": "Seeded before rate provenance was recorded. Still sellable; the next ladder refresh re-derives it from the audited rate."
    },
    "theme": {
      "key": "REAL_GOLD",
      "name": "Real Gold",
      "description": "Rich metallic gold with premium embossed detailing and warm reflected highlights.",
      "tier": 3,
      "foil": true,
      "colors": {
        "base": "#C9A227",
        "gradient": [
          "#FBF0C4",
          "#D9B24A",
          "#F7E39A",
          "#B08A1E",
          "#E8C86A"
        ],
        "sheen": "rgba(255,250,225,0.55)",
        "edge": "#7A5E10",
        "ink": "#2A2106",
        "mutedInk": "#54430D",
        "accent": "#3A2C05",
        "accentAlt": "#6B5312",
        "panelInk": "#2A2106",
        "panelMutedInk": "#5E4B10",
        "chip": "#C9A227"
      }
    },
    "finishes": {
      "default_key": "PREMIUM_BLACK",
      "default": {
        "key": "PREMIUM_BLACK",
        "name": "Premium Black",
        "description": "Matte black finish with restrained silver detailing and elegant low-value entry styling.",
        "tier": 1,
        "foil": false,
        "colors": {
          "base": "#0B0B0D",
          "gradient": [
            "#050506",
            "#1C1D21",
            "#0A0A0C",
            "#26272B",
            "#101114"
          ],
          "sheen": "rgba(255,255,255,0.10)",
          "edge": "#2E3036",
          "ink": "#F5F6F7",
          "mutedInk": "#B7BBC2",
          "accent": "#C9CDD4",
          "accentAlt": "#8E939B",
          "panelInk": "#111214",
          "panelMutedInk": "#4A4D54",
          "chip": "#C9CDD4"
        }
      },
      "alternatives": [
        {
          "key": "REAL_GOLD",
          "name": "Real Gold",
          "description": "Rich metallic gold with premium embossed detailing and warm reflected highlights.",
          "tier": 3,
          "foil": true,
          "colors": {
            "base": "#C9A227",
            "gradient": [
              "#FBF0C4",
              "#D9B24A",
              "#F7E39A",
              "#B08A1E",
              "#E8C86A"
            ],
            "sheen": "rgba(255,250,225,0.55)",
            "edge": "#7A5E10",
            "ink": "#2A2106",
            "mutedInk": "#54430D",
            "accent": "#3A2C05",
            "accentAlt": "#6B5312",
            "panelInk": "#2A2106",
            "panelMutedInk": "#5E4B10",
            "chip": "#C9A227"
          }
        },
        {
          "key": "BLACK_GOLD",
          "name": "Black & Gold",
          "description": "Deep black base with metallic gold lettering, gold foil borders and fine gold rules.",
          "tier": 4,
          "foil": true,
          "colors": {
            "base": "#0A0A0B",
            "gradient": [
              "#08080A",
              "#1E1B14",
              "#0B0B0C",
              "#2A2416",
              "#101010"
            ],
            "sheen": "rgba(212,175,55,0.22)",
            "edge": "#3A3120",
            "ink": "#F6E7B0",
            "mutedInk": "#C9B47A",
            "accent": "#D4AF37",
            "accentAlt": "#8C7420",
            "panelInk": "#14110A",
            "panelMutedInk": "#4A3E22",
            "chip": "#D4AF37"
          }
        }
      ],
      "customer_selectable": true,
      "selectable_keys": [
        "PREMIUM_BLACK",
        "REAL_GOLD",
        "BLACK_GOLD"
      ]
    },
    "formatted_value": "$5",
    "preview_url": "/api/v1/gift-cards/store/designs/1/front.png?theme=REAL_GOLD",
    "back_preview_url": "/api/v1/gift-cards/store/designs/1/back.png?theme=REAL_GOLD"
  },
  "region": {
    "country_code": "US",
    "country_name": "United States",
    "region": "North America",
    "currency": "USD",
    "restriction_note": "Redeemable on the WMPC marketplace for US-region purchases."
  },
  "value": {
    "amount": "5.00",
    "minor_units": "500",
    "currency": "USD",
    "digits": 2,
    "formatted": "$5",
    "symbol": "$"
  },
  "display": {
    "status": "CONVERTED",
    "currency": "NGN",
    "value": {
      "amount": "7750.00",
      "minor_units": "775000",
      "currency": "NGN",
      "digits": 2,
      "formatted": "₦7,750",
      "symbol": "₦"
    },
    "fx": {
      "from": "USD",
      "to": "NGN",
      "rate": "1550.00000000",
      "market_rate": "1550.00000000",
      "markup_bps": 0,
      "provider": "manual-admin:system",
      "source": "manual",
      "retrieved_at": "2026-10-26T14:04:57.158Z",
      "converted_at": "2026-10-26T14:10:28.989Z",
      "age_minutes": 6,
      "max_rate_age_minutes": 1440,
      "via": null
    },
    "notice": "Indicative value at 1550.00000000 NGN per USD (rate from manual-admin:system, retrieved 2026-10-26T14:04:57.158Z). The card’s value stays $5 USD."
  },
  "price": {
    "currency": "USD",
    "face_value": {
      "amount": "5.00",
      "minor_units": "500",
      "currency": "USD",
      "digits": 2,
      "formatted": "$5",
      "symbol": "$"
    },
    "platform_fee": {
      "amount": "0.00",
      "minor_units": "0",
      "currency": "USD",
      "digits": 2,
      "formatted": "$0",
      "symbol": "$"
    },
    "tax": {
      "amount": "0.00",
      "minor_units": "0",
      "currency": "USD",
      "digits": 2,
      "formatted": "$0",
      "symbol": "$"
    },
    "conversion_charge": {
      "amount": "0.00",
      "minor_units": "0",
      "currency": "USD",
      "digits": 2,
      "formatted": "$0",
      "symbol": "$"
    },
    "total": {
      "amount": "5.00",
      "minor_units": "500",
      "currency": "USD",
      "digits": 2,
      "formatted": "$5",
      "symbol": "$"
    },
    "lines": [
      {
        "key": "FACE_VALUE",
        "label": "Card value (USD)",
        "amount": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "bps": null
      },
      {
        "key": "TAX",
        "label": "Tax",
        "amount": {
          "amount": "0.00",
          "minor_units": "0",
          "currency": "USD",
          "digits": 2,
          "formatted": "$0",
          "symbol": "$"
        },
        "bps": null
      }
    ],
    "tax_status": "RESOLVED",
    "has_additional_charges": false,
    "note": "You pay $5 (USD). The card keeps its $5 value."
  },
  "fx": {
    "from": "USD",
    "to": "NGN",
    "rate": "1550.00000000",
    "provider": "manual-admin:system",
    "source": "manual",
    "retrieved_at": "2026-10-26T14:04:57.158Z",
    "age_minutes": 6,
    "max_rate_age_minutes": 1440
  },
  "quote": {
    "token": "MXxVU0R8NTAwfDUwMHwxNTUwLjAwMDAwMDAwfDE3OTMwMjU2Mjg5OTQ.2lteJu7jqxm3wphrFGXk0MjKkO_sLCpsuL6tTSiT_j8",
    "expires_at": "2026-10-26T14:40:28.994Z",
    "ttl_minutes": 30,
    "revalidation": "The purchase re-computes this exact total server-side and refuses to charge more than quoted."
  },
  "charge": {
    "amount": 5,
    "amount_minor_units": "500",
    "formatted_amount": "$5",
    "currency": "USD",
    "face_value": 5,
    "face_value_minor_units": "500",
    "wallet_currency": "NGN",
    "wallet_balance": 92250,
    "wallet_balance_minor_units": "9225000",
    "currency_matches_wallet": false,
    "can_purchase": false,
    "reason": "Your WMPC Wallet is in NGN. Purchase this USD card from a USD wallet, or choose a NGN card."
  },
  "restrictions": [
    "Issued and redeemable in USD.",
    "Redeemable on the WMPC marketplace in United States.",
    "This card cannot be exchanged for cash and is not automatically converted into another currency.",
    "Redeemable on the WMPC marketplace for US-region purchases."
  ],
  "expires_in_months": 12
};

const PURCHASE = {
    "status": "COMPLETED",
    "order": {
      "id": 9001,
      "order_number": "WMPC-TEST-1",
      "status": "PAID",
      "total_amount": 5,
      "currency": "USD",
      "paid_at": "2026-10-26T12:00:00.000Z",
      "receipt_url": "/api/v1/gift-cards/store/orders/9001/receipt"
    },
    "purchase": {
      "face_value": 5,
      "currency": "USD",
      "formatted_value": "$5",
      "recipient_name": "Ada",
      "recipient_email": "ada@example.com",
      "message": null,
      "region_code": "GLOBAL",
      "theme_key": "REAL_GOLD",
      "theme": {
        "key": "REAL_GOLD",
        "name": "Real Gold",
        "description": "Rich metallic gold with premium embossed detailing."
      },
      "theme_is_default": false,
      "finish_note": "Real Gold — an administrator-approved alternative you selected",
      "pricing": {
        "value": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "charge": {
          "amount": "5.00",
          "minor_units": "500",
          "currency": "USD",
          "digits": 2,
          "formatted": "$5",
          "symbol": "$"
        },
        "charge_minor_units": "500",
        "components": {
          "platform_fee": {
            "amount": "0.00",
            "minor_units": "0",
            "currency": "USD",
            "digits": 2,
            "formatted": "$0",
            "symbol": "$"
          },
          "tax": {
            "amount": "0.00",
            "minor_units": "0",
            "currency": "USD",
            "digits": 2,
            "formatted": "$0",
            "symbol": "$"
          },
          "conversion_charge": {
            "amount": "0.00",
            "minor_units": "0",
            "currency": "USD",
            "digits": 2,
            "formatted": "$0",
            "symbol": "$"
          }
        },
        "platform_fee_bps": 0,
        "conversion_markup_bps": 0,
        "display": null,
        "fx": null,
        "note": "Charged in the issuing currency."
      }
    },
    "card": {
      "card_id": 18,
      "serial": "WMPC-GC-TEST",
      "status": "ACTIVE",
      "value": {
        "amount": 5,
        "currency": "USD",
        "formatted": "$5"
      },
      "balance": {
        "amount": 5,
        "formatted": "$5"
      },
      "theme": {
        "key": "REAL_GOLD",
        "name": "Real Gold",
        "description": "Rich metallic gold with premium embossed detailing."
      },
      "expiry_label": "Expires 26 Oct 2027",
      "region": {
        "code": "GLOBAL",
        "name": "Global",
        "restriction_note": null
      },
      "order": {
        "order_number": "WMPC-TEST-1",
        "paid_at": "2026-10-26T12:00:00.000Z"
      },
      "front_image_url": "/api/v1/gift-cards/18/front.png",
      "back_image_url": "/api/v1/gift-cards/18/back.png",
      "qr": {
        "payload": null,
        "image_url": "/api/v1/gift-cards/18/qr.png"
      },
      "barcode": {
        "image_url": "/api/v1/gift-cards/18/barcode.png"
      },
      "redemption_instructions": [
        "Redeem in your WMPC Wallet."
      ],
      "support_url": "/support",
      "credentials": {
        "reveal_required": true,
        "endpoint": "/api/v1/gift-cards/18/credentials",
        "pin_required": true
      },
      "gift": {
        "recipient_name": "Ada",
        "recipient_email": "ada@example.com",
        "sender_name": null,
        "message": null
      }
    }
  };

type Call = { url: string; method: string; body: Record<string, unknown> | null };

/**
 * Stub the network. Every request is recorded so the assertions can prove the
 * preview is client-side (no catalogue refetch) while the quote and the
 * purchase do follow the chosen finish.
 */
function stubNetwork(options: { catalogue?: unknown; failWallet?: boolean } = {}) {
  const calls: Call[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: Record<string, unknown> | null = null;
    if (typeof init?.body === 'string') { try { body = JSON.parse(init.body) as Record<string, unknown>; } catch { body = null; } }
    calls.push({ url, method, body });
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify({ success: status < 400, data }), { status, headers: { 'Content-Type': 'application/json' } });

    if (url.includes('/gift-cards/store/catalogue')) return json(options.catalogue ?? CATALOGUE);
    if (url.includes('/gift-cards/store/quote')) {
      // The server reads the quote inputs from the JSON body, so the stub does too.
      return json(body?.themeKey === 'REAL_GOLD' ? QUOTE_ALTERNATIVE : QUOTE_DEFAULT);
    }
    if (url.includes('/gift-cards/store/purchase')) return json(PURCHASE, 201);
    if (url.includes('/gift-cards/store/mine')) return json([]);
    if (url.endsWith('/wallet')) {
      if (options.failWallet) return json({ message: 'no wallet' }, 404);
      return json({ currency: 'USD', availableBalance: 500 });
    }
    return json({});
  };
  vi.stubGlobal('fetch', impl);
  return calls;
}

/** The global setup clears storage before each test; sign in through jsdom's real localStorage. */
const signedIn = () => { window.localStorage.setItem('wmpc_access_token', 'test-token'); };

const findFinishSwatch = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}` ) });

describe('WMPC Gift Cards — automatic preview and premium finish selection', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    signedIn();
  });

  it('opens on the configured default: first denomination, its own default finish, no stale choice', async () => {
    const calls = stubNetwork();
    render(<GiftCardStore />);

    // The page starts from the current server defaults: $5 in Premium Black.
    await screen.findByRole('heading', { name: 'Choose your denomination' });
    expect(await screen.findByText('$5 — Premium Black')).toBeTruthy();

    const summary = screen.getByTestId('finish-summary');
    expect(within(summary).getByText('Premium Black')).toBeTruthy();
    expect(within(summary).getByText('default')).toBeTruthy();

    // ...and it asked for a quote for exactly that card, in that finish.
    await waitFor(() => expect(calls.some((c) => c.url.includes('/quote'))).toBe(true));
    const firstQuote = calls.find((c) => c.url.includes('/quote')) as Call;
    expect(firstQuote.body).toMatchObject({ denominationId: 1, themeKey: 'PREMIUM_BLACK' });
    // One catalogue fetch: the preview is driven by data already on the page.
    expect(calls.filter((c) => c.url.includes('/catalogue'))).toHaveLength(1);
  });

  it('updates the preview the instant another denomination is chosen — no refetch, back to that denomination\u2019s default finish', async () => {
    const calls = stubNetwork();
    render(<GiftCardStore />);
    await screen.findByText('$5 — Premium Black');

    // Choose an alternative finish first, then switch denomination: the finish
    // must not travel to a card that was never offered in it.
    fireEvent.click(findFinishSwatch('Real Gold'));
    await waitFor(() => expect(screen.getByText('approved alternative')).toBeTruthy());

    fireEvent.click(screen.getByText('$10 — Real Silver'));

    await waitFor(() => {
      const summary = screen.getByTestId('finish-summary');
      expect(within(summary).getByText('Real Silver')).toBeTruthy();
      expect(within(summary).getByText('default')).toBeTruthy();
    });

    // Instant, client-side: still exactly one catalogue fetch, and the quote was
    // re-asked for the new denomination in its own default finish.
    expect(calls.filter((c) => c.url.includes('/catalogue'))).toHaveLength(1);
    await waitFor(() => expect(calls.some((c) => c.url.includes('/quote') && c.body?.denominationId === 2 && c.body?.themeKey === 'REAL_SILVER')).toBe(true));
  });

  it('prices, previews and labels an approved alternative finish immediately', async () => {
    const calls = stubNetwork();
    render(<GiftCardStore />);
    await screen.findByText('$5 — Premium Black');

    fireEvent.click(findFinishSwatch('Real Gold'));

    // Both the design panel and the order summary say what is being bought.
    await waitFor(() => expect(screen.getByText('Approved alternative')).toBeTruthy());
    expect(screen.getByText('approved alternative')).toBeTruthy();
    const summary = screen.getByTestId('finish-summary');
    expect(within(summary).getByText('Real Gold')).toBeTruthy();

    // The face value is still the card's own value; the total is the charge.
    expect(screen.getAllByText('$5').length).toBeGreaterThan(0);

    // The quote was re-fetched for that finish, and the printed artwork URL
    // renders the same finish the buyer is looking at.
    await waitFor(() => expect(calls.some((c) => c.url.includes('/quote') && c.body?.themeKey === 'REAL_GOLD')).toBe(true));
    fireEvent.click(screen.getByText('View printed artwork (PNG)'));
    // The shared full-size viewer now shows the printed artwork: front and
    // back are its two thumbnails, and the main panel keeps the original PNG.
    await screen.findByRole('dialog', { name: 'Full-size product image' });
    const art = screen.getByTestId('lightbox-image');
    expect(art.getAttribute('src')).toContain('/designs/1/front.png?theme=REAL_GOLD');
    fireEvent.click(screen.getByRole('button', { name: 'View image 2 of 2 in full size' }));
    expect(screen.getByTestId('lightbox-image').getAttribute('src')).toContain('/designs/1/back.png?theme=REAL_GOLD');
  });

  it('sends the chosen finish to checkout so the issued card matches the preview', async () => {
    const calls = stubNetwork();
    render(<GiftCardStore />);
    await screen.findByText('$5 — Premium Black');
    fireEvent.click(findFinishSwatch('Real Gold'));
    await waitFor(() => expect(screen.getByText('approved alternative')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Buy for/ }));

    await waitFor(() => expect(calls.some((c) => c.url.includes('/purchase'))).toBe(true));
    const purchaseCall = calls.find((c) => c.url.includes('/purchase')) as Call;
    expect(purchaseCall.body?.denominationId).toBe(1);
    expect(purchaseCall.body?.themeKey).toBe('REAL_GOLD');
    // The buyer pays the quoted total, never the face value re-typed client-side.
    expect(purchaseCall.body?.expectedChargeAmount).toBe(QUOTE_ALTERNATIVE.price.total.amount);

    // The confirmation reports the finish the card was actually issued in.
    expect(await screen.findByTestId('issued-finish-note')).toHaveTextContent(
      'Real Gold — an administrator-approved alternative you selected',
    );
    // The card-details list names the finish and whether it was the default.
    expect(screen.getByText('Premium finish')).toBeTruthy();
    expect(screen.getByText('Real Gold — approved alternative')).toBeTruthy();
  });

  it('offers no choice when the administrator has switched customer selection off', async () => {
    const locked = JSON.parse(JSON.stringify(CATALOGUE)) as typeof CATALOGUE;
    locked.design.customer_finish_choice = false;
    locked.denominations[0].finish_choice = false;
    const calls = stubNetwork({ catalogue: locked });
    render(<GiftCardStore />);
    await screen.findByText('$5 — Premium Black');

    const gold = findFinishSwatch('Real Gold');
    expect((gold as HTMLButtonElement).disabled).toBe(true);

    // Only the default finish is ever quoted.
    await waitFor(() => expect(calls.some((c) => c.url.includes('/quote'))).toBe(true));
    expect(calls.filter((c) => c.url.includes('/quote')).every((c) => c.body?.themeKey === 'PREMIUM_BLACK')).toBe(true);
    // Quote inputs travel in the body, never the query string.
    expect(calls.filter((c) => c.url.includes('/quote')).every((c) => !c.url.includes('?'))).toBe(true);
  });

  it('never renders a finish the server did not approve or has withdrawn', async () => {
    const withdrawn = JSON.parse(JSON.stringify(CATALOGUE)) as typeof CATALOGUE;
    withdrawn.themes = withdrawn.themes.filter((t) => t.key !== 'REAL_GOLD');
    withdrawn.denominations[0].alternate_themes = withdrawn.denominations[0].alternate_themes.filter((t) => t.key !== 'REAL_GOLD');
    stubNetwork({ catalogue: withdrawn });
    render(<GiftCardStore />);
    await screen.findByText('$5 — Premium Black');

    expect(screen.queryByRole('button', { name: /^Real Gold/ })).toBeNull();
    // The remaining approved alternative is still offered.
    expect(screen.getByRole('button', { name: /^Black & Gold/ })).toBeTruthy();
  });
});
