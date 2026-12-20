import { StrictMode, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  createBrowserRouter,
  RouterProvider,
} from "react-router";
import { ErrorBoundary } from '@/components/error/boundary';
import { RouteErrorBoundary } from '@/components/error/route-error-boundary';
import { HomePage } from '@/pages/home'
import { Navigate } from 'react-router'
import OwnerDashboardPage from '@/pages/owner/dashboard'
import BienvenidoPage from '@/pages/bienvenido'
import '@/index.css'

import { Toaster } from 'sonner'
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react"
import { AuthGuard } from '@/components/auth/auth-guard';
import { CurrencyProvider } from '@/lib/currency-context';
import { Outlet, ScrollRestoration } from 'react-router';
import { StaleLoginCleaner } from '@/components/auth/stale-login-cleaner';
import { initNativePlugins } from '@/lib/native-init';
import { initPushNotifications } from '@/lib/push-notifications';
import { PedirUbicacion } from '@/components/shared/pedir-ubicacion';
import { PedirNotificaciones } from '@/components/shared/pedir-notificaciones';
import { OrigenEnCuenta } from '@/components/auth/origen-en-cuenta';
import { UbicacionEnCuenta } from '@/components/shared/ubicacion-en-cuenta';
import { OrigenLlegada } from '@/components/auth/origen-llegada';
import { EntradaEnCuenta } from '@/components/auth/entrada-en-cuenta';
import { TraidoPorEnCuenta } from '@/components/auth/traido-por';
import { PantallaCargando } from '@/components/shared/pantalla-cargando';
import { MetaPixel } from '@/components/shared/meta-pixel';

// Cada pantalla baja su propio pedazo de JS recién cuando se abre (23/11, ítem 20 / VELOCIDAD-1): antes toda la app
// viajaba en un solo archivo de ~620 KB y la primera visita quedaba en blanco 4–5 s. Entrada, Explorar y Bienvenido
// (donde llega casi todo el mundo) siguen en el archivo principal. El router espera el pedazo antes de cambiar de
// pantalla, así que la anterior queda a la vista mientras baja y la vuelta atrás conserva el lugar.
function pantalla(cargar: () => Promise<{ default: ComponentType<any> }>, envolver?: (p: ReactNode) => ReactNode) {
  return async () => {
    const { default: Pantalla } = await cargar();
    return { element: envolver ? envolver(<Pantalla />) : <Pantalla /> };
  };
}

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL)

// Initialize native plugins (no-ops on web)
initNativePlugins(convex);
initPushNotifications(convex);

// Handle module load failures (e.g., after deployment with stale chunks)
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  window.location.reload();
});

