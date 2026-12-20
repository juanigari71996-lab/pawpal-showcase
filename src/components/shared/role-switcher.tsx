import { useState } from "react";
import { useNavigate } from "react-router";
import { useCurrentUser, useSwitchMode } from "@/hooks/use-current-user";
import { useUserBusiness } from "@/hooks/use-user-business";
import { Button } from "@/components/ui/button";
import { ArrowRightLeft, UserRound, PawPrint, ShieldCheck, Store } from "lucide-react";
import { AdminPinModal } from "./admin-pin-modal";

interface RoleSwitcherProps {
  currentMode: "owner" | "sitter" | "business";
}

export function RoleSwitcher({ currentMode }: RoleSwitcherProps) {
  const navigate = useNavigate();
  const { allRoles, isAdmin } = useCurrentUser();
  const switchMode = useSwitchMode();
  const { hasBusiness } = useUserBusiness();
  const [pinOpen, setPinOpen] = useState(false);

  const modeConfig = {
    owner: { label: "Cliente", icon: UserRound, bg: "bg-pp-mint", iconColor: "text-pp-green" },
    sitter: { label: "Cuidador", icon: PawPrint, bg: "bg-amber-100", iconColor: "text-amber-600" },
    business: { label: "Negocio", icon: Store, bg: "bg-blue-100", iconColor: "text-blue-600" },
  };

  const current = modeConfig[currentMode];
  const ModeIcon = current.icon;

  // Build switch options
  // available = el usuario ya tiene ese modo: el botón lo cambia (y lo guarda). Si no, lleva a activarlo.
  const switchOptions: { label: string; path: string; available: boolean; mode?: "owner" | "sitter" }[] = [];

  if (currentMode !== "owner" && allRoles.includes("owner")) {
    switchOptions.push({ label: "Cambiar a Cliente", path: "/explorar", available: true, mode: "owner" });
  } else if (currentMode !== "owner") {
    switchOptions.push({ label: "Ser también Cliente", path: "/become-owner", available: false });
  }

  if (currentMode !== "sitter" && allRoles.includes("sitter")) {
    switchOptions.push({ label: "Cambiar a Cuidador", path: "/sitter/dashboard", available: true, mode: "sitter" });
  } else if (currentMode !== "sitter") {
    switchOptions.push({ label: "Ser también Cuidador", path: "/become-sitter", available: false });
  }

  if (currentMode !== "business" && hasBusiness) {
    switchOptions.push({ label: "Ir a Mi Negocio", path: "/business/dashboard", available: true });
  }

  return (
    <>
      <div className="rounded-xl border border-pp-border bg-pp-bg p-3 space-y-2">
        <div className="flex items-center gap-2">
          <div className={`${current.bg} rounded-lg p-1.5`}>
            <ModeIcon className={`h-3.5 w-3.5 ${current.iconColor}`} />
          </div>
          <span className="text-xs font-bold text-pp-text">Modo: {current.label}</span>
        </div>

        {switchOptions.map((opt) => (
          <Button
            key={opt.path}
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-pp-muted hover:text-pp-green hover:bg-pp-mint rounded-xl text-xs font-semibold h-8"
            onClick={() => (opt.mode ? void switchMode(opt.mode) : navigate(opt.path))}
          >
            <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
            {opt.label}
          </Button>
        ))}

        {isAdmin && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-xl text-xs font-semibold h-8"
            onClick={() => setPinOpen(true)}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            Modo Admin
          </Button>
        )}
      </div>

      <AdminPinModal open={pinOpen} onOpenChange={setPinOpen} />
    </>
  );
}
