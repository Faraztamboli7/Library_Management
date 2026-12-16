import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata = {
  title: "LibraryPro — Modern Library Management System",
  description: "Modern Library Management System Dashboard",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-[#F0F8F8] font-sans text-[#101828] antialiased">
        {children}
      </body>
    </html>
  );
}
