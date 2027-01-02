import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  Geist,
  Geist_Mono,
  Rubik,
} from "next/font/google";
import "./globals.css";

import { RootProvider } from "fumadocs-ui/provider/next";
import { Providers } from "@/components/providers/providers";
import { OpenPanelComponent } from "@openpanel/nextjs";
import CustomSearchDialog from "@/components/search";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://cubby-ui.dev"),
  title: {
    default: "Cubby UI",
    template: "%s | Cubby UI",
  },
  description:
    "A modern UI component library built with React, Tailwind CSS, and Base UI. Beautiful, accessible components for your next project.",
  openGraph: {
    title: "Cubby UI",
    description:
      "A modern UI component library built with React, Tailwind CSS, and Base UI.",
    siteName: "Cubby UI",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Cubby UI",
    description:
      "A modern UI component library built with React, Tailwind CSS, and Base UI.",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/cubby-ui-logo-favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-icon.png",
  },
};

// Display face for headings across the whole site (home and docs).
const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  // Optical sizing: big headings get the tighter display cut automatically.
  axes: ["opsz"],
  display: "swap",
});

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Before first paint: mark the platform so shortcut hints (Cmd vs
            Ctrl) render correctly without waiting for hydration. A plain
            script runs as the HTML parses; next/script's beforeInteractive
            would wait for Next's own chunks. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const p=(navigator.userAgentData&&navigator.userAgentData.platform)||navigator.userAgent;document.documentElement.dataset.platform=/mac|iphone|ipad/i.test(p)?"mac":"windows"}catch(e){}`,
          }}
        />
        {/* Our own analytics, next to OpenPanel. Only on the live site: it refuses
            visits from other addresses, so previews have no use for it. A plain
            script, because it finds its site through its own tag. What answers
            /hi_/ is in next.config.mjs and app/hi_/e/route.ts. */}
        {process.env.VERCEL_ENV === "production" && (
          <script defer src="/hi_/a.js" data-site="1bf0ddc7f3d4" />
        )}
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${rubik.variable} ${display.variable} font-sans antialiased`}
      >
        <Providers>
          <RootProvider search={{ SearchDialog: CustomSearchDialog }}>
            <div className="root bg-background">{children}</div>
          </RootProvider>
        </Providers>
        {process.env.NODE_ENV === "production" && (
          <OpenPanelComponent
            clientId={process.env.NEXT_PUBLIC_OPENPANEL_CLIENT_ID!}
            trackScreenViews={true}
            apiUrl="/op/analytics"
            cdnUrl="/op1.js"
          />
        )}
      </body>
    </html>
  );
}
