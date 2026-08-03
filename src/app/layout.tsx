import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import { CartProvider } from "@/lib/cart";
import { CartDrawer } from "@/components/CartDrawer";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://wmpc.market"),
  title: {
    default: "WMPC Market — The Web Marketplace for Independent Makers",
    template: "%s · WMPC Market",
  },
  description:
    "WMPC Market is the web marketplace for independent makers — hand-picked electronics, fashion, home goods, beauty and more, shipped from small studios worldwide.",
  keywords: ["marketplace", "independent makers", "shop", "e-commerce"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        <CartProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <CartDrawer />
        </CartProvider>
      </body>
    </html>
  );
}
