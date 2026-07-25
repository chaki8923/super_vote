import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP, Orbitron } from "next/font/google";
import "./globals.css";

const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
  display: "swap",
});

// 結果発表のタイポグラフィ用。数字とラテン文字に使う。
const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["500", "700", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "HACKATHON VOTE",
  description: "ハッカソン リアルタイム投票システム",
};

export const viewport: Viewport = {
  themeColor: "#04040c",
  width: "device-width",
  initialScale: 1,
  // 大画面投影・スマホ投票の双方で意図しないズームが起きないようにする
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" className={`${notoSansJp.variable} ${orbitron.variable} h-full`}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
