import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { isNative } from "@/lib/capacitor";
import { diaBA } from "@/lib/origen";

// Pixel de Meta (campaña de dueños, "OK pixel" de PM 10/12/2026). Ver convex/metaPixel.ts.
// - En la web: carga el Pixel solo si el servidor tiene un id cargado, y manda PageView en cada pantalla (no en /admin).
// - Con sesión (web o app): guarda una vez por día las cookies _fbp/_fbc y el user agent, para que los eventos que
//   manda el servidor (alta, primera mascota, primera charla) se puedan cruzar con quien vio el anuncio.
// - En la app del celular no se carga el Pixel: solo se guarda el user agent.
// Montado una vez, en la raíz de la app.

// fbclid de la llegada, leído antes de que el router cambie la URL. Meta lo pide como fbc = fb.1.<ms>.<fbclid>.
const FBCLID = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("fbclid");
const CLAVE_FBC = "pawpal_fbc";
const CLAVE_GUARDADO = "pawpal_meta_guardado";

if (FBCLID && !isNative) {
  try {
    localStorage.setItem(CLAVE_FBC, `fb.1.${Date.now()}.${FBCLID.slice(0, 300)}`);
  } catch {}
}

function cookie(nombre: string): string | undefined {
  const m = document.cookie.match(new RegExp(`(?:^|; )${nombre}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}

function cargarPixel(id: string) {
  const w = window as any;
  if (w.fbq) return;
  // Snippet oficial de Meta, sin el <noscript>.
  const fbq: any = function (...args: any[]) {
    fbq.callMethod ? fbq.callMethod(...args) : fbq.queue.push(args);
  };
  w.fbq = fbq;
  if (!w._fbq) w._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  fbq("init", id);
}

export function MetaPixel() {
  const config = useQuery(api.metaPixel.config, {});
  const { isAuthenticated } = useConvexAuth();
  const guardar = useMutation(api.metaPixel.guardarNavegador);
  const { pathname } = useLocation();
  const ultimaRuta = useRef<string | null>(null);
  const pixelId = config?.pixelId ?? null;

  // PageView en cada pantalla (solo web, solo con Pixel cargado, nunca en el admin)
  useEffect(() => {
    if (isNative || !pixelId || pathname.startsWith("/admin")) return;
    if (ultimaRuta.current === pathname) return;
    ultimaRuta.current = pathname;
    cargarPixel(pixelId);
    (window as any).fbq?.("track", "PageView");
  }, [pixelId, pathname]);

  // Cookies y user agent a la cuenta, una vez por día y por navegador (espera 3 s a que el Pixel ponga _fbp)
  useEffect(() => {
    if (!isAuthenticated || !pixelId) return;
    const hoy = diaBA();
    try {
      if (localStorage.getItem(CLAVE_GUARDADO) === hoy) return;
    } catch {}
    const t = setTimeout(() => {
      let fbc: string | undefined;
      try {
        fbc = cookie("_fbc") ?? localStorage.getItem(CLAVE_FBC) ?? undefined;
      } catch {}
      guardar({ fbp: isNative ? undefined : cookie("_fbp"), fbc: isNative ? undefined : fbc, ua: navigator.userAgent })
        .then(() => {
          try {
            localStorage.setItem(CLAVE_GUARDADO, hoy);
          } catch {}
        })
        .catch(() => {});
    }, 3000);
    return () => clearTimeout(t);
  }, [isAuthenticated, pixelId, guardar]);

  return null;
}
