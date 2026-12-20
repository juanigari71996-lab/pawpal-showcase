import { useEffect } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "@convex/api";

// There is a login token but the server says there's no user behind it (the account was
// deleted, maybe from another device): drop the token so the app is really logged out.
// Waits a few seconds so the instant right after logging in (token ready, user query not
// re-run yet) never logs anyone out. Mounted once, at the root of the app.
export function StaleLoginCleaner() {
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.authFunctions.getCurrentUser, isAuthenticated ? {} : "skip");
  const { signOut } = useAuthActions();

  useEffect(() => {
    if (!isAuthenticated || user !== null) return;
    const timer = setTimeout(() => {
      try { localStorage.removeItem("pawpal_active_mode"); } catch {}
      void signOut();
    }, 4000);
    return () => clearTimeout(timer);
  }, [isAuthenticated, user, signOut]);

  return null;
}
