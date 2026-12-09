import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ProfileProvider } from "@/components/sites/nextmax/ProfileProvider";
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${encodeSans.variable} ${yesevaOne.variable}`}
    >
      <body>
        <ProfileProvider>{children}</ProfileProvider>
      </body>
    </html>
  );
}
