import { useState, useMemo } from 'react';
import { AlertTriangle, RefreshCw, Copy, Check, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface ErrorFallbackProps {
  title?: string;
  error?: Error | { message: string };
  onRetry?: () => void;
}

export function ErrorFallback({
  title = "Algo salió mal",
  error,
  onRetry,
}: ErrorFallbackProps) {
  const [copied, setCopied] = useState(false);

  const errorMessage = useMemo(() => (
    error?.message || 'Error desconocido'
  ), [error]);

  const errorStack = useMemo(() => (
    error && 'stack' in error ? error.stack || '' : ''
  ), [error]);

  const aiPrompt = useMemo(() => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    return [
      `Fix this error: ${errorMessage}`,
      `URL: ${url}`,
      errorStack ? `\nStack:\n${errorStack}` : '',
    ].filter(Boolean).join('\n');
  }, [errorMessage, errorStack]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copiá esto:', aiPrompt);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg">
        <CardContent className="p-6 space-y-5">
          <div className="text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-destructive" />
            </div>
            <h1 className="text-xl font-semibold">{title}</h1>
          </div>

          <p className="text-center text-sm text-muted-foreground">
            Esta pantalla no se pudo abrir. Probá de nuevo o volvé al inicio.
          </p>

          {/* Siempre hay salida (pantallas sin salida, 07/11/2026): en el iPhone no hay botón atrás del sistema */}
          <div className="flex flex-col gap-2">
            <Button onClick={() => { window.location.href = '/'; }} className="w-full">
              <Home className="w-4 h-4 mr-2" />
              Volver al inicio
            </Button>
            <Button onClick={onRetry || (() => window.location.reload())} variant="outline" className="w-full">
              <RefreshCw className="w-4 h-4 mr-2" />
              Probar de nuevo
            </Button>
          </div>

          <details className="text-left">
            <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
              Detalles técnicos
            </summary>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[10px] text-destructive bg-destructive/5 rounded-md p-3">
              {errorMessage}{errorStack ? `\n\n${errorStack}` : ''}
            </pre>
            <Button onClick={handleCopy} variant="ghost" size="sm" className="mt-2 text-xs">
              {copied ? <Check className="w-3 h-3 mr-1" /> : <Copy className="w-3 h-3 mr-1" />}
              {copied ? 'Copiado' : 'Copiar para soporte'}
            </Button>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}
