import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PubSub Forum — Real-Time Discussion Platform",
  description:
    "A modern forum with real-time notifications powered by the Publish/Subscribe pattern. Create topics, subscribe, and chat in real-time.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
