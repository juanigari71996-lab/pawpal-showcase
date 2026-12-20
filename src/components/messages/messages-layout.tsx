import React from "react";
import { cn } from "@/lib/utils";

interface MessagesLayoutProps {
  children: React.ReactNode;
  sidebar?: React.ReactNode;
  showSidebarOnMobile?: boolean;
}

export function MessagesLayout({
  children,
  sidebar,
  showSidebarOnMobile = true,
}: MessagesLayoutProps) {
  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-background">
      {/* Sidebar - Thread List */}
      <aside
        className={cn(
          "w-full border-r md:w-80 lg:w-96 flex-shrink-0 overflow-y-auto",
          !showSidebarOnMobile && "hidden md:flex md:flex-col",
          showSidebarOnMobile && "flex flex-col"
        )}
      >
        {sidebar}
      </aside>

      {/* Main Content - Chat Area */}
      <main
        className={cn(
          "flex-1 flex flex-col min-w-0 bg-slate-50 dark:bg-zinc-950",
          showSidebarOnMobile && "hidden md:flex",
          !showSidebarOnMobile && "flex"
        )}
      >
        {children}
      </main>
    </div>
  );
}
