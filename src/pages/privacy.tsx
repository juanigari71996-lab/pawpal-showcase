import { Link } from "react-router";
import { PawLogo } from "@/components/shared/paw-logo";

// Ítem 23 (23/11): reescrita con lo que la app hace hoy (pago directo, comprobantes, DNI opcional, avisos, barrio,
// chats, tiendas y asistentes con IA). La lee PM antes del lunes. Sin razón social: el responsable es PawPal.
const h2 = "text-xl font-bold text-pp-text mb-3";
const h3 = "font-bold text-pp-text mb-2 mt-4";
const p = "text-pp-muted leading-relaxed";
const ul = "list-disc pl-6 text-pp-muted space-y-2 leading-relaxed";
const mail = (
  <a href="mailto:soporte@pawpal.lat" className="text-pp-green hover:underline">
    soporte@pawpal.lat
  </a>
);

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-pp-border bg-white sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 prose prose-gray">
        <h1 className="text-3xl font-extrabold text-pp-text mb-2">Política de Privacidad</h1>
        <p className="text-pp-muted text-sm mb-10">Última actualización: 10 de diciembre de 2026</p>

        <section className="mb-8">
          <h2 className={h2}>1. Quién es responsable</h2>
          <p className={p}>
            PawPal ("nosotros") es responsable de los datos personales que se cargan en la web pawpal.lat y en la app
            PawPal para Android y iPhone. Los tratamos según la Ley 25.326 de Protección de Datos Personales de
            Argentina y la Ley 18.331 de Uruguay. Para cualquier consulta sobre tus datos, escribinos a {mail}.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>2. Qué datos guardamos</h2>

          <h3 className={h3}>2.1 Tu cuenta</h3>
          <ul className={ul}>
            <li>Nombre, mail y, si lo cargás, teléfono, foto y ciudad.</li>
            <li>
              Tu contraseña la guardamos cifrada; nadie del equipo la puede ver. Si entrás con Google, recibimos de Google
              tu nombre, tu mail y tu foto.
            </li>
            <li>Si sos dueño: tus mascotas (nombre, tipo, raza, tamaño, foto, carácter y los datos de salud y cuidado que quieras contar) y, si lo cargás, un contacto de emergencia.</li>
            <li>Si sos cuidador: tu perfil (descripción, experiencia, servicios, precios, disponibilidad y fotos).</li>
          </ul>

          <h3 className={h3}>2.2 Pagos: lo que guardamos y quién lo ve</h3>
          <p className={`${p} mb-3`}>
            PawPal no recibe, no procesa y no guarda la plata de nadie: el dueño le paga directo al cuidador. Hoy PawPal
            no cobra comisión: el cuidador cobra el 100 %. Para que el pago sea fácil, guardamos:
          </p>
          <ul className={ul}>
            <li>
              <strong>Datos de cobro del cuidador</strong>, si los carga en Ganancias: alias, CBU o CVU, el nombre del
              titular, su link de pago de Mercado Pago, la dirección de su billetera USDT (y la red) y si acepta efectivo.
              En su perfil público solo se ve qué medios acepta. Los datos completos los ve el dueño de una reserva que
              el cuidador ya aceptó, en Mis reservas.
            </li>
            <li>
              <strong>Comprobantes de pago</strong> (foto o PDF) que sube el dueño. Los ven solo las dos partes de esa
              reserva y, si alguien nos pide ayuda con un problema de esa reserva, el equipo de PawPal.
            </li>
            <li>
              Si el cuidador marcó que recibió el pago, o que no le llegó, guardamos ese estado.
            </li>
          </ul>
          <p className={`${p} mt-3`}>
            No guardamos datos de tarjetas. Si pagás con el link de Mercado Pago del cuidador, el pago lo hace Mercado
            Pago con sus propias condiciones.
          </p>

          <h3 className={h3}>2.3 Verificación de identidad (opcional)</h3>
          <p className={p}>
            Cargar el DNI es opcional. Si lo hacés, guardamos una foto del frente y del dorso y una selfie para
            comprobar que sos vos; con eso tu perfil muestra la insignia de Verificado. Las fotos las ve solo el equipo
            que revisa la verificación y las borramos 30 días después de revisarlas (o antes, si borrás tu cuenta).
            Guardamos el resultado (verificado o no).
          </p>

          <h3 className={h3}>2.4 Ubicación</h3>
          <ul className={ul}>
            <li>
              Si sos dueño y elegís tu barrio (o tocás "Usar mi ubicación"), en tu cuenta guardamos solo el barrio (su
              punto central), nunca tu ubicación exacta. La usamos para mostrarte cuidadores cerca y recomendarte los de
              tu zona.
            </li>
            <li>
              Si sos cuidador, guardamos la zona donde ofrecés tus servicios. En Explorar y en tu perfil se ve tu barrio
              o ciudad y una distancia aproximada; tu ubicación se muestra redondeada (a cerca de 1 km), nunca tu
              dirección.
            </li>
            <li>Podés cambiar tu barrio o tu zona cuando quieras.</li>
          </ul>

          <h3 className={h3}>2.5 Mensajes, reservas y reseñas</h3>
          <ul className={ul}>
            <li>
              Los mensajes del chat, con lo que se manda desde ahí: el reporte del servicio (con foto, si la sumás) y el
              acuerdo de cuidado (horarios, llaves, emergencias y qué pasa si se cancela). Los ven las dos personas de la
              conversación. Si alguien reporta una conversación o nos pide ayuda con una reserva, el equipo puede
              revisarla. También guardamos a quién bloqueaste.
            </li>
            <li>Las reservas: quién, qué servicio, fechas, mascotas, precio y su estado.</li>
            <li>
              Las reseñas son públicas: se ven con tu nombre y la inicial de tu apellido, el nombre de tu mascota, la
              calificación y el texto.
            </li>
          </ul>

          <h3 className={h3}>2.6 Negocios y tiendas</h3>
          <p className={p}>
            Si registrás un negocio, guardamos los datos de la solicitud (nombre del negocio, rubro, dirección, contacto
            y lo que cargues) y, si lo aprobamos, su perfil público. Si el negocio carga productos, guardamos su nombre,
            foto, precio y descripción, que son públicos. Cuando alguien toca "Lo quiero", se abre un chat entre esa
            persona y el negocio, que guardamos como cualquier otro chat.
          </p>

          <h3 className={h3}>2.7 Avisos</h3>
          <p className={p}>
            Si aceptás las notificaciones en la app, guardamos un identificador de tu teléfono (token) para mandarte
            avisos de reservas y mensajes. Los avisos salen por Firebase Cloud Messaging, de Google. Podés apagarlos desde
            la configuración de tu teléfono. También te mandamos mails sobre tu cuenta y tus reservas.
          </p>

          <h3 className={h3}>2.8 Uso de la app</h3>
          <ul className={ul}>
            <li>
              De dónde llegaste la primera vez (por ejemplo, un afiche, un anuncio o Instagram), para saber qué campañas
              funcionan. Se guarda en tu navegador y, si creás una cuenta, en tu cuenta.
            </li>
            <li>
              Si abriste PawPal desde el link del perfil de un cuidador o de un negocio, de qué perfil fue; si no, a qué
              cuidador o negocio le escribiste o le reservaste primero. Es para sumarle puntos en la competencia «Premium
              gratis». Lo ve solo el equipo de PawPal: el cuidador o el negocio ve cuántos puntos suma, no tus datos.
            </li>
            <li>La última vez que abriste la app con tu sesión, para contar cuánta gente usa PawPal cada semana.</li>
            <li>
              En tu teléfono o navegador guardamos tu sesión y algunas preferencias (modo cliente o cuidador, barrio
              elegido, avisos que ya viste).
            </li>
            <li>
              Nuestros proveedores de hosting registran datos técnicos de cada conexión (como la dirección IP y el tipo de
              dispositivo) para que el servicio funcione y sea seguro.
            </li>
          </ul>
          <h3 className={h3}>2.9 Pixel de Meta y medición de anuncios</h3>
          <p className={p}>
            Para saber si nuestros anuncios en Instagram y Facebook traen gente que de verdad usa PawPal, usamos el Pixel
            de Meta en la web y su API de conversiones. En la web, el Pixel guarda cookies de Meta (_fbp y, si llegaste
            desde un anuncio, _fbc) y le avisa a Meta qué páginas abrís. Cuando creás tu cuenta, cargás tu primera mascota
            o le escribís por primera vez a un cuidador, le avisamos a Meta ese evento con tu mail y tu número de cuenta
            cifrados (no se pueden leer), esas cookies y el tipo de navegador o teléfono. Nunca le mandamos tu nombre, tus
            mensajes ni los datos de tu mascota. Las cookies y el tipo de navegador se borran cuando borrás tu cuenta o
            a los 90 días sin uso. Podés limitar el uso de esta información para anuncios en la configuración de
            anuncios de tu cuenta de Meta, o bloquear las cookies de terceros en tu navegador.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>3. Para qué los usamos</h2>
          <ul className={ul}>
            <li>Para que la app funcione: tu cuenta, Explorar, el chat, las reservas, los pagos directos y las reseñas.</li>
            <li>Para mandarte avisos y mails sobre tu cuenta, tus reservas y tus mensajes.</li>
            <li>Para la insignia de Verificado, si cargás tu DNI.</li>
            <li>Para ayudarte cuando nos escribís y para revisar reportes y problemas con una reserva.</li>
            <li>Para cuidar la comunidad: frenar abusos, cuentas falsas y fraudes.</li>
            <li>Para entender cómo se usa PawPal y mejorarla, con números generales.</li>
            <li>Para cumplir con la ley.</li>
          </ul>
          <p className={`${p} mt-3`}>
            No vendemos ni alquilamos tus datos. Solo los usamos para medir los anuncios de PawPal, como dice el punto 2.9.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>4. Quién más los ve</h2>
          <ul className={ul}>
            <li>
              <strong>Otros usuarios:</strong> lo que es público (perfil de cuidador, perfil y productos de negocios,
              reseñas) y, con quien chateás o tenés una reserva, lo que hace falta para coordinar (nombre, foto, mascotas
              de la reserva, mensajes y, para el dueño, los datos de cobro del cuidador).
            </li>
            <li>
              <strong>Proveedores que usamos para dar el servicio</strong>, solo para eso:
              <ul className="list-disc pl-6 mt-2 space-y-1">
                <li><strong>Convex</strong>: base de datos y archivos (cuentas, reservas, mensajes, fotos y comprobantes).</li>
                <li><strong>Vercel</strong>: la web.</li>
                <li><strong>Google</strong>: el ingreso con Google y los avisos al teléfono (Firebase Cloud Messaging).</li>
                <li><strong>Resend</strong>: el envío de mails.</li>
                <li><strong>Anthropic</strong>: la inteligencia artificial de los asistentes automáticos (ver punto 5).</li>
                <li>
                  <strong>Meta</strong>: los mensajes que nos mandás por Instagram o WhatsApp pasan por Meta, y el Pixel y
                  los eventos de medición de anuncios del punto 2.9.
                </li>
                <li>
                  <strong>OpenStreetMap, Google Fonts y Fontshare</strong>: los mapas y las tipografías. Tu navegador los
                  baja de sus servidores, que ven tu dirección IP y, en el caso de los mapas, la zona que mirás.
                </li>
              </ul>
            </li>
            <li>
              <strong>Autoridades:</strong> si la ley, un juez o una autoridad competente nos lo exige.
            </li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>5. Asistentes automáticos</h2>
          <p className={p}>
            Algunas respuestas las da un asistente con inteligencia artificial (Claude, de Anthropic) que se presenta
            como automático: en Ayuda (los tickets de soporte), en el formulario de comentarios y en los mensajes que nos
            mandás por Instagram y WhatsApp. Para responder, le mandamos a Anthropic el texto de tu mensaje, la
            conversación reciente y, en Ayuda, los datos de tu cuenta que hacen falta para entender tu consulta (por
            ejemplo, el estado de una reserva). De Instagram y WhatsApp guardamos los mensajes, tu usuario o tu número y
            tu identificador, solo para responderte y mejorar el servicio. Cuando el asistente no puede ayudarte, la
            consulta pasa a una persona del equipo. Si querés que borremos esos mensajes, escribinos a {mail}.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>6. Cuánto tiempo los guardamos y cómo borrar tu cuenta</h2>
          <p className={`${p} mb-3`}>
            Guardamos tus datos mientras tengas la cuenta. Podés borrarla cuando quieras desde tu perfil. En ese momento:
          </p>
          <ul className={ul}>
            <li>
              Borramos tus mascotas y sus fotos, tu perfil de cuidador y sus servicios, tus favoritos, tus avisos, los
              tokens de tu teléfono, las fotos de tu DNI, tus solicitudes de negocio y tu contacto de emergencia.
            </li>
            <li>
              Tu cuenta queda como "Usuario eliminado": sin nombre, mail, teléfono, foto, ciudad ni ubicación, y ya no se
              puede entrar a ella.
            </li>
            <li>
              Quedan, sin tus datos de cuenta, las reservas (con sus comprobantes) y las reseñas, porque son también de
              la otra persona; y los mensajes que mandaste, que siguen en el chat de quien los recibió.
            </li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={h2}>7. Tus derechos</h2>
          <p className={`${p} mb-3`}>Podés pedirnos en cualquier momento:</p>
          <ul className={ul}>
            <li>Ver qué datos tuyos tenemos.</li>
            <li>Corregir los que estén mal (la mayoría los podés cambiar vos desde tu perfil).</li>
            <li>Borrarlos, salvo lo que la ley nos obligue a guardar.</li>
            <li>Que no te mandemos novedades de PawPal.</li>
            <li>Una copia de tus datos.</li>
          </ul>
          <p className={`${p} mt-3`}>
            Escribinos a {mail} desde el mail de tu cuenta y contanos qué necesitás. Te respondemos dentro de los plazos
            de la ley (en Argentina, 10 días corridos para ver tus datos y 5 días hábiles para corregirlos o borrarlos).
            En Argentina también podés reclamar ante la Agencia de Acceso a la Información Pública y, en Uruguay, ante la
            Unidad Reguladora y de Control de Datos Personales.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>8. Seguridad</h2>
          <p className={p}>
            Los datos viajan cifrados (HTTPS) y se guardan en los servidores de nuestros proveedores. Dentro del equipo,
            solo quien lo necesita para su tarea puede ver datos personales (por ejemplo, quien revisa una verificación o
            un reporte). Aun así, ningún sistema es infalible.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>9. Menores de edad</h2>
          <p className={p}>
            PawPal es para personas mayores de 18 años. Si sabés de una cuenta de un menor, escribinos a {mail} y la
            borramos.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={h2}>10. Cambios en esta política</h2>
          <p className={p}>
            Si cambiamos algo importante, te avisamos por mail o en la app antes de que empiece a valer. La fecha de
            arriba dice cuándo se actualizó por última vez.
          </p>
        </section>

        <div className="border-t border-pp-border pt-8 mt-12 flex flex-wrap gap-4 text-sm">
          <Link to="/terms" className="text-pp-green hover:underline">Términos y Condiciones</Link>
          <Link to="/cancellation-policy" className="text-pp-green hover:underline">Política de Cancelación</Link>
          <Link to="/" className="text-pp-muted hover:text-pp-green">Volver al inicio</Link>
        </div>
      </main>
    </div>
  );
}
