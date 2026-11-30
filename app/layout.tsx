// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans, Unbounded } from "next/font/google";
import "./globals.css";

// Texto geral: moderna e legível (parecida com a gg sans do Discord)
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Títulos e botões principais: larga e encorpada
const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin"],
});

// Códigos da sala
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Dark Hell Meet",
  description: "Reuniões com voz, vídeo e compartilhamento de tela da Dark Hell.",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0e",
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body
        className={`${jakarta.variable} ${unbounded.variable} ${geistMono.variable} antialiased`}
        style={{
          fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif",
          background: "#0b0b0e",
          color: "#f4f4f5",
        }}
      >
        {children}
      </body>
    </html>
  );
}