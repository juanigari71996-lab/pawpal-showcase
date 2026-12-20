import jpg from "@assets/hero-cuidadora.jpg";
import webp800 from "@assets/hero-cuidadora-800.webp";
import webp1200 from "@assets/hero-cuidadora-1200.webp";

// La foto de portada de Entrada, Bienvenido y la landing (23/11, ítem 20 / VELOCIDAD-3): WebP de 800 o 1200 px según la
// pantalla (54 o 100 KB en vez de 251 KB) y pedida primero, porque es lo más grande que se pinta. El JPG queda solo
// para navegadores que no leen WebP. `display: contents` deja al <img> como hijo directo, así no cambia el diseño.
export function FotoPortada({
  alt,
  className,
  sizes = "(min-width: 768px) 600px, 100vw",
}: {
  alt: string;
  className?: string;
  sizes?: string;
}) {
  return (
    <picture style={{ display: "contents" }}>
      <source type="image/webp" srcSet={`${webp800} 800w, ${webp1200} 1200w`} sizes={sizes} />
      <img src={jpg} alt={alt} className={className} loading="eager" fetchPriority="high" decoding="async" />
    </picture>
  );
}
