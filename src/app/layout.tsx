import { sessionInfo, SESSION, accountValues } from '@/lib/account.server';
import { AccountBoundary } from '@/components/sites/nextmax/AccountBoundary';
import { ScrollToTop } from '@/components/sites/nextmax/ScrollToTop';
import { cookies } from 'next/headers';
import { SITE_ORIGIN } from '@/lib/seo';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/siteConfig';
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ProfileProvider } from "@/components/sites/nextmax/ProfileProvider";
import { MobileNav } from "@/components/sites/nextmax/MobileNav";
import "./globals.css";

const syne = localFont({
  src: "../../public/assets/fonts/syne-600-2b81eeca71e9850c-s.p.25jyahqycoolj.woff2",
  weight: "400 800",
  style: "normal",
  variable: "--font-display",
  display: "swap",
});

const encodeSans = localFont({
  src: "../../public/assets/fonts/encode-sans-400-4abc2e0177aa349c-s.p.35tukkq20ai18.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-body",
  display: "swap",
});

const yesevaOne = localFont({
  src: "../../public/assets/fonts/yeseva-one-400-f0235ff28260a036-s.p.1hbp3bcesc-00.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-button",
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  applicationName: SITE_NAME,
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s — ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  icons: {
    icon: [
      { url: "/assets/brand/moviedekho-mark.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "black-translucent",
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#06070c",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jar = await cookies();
  const session = sessionInfo(jar.get(SESSION)?.value);
  return (
    <html
      lang="en"
      className={`${syne.variable} ${encodeSans.variable} ${yesevaOne.variable}`}
    >
      <body>
        <ScrollToTop />
        {session ? (
          <AccountBoundary
            key={session.account}
            account={session.account}
            initial={session.isGuest ? {} : accountValues(session.account)}
            isGuest={session.isGuest}
          >
            {children}
            <MobileNav />
          </AccountBoundary>
        ) : (
          <ProfileProvider>
            {children}
            <MobileNav />
          </ProfileProvider>
        )}
      </body>
    </html>
  );
}
