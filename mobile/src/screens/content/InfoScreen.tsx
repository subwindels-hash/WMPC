import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as WebBrowser from "expo-web-browser";
import {
  AppHeader,
  Screen,
  Panel,
  SectionHeader,
  ListRow,
  Badge,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { BrandLockup } from "../../components/brand/BrandLockup";
import { colors, spacing, typography } from "../../theme/tokens";
import type { InfoPageKey, RootStackParamList } from "../../navigation/types";
import { openPath } from "../../navigation/linkRouter";

type Props = NativeStackScreenProps<RootStackParamList, "Info">;

const WEB_BASE = "https://wmpc.windels.com";

interface PageContent {
  title: string;
  intro: string;
  sections: { heading: string; body: string }[];
  webPath?: string;
}

const PAGES: Record<InfoPageKey, PageContent> = {
  about: {
    title: "About WMPC",
    intro:
      "WINDELS Marketplace Community (WMPC) is a global multi-vendor marketplace for physical goods, digital products, other services, food, events, courses, tickets and subscriptions — built for vendors and shoppers in supported countries worldwide.",
    sections: [
      {
        heading: "Shop. Sell. Succeed.",
        body: "One account works across the mobile app and the WMPC website. Your cart, orders, wallet and vendor dashboard are the same everywhere because every surface reads the same backend.",
      },
      {
        heading: "Built for every product type",
        body: "Physical goods, digital downloads, services, courses, event tickets, subscriptions, bookings, bundles, memberships, streams, instalments, communities and livestock each have their own listing fields and fulfilment rules.",
      },
      {
        heading: "Trusted payments",
        body: "WMPC verifies payments on the server. Wallet balances, refunds and vendor settlements are recorded in a single ledger — no surface keeps its own balance.",
      },
    ],
    webPath: "/about",
  },
  terms: {
    title: "Terms of service",
    intro: "These terms govern your use of the WMPC website and mobile app.",
    sections: [
      {
        heading: "Your account",
        body: "You are responsible for the accuracy of your account details and for keeping your password secure. WMPC may suspend accounts that breach marketplace rules or attempt fraud.",
      },
      {
        heading: "Buying",
        body: "Orders are contracts between you and the vendor. WMPC provides payment, messaging and dispute tools, and may mediate refunds under buyer protection rules.",
      },
      {
        heading: "Selling",
        body: "Vendors must describe products accurately, hold stock they advertise, and fulfil orders within their stated handling time. Payouts follow the settlement schedule in the vendor dashboard.",
      },
      {
        heading: "Prohibited items",
        body: "Illegal goods, counterfeit products, wildlife trafficking and regulated items that require a licence are not permitted. WMPC may remove listings and suspend stores.",
      },
    ],
    webPath: "/terms",
  },
  privacy: {
    title: "Privacy policy",
    intro:
      "WMPC collects only the data needed to run your account, orders, payments and delivery.",
    sections: [
      {
        heading: "What we collect",
        body: "Account details, order and delivery information, payment references (never full card numbers), device information for security, and usage data to improve search and recommendations.",
      },
      {
        heading: "How we use it",
        body: "To process orders, prevent fraud, provide support, meet legal obligations and personalise your storefront. Display-currency preferences are stored on your device.",
      },
      {
        heading: "Your choices",
        body: "You can update your profile, manage notification preferences, request account deletion, and download or correct data by contacting support.",
      },
      {
        heading: "Security",
        body: "Mobile tokens are stored in the device Keychain / Keystore. All API traffic is authenticated and permissions are enforced by the backend.",
      },
    ],
    webPath: "/privacy",
  },
  policies: {
    title: "Marketplace policies",
    intro: "The operating rules every WMPC vendor and shopper agrees to.",
    sections: [
      {
        heading: "Product listings",
        body: "Listings need a real title, accurate description, correct category, at least one photo and a price in NGN. Stock must be kept current.",
      },
      {
        heading: "Communication",
        body: "Keep negotiation and order discussion inside WMPC messages. Off-platform payment requests are a red flag and should be reported.",
      },
      {
        heading: "Reviews",
        body: "Reviews are for products you bought. Vendors may reply but cannot edit or delete genuine reviews.",
      },
      {
        heading: "Enforcement",
        body: "WMPC may warn, delist, suspend or ban accounts depending on severity. Appeals go through support tickets.",
      },
    ],
    webPath: "/policies",
  },
  payments: {
    title: "Payment information",
    intro:
      "What you can pay with on WMPC, and how every payment is confirmed before an order is marked paid.",
    sections: [
      {
        heading: "Ways to pay",
        body: "Cards (Visa, Mastercard, Verve), bank transfer, your WMPC wallet and WMPC gift cards, processed by our payment partners Paystack and Flutterwave. The methods available for an order are shown at checkout before you confirm it.",
      },
      {
        heading: "Confirmed on the server",
        body: "WMPC verifies each payment with the payment provider from the backend. The app never marks a payment successful on its own, and prices, totals and balances are always calculated by the server.",
      },
      {
        heading: "Wallet, refunds and settlements",
        body: "Wallet balances, refunds and vendor settlements are recorded in a single ledger. Approved refunds follow the route described in Returns & refunds — original payment method, or your WMPC wallet where the ledger supports it.",
      },
      {
        heading: "What we never store",
        body: "Full card numbers and CVV codes are handled by the payment provider. WMPC keeps a payment reference, never your card details.",
      },
    ],
    webPath: "/policies",
  },
  shipping: {
    title: "Shipping & fulfilment",
    intro: "How delivery works across WMPC vendors.",
    sections: [
      {
        heading: "Per-vendor orders",
        body: "A cart containing several vendors becomes one order per vendor. Each vendor fulfils and ships their own portion.",
      },
      {
        heading: "Timelines",
        body: "Handling time is shown by the vendor at checkout. Delivery estimates begin after dispatch, not at payment.",
      },
      {
        heading: "Tracking",
        body: "When a shipment is created, a tracking number is issued. Track orders in the app or on the public tracking page without signing in.",
      },
      {
        heading: "Fees",
        body: "Delivery fees are set and confirmed by the vendor. The cart shows the goods subtotal; the vendor confirms delivery on fulfilment.",
      },
    ],
    webPath: "/shipping",
  },
  returns: {
    title: "Returns & refunds",
    intro: "If something is wrong with a delivered order, WMPC can help.",
    sections: [
      {
        heading: "Start a return",
        body: "Open the delivered order, choose “Request refund”, and describe the issue. Include photos or details that help support assess it.",
      },
      {
        heading: "Review",
        body: "WMPC support reviews refund requests. Vendors cannot approve or reject the request from their dashboard.",
      },
      {
        heading: "Refund method",
        body: "Approved refunds are returned through the original payment route, or to your WMPC wallet where the backend ledger supports it.",
      },
      {
        heading: "Timing",
        body: "Report damaged or incorrect items as soon as possible after delivery, and keep packaging until the case is resolved.",
      },
    ],
    webPath: "/returns",
  },
  security: {
    title: "Security",
    intro: "How WMPC protects your account and what you can do.",
    sections: [
      {
        heading: "Two-factor authentication",
        body: "2FA adds a one-time code at sign-in. If it is enabled on your account, the app asks for the code after your password.",
      },
      {
        heading: "Device sessions",
        body: "Review signed-in devices under Account → Security. Report anything you do not recognise immediately.",
      },
      {
        heading: "Phishing",
        body: "WMPC never asks for your password or card PIN in chat, email or phone calls. Payment always happens inside the app or the official gateway.",
      },
    ],
    webPath: "/security",
  },
  accessibility: {
    title: "Accessibility",
    intro:
      "WMPC aims to be usable with screen readers, larger text and motor-friendly targets.",
    sections: [
      {
        heading: "Mobile support",
        body: "Interactive controls expose accessibility labels and roles. The layout respects safe areas and uses touch targets of at least 44pt.",
      },
      {
        heading: "Text and contrast",
        body: "Body text follows the WMPC type scale; status is never communicated by colour alone — badges include text.",
      },
      {
        heading: "Feedback",
        body: "If a screen is hard to use with your assistive technology, contact support and include the screen name and device model.",
      },
    ],
    webPath: "/accessibility",
  },
  contact: {
    title: "Contact WMPC",
    intro: "Reach the right team from inside the app.",
    sections: [
      {
        heading: "Support",
        body: "Open a support ticket or start a chat for order, payment, delivery or account issues. Include your order number when relevant.",
      },
      { heading: "Email", body: "support@windels.com" },
      {
        heading: "Vendors",
        body: "Use the vendor workspace to raise settlement, catalogue and fulfilment issues; support can see the same order record.",
      },
    ],
    webPath: "/contact",
  },
  delivery: {
    title: "Delivering with WMPC",
    intro: "How the delivery workspace fits into marketplace fulfilment.",
    sections: [
      {
        heading: "Jobs",
        body: "Assigned shipments appear in the delivery hub. Accept a job, update status as you move (picked up, in transit, out for delivery) and mark it delivered on arrival.",
      },
      {
        heading: "Proof of delivery",
        body: "Upload a photo (and optionally a signature) when completing a delivery. Proof is attached to the shipment record the shopper sees.",
      },
      {
        heading: "Issues",
        body: "If delivery fails, record the reason in the status update. WMPC support and the vendor see the same shipment timeline.",
      },
    ],
    webPath: "/delivery",
  },
  "customer-care": {
    title: "Vendor support",
    intro:
      "WMPC customer care covers buyers, vendors and delivery partners from one shared support desk.",
    sections: [
      {
        heading: "One support desk",
        body: "Chat, tickets and email reach the same team that answers the website. Every conversation is attached to your account, so nothing is repeated when you switch devices.",
      },
      {
        heading: "Buyer protection",
        body: "Report a missing, damaged or misdescribed order from the order screen. Support can open a dispute, pause settlement and issue a refund under buyer protection rules.",
      },
      {
        heading: "Vendor help",
        body: "Vendors get help with listings, settlements, delivery and store settings from the vendor workspace. Escalations keep the same ticket thread.",
      },
    ],
    webPath: "/customer-care",
  },
  pharmacy: {
    title: "Pharmacy & healthcare",
    intro:
      "WMPC hosts licensed pharmacies, clinics and verified medical providers — with prescription checks that cannot be skipped. Availability is decided country by country, and a country is shown as unavailable until its licensing and prescription rules have been reviewed.",
    sections: [
      {
        heading: "Prescriptions are never bypassed",
        body: "Prescription-only medicines require a valid prescription and a licensed pharmacist's review before dispatch. Checkout refuses payment without one — on the website and on every API request, not just in the app. Prescription documents are encrypted and readable only by you and the pharmacy you choose.",
      },
      {
        heading: "Verification, not a badge",
        body: "A pharmacy, clinic or doctor appears only after WMPC has reviewed the licences and permits that provider type requires. Verification lapses automatically when a licence expires, and the listing stops selling.",
      },
      {
        heading: "Not available everywhere",
        body: "Pharmacy sales are enabled per country after a legal review of licensing, prescription handling, medicine registration and data-protection rules. Where that has not happened, WMPC says so plainly instead of showing a storefront.",
      },
      {
        heading: "Report a concern",
        body: "Suspected counterfeits, unsafe products and licence concerns can be reported without an account. Reports are triaged, and a listing or provider can be suspended while the investigation runs.",
      },
    ],
    webPath: "/pharmacy",
  },
  "trust-reputation": {
    title: "Trust & reputation",
    intro:
      "How WMPC scores vendors, verifies reviews and keeps quality guarantees honest.",
    sections: [
      {
        heading: "Verified vendors",
        body: "Vendor verification badges are issued from business documents reviewed by WMPC. Only verified vendors can claim the badge, and it is re-checked when documents expire.",
      },
      {
        heading: "Reviews you can trust",
        body: "Ratings come from completed orders. Reviews pass moderation before they are published, and vendors cannot edit or remove them.",
      },
      {
        heading: "Quality guarantee",
        body: "If an item does not match its listing, open a dispute from the order. The order timeline, messages and proof of delivery are shared with support so decisions are based on evidence both sides can see.",
      },
    ],
    webPath: "/trust-reputation",
  },
};

export function InfoScreen({ navigation, route }: Props) {
  const page = PAGES[route.params.page] ?? PAGES.about;
  return (
    <Screen edges={false}>
      <AppHeader title={page.title} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        {route.params.page === "about" ? (
          <BrandLockup
            height={34}
            onPress={() => openPath(navigation as never, "/")}
          />
        ) : null}
        <Text style={styles.intro}>{page.intro}</Text>
        <Panel>
          <SectionHeader title="Details" />
          <View style={{ gap: spacing.md }}>
            {page.sections.map((section) => (
              <View key={section.heading} style={{ gap: 3 }}>
                <Text style={styles.heading}>{section.heading}</Text>
                <Text style={styles.body}>{section.body}</Text>
              </View>
            ))}
          </View>
        </Panel>
        {page.webPath ? (
          <Button
            title="Read the full policy on the web"
            variant="secondary"
            onPress={() =>
              void WebBrowser.openBrowserAsync(`${WEB_BASE}${page.webPath}`)
            }
            icon="open-outline"
          />
        ) : null}
        <Panel padded={false}>
          <ListRow
            icon="chatbubble-ellipses-outline"
            title="Chat with support"
            onPress={() => navigation.navigate("Messages")}
          />
          <ListRow
            icon="help-buoy-outline"
            title="Help Center"
            onPress={() => navigation.navigate("Help")}
          />
          <ListRow
            icon="document-text-outline"
            title="All policies"
            onPress={() => navigation.navigate("Info", { page: "policies" })}
            last
          />
        </Panel>
        <View style={{ alignItems: "center", gap: 2 }}>
          <Badge label="WMPC · Shop. Sell. Succeed." tone="neutral" />
          <Text style={styles.version}>
            © {new Date().getFullYear()} WINDELS Marketplace Community
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { ...typography.body, color: colors.text.secondary, lineHeight: 22 },
  heading: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.text.primary,
  },
  body: { ...typography.caption, color: colors.text.muted, lineHeight: 19 },
  version: { ...typography.small, color: colors.text.faint },
});
