import type { Metadata } from "next";
import "./globals.css";
import { SiteChrome } from "@/components/site-chrome";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AuthThemeProvider } from "@/components/auth/theme-provider";
import { Bricolage_Grotesque, Noto_Sans_Ethiopic, Plus_Jakarta_Sans } from "next/font/google";

const bricolage = Bricolage_Grotesque({ variable: "--font-brand", weight: ["600", "800"], subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-ui", weight: ["400", "500", "600", "700"], subsets: ["latin"] });
const noto = Noto_Sans_Ethiopic({ variable: "--font-ethiopic", weight: ["400", "600", "800"], subsets: ["ethiopic"] });

export const metadata: Metadata = {
  title: { default: "EduEthiopia — Study with confidence", template: "%s | EduEthiopia" },
  description: "A thoughtful place for Ethiopian university students to study, practice and keep moving forward.",
  icons: {
    icon: "https://www.image2url.com/r2/default/images/1797060521208-1fdd6b73-da84-4c1e-84c7-5a3cae8e566d.jpg",
    apple: "https://www.image2url.com/r2/default/images/1797060521208-1fdd6b73-da84-4c1e-84c7-5a3cae8e566d.jpg",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${bricolage.variable} ${jakarta.variable} ${noto.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <AuthThemeProvider>
          <SiteChrome header={<SiteHeader />} footer={<SiteFooter />}>
            {children}
          </SiteChrome>
        </AuthThemeProvider>
      </body>
    </html>
  );
}