function AppLayout() {
  return (
    <>
      <StaleLoginCleaner />
      <OrigenLlegada />
      <OrigenEnCuenta />
      <TraidoPorEnCuenta />
      <UbicacionEnCuenta />
      <EntradaEnCuenta />
      <MetaPixel />
      <Outlet />
      {/* First open: where to look for sitters (location or barrio). After login: notifications (own sheet first, banner if they're off), in the app */}
      <PedirUbicacion />
      <PedirNotificaciones />
      {/* Cada pantalla nueva abre desde arriba; al volver, donde estaba (23/11, DUENO-7: el perfil abría por la mitad) */}
      <ScrollRestoration />
    </>
  );
}

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    // Mientras baja el pedazo de la primera pantalla: el mismo logo que pinta index.html
    hydrateFallbackElement: <PantallaCargando />,
    errorElement: <RouteErrorBoundary />,
    children: [
  {
    path: "/",
    element: <HomePage />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    // The long marketing landing, moved off "/" so the entry screen stays simple
    path: "/conoce-pawpal",
    lazy: pantalla(() => import("@/pages/landing")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/login",
    lazy: pantalla(() => import("@/pages/auth/login")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/signup/owner",
    lazy: pantalla(() => import("@/pages/auth/owner-signup")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/signup/sitter",
    lazy: pantalla(() => import("@/pages/auth/sitter-signup")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/forgot-password",
    lazy: pantalla(() => import("@/pages/auth/forgot-password")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/reset-password",
    lazy: pantalla(() => import("@/pages/auth/reset-password")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/search",
    lazy: pantalla(() => import("@/pages/search")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Tiendas tipo Mercado Libre (PM 18/11): buscar productos en todas las tiendas
    path: "/tiendas",
    lazy: pantalla(() => import("@/pages/tiendas")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/cuidadores",
    element: <Navigate to="/search" replace />,
  },
  {
    path: "/como-funciona",
    lazy: pantalla(() => import("@/pages/como-funciona")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/seguridad",
    lazy: pantalla(() => import("@/pages/seguridad")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/convertite-en-cuidador",
    element: <Navigate to="/become-sitter" replace />,
  },
  {
    path: "/sitter/:id",
    lazy: pantalla(() => import("@/pages/sitter-profile")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Explorar is public: anyone can browse sitters without an account
    path: "/explorar",
    element: <OwnerDashboardPage />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/perfil",
    lazy: pantalla(() => import("@/pages/perfil"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/dashboard",
    element: <Navigate to="/explorar" replace />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/pets",
    lazy: pantalla(() => import("@/pages/owner/pets"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/bookings",
    lazy: pantalla(() => import("@/pages/owner/bookings"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/favorites",
    lazy: pantalla(() => import("@/pages/owner/favorites"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/profile",
    lazy: pantalla(() => import("@/pages/owner/profile"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/request-service",
    lazy: pantalla(() => import("@/pages/owner/request-service"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Público: la reserva se arma sin cuenta y se pide entrar recién al confirmar (rediseño UI 11/2026)
    path: "/book/:sitterId",
    lazy: pantalla(() => import("@/pages/booking/new")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/booking/success",
    lazy: pantalla(() => import("@/pages/booking/success"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/booking/payment-failed",
    lazy: pantalla(() => import("@/pages/booking/payment-failed"), (p) => <AuthGuard allowedRoles={["owner"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/dashboard",
    lazy: pantalla(() => import("@/pages/sitter/dashboard"), (p) => <AuthGuard allowedRoles={["sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/bookings",
    lazy: pantalla(() => import("@/pages/sitter/bookings"), (p) => <AuthGuard allowedRoles={["sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/availability",
    lazy: pantalla(() => import("@/pages/sitter/availability"), (p) => <AuthGuard allowedRoles={["sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/services",
    lazy: pantalla(() => import("@/pages/sitter/services"), (p) => <AuthGuard allowedRoles={["sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/earnings",
    lazy: pantalla(() => import("@/pages/sitter/earnings"), (p) => <AuthGuard allowedRoles={["sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/profile",
    lazy: pantalla(() => import("@/pages/sitter/profile"), (p) => <AuthGuard allowedRoles={["sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/messages",
    lazy: pantalla(() => import("@/pages/messages/index"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/messages/:threadId",
    lazy: pantalla(() => import("@/pages/messages/chat"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/reviews/write/:bookingId",
    lazy: pantalla(() => import("@/pages/reviews/write"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/sitter/:id/reviews",
    lazy: pantalla(() => import("@/pages/reviews/sitter-reviews")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/become-sitter",
    lazy: pantalla(() => import("@/pages/become-sitter")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/become-owner",
    lazy: pantalla(() => import("@/pages/become-owner")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/become-business",
    lazy: pantalla(() => import("@/pages/become-business"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/business/dashboard",
    lazy: pantalla(() => import("@/pages/business/dashboard"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/business/bookings",
    lazy: pantalla(() => import("@/pages/business/bookings"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/business/profile",
    lazy: pantalla(() => import("@/pages/business/profile"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // "Mis publicaciones" del negocio (PM 18/11): servicios y productos. /business/productos queda por los links viejos.
    path: "/business/publicaciones",
    lazy: pantalla(() => import("@/pages/business/productos"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Tienda fase 1 (23/11): "Mis productos" del negocio
    path: "/business/productos",
    lazy: pantalla(() => import("@/pages/business/productos"), (p) => <AuthGuard>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/business/:businessId",
    lazy: pantalla(() => import("@/pages/business-profile")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/owner/support",
    lazy: pantalla(() => import("@/pages/owner/support"), (p) => <AuthGuard allowedRoles={["owner", "sitter"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/ref/:code",
    lazy: pantalla(() => import("@/pages/referral")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/terms",
    lazy: pantalla(() => import("@/pages/terms")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/privacy",
    lazy: pantalla(() => import("@/pages/privacy")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/cancellation-policy",
    lazy: pantalla(() => import("@/pages/cancellation-policy")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/eliminar-cuenta",
    lazy: pantalla(() => import("@/pages/eliminar-cuenta")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/help",
    lazy: pantalla(() => import("@/pages/help")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Termina lo que se quiso hacer sin cuenta en un perfil (escribirle o guardarlo) después de crear la cuenta (23/11)
    path: "/continuar",
    lazy: pantalla(() => import("@/pages/continuar")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/admin",
    lazy: pantalla(() => import("@/components/admin/admin-layout").then((m) => ({ default: m.AdminLayout })), (p) => <AuthGuard allowedRoles={["admin"]}>{p}</AuthGuard>),
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, lazy: pantalla(() => import("@/pages/admin/dashboard")) },
      { path: "users", lazy: pantalla(() => import("@/pages/admin/users")) },
      { path: "bookings", lazy: pantalla(() => import("@/pages/admin/bookings")) },
      { path: "payments", lazy: pantalla(() => import("@/pages/admin/payments")) },
      { path: "reviews", lazy: pantalla(() => import("@/pages/admin/reviews")) },
      { path: "settings", lazy: pantalla(() => import("@/pages/admin/settings")) },
      { path: "support", lazy: pantalla(() => import("@/pages/admin/support")) },
      { path: "businesses", lazy: pantalla(() => import("@/pages/admin/businesses")) },
      { path: "feedback", lazy: pantalla(() => import("@/pages/admin/feedback")) },
      { path: "badges", lazy: pantalla(() => import("@/pages/admin/badges")) },
      { path: "reports", lazy: pantalla(() => import("@/pages/admin/reports")) },
      { path: "aliados", lazy: pantalla(() => import("@/pages/admin/aliados")) },
      { path: "competencia", lazy: pantalla(() => import("@/pages/admin/competencia")) },
      { path: "concurso", lazy: pantalla(() => import("@/pages/admin/concurso")) },
    ]
  },
  {
    path: "/bienvenido",
    element: <BienvenidoPage />,
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Bases y condiciones de la competencia "Premium gratis" (26/11 al 6/12/2026, convex/competencia.ts)
    path: "/competencia",
    lazy: pantalla(() => import("@/pages/competencia")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // La mascota del verano (21/12 al 31/1, convex/mascotaVerano.ts): qué es, ranking y bases
    path: "/concurso",
    lazy: pantalla(() => import("@/pages/concurso")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // La página de cada mascota anotada, la que se comparte por WhatsApp
    path: "/m/:id",
    lazy: pantalla(() => import("@/pages/mascota-verano")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    // Aliados PawPal (web y app): pawpal.lat/aliados#<slug>
    path: "/aliados",
    lazy: pantalla(() => import("@/pages/aliados")),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "*",
    lazy: pantalla(() => import("@/pages/not-found")),
    errorElement: <RouteErrorBoundary />,
  },
    ] // end AppLayout children
  },
]);

// Signal to parent frame that app is ready
const notifyParentReady = () => {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'preview-ready', url: location.href }, '*')
  }
}

// Do not touch this code
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConvexAuthProvider client={convex}>
      <CurrencyProvider>
        <ErrorBoundary>
          <RouterProvider router={router} />
        </ErrorBoundary>
        <Toaster containerAriaLabel="Avisos" />
      </CurrencyProvider>
    </ConvexAuthProvider>
  </StrictMode>,
)

// Notify after initial render completes (with fallbacks)
if ('requestIdleCallback' in window) {
  window.requestIdleCallback(notifyParentReady)
} else {
  setTimeout(notifyParentReady, 0)
}
// Also notify on load as backup in case idle callback is delayed
window.addEventListener('load', notifyParentReady, { once: true })
   
