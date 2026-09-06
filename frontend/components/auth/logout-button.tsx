"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ComponentProps } from "react";

export function LogoutButton(props: Omit<ComponentProps<typeof Button>, "onClick" | "disabled">) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogout() {
    setIsSubmitting(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <Button onClick={handleLogout} disabled={isSubmitting} {...props}>
      {isSubmitting && <Loader2 className="size-4 animate-spin" />}
      Sign out
    </Button>
  );
}
