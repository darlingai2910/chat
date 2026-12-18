import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SUPI-OMMI 💗 | Our Little World',
  description:
    'A private romantic space for Ommi and Supi to share messages, memories, and relationship petitions.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans-soft antialiased selection:bg-pink-200 selection:text-pink-950">
        {children}
      </body>
    </html>
  );
}
