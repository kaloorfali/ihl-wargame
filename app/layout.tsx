import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, Inter } from 'next/font/google';
import Script from 'next/script';
import { PublicRuntimeConfigScript } from './PublicRuntimeConfigScript';
import { GA_MEASUREMENT_ID, SITE_ORIGIN } from '@/config/site';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-instrument-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: 'IHL Wargame - Tactical Sandbox for International Humanitarian Law',
    template: '%s | IHL Wargame',
  },
  description:
    'Interactive tactical sandbox for teaching International Humanitarian Law (IHL). Build scenarios, analyze operations for legal compliance, and connect your own AI assistant over MCP.',
  keywords: [
    'International Humanitarian Law',
    'IHL',
    'Law of Armed Conflict',
    'LOAC',
    'Geneva Conventions',
    'Military Training',
    'Legal Education',
    'Wargaming',
    'Tactical Simulation',
  ],
  authors: [{ name: 'IHL Wargame' }],
  creator: 'IHL Wargame',
  publisher: 'IHL Wargame',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'IHL Wargame',
    title: 'IHL Wargame - Tactical Sandbox for International Humanitarian Law',
    description:
      'Interactive sandbox for teaching IHL through tactical simulation. Used by universities, law schools, military training programs, and NGOs.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'IHL Wargame - Tactical Sandbox',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IHL Wargame - Tactical Sandbox for International Humanitarian Law',
    description:
      'Interactive sandbox for teaching IHL through tactical simulation.',
    images: ['/og-image.png'],
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48', type: 'image/x-icon' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
    other: [
      { rel: 'mask-icon', url: '/favicon.svg', color: '#3b82f6' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <PublicRuntimeConfigScript />
        {/* MapLibre CSS bundled via globals.css */}
      </head>
      <body className={`${inter.variable} ${instrumentSerif.variable} min-h-screen antialiased`} suppressHydrationWarning>
        {/* Analytics is opt-in and externalized to avoid inline script allowances */}
        {GA_MEASUREMENT_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script src="/ga-init.js" data-ga-id={GA_MEASUREMENT_ID} id="ga-init" strategy="afterInteractive" />
          </>
        )}
        {children}
      </body>
    </html>
  );
}
