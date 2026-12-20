import { Link } from "react-router";

interface PawLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  linkTo?: string;
  className?: string;
}

const sizes = {
  sm: { icon: 24, radius: "rounded-[7px]", text: "text-base" },
  md: { icon: 32, radius: "rounded-[9px]", text: "text-lg" },
  lg: { icon: 40, radius: "rounded-xl", text: "text-2xl" },
};

export function PawLogo({ size = "sm", showText = true, linkTo = "/", className }: PawLogoProps) {
  const s = sizes[size];

  const content = (
    <div className={`flex items-center gap-2 ${className ?? ""}`}>
      {/* Logo de 96 px (8 KB). Antes era el ícono de las tiendas, 1024 px y 790 KB, para mostrarlo a 24–40 px (23/11, VELOCIDAD-2) */}
      <img
        src="/logo-96.png"
        alt="PawPal"
        width={s.icon}
        height={s.icon}
        className={s.radius}
        style={{ width: s.icon, height: s.icon }}
      />
      {showText && (
        <span className={`${s.text} font-bold tracking-tight text-current`}>
          PawPal
        </span>
      )}
    </div>
  );

  if (linkTo) {
    return <Link to={linkTo} className="flex items-center">{content}</Link>;
  }

  return content;
}
