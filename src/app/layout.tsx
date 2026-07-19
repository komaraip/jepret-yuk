import type { Metadata } from "next";
import { Fredoka, Nunito_Sans } from "next/font/google";
import "./globals.css";

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  display: "swap",
});

const nunitoSans = Nunito_Sans({
  variable: "--font-nunito",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "JepretYuk! Online Photobooth",
  description: "A playful pastel photobooth for camera capture, cute filters, frames, stickers, and local downloads.",
  applicationName: "JepretYuk!",
  openGraph: {
    title: "JepretYuk! Online Photobooth",
    description: "Capture, decorate, export, and share cheerful photobooth layouts.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "JepretYuk! Online Photobooth",
    description: "Capture, decorate, export, and share cheerful photobooth layouts.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fredoka.variable} ${nunitoSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
