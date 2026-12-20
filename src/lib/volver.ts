import { useCallback } from "react";
import { useNavigate } from "react-router";

/**
 * "Volver" que nunca deja a la persona encerrada (pantallas sin salida, 07/11/2026).
 * navigate(-1) no hace nada (o cierra la app) cuando la pantalla se abrió directo: desde un aviso, un link
 * compartido, al volver del login con Google o al abrir la app. En el iPhone no hay botón atrás del sistema.
 * Si hay historia dentro de la app, vuelve; si no, va a `destino` (la pantalla "madre" de esta).
 */
export function hayHistoria(): boolean {
  if (typeof window === "undefined") return false;
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  return typeof idx === "number" && idx > 0;
}

export function useVolver(destino: string = "/") {
  const navigate = useNavigate();
  return useCallback(() => {
    if (hayHistoria()) navigate(-1);
    else navigate(destino, { replace: true });
  }, [navigate, destino]);
}
