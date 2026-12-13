import "./globals.css";
export const metadata = {
    title: "Sahyadri Library & MPSC Study Hall",
    description: "Sign in or register for the Sahyadri Library and MPSC Study Hall.",
};
export default function RootLayout({ children }) {
    return (<html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>);
}
