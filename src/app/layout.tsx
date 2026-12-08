import type { Metadata, Viewport } from "next";
import { Nunito_Sans, Poppins } from "next/font/google";
import { APP_NAME } from "@/lib/brand";
import { QueryProvider } from "./providers";
import "./globals.css";

// Headings use Poppins, one of the fonts mcciapune.com loads (it also covers Devanagari for the Hindi and Marathi texts to
// come). Body text uses Nunito Sans: a narrower, friendly humanist face like the Candara on the MCCIA site.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin", "devanagari"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});
const nunito = Nunito_Sans({ variable: "--font-nunito", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Live feedback, polls and quizzes for MCCIA Capacity Building Programs.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#146CAA",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${poppins.variable} ${nunito.variable} h-full`}>
      <body className="min-h-full">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
