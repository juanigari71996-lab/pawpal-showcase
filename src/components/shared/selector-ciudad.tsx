// Ciudad en tres pasos: País > Provincia (Argentina) o Departamento (Uruguay) > Ciudad (10/12/2026, toda Argentina y
// Uruguay). Selects nativos: en la app los de Radix a veces no responden al toque (ver ui/native-select).
// Arranca en la ciudad guardada; si la guardada no está en la lista (dato viejo), arranca vacío.
import { useEffect, useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { NativeSelect } from "@/components/ui/native-select";
import { buscarLocalidad, ciudadesDe, regionesDe, PAISES, type Pais } from "@/lib/localidades";
import { cn } from "@/lib/utils";

/** Para mostrar la ciudad sin la provincia que se agrega cuando el nombre se repite ("San Justo, Santa Fe" -> "San Justo"). */
function corto(nombre: string) {
  const i = nombre.indexOf(", ");
  return i > 0 ? nombre.slice(0, i) : nombre;
}

export function SelectorCiudad({
  value,
  onChange,
  id,
  className,
  compacto,
}: {
  value: string | null | undefined;
  onChange: (ciudad: string) => void;
  id?: string;
  className?: string;
  /** Una fila (pantallas anchas) en vez de tres renglones. */
  compacto?: boolean;
}) {
  const actual = buscarLocalidad(value);
  const [pais, setPais] = useState<Pais | "">(actual?.pais ?? "");
  const [region, setRegion] = useState<string>(actual?.region ?? "");

  // La ciudad guardada llega después del primer render (la cuenta se carga después)
  useEffect(() => {
    if (!actual) return;
    setPais(actual.pais);
    setRegion(actual.region);
  }, [actual?.nombre]);

  const regiones = useMemo(() => (pais ? regionesDe(pais) : []), [pais]);
  const ciudades = useMemo(() => (pais && region ? ciudadesDe(pais, region) : []), [pais, region]);
  const etiquetaRegion = pais === "Uruguay" ? "Departamento" : "Provincia";
  const ciudadValor = actual && actual.region === region && actual.pais === pais ? actual.nombre : "";

  return (
    <div className={cn(compacto ? "grid gap-2 sm:grid-cols-3" : "flex flex-col gap-2", className)}>
      <NativeSelect
        id={id}
        aria-label="País"
        value={pais}
        onChange={(e) => {
          const p = e.target.value as Pais;
          setPais(p);
          // CABA y Montevideo son la elección más común: quedan listas para tocar "Ciudad"
          setRegion(p === "Uruguay" ? "Montevideo" : "");
        }}
      >
        <option value="" disabled>País</option>
        {PAISES.map((p) => (
          <option key={p} value={p}>{p}</option>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label={etiquetaRegion}
        value={region}
        disabled={!pais}
        onChange={(e) => {
          const r = e.target.value;
          setRegion(r);
          // Provincias con una sola ciudad en la lista (Ciudad de Buenos Aires): queda elegida
          const solas = pais ? ciudadesDe(pais, r) : [];
          if (solas.length === 1) onChange(solas[0]);
        }}
      >
        <option value="" disabled>{pais ? etiquetaRegion : "Provincia o departamento"}</option>
        {regiones.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label="Ciudad"
        value={ciudadValor}
        disabled={!region}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="" disabled>Ciudad</option>
        {ciudades.map((c) => (
          <option key={c} value={c}>{corto(c)}</option>
        ))}
      </NativeSelect>
      {value && !actual && (
        <p className="flex items-center gap-1 text-xs text-amber-700">
          <MapPin className="h-3 w-3" /> Tu ciudad guardada es "{value}". Elegila de nuevo de la lista para que te encuentren.
        </p>
      )}
    </div>
  );
}
