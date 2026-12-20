import { Link } from "react-router"
import { PawLogo } from "@/components/shared/paw-logo"

interface AuthLayoutProps {
  children: React.ReactNode
  title: string
  subtitle?: string
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center text-center space-y-2">
          <PawLogo size="lg" linkTo="/" className="text-slate-900" />
          <div className="pt-4">
            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
            {subtitle && <p className="text-slate-500 mt-2">{subtitle}</p>}
          </div>
        </div>

        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100">
          {children}
        </div>

        <p className="text-center text-sm text-slate-500">
          &copy; {new Date().getFullYear()} PawPal South America. Todos los derechos reservados.
        </p>
      </div>
    </div>
  )
}
