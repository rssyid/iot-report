import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import SyncStatusBanner from "@/components/SyncStatusBanner";

export const metadata: Metadata = {
  title: "Rainfall IoT Dashboard",
  description: "Monitor and analyze rainfall IoT telemetry data across companies, estates, and stations",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#F4F0EA] text-black font-sans selection:bg-[#FFE600] selection:text-black antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] rounded-lg border-2 border-black bg-[#FFE600] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000]"
        >
          Loncat ke konten utama
        </a>
        <Sidebar />
        <div id="main-content" className="lg:pl-72 min-h-screen flex flex-col">
          <SyncStatusBanner />
          {children}
        </div>
      </body>
    </html>
  );
}
