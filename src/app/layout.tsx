import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sahyadri Library & MPSC Study Hall — Owner Admin Panel",
  description: "Multi-Branch Library & Study Hall Management System with MPSC Exam Preparation",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
