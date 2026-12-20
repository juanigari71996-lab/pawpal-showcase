import { Link } from "react-router";
import { PawLogo } from "@/components/shared/paw-logo";

// Bases y condiciones de la competencia "Premium gratis" (Finanzas, decisión de PM 24/11/2026; reglas en
// convex/competencia.ts). PM (24/11 18:17 UTC): tiene que quedar explícito que a los ganadores no se les cobra nada.
const h2 = "text-xl font-bold text-pp-text mb-3";
const p = "text-pp-muted leading-relaxed";
const ul = "list-disc pl-6 text-pp-muted space-y-2 leading-relaxed";

export default function CompetenciaPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-pp-border bg-white sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-extrabold text-pp-text mb-2">Concurso navideño: Premium gratis por 2 meses</h1>
        <p className="text-pp-muted text-sm mb-8">Bases y condiciones · del 26/11 al 24/12/2026</p>

        <div className="rounded-2xl border border-pp-border bg-pp-bg p-5 mb-10">
          <p className="text-pp-text font-semibold mb-1">Es gratis de verdad</p>
          <p className={p}>
            No te pedimos tarjeta ni te cobramos nada, ni ahora ni cuando termina. El premio se apaga solo el 25/2/2027. A
            mediados de febrero te avisamos y, si querés seguir, decidís vos. Si no hacés nada, no pasa nada.
          </p>
        </div>

        <section className="mb-8">
          <h2 className={h2}>1. Qué se gana</h2>
          <ul className={ul}>
            <li>
              <strong>Los 20 cuidadores con más puntos</strong> ganan <strong>Destacado</strong>: aparecen arriba en
              Explorar en su barrio, con la insignia de Destacado, del 25/12/2026 al 25/2/2027. Si en un mismo barrio ganan
              más de 3, se turnan los lugares de arriba.
            </li>
            <li>
              <strong>Los 10 negocios con más puntos</strong> ganan <strong>Negocio Premium</strong>: un banner fijo en su
              barrio, del 25/12/2026 al 25/2/2027.
            </li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>2. Quiénes participan</h2>
          <ul className={ul}>
            <li>
              Cuidadores con foto y al menos un servicio con precio. El DNI no es obligatorio: si está aprobado, suma 10
              puntos. Lo subís desde tu perfil.
            </li>
            <li>Negocios aprobados en PawPal (pet shops, guarderías, veterinarias y aliados).</li>
            <li>No hace falta pagar ni comprar nada para participar.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>3. Cómo se suman puntos (cuidadores)</h2>
          <ul className={ul}>
            <li>
              <strong>10 puntos</strong> por cada dueño nuevo que traés: se registra en PawPal (en la app o en la web),
              carga a su mascota y te escribe o te pide una reserva a vos primero. Mandale el link de tu perfil: lo copiás
              con el botón Compartir de tu panel.
            </li>
            <li><strong>5 puntos</strong> por cada reseña que recibas en el período.</li>
            <li>
              <strong>5 puntos</strong> por cada día en que subas una historia de Instagram que mencione a @pawpal.lat:
              suma una por día, todos los días que quieras. Para que la contemos, mencionanos: el equipo de PawPal las carga
              a mano.
            </li>
            <li>
              <strong>5 puntos</strong> si tu perfil está completo: foto, descripción, zona, un servicio con precio y los
              días que estás disponible.
            </li>
            <li><strong>10 puntos</strong> si tu DNI está aprobado al 24/12. Lo subís desde tu perfil.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>4. Cómo se suman puntos (negocios)</h2>
          <ul className={ul}>
            <li>
              <strong>10 puntos</strong> por cada dueño nuevo que traés: se registra en PawPal (en la app o en la web),
              carga a su mascota y te escribe o te pide una reserva a vos primero. Tu link es el de tu perfil público: lo
              abrís desde tu panel con «Ver perfil público».
            </li>
            <li><strong>2 puntos</strong> por cada producto cargado en tu tienda, hasta 10 puntos.</li>
            <li>
              <strong>5 puntos</strong> por cada día en que subas una historia de Instagram que mencione a @pawpal.lat
              (una por día, todos los días que quieras).
            </li>
            <li><strong>5 puntos</strong> por una foto del afiche de PawPal en tu local, mandada por Instagram o por mail.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>5. Cómo se cuenta</h2>
          <ul className={ul}>
            <li>Cuenta lo que pasa entre el 26/11/2026 a las 00:00 y el 24/12/2026 a las 23:59, hora de Buenos Aires.</li>
            <li>Estiramos el concurso hasta el 24/12: todo lo que sumaste antes sigue contando.</li>
            <li>
              Un dueño cuenta una sola vez y solo si carga a su mascota. Cuenta para el perfil cuyo link abrió primero en
              la web; si no abrió ninguno (por ejemplo, se registró directo en la app), para el primer cuidador o negocio
              al que le escribió o le pidió una reserva en sus primeros 7 días.
            </li>
            <li>
              Con los mismos puntos, gana quien llegó primero a ese puntaje. Si siguen empatados, gana quien completó
              antes su perfil y, después, la cuenta más antigua.
            </li>
            <li>
              Las cuentas que no sean de personas reales, o los puntos que se consigan con trampa, no cuentan. Si vemos
              algo así, podemos descontar esos puntos.
            </li>
            <li>Cada lunes te avisamos en la app cuántos puntos tenés y en qué puesto vas.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>6. Ganadores</h2>
          <p className={p}>
            El 25/12/2026 avisamos a los ganadores en la app y por mail, y el premio empieza ese mismo día. El premio es
            personal: no se cambia por plata ni se pasa a otra cuenta. Termina solo el 25/2/2027, sin ningún cobro.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>7. Lo demás</h2>
          <p className={p}>
            Valen los <Link to="/terms" className="text-pp-green underline">Términos y Condiciones</Link> y la{" "}
            <Link to="/privacy" className="text-pp-green underline">Política de Privacidad</Link> de PawPal. ¿Dudas? Escribinos
            a <a href="mailto:soporte@pawpal.lat" className="text-pp-green underline">soporte@pawpal.lat</a>.
          </p>
        </section>
      </main>
    </div>
  );
}
