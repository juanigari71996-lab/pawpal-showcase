const metrics = [
  { value: "AR + UY", label: "Argentina y Uruguay", accent: "text-pp-green" },
  { value: "100%", label: "Reseñas verificadas", accent: "text-pp-green" },
  { value: "Seguro", label: "Pagos via Mercado Pago", accent: "text-amber-600" },
  { value: "Email", label: "Soporte dedicado", accent: "text-blue-600" },
];

export function SocialProof() {
  return (
    <section className="relative bg-white py-10 sm:py-12 border-b border-pp-border">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-0">
          {metrics.map(({ value, label, accent }, i) => (
            <div
              key={label}
              className={`flex flex-col items-center text-center px-4 ${
                i < metrics.length - 1 ? "md:border-r md:border-pp-border" : ""
              }`}
            >
              <span className={`text-3xl sm:text-4xl font-black tracking-tight ${accent}`}>
                {value}
              </span>
              <span className="text-sm text-pp-muted mt-1 font-medium">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
