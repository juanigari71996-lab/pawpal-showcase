import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CropModal } from "@/components/ui/crop-modal";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ACCEPT_FOTOS, mensajeDeFoto, prepararFoto } from "@/lib/foto-celular";

// Ítem 16 (#76): ya no se rechazan fotos de más de 5 MB ni HEIC de entrada. La foto se achica en el celular
// (src/lib/foto-celular.ts) y recién ahí se recorta; si no se puede abrir, se explica por qué (nunca en silencio).

export interface UploadResult {
  /** Convex storageId — save this to the DB as the source of truth */
  storageId: string;
  /** Resolved CDN URL — usable for immediate display; also the value to store in avatarUrl */
  url: string;
}

interface PhotoUploadProps {
  /** URL of the currently-saved photo (resolved from storageId by a Convex query) */
  currentUrl?: string;
  /** Initials fallback text for the avatar variant */
  fallback?: string;
  /** Called with the storageId and CDN URL once upload is complete. May be async. */
  onUploadComplete: (result: UploadResult) => Promise<void> | void;
  /** "avatar" = round with camera badge, "square" = rounded square with button */
  variant?: "avatar" | "square";
  className?: string;
  /** Solo avatar: botón de 44 px con texto "Cambiar foto" abajo del círculo, y una línea que explica dónde se ve. */
  botonConTexto?: boolean;
  ayuda?: string;
}

export function PhotoUpload({
  currentUrl,
  fallback = "?",
  onUploadComplete,
  variant = "avatar",
  className,
  botonConTexto = false,
  ayuda,
}: PhotoUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);

  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const getStorageUrl = useMutation(api.files.getStorageUrl);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file works
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;

    setPreparando(true);
    try {
      // Achicada a 2048 px y en JPEG: el recorte abre rápido aunque la foto sea de 12 MP
      const { blob } = await prepararFoto(file);
      setCropSrc(URL.createObjectURL(blob));
    } catch (err) {
      toast.error(mensajeDeFoto(err), { duration: 10000 });
    } finally {
      setPreparando(false);
    }
  };

  const handleCropSave = async (blob: Blob) => {
    setCropSrc(null);

    const localUrl = URL.createObjectURL(blob);
    setPreviewUrl(localUrl);
    setIsUploading(true);

    try {
      const uploadUrl = await generateUploadUrl();

      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": blob.type || "image/jpeg" },
        body: blob,
      });
      if (!res.ok) throw new Error("Error al subir la imagen al servidor");

      const { storageId } = (await res.json()) as { storageId: string };
      const url = await getStorageUrl({ storageId });

      setPreviewUrl(url);
      await onUploadComplete({ storageId, url });
      toast.success("Foto subida correctamente");
    } catch (err) {
      setPreviewUrl(null);
      toast.error(
        err instanceof Error
          ? err.message
          : "Error al subir la foto. Intentá de nuevo."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleCropClose = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  };

  const displayUrl = previewUrl ?? currentUrl;
  const ocupado = isUploading || preparando;

  return (
    <>
      {cropSrc && (
        <CropModal
          imageSrc={cropSrc}
          shape={variant === "avatar" ? "circle" : "free"}
          onSave={handleCropSave}
          onClose={handleCropClose}
        />
      )}

      {variant === "avatar" ? (
        <div className={cn("inline-flex flex-col items-center gap-2", className)}>
          <div className="relative inline-block">
            <Avatar className="h-24 w-24 border-4 border-white shadow-md">
              <AvatarImage src={displayUrl} />
              <AvatarFallback className="bg-pp-mint text-pp-green text-xl font-bold">
                {fallback}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={ocupado}
              className="absolute -bottom-2 -right-2 h-11 w-11 rounded-full shadow-md border-2 border-white bg-white hover:bg-pp-mint text-pp-muted hover:text-pp-green flex items-center justify-center disabled:opacity-60 transition-colors"
              title="Cambiar foto"
              aria-label="Cambiar foto"
            >
              {ocupado ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>
          </div>
          {botonConTexto && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={ocupado}
              className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-pp-border bg-white px-5 text-sm font-semibold text-pp-text hover:bg-pp-mint hover:text-pp-green disabled:opacity-60"
            >
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              {preparando ? "Preparando foto…" : isUploading ? "Subiendo…" : "Cambiar foto"}
            </button>
          )}
          {ayuda && <p className="max-w-[16rem] text-center text-xs leading-snug text-pp-muted">{ayuda}</p>}
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_FOTOS}
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      ) : (
        <div className={cn("flex flex-col items-center gap-3", className)}>
          <div
            className="relative flex h-24 w-24 items-center justify-center rounded-2xl bg-pp-mint border-2 border-dashed border-pp-green/30 overflow-hidden cursor-pointer hover:border-pp-green/60 transition-colors"
            onClick={() => !ocupado && fileInputRef.current?.click()}
          >
            {displayUrl ? (
              <img
                src={displayUrl}
                alt="Foto de mascota"
                className="w-full h-full object-cover"
              />
            ) : (
              <Camera className="h-8 w-8 text-pp-green/60" />
            )}
            {ocupado && (
              <div className="absolute inset-0 bg-black/30 flex items-center justify-center rounded-2xl">
                <Loader2 className="h-6 w-6 text-white animate-spin" />
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={ocupado}
            className="border-pp-border text-pp-muted hover:text-pp-green hover:bg-pp-mint rounded-full text-xs font-semibold"
            onClick={() => fileInputRef.current?.click()}
          >
            {preparando ? "Preparando..." : isUploading ? "Subiendo..." : displayUrl ? "Cambiar foto" : "Subir foto"}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_FOTOS}
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      )}
    </>
  );
}
