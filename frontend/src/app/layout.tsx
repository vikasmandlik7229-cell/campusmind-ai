import type { Metadata } from "next";
import "./globals.css";
import PushRegistration from "@/components/PushRegistration";

export const metadata: Metadata = {
  title: "CampusMind AI",
  description: "AI-powered college operations & student support platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PushRegistration />
        {children}
      </body>
    </html>
  );
}
