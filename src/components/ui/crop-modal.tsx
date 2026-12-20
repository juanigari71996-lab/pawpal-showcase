import { useState, useRef, useCallback } from "react";
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

// Ítem 16 (#76, CUIDADOR-15 b): el recorte se guarda con la resolución real de la foto (hasta 1600 px de lado), no con
// el tamaño que tiene en la pantalla (antes quedaba en ~200×200 y la portada se veía borrosa).
const LADO_RECORTE = 1600;

interface CropModalProps {
  imageSrc: string;
  /** "circle" forces a 1:1 circular crop (for avatars); "free" allows any rectangle */
  shape?: "circle" | "free";
  onSave: (blob: Blob) => void;
  onClose: () => void;
}

function centerAspectCrop(mediaWidth: number, mediaHeight: number, aspect: number): Crop {
  return centerCrop(
    makeAspectCrop({ unit: "%", width: 80 }, aspect, mediaWidth, mediaHeight),
    mediaWidth,
    mediaHeight
  );
}

async function getCroppedBlob(
  image: HTMLImageElement,
  crop: PixelCrop,
  mimeType = "image/jpeg"
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;
  const srcW = crop.width * scaleX;
  const srcH = crop.height * scaleY;
  const escala = Math.min(1, LADO_RECORTE / Math.max(srcW, srcH));
  canvas.width = Math.max(1, Math.round(srcW * escala));
  canvas.height = Math.max(1, Math.round(srcH * escala));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context not available");

  // Fondo blanco: un PNG con transparencia pasado a JPEG quedaría con fondo negro
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    crop.x * scaleX,
    crop.y * scaleY,
    srcW,
    srcH,
    0,
    0,
    canvas.width,
    canvas.height
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to create blob"));
      },
      mimeType,
      0.9
    );
  });
}

export function CropModal({ imageSrc, shape = "circle", onSave, onClose }: CropModalProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isSaving, setIsSaving] = useState(false);

  const onImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const { width, height } = e.currentTarget;
      setCrop(centerAspectCrop(width, height, 1));
    },
    []
  );

  const handleSave = async () => {
    if (!imgRef.current || !completedCrop) return;
    setIsSaving(true);
    try {
      const blob = await getCroppedBlob(imgRef.current, completedCrop);
      onSave(blob);
    } catch {
      toast.error("No pudimos recortar la foto. Probá de nuevo o elegí otra.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-pp-text">Ajustar foto</DialogTitle>
        </DialogHeader>

        <div className="flex items-center justify-center bg-pp-bg rounded-xl overflow-hidden max-h-[60vh]">
          <ReactCrop
            crop={crop}
            onChange={(c) => setCrop(c)}
            onComplete={(c) => setCompletedCrop(c)}
            aspect={1}
            circularCrop={shape === "circle"}
            minWidth={50}
            minHeight={50}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Recortar foto"
              className="max-h-[55vh] max-w-full object-contain"
              onLoad={onImageLoad}
            />
          </ReactCrop>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            className="rounded-full border-pp-border"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancelar
          </Button>
          <Button
            className="bg-pp-green hover:bg-pp-dark text-white rounded-full px-6 font-semibold"
            onClick={handleSave}
            disabled={isSaving || !completedCrop}
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Guardar recorte
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
