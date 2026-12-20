import { useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { PawPrint, User } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { Button } from "@/components/ui/button";

export default function ReferralPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();

  useEffect(() => {
    if (code) {
      localStorage.setItem("referralCode", code);
    }
  }, [code]);

  return (
    <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-6">
      <div className="mb-6">
        <PawLogo size="lg" linkTo="/" className="text-pp-text" />
      </div>
      <h1
        className="text-3xl font-extrabold text-pp-text mb-2 text-center"
        style={{ fontFamily: "'Instrument Serif', serif" }}
      >
        ¡Te invitaron a PawPal!
      </h1>
      <p className="text-pp-muted text-center max-w-sm mb-8">
        Elegí cómo querés registrarte:
      </p>
      <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md">
        <Button
          className="flex-1 h-14 bg-pp-green hover:bg-pp-dark text-white rounded-xl font-bold text-base gap-2"
          onClick={() => navigate("/signup/owner")}
        >
          <User className="w-5 h-5" />
          Soy dueño de mascota
        </Button>
        <Button
          variant="outline"
          className="flex-1 h-14 border-pp-green text-pp-green hover:bg-pp-mint rounded-xl font-bold text-base gap-2"
          onClick={() => navigate("/signup/sitter")}
        >
          <PawPrint className="w-5 h-5" />
          Soy cuidador
        </Button>
      </div>
    </div>
  );
}
