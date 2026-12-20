import { useCurrentUser } from "@/hooks/use-current-user";
import { Id } from "@convex/dataModel";

export function useAuthenticatedUser() {
  const { user, isLoading, isAuthenticated, isOwner, isSitter, isAdmin, activeMode } = useCurrentUser();

  return {
    user,
    userId: user?._id as Id<"users"> | null,
    role: activeMode,
    isLoading,
    isAuthenticated,
    isOwner,
    isSitter,
    isAdmin,
  };
}
