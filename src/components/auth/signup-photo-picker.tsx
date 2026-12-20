import { useRef, useState } from "react"
import { Camera, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { CropModal } from "@/components/ui/crop-modal"
import { ACCEPT_FOTOS, mensajeDeFoto, prepararFoto } from "@/lib/foto-celular"

interface SignupPhotoPickerProps {
  /** Cropped photo kept in memory until the account exists; uploaded after signup. */
  value: Blob | null
  onChange: (blob: Blob | null) => void
}

/**
 * Profile photo picker for signup. The user has no session yet, so the photo can't be
 * uploaded here: we keep the cropped image and the page uploads it once the account is created.
 */
export function SignupPhotoPicker({ value, onChange }: SignupPhotoPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [preparando, setPreparando] = useState(false)

  // Ítem 16 (#76): fotos de más de 5 MB y HEIC; se achican acá (src/lib/foto-celular.ts) antes del recorte
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ""
    if (!file) return
    setPreparando(true)
    try {
      const { blob } = await prepararFoto(file)
      setCropSrc(URL.createObjectURL(blob))
    } catch (err) {
      toast.error(mensajeDeFoto(err), { duration: 10000 })
    } finally {
      setPreparando(false)
    }
  }

  const handleCropSave = (blob: Blob) => {
    if (cropSrc) URL.revokeObjectURL(cropSrc)
    setCropSrc(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(URL.createObjectURL(blob))
    onChange(blob)
  }

  const handleCropClose = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc)
    setCropSrc(null)
  }

  const shownUrl = value ? previewUrl : null

  return (
    <>
      {cropSrc && (
        <CropModal imageSrc={cropSrc} shape="circle" onSave={handleCropSave} onClose={handleCropClose} />
      )}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="h-20 w-20 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 overflow-hidden"
          aria-label="Elegir foto de perfil"
        >
          {preparando ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : shownUrl ? (
            <img src={shownUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <Camera className="h-8 w-8" />
          )}
        </button>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-lg"
          disabled={preparando}
          onClick={() => inputRef.current?.click()}
        >
          {preparando ? "Preparando foto…" : shownUrl ? "Cambiar foto" : "Subir foto"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_FOTOS}
          className="hidden"
          onChange={handleFile}
        />
      </div>
    </>
  )
}
