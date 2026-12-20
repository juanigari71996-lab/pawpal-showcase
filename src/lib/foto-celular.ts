// Fotos del celular (versión 23/11, ítem 16 · #76 y CUIDADOR-15 a/b).
// Antes se rechazaba cualquier foto de más de 5 MB (una foto común de 12 MP pesa 4-9 MB) y las HEIC (el formato del
// iPhone y opción en Samsung) con "Formato no válido". Ahora la foto se achica en el celular antes de recortarla o
// subirla: lado mayor de 2048 px, JPEG al 85 % (queda en ~0,3-1 MB), con la orientación de la cámara ya aplicada.
// HEIC: Safari (iPhone) la abre y la convierte; Chrome y la app de Android no pueden leerla, y ahí se explica qué hacer.
// #93 (02/12, ticket de una cuidadora con Chrome en Android): en algunos Android el selector le pasa a la página un
// archivo vacío o que no se puede leer (fotos que están solo en Google Fotos, en la nube, o la página abierta desde la
// app de Google). Antes eso terminaba en "No pudimos abrir esta foto…" y una captura tampoco andaba. Ahora:
// - accept="image/*" a secas: con extensiones (.heic) Chrome de Android abría el selector de archivos genérico; con
//   solo image/* usa el selector de fotos del sistema, que baja las de la nube antes de pasarlas. Las HEIC igual entran
//   (son image/heic).
// - se leen los bytes antes de abrirla: si el celu no los da (archivo vacío o error de lectura) el mensaje dice qué hacer.
// - si <img> no la puede abrir se prueba con createImageBitmap, y el motivo real queda en la consola ("[foto]").

export const LADO_MAXIMO = 2048;
export const CALIDAD_JPEG = 0.85;
/** Tope de lo que se intenta abrir (una foto de 50 MP sin comprimir anda por los 25 MB). */
export const TAMANO_MAXIMO = 40 * 1024 * 1024;

export const MENSAJE_HEIC =
  "Tu celu guardó esta foto en formato HEIC y acá no la podemos abrir. Elegí otra, o sacale una captura de pantalla y subí esa.";
export const MENSAJE_NO_ES_FOTO = "Ese archivo no es una foto. Elegí una foto JPG, PNG, WebP o HEIC.";
export const MENSAJE_ILEGIBLE = "No pudimos abrir esta foto. Probá con otra o sacale una captura de pantalla y subí esa.";
export const MENSAJE_ENORME = "Esta foto es demasiado grande (más de 40 MB). Elegí otra o sacale una captura de pantalla.";
export const MENSAJE_NO_LLEGO =
  "Tu celu no nos pasó esta foto. Suele pasar con las que están solo en Google Fotos: descargala al celu (en Google Fotos, los tres puntitos > Descargar) y elegila de nuevo. Si abriste PawPal desde la app de Google, probá en Chrome.";

/**
 * Para el atributo accept de los <input type="file">. Solo image/* (#93): con extensiones como .heic, Chrome de Android
 * abre el selector de archivos genérico, que a veces pasa vacías las fotos de la nube. Las HEIC entran igual (image/heic).
 */
export const ACCEPT_FOTOS = "image/*";

export function esHeic(file: Pick<File, "type" | "name">): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name ?? "");
}

export function pareceFoto(file: Pick<File, "type" | "name">): boolean {
  if (file.type.startsWith("image/")) return true;
  // Algunos Android mandan las HEIC (o fotos de la galería) sin tipo
  return !file.type && /\.(jpe?g|png|webp|gif|hei[cf]|avif|bmp)$/i.test(file.name ?? "");
}

/** Error con el texto para mostrarle a la persona tal cual. */
export class FotoError extends Error {}

type Abierta = { fuente: CanvasImageSource; ancho: number; alto: number };

/** Lo que se anota en la consola cuando una foto no se puede usar (sin nombre de archivo: solo tipo, tamaño y motivo). */
function anotar(motivo: string, file: Pick<File, "type" | "size">, err?: unknown) {
  try {
    console.warn("[foto]", motivo, {
      tipo: file.type || "(sin tipo)",
      bytes: file.size,
      error: err instanceof Error ? err.name + ": " + err.message : String(err ?? ""),
    });
  } catch {
    /* nada */
  }
}

