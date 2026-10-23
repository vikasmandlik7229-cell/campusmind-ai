"use client";

import { Suspense } from "react";
import ChatPanel from "@/components/ChatPanel";

export default function FacultyAssistantPage() {
  return (
    <div className="h-[calc(100vh-11rem)]">
      <Suspense fallback={null}>
        <ChatPanel />
      </Suspense>
    </div>
  );
}
