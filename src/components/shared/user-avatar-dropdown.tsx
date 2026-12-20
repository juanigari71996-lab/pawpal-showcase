import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import { useCurrentUser, useSwitchMode } from "@/hooks/use-current-user";
import { useUserBusiness } from "@/hooks/use-user-business";
import { toast } from "sonner";
import {
  LogOut,
  User,
  Calendar,
  LayoutDashboard,
  ArrowRightLeft,
  ShieldCheck,
  Store,
} from "lucide-react";
import { AdminPinModal } from "./admin-pin-modal";

interface UserAvatarDropdownProps {
  mode: "owner" | "sitter";
}

export function UserAvatarDropdown({ mode }: UserAvatarDropdownProps) {
  const { user, isOwner, isSitter, isAdmin, allRoles } = useCurrentUser();
  const switchMode = useSwitchMode();
  const { hasBusiness } = useUserBusiness();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const [pinOpen, setPinOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click/tap
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [open]);

  const initials = user?.name
    ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "??";

  const hasBothRoles = allRoles.includes("owner") && allRoles.includes("sitter");
  const otherMode: "owner" | "sitter" = mode === "owner" ? "sitter" : "owner";
  const otherLabel = mode === "owner" ? "Cuidador" : "Cliente";

  const handleLogout = async () => {
    setOpen(false);
    await signOut();
    navigate("/");
    toast.success("Sesión cerrada");
  };

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          onTouchEnd={(e) => { e.preventDefault(); setOpen(!open); }}
          className="touch-manipulation rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pp-green focus-visible:ring-offset-2 min-w-[44px] min-h-[44px] flex items-center justify-center"
          aria-label="Menú de usuario"
        >
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name ?? ""}
              className="h-8 w-8 rounded-full border-2 border-pp-border object-cover pointer-events-none"
            />
          ) : (
            <div
              className={`h-8 w-8 rounded-full border-2 border-pp-border flex items-center justify-center text-xs font-bold pointer-events-none ${
                mode === "owner"
                  ? "bg-pp-mint text-pp-green"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              {initials}
            </div>
          )}
        </button>

        {open && (
          <div
            className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white border border-pp-border z-50 py-1 overflow-y-auto"
            style={{ maxHeight: "calc(100dvh - 5rem)", boxShadow: "0 8px 30px rgba(0,0,0,0.12)" }}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-pp-border">
              <p className="text-sm font-bold text-pp-text leading-tight truncate">
                {user?.name ?? "Mi cuenta"}
              </p>
              {user?.email && (
                <p className="text-xs text-pp-muted mt-0.5 truncate">{user.email}</p>
              )}
            </div>

            {/* Mi perfil */}
            <MenuItem
              icon={<User size={16} />}
              label="Mi perfil"
              onClick={() => go(mode === "owner" ? "/owner/profile" : "/sitter/profile")}
            />

            {/* Reservas (owner mode) */}
            {mode === "owner" && isOwner && (
              <MenuItem
                icon={<Calendar size={16} />}
                label="Reservas"
                onClick={() => go("/owner/bookings")}
              />
            )}

            {/* Panel de cuidador (sitter mode) */}
            {mode === "sitter" && isSitter && (
              <MenuItem
                icon={<LayoutDashboard size={16} />}
                label="Panel de cuidador"
                onClick={() => go("/sitter/dashboard")}
              />
            )}

            <div className="border-t border-pp-border my-1" />

            {/* Mi Negocio / Registrar negocio */}
            {hasBusiness ? (
              <MenuItem
                icon={<Store size={16} />}
                label="Mi Negocio"
                onClick={() => go("/business/dashboard")}
                accent="green"
              />
            ) : (
              <MenuItem
                icon={<Store size={16} />}
                label="Registrar mi negocio"
                onClick={() => go("/become-business")}
              />
            )}

            {/* Cambiar modo */}
            {hasBothRoles && (
              <>
                <div className="border-t border-pp-border my-1" />
                <MenuItem
                  icon={<ArrowRightLeft size={16} />}
                  label={`Cambiar a modo ${otherLabel}`}
                  onClick={() => { setOpen(false); void switchMode(otherMode); }}
                  accent="green"
                />
              </>
            )}

            {/* Modo Admin */}
            {isAdmin && (
              <>
                <div className="border-t border-pp-border my-1" />
                <MenuItem
                  icon={<ShieldCheck size={16} />}
                  label="Modo Admin"
                  onClick={() => { setOpen(false); setPinOpen(true); }}
                  accent="purple"
                />
              </>
            )}

            <div className="border-t border-pp-border my-1" />

            {/* Cerrar sesión */}
            <MenuItem
              icon={<LogOut size={16} />}
              label="Cerrar sesión"
              onClick={handleLogout}
              accent="red"
            />
          </div>
        )}
      </div>

      <AdminPinModal open={pinOpen} onOpenChange={setPinOpen} />
    </>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  accent?: "green" | "purple" | "red";
}) {
  const colorMap = {
    green: "text-pp-green hover:bg-pp-mint",
    purple: "text-purple-600 hover:bg-purple-50",
    red: "text-rose-600 hover:bg-rose-50",
  };
  const cls = accent
    ? colorMap[accent]
    : "text-pp-text hover:bg-pp-bg";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-3 w-full px-4 py-3 text-sm font-medium cursor-pointer transition-colors min-h-[44px] ${cls}`}
    >
      <span className={accent ? "" : "text-pp-muted"}>{icon}</span>
      {label}
    </button>
  );
}
