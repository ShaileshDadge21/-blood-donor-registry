import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "PulseLine — Community Blood Donor Registry",
  description:
    "Real-time location-matched emergency blood donor registry and rapid hospital dispatch network.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 font-sans text-slate-900">
        <Navbar />
        <main className="flex flex-1 flex-col">{children}</main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
            <p className="font-medium text-slate-600">
              PulseLine Community Blood Donor Registry
            </p>
            <p>
              Privacy-first coordination · Donor contact details stay hidden until accepted
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
