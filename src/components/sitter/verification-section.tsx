import { useState, useRef } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Upload, Loader2, CheckCircle2, XCircle, Camera, CreditCard, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export function VerificationSection() {
  const verification = useQuery(api.verification.getMyVerification);
  const submitVerification = useMutation(api.verification.submitVerification);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  const [step, setStep] = useState(0); // 0=intro, 1=dniFront, 2=dniBack, 3=selfie
  const [uploading, setUploading] = useState(false);
  const [dniFrontId, setDniFrontId] = useState<string | null>(null);
  const [dniBackId, setDniBackId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!verification) return null;

  const uploadFile = async (file: File): Promise<string> => {
    if (file.size > 5 * 1024 * 1024) throw new Error("El archivo no puede superar 5MB");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Solo se aceptan imágenes JPG, PNG o WebP");
    const url = await generateUploadUrl();
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
    if (!res.ok) throw new Error("Error al subir archivo");
    const { storageId } = await res.json();
    return storageId;
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const storageId = await uploadFile(file);
      if (step === 1) { setDniFrontId(storageId); setStep(2); }
      else if (step === 2) { setDniBackId(storageId); setStep(3); }
      else if (step === 3 && dniFrontId && dniBackId) {
        await submitVerification({
          dniFrontStorageId: dniFrontId as any,
          dniBackStorageId: dniBackId as any,
          selfieStorageId: storageId as any,
        });
        toast.success("Documentos enviados. Te notificaremos cuando los revisemos.");
        setStep(0);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al subir");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const stepLabels = ["", "Foto del frente del DNI", "Foto del dorso del DNI", "Selfie sosteniendo el DNI"];
  const stepDescriptions = [
    "",
    "Subí una foto clara del frente de tu DNI o cédula.",
    "Ahora subí una foto del dorso del DNI.",
    "Tomate una selfie sosteniendo tu DNI junto a tu cara. Asegurate que ambos sean visibles.",
  ];

  return (
    <Card className="rounded-2xl border border-pp-border shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="bg-blue-50 rounded-xl p-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <CardTitle className="text-base">Verificación de identidad</CardTitle>
            <CardDescription>Opcional — genera más confianza en los dueños</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {verification.status === "approved" && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-emerald-800">Identidad verificada</p>
              <p className="text-xs text-emerald-600">Tu perfil muestra el badge de verificación.</p>
            </div>
          </div>
        )}

        {verification.status === "pending" && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
            <Loader2 className="w-5 h-5 text-amber-600 shrink-0 animate-spin" />
            <div>
              <p className="text-sm font-semibold text-amber-800">Verificación en revisión</p>
              <p className="text-xs text-amber-600">Tus documentos están siendo revisados. Te notificaremos por email.</p>
            </div>
          </div>
        )}

        {verification.status === "rejected" && (
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-red-50 border border-red-200">
              <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-red-800">Verificación rechazada</p>
                {verification.rejectionReason && (
                  <p className="text-xs text-red-600 mt-1">Razón: {verification.rejectionReason}</p>
                )}
              </div>
            </div>
            <Button
              variant="outline"
              className="w-full rounded-xl border-pp-border"
              onClick={() => setStep(1)}
            >
              <Upload className="w-4 h-4 mr-2" /> Volver a enviar documentos
            </Button>
          </div>
        )}

        {(verification.status === "none" || (verification.status === "rejected" && step > 0)) && step === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-pp-muted">
              Verificá tu identidad para mostrar el badge "Verificado" en tu perfil.
              Necesitás fotos de tu DNI y una selfie.
            </p>
            <Button
              className="w-full bg-pp-green hover:bg-pp-dark text-white rounded-xl font-semibold"
              onClick={() => setStep(1)}
            >
              <ShieldCheck className="w-4 h-4 mr-2" /> Verificarme
            </Button>
          </div>
        )}

        {step > 0 && step <= 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2">
              {[1, 2, 3].map((s) => (
                <div key={s} className={`h-1.5 flex-1 rounded-full ${s <= step ? "bg-pp-green" : "bg-gray-200"}`} />
              ))}
            </div>
            <div className="text-center space-y-2">
              <div className="mx-auto w-16 h-16 rounded-full bg-pp-mint flex items-center justify-center">
                {step === 3 ? <Camera className="w-7 h-7 text-pp-green" /> : <CreditCard className="w-7 h-7 text-pp-green" />}
              </div>
              <h3 className="font-bold text-pp-text">{stepLabels[step]}</h3>
              <p className="text-sm text-pp-muted">{stepDescriptions[step]}</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileSelect}
            />
            <Button
              className="w-full h-12 bg-pp-green hover:bg-pp-dark text-white rounded-xl font-semibold"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Subiendo...</>
              ) : (
                <><Upload className="w-4 h-4 mr-2" /> Subir foto</>
              )}
            </Button>
            <Button variant="ghost" className="w-full text-pp-muted" onClick={() => { setStep(0); setDniFrontId(null); setDniBackId(null); }}>
              Cancelar
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
