// Contraseñas (#100, 20/12/2026). Mismo cálculo y mismo formato que el Scrypt de Lucia que Convex Auth usa por defecto
// ("sal:clave" en hex; N=16384, r=16, p=1, 64 bytes; la sal va como texto), pero hecho con WebAssembly (hash-wasm).
// Desde ~16/12 Convex corre las funciones en un runtime nuevo donde el Scrypt de JavaScript de Lucia tarda más de 1 s,
// y la mutación que crea o revisa la contraseña se corta ("Function execution timed out"): nadie con correo y contraseña
// podía registrarse ni entrar. Con WebAssembly tarda ~0,1-0,2 s. Las contraseñas guardadas siguen sirviendo tal cual.
import { scrypt } from "hash-wasm";

function aHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function derivar(clave: string, sal: string): Promise<string> {
  return await scrypt({
    password: clave.normalize("NFKC"),
    salt: sal,
    costFactor: 16384,
    blockSize: 16,
    parallelism: 1,
    hashLength: 64,
    outputType: "hex",
  });
}

// Compara sin cortar en la primera diferencia (no da pistas por el tiempo que tarda)
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/** Igual que `new Scrypt().hash(clave)` de Lucia. */
export async function hashClave(clave: string): Promise<string> {
  const sal = aHex(crypto.getRandomValues(new Uint8Array(16)));
  return `${sal}:${await derivar(clave, sal)}`;
}

/** Igual que `new Scrypt().verify(guardado, clave)` de Lucia (ojo: acá la clave va primero, como pide Convex Auth). */
export async function verificarClave(clave: string, guardado: string): Promise<boolean> {
  const partes = (guardado ?? "").split(":");
  if (partes.length !== 2) return false;
  const [sal, esperado] = partes;
  if (!sal || !esperado) return false;
  return iguales(await derivar(clave, sal), esperado.toLowerCase());
}
