// Lo que se ve mientras baja la primera pantalla (23/11, ítem 20 / VELOCIDAD-4). Es igual al que pinta index.html
// antes de que corra el JS, así la persona ve el logo de PawPal de entrada y no una pantalla en blanco.
export function PantallaCargando() {
  return (
    <div
      role="status"
      aria-label="Cargando PawPal"
      className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-pp-bg text-pp-text"
    >
      <img src="/logo-96.png" alt="" width={64} height={64} className="rounded-2xl" />
      <span className="text-xl font-bold tracking-tight">PawPal</span>
    </div>
  );
}