/** Lee los bytes de la foto. Si el celu no los da (vacía o error de lectura), FotoError con MENSAJE_NO_LLEGO. */
async function leerBytes(file: File): Promise<Blob> {
  if (file.size === 0) {
    anotar("archivo vacío", file);
    throw new FotoError(MENSAJE_NO_LLEGO);
  }
  let datos: ArrayBuffer;
  try {
    datos = await file.arrayBuffer();
  } catch (e) {
    anotar("no se pudieron leer los bytes", file, e);
    throw new FotoError(MENSAJE_NO_LLEGO);
  }
  if (datos.byteLength === 0) {
    anotar("se leyeron 0 bytes", file);
    throw new FotoError(MENSAJE_NO_LLEGO);
  }
  return new Blob([datos], { type: file.type || "image/jpeg" });
}

async function abrir(blob: Blob): Promise<Abierta> {
  try {
    const img = await decodificar(blob);
    return { fuente: img, ancho: img.naturalWidth, alto: img.naturalHeight };
  } catch (e1) {
    if (typeof createImageBitmap !== "function") throw e1;
    // Segundo intento (#93). imageOrientation "from-image" aplica la orientación de la cámara, igual que <img>.
    const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
    if (!bmp.width || !bmp.height) throw new Error("sin tamaño");
    return { fuente: bmp, ancho: bmp.width, alto: bmp.height };
  }
}

function decodificar(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (!img.naturalWidth || !img.naturalHeight) reject(new Error("sin tamaño"));
      else resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("no se pudo decodificar"));
    };
    img.src = url;
  });
}

export function aJpeg(canvas: HTMLCanvasElement, calidad = CALIDAD_JPEG): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new FotoError(MENSAJE_ILEGIBLE))), "image/jpeg", calidad)
  );
}

/**
 * Abre la foto y la devuelve como JPEG con el lado mayor en `lado` px como mucho (si ya era chica, igual la pasa a
 * JPEG para que la orientación y el formato queden fijos). Tira FotoError con el texto para la persona.
 */
export async function prepararFoto(file: File, lado = LADO_MAXIMO): Promise<{ blob: Blob; ancho: number; alto: number }> {
  if (!pareceFoto(file)) throw new FotoError(MENSAJE_NO_ES_FOTO);
  if (file.size > TAMANO_MAXIMO) throw new FotoError(MENSAJE_ENORME);
  const bytes = await leerBytes(file);
  let foto: Abierta;
  try {
    foto = await abrir(bytes);
  } catch (e) {
    anotar("no se pudo abrir", file, e);
    throw new FotoError(esHeic(file) ? MENSAJE_HEIC : MENSAJE_ILEGIBLE);
  }
  const escala = Math.min(1, lado / Math.max(foto.ancho, foto.alto));
  const ancho = Math.max(1, Math.round(foto.ancho * escala));
  const alto = Math.max(1, Math.round(foto.alto * escala));
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    anotar("sin canvas 2d", file);
    throw new FotoError(MENSAJE_ILEGIBLE);
  }
  // Fondo blanco: un PNG con transparencia pasado a JPEG quedaría con fondo negro
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ancho, alto);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(foto.fuente, 0, 0, ancho, alto);
  if (typeof ImageBitmap !== "undefined" && foto.fuente instanceof ImageBitmap) foto.fuente.close();
  let blob: Blob;
  try {
    blob = await aJpeg(canvas);
  } catch (e) {
    anotar("canvas.toBlob sin resultado", file, e);
    throw e;
  }
  return { blob, ancho, alto };
}

/** El texto de un error de prepararFoto (o uno genérico). */
export function mensajeDeFoto(e: unknown): string {
  if (!(e instanceof FotoError)) {
    try {
      console.warn("[foto] error inesperado", e);
    } catch {
      /* nada */
    }
  }
  return e instanceof FotoError ? e.message : MENSAJE_ILEGIBLE;
}
