import { Link } from "react-router"

interface ExistingAccountNoticeProps {
  /** "password": the email has a password account. "google": it was created with Google. */
  kind: "password" | "google"
}

/** Shown in signup when the email already has an account, with the ways back in. */
export function ExistingAccountNotice({ kind }: ExistingAccountNoticeProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-pp-border bg-[#E6F1ED] p-4 text-pp-text">
      <p className="text-sm font-medium">Ya tenés una cuenta con este email.</p>
      <p className="text-sm text-pp-text/75">
        {kind === "google"
          ? "La creaste con Google. Entrá con el botón de Google."
          : "Iniciá sesión con tu contraseña. Si no te la acordás, podés recuperarla."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          to="/login"
          className="inline-flex h-10 items-center rounded-full bg-pp-green px-5 text-sm font-medium text-white"
        >
          Iniciar sesión
        </Link>
        {kind === "password" && (
          <Link
            to="/forgot-password"
            className="inline-flex h-10 items-center rounded-full border border-pp-border bg-white px-5 text-sm font-medium text-pp-text"
          >
            Recuperar contraseña
          </Link>
        )}
      </div>
    </div>
  )
}
