import { cn } from "@/lib/utils";

/** Small avatar used as the "Perfil" tab icon in the bottom nav. */
export function ProfileTabAvatar({ user, active }: { user: any; active: boolean }) {
  const initial = (user?.name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-pp-text text-[11px] font-medium text-white",
        active && "ring-2 ring-pp-green ring-offset-2 ring-offset-white"
      )}
    >
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        initial
      )}
    </span>
  );
}
