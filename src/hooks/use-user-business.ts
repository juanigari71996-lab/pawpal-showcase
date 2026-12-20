import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { useCurrentUser } from "./use-current-user";

/**
 * Returns the user's approved business (if any).
 * Use this to conditionally show "My Business" in menus.
 */
export function useUserBusiness() {
  const { user } = useCurrentUser();
  const business = useQuery(
    api.businesses.getBusinessByUserId,
    user ? { userId: user._id } : "skip"
  );

  return {
    business: business ?? null,
    hasBusiness: business != null && business !== undefined,
    isLoading: business === undefined,
  };
}
