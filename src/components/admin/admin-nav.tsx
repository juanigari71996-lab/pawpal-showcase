import { NavLink, useNavigate } from "react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  LayoutDashboard,
  Users,
  Calendar,
  CreditCard,
  Star,
  Settings,
  LogOut,
  MessageCircle,
  Store,
  Flag,
  Award,
  AlertTriangle,
  Handshake, Trophy, PawPrint } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useQuery } from "convex/react";
import { api } from "@convex/api";

const staticNavItems = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/admin" },
  { icon: Users, label: "Usuarios", href: "/admin/users" },
  { icon: Calendar, label: "Reservas", href: "/admin/bookings" },
  { icon: CreditCard, label: "Pagos", href: "/admin/payments" },
  { icon: Star, label: "Reseñas", href: "/admin/reviews" },
  { icon: MessageCircle, label: "Soporte", href: "/admin/support" },
  { icon: Settings, label: "Configuración", href: "/admin/settings" },
];

export function AdminNav() {
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const pendingCount = useQuery(api.businesses.getPendingApplicationsCount) ?? 0;
  const feedbackCount = useQuery(api.feedback.getNewFeedbackCount) ?? 0;
  const reportsCount = useQuery(api.admin.getPendingReportsCount) ?? 0;

  const navItems = [
    ...staticNavItems.slice(0, 1),
    ...staticNavItems.slice(1, 2),
    { icon: Store, label: "Negocios", href: "/admin/businesses", badge: pendingCount },
    ...staticNavItems.slice(2, -1), // everything except Settings
    { icon: Flag, label: "Feedback", href: "/admin/feedback", badge: feedbackCount },
    { icon: AlertTriangle, label: "Reportes", href: "/admin/reports", badge: reportsCount },
    { icon: Award, label: "Badges", href: "/admin/badges" },
    { icon: Handshake, label: "Aliados", href: "/admin/aliados" },
    { icon: Trophy, label: "Competencia", href: "/admin/competencia" },
    { icon: PawPrint, label: "Mascota del verano", href: "/admin/concurso" },
    staticNavItems[staticNavItems.length - 1], // Settings last
  ];

  return (
    <nav className="flex flex-col h-full bg-card border-r">
      <div className="p-6">
        <h1 className="text-2xl font-bold text-emerald-600 flex items-center gap-2">
          <span className="bg-emerald-600 text-white p-1 rounded">PP</span>
          PawPal Admin
        </h1>
      </div>

      <div className="flex-1 px-4 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.href}
            to={item.href}
            end={item.href === "/admin"}
            className={({ isActive }: { isActive: boolean }) =>
              cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg transition-colors",
                isActive
                  ? "bg-emerald-50 text-emerald-700 font-medium"
                  : "text-muted-foreground hover:bg-emerald-50/50 hover:text-emerald-600"
              )
            }
          >
            <item.icon className="w-5 h-5" />
            <span className="flex-1">{item.label}</span>
            {"badge" in item && (item as any).badge > 0 && (
              <span className="bg-amber-500 text-white text-xs font-bold px-1.5 py-px rounded-full">
                {(item as any).badge}
              </span>
            )}
          </NavLink>
        ))}
      </div>

      <div className="p-4 mt-auto border-t">
        <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground hover:text-destructive" onClick={async () => { await signOut(); navigate("/"); }}>
          <LogOut className="w-5 h-5" />
          Cerrar Sesión
        </Button>
      </div>
    </nav>
  );
}
