import { sessionInfo, SESSION, accountValues } from '@/lib/account.server';
import { AccountBoundary } from '@/components/sites/nextmax/AccountBoundary';
import { cookies } from 'next/headers';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { SITE_ORIGIN } from '@/lib/seo';
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ProfileProvider } from "@/components/sites/nextmax/ProfileProvider";
import { MobileNav } from "@/components/sites/nextmax/MobileNav";
import "./globals.css";

const syne = localFont({
  src: [
    {
      path: "../../public/assets/fonts/syne-600-2b81eeca71e9850c-s.p.25jyahqycoolj.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/assets/fonts/syne-700-2b81eeca71e9850c-s.p.25jyahqycoolj.woff2",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/assets/fonts/syne-800-2b81eeca71e9850c-s.p.25jyahqycoolj.woff2",
      weight: "800",
      style: "normal",
    },
  ],
  variable: "--font-display",
  display: "swap",
});

const encodeSans = localFont({
  src: [
    {
      path: "../../public/assets/fonts/encode-sans-400-4abc2e0177aa349c-s.p.35tukkq20ai18.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/assets/fonts/encode-sans-500-4abc2e0177aa349c-s.p.35tukkq20ai18.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/assets/fonts/encode-sans-600-4abc2e0177aa349c-s.p.35tukkq20ai18.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/assets/fonts/encode-sans-700-4abc2e0177aa349c-s.p.35tukkq20ai18.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-body",
  display: "swap",
});

const yesevaOne = localFont({
  src: "../../public/assets/fonts/yeseva-one-400-f0235ff28260a036-s.p.1hbp3bcesc-00.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-button",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: "FlickAdda",
    template: "%s — FlickAdda",
  },
  description:
    "FlickAdda — A live cinema, TV series and anime streaming catalogue.",
  icons: {
    icon: "/assets/brand/flickadda-mark.svg",
  },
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
  const initialKids = !session?.isGuest && jar.get(PROFILE_MODE_COOKIE)?.value === "kids";
  return (
    <html
      lang="en"
      className={`${syne.variable} ${encodeSans.variable} ${yesevaOne.variable}`}
    >
      <body>
        {session ? (
          <AccountBoundary
            key={session.account}
            account={session.account}
            initial={session.isGuest ? {} : accountValues(session.account)}
            initialKids={initialKids}
            isGuest={session.isGuest}
          >
            {children}
            <MobileNav />
          </AccountBoundary>
        ) : (
          <ProfileProvider initialKids={false}>{children}</ProfileProvider>
        )}
      </body>
    </html>
  );
}
