import { Link } from "react-router";
import { PawLogo } from "@/components/shared/paw-logo";

export default function CancellationPolicyPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-pp-border bg-white sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 prose prose-gray">
        <h1 className="text-3xl font-extrabold text-pp-text mb-2">Política de Cancelación</h1>
        <p className="text-pp-muted text-sm mb-10">Última actualización: 23 de noviembre de 2026</p>

        <div className="bg-pp-mint border border-pp-border rounded-2xl p-5 mb-10">
          <p className="text-pp-text font-semibold text-sm leading-relaxed">
            Resumen: PawPal facilita la conexión entre dueños y cuidadores, pero no gestiona pagos ni reembolsos directamente.
            Las cancelaciones deben coordinarse entre las partes involucradas.
          </p>
        </div>

        <section className="mb-8">
          <h2 className="text-xl font-bold text-pp-text mb-4">Modelo de la plataforma</h2>
          <p className="text-pp-muted leading-relaxed mb-3">
            PawPal es una plataforma de conexión. El dueño le paga directo al cuidador: por transferencia al
            alias, CBU o CVU del cuidador, con su link de Mercado Pago, en USDT o en efectivo, como lo acuerden.
            PawPal no recibe la plata, no actúa como intermediario en los pagos ni retiene fondos.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-bold text-pp-text mb-4">Cancelación de reservas</h2>
          <p className="text-pp-muted leading-relaxed mb-3">
            Tanto dueños como cuidadores pueden cancelar reservas pendientes o aceptadas desde la sección
            "Mis reservas". Recomendamos:
          </p>
          <ul className="list-disc pl-6 text-pp-muted space-y-2 leading-relaxed">
            <li>Cancelar con la mayor anticipación posible para que la otra parte pueda reorganizarse.</li>
            <li>Comunicar la cancelación por la mensajería de PawPal para dejar registro.</li>
            <li>Si ya se realizó un pago, coordinar el reembolso directamente con la otra parte.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-bold text-pp-text mb-3">Reembolsos</h2>
          <p className="text-pp-muted leading-relaxed mb-3">
            Dado que los pagos se realizan entre las partes, los reembolsos también deben coordinarse directamente:
          </p>
          <ul className="list-disc pl-6 text-pp-muted space-y-2 leading-relaxed">
            <li><strong>Transferencia o Mercado Pago:</strong> el cuidador devuelve la plata desde su cuenta, a la que le digas.</li>
            <li><strong>USDT:</strong> el cuidador la devuelve a la dirección y la red que le pases.</li>
            <li><strong>Efectivo:</strong> coordinen la devolución entre ustedes.</li>
          </ul>
          <p className="text-pp-muted leading-relaxed mt-3 text-sm">
            PawPal recomienda acordar los términos de cancelación y reembolso antes del servicio, por escrito en
            el chat de la reserva (con "Armar acuerdo").
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-bold text-pp-text mb-3">Buenas prácticas</h2>
          <ul className="list-disc pl-6 text-pp-muted space-y-2 leading-relaxed">
            <li>Acordá condiciones de cancelación con el cuidador antes de reservar.</li>
            <li>Usá la mensajería de PawPal para dejar constancia de los acuerdos.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-xl font-bold text-pp-text mb-3">Problemas y soporte</h2>
          <p className="text-pp-muted leading-relaxed">
            Si algo sale mal, escribinos desde Ayuda: te respondemos en el día y te ayudamos a resolverlo con el
            cuidador. También podés escribirnos a{" "}
            <a href="mailto:soporte@pawpal.lat" className="text-pp-green hover:underline">soporte@pawpal.lat</a>.
            La solución final depende de las partes: PawPal no devuelve ni cubre dinero.
          </p>
        </section>

        <div className="border-t border-pp-border pt-8 mt-12 flex gap-4 text-sm">
          <Link to="/terms" className="text-pp-green hover:underline">Términos y Condiciones</Link>
          <Link to="/privacy" className="text-pp-green hover:underline">Política de Privacidad</Link>
          <Link to="/" className="text-pp-muted hover:text-pp-green">Volver al inicio</Link>
        </div>
      </main>
    </div>
  );
}
