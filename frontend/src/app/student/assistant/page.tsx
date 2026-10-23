"use client";

import { Suspense } from "react";
import ChatPanel from "@/components/ChatPanel";

export default function AssistantPage() {
  return (
    <div className="h-[calc(100vh-7rem)]">
      <Suspense fallback={null}>
        <ChatPanel />
      </Suspense>
    </div>
  );
}
