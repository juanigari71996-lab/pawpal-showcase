import { Map as MapIcon } from "lucide-react";

export function MapPlaceholder() {
  return (
    <div className="w-full h-[calc(100vh-200px)] bg-gray-100 rounded-3xl flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-200">
      <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mb-4">
        <MapIcon className="w-10 h-10" />
      </div>
      <h3 className="text-xl font-bold text-gray-600 mb-2">Mapa próximamente</h3>
      <p className="text-gray-500 max-w-xs text-center">
        Estamos trabajando para integrar un mapa interactivo y ayudarte a encontrar cuidadores cerca de ti.
      </p>
    </div>
  );
}
