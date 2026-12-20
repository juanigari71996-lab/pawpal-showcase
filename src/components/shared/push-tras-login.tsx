import { useEffect } from "react";
import { useConvexAuth } from "convex/react";
import { pedirPermisoPush } from "@/lib/push-notifications";

/** After login (in the app), asks for notifications once and saves the device token. Renders nothing. */
export function PushTrasLogin() {
  const { isAuthenticated } = useConvexAuth();
  useEffect(() => {
    if (!isAuthenticated) return;
    const t = window.setTimeout(() => void pedirPermisoPush(), 1500);
    return () => window.clearTimeout(t);
  }, [isAuthenticated]);
  return null;
}
