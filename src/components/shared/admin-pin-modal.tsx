import { useState } from "react";
import { useNavigate } from "react-router";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { ShieldCheck, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminPinModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AdminPinModal({ open, onOpenChange }: AdminPinModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);
  const navigate = useNavigate();
  const verifyPin = useMutation(api.admin.verifyAdminPin);

  const handleClose = () => {
    setPin("");
    setError("");
    setLoading(false);
    onOpenChange(false);
  };

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const handleSubmit = async (value: string) => {
    if (value.length < 6) return;
    setLoading(true);
    setError("");
    try {
      await verifyPin({ pin: value });
      handleClose();
      navigate("/admin");
    } catch (e: any) {
      setPin("");
      setError(e.message ?? "PIN incorrecto. Intentá de nuevo.");
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (value: string) => {
    setPin(value);
    setError("");
    if (value.length === 6) {
      handleSubmit(value);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-sm rounded-2xl">
        <DialogHeader className="items-center text-center space-y-3">
          <div className="bg-purple-100 rounded-2xl p-3 w-fit mx-auto">
            <ShieldCheck className="h-6 w-6 text-purple-600" />
          </div>
          <DialogTitle className="text-pp-text text-lg">Acceso al Panel Admin</DialogTitle>
          <DialogDescription className="text-pp-muted text-sm">
            Ingresá el PIN de 6 dígitos para continuar.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-5 pt-2">
          <div className={cn("transition-transform", shake && "animate-[shake_0.4s_ease-in-out]")}>
            <InputOTP
              maxLength={6}
              value={pin}
              onChange={handleChange}
              disabled={loading}
              autoFocus
            >
              <InputOTPGroup className="gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className={cn(
                      "h-11 w-11 text-base rounded-xl border-pp-border first:rounded-l-xl first:border-l last:rounded-r-xl",
                      error && "border-rose-400 bg-rose-50",
                      !error && "focus:border-purple-400"
                    )}
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-rose-600 text-sm font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <Button
            className="w-full bg-purple-600 hover:bg-purple-700 text-white rounded-full font-semibold gap-2"
            onClick={() => handleSubmit(pin)}
            disabled={pin.length < 6 || loading}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {loading ? "Verificando..." : "Ingresar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
