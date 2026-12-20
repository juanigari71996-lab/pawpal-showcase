// Concurso para dueños "La mascota del verano" (21/12/2026 al 31/1/2027; reglas en convex/mascotaVerano.ts).
// Todos los textos que ve la gente están acá, para cambiarlos en un solo lugar.
// Premio y bases: hilo de la campaña, 10/12 03:35 UTC (un ganador por país, bolsa de alimento de hasta USD 50 con envío).
// El resto de los textos puede cambiar cuando Marketing los revise con las piezas (antes del 16/12).
import { isNative } from "@/lib/capacitor";
import { CITIES } from "@/lib/cities";

export type Pais = "AR" | "UY";
export const NOMBRE_CONCURSO = "La mascota del verano";
export const PAIS_NOMBRE: Record<Pais, string> = { AR: "Argentina", UY: "Uruguay" };

/** País por defecto a partir de la ciudad de la cuenta (las 17 de Explorar); si no se sabe, Argentina. */
export function paisDeCiudad(ciudad?: string | null): Pais {
  const g = CITIES.find((x) => (x.cities as readonly string[]).includes(String(ciudad ?? "")));
  return g?.country === "Uruguay" ? "UY" : "AR";
}

/** Link público a la página de una mascota. En la app el origen es local, así que va siempre el de la web. */
export function linkMascota(id: string): string {
  const origen =
    !isNative && typeof window !== "undefined" && /^https?:$/.test(window.location.protocol) && !/^(localhost|capacitor)$/.test(window.location.hostname)
      ? window.location.origin
      : "https://pawpal.lat";
  return `${origen}/m/${id}?utm_source=concurso&utm_medium=compartido&utm_campaign=mascota-verano`;
}

export const TEXTOS = {
  bajada: "El concurso de PawPal para dueños. Anotá a tu mascota con una foto, compartí su página y juntá votos.",
  fechas: "Del 21/12/2026 al 31/1/2027. Los ganadores se anuncian el 3/2/2027.",
  premio: "La mascota más votada de Argentina y la más votada de Uruguay se ganan una bolsa grande de alimento, con envío a su casa.",
  compartir: (nombre: string) => `¡Votá a ${nombre} en ${NOMBRE_CONCURSO} de PawPal! Cada voto suma:`,
  votar: (nombre: string) => `Votar a ${nombre}`,
  votarSinCuenta: "Para votar necesitás una cuenta de PawPal. Es gratis y se crea en un minuto.",
  gracias: (nombre: string) => `¡Votaste a ${nombre}! Compartí su página para que sume más votos.`,
  yaVotaste: (nombre: string) => `Ya votaste a ${nombre}. Compartí su página para que sume más votos.`,
  // Pasó el tope del día de votos de cuentas con correo y contraseña (Seguridad H11): el voto queda guardado y suma si se aprueba
  enRevision: (nombre: string) => `¡Gracias! Tu voto a ${nombre} quedó guardado y va a sumar cuando lo revisemos.`,
  esMia: (nombre: string) => `Esta es la página de ${nombre}. Compartila por WhatsApp y en tus historias para juntar votos.`,
  antes: "La votación empieza el 21/12.",
  despues: "La votación cerró el 31/1. Los ganadores se anuncian el 3/2.",
  noParticipa: "Esta mascota no está participando.",
  anotateVos: "¿Tenés mascota? Anotala vos también",
  anotarLaMia: "Anotá a tu mascota y juntá votos",
};

/** Bases. Ninguna habla de cobros ni de edad. */
export const BASES: { titulo: string; items: string[] }[] = [
  {
    titulo: "Quiénes participan",
    items: [
      "Cualquier persona con cuenta de PawPal en Argentina o Uruguay que anote a su mascota con una foto.",
      "Participar es gratis: no hace falta pagar ni comprar nada.",
      "Cada mascota se anota una vez. Si tenés varias, podés anotarlas a todas.",
    ],
  },
  {
    titulo: "Cómo se vota",
    items: [
      "Para votar hace falta una cuenta de PawPal. Cada cuenta da un voto por mascota y puede votar a todas las que quiera.",
      "No se puede votar a la mascota propia.",
      "Se vota del 21/12/2026 a las 00:00 al 31/1/2027 a las 23:59, hora de Buenos Aires.",
      "Ante un empate, gana la mascota que llegó primero a ese número de votos.",
    ],
  },
  {
    titulo: "Premios",
    items: [
      "Hay un ganador por país: la mascota más votada de Argentina y la más votada de Uruguay. Se anuncian el 3/2/2027.",
      "Premio: una bolsa de alimento balanceado de hasta 15 kg, de la marca que elija la persona ganadora, por un valor de hasta USD 50 (o su equivalente en pesos argentinos o uruguayos). PawPal la compra en una tienda online y la envía al domicilio que indique la persona ganadora, en cualquier lugar de Argentina o Uruguay, dentro de los 30 días de confirmados sus datos.",
      "El premio no se cambia por dinero. Una cuenta gana como máximo un premio.",
      "Contactamos a quien gane por mail y por un aviso en la app. Si no responde en 7 días, el premio pasa a la siguiente mascota más votada de su país.",
    ],
  },
  {
    titulo: "Votos que no valen",
    items: [
      "PawPal puede anular votos de cuentas falsas o hechas solo para votar varias veces, y sacar del concurso a una mascota si hay trampa.",
      "Para cuidar el concurso, cada mascota suma por día hasta 30 votos de cuentas creadas con correo y contraseña. Los que pasan ese número quedan en revisión y suman cuando PawPal los confirma. Los votos de cuentas de Google o Apple suman siempre.",
      "Si alguien elimina su cuenta, sus votos dejan de contar.",
      "Las fotos tienen que ser de la mascota. PawPal puede sacar las que no lo sean o no sean apropiadas.",
    ],
  },
  {
    titulo: "Tus datos",
    items: [
      "La página de cada mascota muestra su nombre, su foto, su ciudad y sus votos. No muestra nada del dueño.",
      "Podés sacar a tu mascota del concurso cuando quieras desde Mis mascotas.",
    ],
  },
];
