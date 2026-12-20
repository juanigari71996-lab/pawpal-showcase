import { Link } from "react-router";
import { PawLogo } from "@/components/shared/paw-logo";

// Ítem 23 (23/11): reescritos con lo que la app hace hoy (pago directo, sin comisión, DNI opcional, reseñas, chat).
// El punto de tiendas de negocios es el de la tienda (23/11), sin cambios. Los lee PM antes del lunes.
const h2 = "text-xl font-bold text-pp-text mb-3";
const p = "text-pp-muted leading-relaxed";
const ul = "list-disc pl-6 text-pp-muted space-y-2 leading-relaxed";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-pp-border bg-white sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 prose prose-gray">
        <h1 className="text-3xl font-extrabold text-pp-text mb-2">Términos y Condiciones</h1>
        <p className="text-pp-muted text-sm mb-10">Última actualización: 23 de noviembre de 2026</p>

        <section className="mb-8">
          <h2 className={h2}>1. Aceptación</h2>
          <p className={p}>
            Estos términos valen para la web pawpal.lat y la app PawPal (el "Servicio"). Al crear una cuenta o usar el
            Servicio, los aceptás. Si no estás de acuerdo, no uses PawPal. Si los cambiamos, te avisamos por mail o en la
            app antes de que empiecen a valer.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>2. Qué es PawPal</h2>
          <p className={`${p} mb-3`}>
            PawPal conecta a dueños de mascotas ("Dueños") con cuidadores independientes ("Cuidadores") y con negocios
            para mascotas, en Argentina y Uruguay. En PawPal podés buscar, chatear, reservar, coordinar el pago y dejar
            reseñas.
          </p>
          <p className={p}>
            PawPal no presta el servicio de cuidado: lo presta el Cuidador, que trabaja por su cuenta y no es empleado de
            PawPal. PawPal tampoco recibe ni maneja la plata de las reservas (ver punto 5).
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>3. Tu cuenta</h2>
          <ul className={ul}>
            <li>Los datos que cargás tienen que ser reales y estar al día.</li>
            <li>Cuidá tu contraseña: lo que se haga desde tu cuenta es responsabilidad tuya.</li>
            <li>Tenés que ser mayor de 18 años para crear una cuenta.</li>
            <li>Podés borrar tu cuenta cuando quieras desde tu perfil.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>4. Verificación de identidad</h2>
          <p className={p}>
            Cargar el DNI es opcional. Si lo cargás y lo aprobamos, tu perfil muestra la insignia de Verificado: quiere
            decir que comprobamos que el DNI y la selfie son de la misma persona que tiene la cuenta. No es un
            antecedente ni una garantía sobre cómo trabaja o se comporta esa persona.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>5. Reservas, pagos y tiendas</h2>
          <p className={`${p} mb-3`}>
            <strong className="text-pp-text">Reservas.</strong> El Dueño manda una solicitud y el Cuidador la acepta o
            la rechaza desde la app. Si no responde, la solicitud vence cuando llega la fecha del servicio. Cuando el
            Cuidador marca el servicio como terminado, el Dueño lo confirma o avisa si hubo un problema.
          </p>
          <p className={`${p} mb-3`}>
            <strong className="text-pp-text">Pagos.</strong> El Dueño le paga directo al Cuidador, con los medios que el
            Cuidador cargó (alias, CBU o CVU, su link de Mercado Pago o su billetera USDT) o en efectivo, como lo
            acuerden. Cuando paga desde la app, el Dueño adjunta el comprobante y el Cuidador marca si lo recibió. PawPal
            no recibe la plata, no la retiene y no hace devoluciones: las devoluciones se acuerdan entre las partes. Hoy
            PawPal no cobra comisión: el Cuidador cobra el 100 %. Si algún día cobramos algo, te avisamos antes.
          </p>
          <p className={`${p} mb-3`}>
            Cada pago queda sujeto a las condiciones de quien lo procesa (tu banco, tu billetera o Mercado Pago). Los
            pagos en USDT no se pueden revertir: revisá la dirección y la red antes de mandar.
          </p>
          <p className={`${p} mb-3`}>
            Te recomendamos dejar por escrito en el chat lo que acuerden (horarios, llaves, pago y qué pasa si se
            cancela); para eso está "Armar acuerdo" en el chat de la reserva.
          </p>
          <p className={p}>
            <strong className="text-pp-text">Tiendas de negocios.</strong> Los negocios verificados pueden mostrar productos
            con foto y precio. Al tocar "Lo quiero", PawPal abre un chat con el negocio: el precio final, el pago, la
            entrega o el retiro, los cambios y las devoluciones se acuerdan directamente entre el comprador y el negocio.
            PawPal no vende los productos, no cobra comisión, no procesa pagos y no es responsable por su calidad, stock
            ni entrega. Cada negocio es responsable de que lo que publica sea real, legal y esté disponible. PawPal puede
            ocultar productos o tiendas que no cumplan estos términos. Publicar productos es gratis hasta el 31 de
            diciembre de 2026.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>6. Cancelaciones</h2>
          <p className={p}>
            Las cancelaciones siguen la{" "}
            <Link to="/cancellation-policy" className="text-pp-green hover:underline font-medium">
              Política de Cancelación
            </Link>
            . Si ya hubo un pago, la devolución la acuerdan el Dueño y el Cuidador; PawPal no maneja esa plata.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>7. Reseñas</h2>
          <ul className={ul}>
            <li>
              Después del servicio, el Dueño y el Cuidador pueden dejarse una reseña. El Dueño califica cuando adjuntó el
              comprobante de pago o el Cuidador marcó que lo recibió.
            </li>
            <li>
              La reseña del Dueño se publica en el momento. La del Cuidador sobre el Dueño se publica cuando los dos
              dejaron la suya, o a los 14 días.
            </li>
            <li>Tienen que ser sobre un servicio real y contar tu experiencia con respeto.</li>
            <li>PawPal puede ocultar reseñas falsas, ofensivas o que expongan datos personales.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>8. Si algo sale mal</h2>
          <p className={`${p} mb-3`}>
            Si algo sale mal, escribinos desde Ayuda: te respondemos en el día y te ayudamos a resolverlo con el cuidador.
            Podemos mediar entre las partes, pero la solución final depende de ellas, y PawPal no devuelve ni cubre
            dinero.
          </p>
          <p className={p}>
            PawPal no es responsable por daños, lesiones o pérdidas que ocurran durante un servicio, porque lo presta el
            Cuidador de forma independiente. Te recomendamos conocerse por el chat antes del primer servicio y, si podés,
            contratar un seguro para tu mascota. El Servicio se ofrece tal como está: puede tener errores o
            interrupciones.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>9. Cómo usar PawPal</h2>
          <ul className={ul}>
            <li>No uses PawPal para nada ilegal ni ajeno al cuidado de mascotas.</li>
            <li>No publiques información falsa ni datos de otras personas sin su permiso.</li>
            <li>Tratá a los demás con respeto: nada de acoso, amenazas ni discriminación.</li>
            <li>No intentes entrar a cuentas o datos ajenos.</li>
            <li>Si alguien no cumple, reportalo desde el chat o escribinos desde Ayuda. También podés bloquearlo.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>10. Lo que subís y lo que es de PawPal</h2>
          <p className={`${p} mb-3`}>
            Las fotos y textos que subís siguen siendo tuyos. Nos permitís mostrarlos dentro de PawPal mientras estén
            publicados, y tenés que tener derecho a subirlos.
          </p>
          <p className={p}>
            La marca, el logo, el diseño y el software de PawPal son de PawPal y no se pueden copiar sin permiso.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>11. Privacidad</h2>
          <p className={p}>
            Cómo tratamos tus datos está en la{" "}
            <Link to="/privacy" className="text-pp-green hover:underline font-medium">
              Política de Privacidad
            </Link>
            , que es parte de estos términos.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>12. Suspensión y baja</h2>
          <p className={p}>
            Podemos suspender o dar de baja una cuenta que no cumpla estos términos o que ponga en riesgo a otras personas
            o a sus mascotas. Vos podés borrar tu cuenta cuando quieras desde tu perfil. Lo que hayas acordado con otra
            persona (por ejemplo, un pago pendiente) sigue valiendo aunque borres la cuenta.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>13. Ley aplicable</h2>
          <p className={p}>
            Si vivís en Argentina, estos términos se rigen por las leyes de la República Argentina y cualquier disputa va a
            los tribunales ordinarios de la Ciudad Autónoma de Buenos Aires. Si vivís en Uruguay, se rigen por las leyes de
            la República Oriental del Uruguay y la disputa va a los tribunales de Montevideo. En los dos casos, si la ley
            de defensa del consumidor de tu país (Ley 24.240 en Argentina, Ley 17.250 en Uruguay) te da derecho a reclamar
            en otro lugar, podés hacerlo.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>14. Contacto</h2>
          <p className={p}>
            Para cualquier consulta sobre estos términos, escribinos a{" "}
            <a href="mailto:soporte@pawpal.lat" className="text-pp-green hover:underline">
              soporte@pawpal.lat
            </a>
            .
          </p>
        </section>

        <div className="border-t border-pp-border pt-8 mt-12 flex flex-wrap gap-4 text-sm">
          <Link to="/privacy" className="text-pp-green hover:underline">Política de Privacidad</Link>
          <Link to="/cancellation-policy" className="text-pp-green hover:underline">Política de Cancelación</Link>
          <Link to="/" className="text-pp-muted hover:text-pp-green">Volver al inicio</Link>
        </div>
      </main>
    </div>
  );
}
