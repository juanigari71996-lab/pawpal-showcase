import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router";

// Al volver atrás a una lista que se vuelve a pedir (Explorar), ScrollRestoration llega antes que las tarjetas y la
// pantalla queda más arriba de donde estaba. Esto guarda dónde estaba cada visita y, al volver, lo repone recién cuando
// la lista ya está (23/11, ítem 20; REVISION t1-dueno).
export function useVolverAlLugar(listo: boolean) {
  const { key, pathname } = useLocation();
  const tipo = useNavigationType();
  const clave = `pp-lugar:${key}`;
  // Dónde estaba, leído una sola vez al volver (antes de que los movimientos de la carga lo pisen)
  const [objetivo] = useState(() => {
    if (tipo !== "POP") return 0;
    try {
      return Number(sessionStorage.getItem(clave) || 0);
    } catch {
      return 0;
    }
  });
  const repuesto = useRef(objetivo <= 0);

  useEffect(() => {
    const guardar = () => {
      // Mientras se repone, o si ya se fue a otra pantalla (que sube arriba de todo), no se guarda
      if (!repuesto.current || window.location.pathname !== pathname) return;
      try {
        sessionStorage.setItem(clave, String(Math.round(window.scrollY)));
      } catch {
        /* sin sessionStorage no se guarda: vuelve como antes */
      }
    };
    let pendiente = 0;
    const alMover = () => {
      if (pendiente) return;
      pendiente = window.requestAnimationFrame(() => {
        pendiente = 0;
        guardar();
      });
    };
    window.addEventListener("scroll", alMover, { passive: true });
    // Al tocar una tarjeta se guarda en el momento, antes de cambiar de pantalla
    document.addEventListener("click", guardar, true);
    return () => {
      window.removeEventListener("scroll", alMover);
      document.removeEventListener("click", guardar, true);
      if (pendiente) window.cancelAnimationFrame(pendiente);
    };
  }, [clave, pathname]);

  useEffect(() => {
    if (!listo || repuesto.current) return;
    window.requestAnimationFrame(() => {
      window.scrollTo(0, objetivo);
      repuesto.current = true;
    });
  }, [listo, objetivo]);
}
