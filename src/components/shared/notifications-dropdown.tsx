import { useState, useRef, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Bell, Inbox } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";

interface NotificationsDropdownProps {
  allLink?: string;
}

export function NotificationsDropdown({
  allLink = "/owner/bookings",
}: NotificationsDropdownProps) {
  const notifications = useQuery(api.notifications.getNotifications);
  const markAllAsRead = useMutation(api.notifications.markAllAsRead);
  const markAsRead = useMutation(api.notifications.markAsRead);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const unreadCount = notifications?.filter((n) => !n.isRead).length ?? 0;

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

  const handleToggle = async () => {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen && unreadCount > 0) {
      await markAllAsRead();
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        onTouchEnd={(e) => { e.preventDefault(); handleToggle(); }}
        className="touch-manipulation relative rounded-full text-pp-muted hover:text-pp-green hover:bg-pp-mint h-9 w-9 flex items-center justify-center min-w-[44px] min-h-[44px]"
        aria-label="Notificaciones"
      >
        <Bell className="h-5 w-5 pointer-events-none" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white leading-none pointer-events-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-80 rounded-2xl bg-white border border-pp-border z-50 overflow-hidden"
          style={{ boxShadow: "0 8px 30px rgba(0,0,0,0.12)" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-pp-border">
            <span className="font-bold text-pp-text text-sm">Notificaciones</span>
            {unreadCount > 0 && (
              <Badge className="bg-pp-green text-white text-xs rounded-full h-5 px-2 font-semibold border-none">
                {unreadCount} nueva{unreadCount > 1 ? "s" : ""}
              </Badge>
            )}
          </div>

          {/* List or empty state */}
          {!notifications || notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <Inbox className="h-8 w-8 text-pp-muted mb-3" />
              <p className="text-sm font-medium text-pp-text">Todo tranquilo por acá</p>
              <p className="text-xs text-pp-muted mt-1">Las notificaciones aparecerán acá</p>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-pp-border/40">
              {notifications.map((notif) => (
                <div
                  key={notif._id}
                  onClick={() => {
                    if (!notif.isRead) markAsRead({ notificationId: notif._id });
                    if (notif.link) { setOpen(false); window.location.href = notif.link; }
                  }}
                  className={cn(
                    "flex items-start gap-3 px-4 py-3 hover:bg-pp-bg transition-colors cursor-pointer",
                    !notif.isRead && "bg-pp-mint/20"
                  )}
                >
                  <div className="mt-1.5 shrink-0 h-2 w-2">
                    {!notif.isRead && <div className="h-2 w-2 rounded-full bg-pp-green" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-pp-text leading-tight">{notif.title}</p>
                    <p className="text-xs text-pp-muted line-clamp-2 mt-0.5">{notif.body}</p>
                    <p className="text-xs text-pp-muted/50 mt-1">
                      {formatDistanceToNow(new Date(notif.updatedAt), { addSuffix: true, locale: es })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="border-t border-pp-border px-2 py-2">
            <Link
              to={allLink}
              onClick={() => setOpen(false)}
              className="block w-full text-center text-xs font-bold text-pp-green hover:text-pp-dark py-2 rounded-xl hover:bg-pp-mint transition-colors"
            >
              Ver todas
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
