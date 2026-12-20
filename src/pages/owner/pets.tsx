import { useState } from "react";
import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { PetCard } from "@/components/owner/pet-card";
import { PetForm } from "@/components/owner/pet-form";
import { Button } from "@/components/ui/button";
import { Plus, Search, PawPrint } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Skeleton } from "@/components/ui/skeleton";
import { Navigate } from "react-router";
import { abrirSelectorBarrioPara } from "@/components/shared/pedir-ubicacion";
import { ConcursoMisMascotas } from "@/components/concurso/concurso-mis-mascotas";

export default function OwnerPetsPage() {
  const { user, userId, isLoading: userLoading } = useAuthenticatedUser();
  const pets = useQuery(api.pets.getPetsByOwner, userId ? { ownerId: userId } : "skip");
  const createPet = useMutation(api.pets.createPet);
  const updatePet = useMutation(api.pets.updatePet);
  const deletePet = useMutation(api.pets.deletePet);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handleAddPet = async (data: any) => {
    if (!userId) return;
    try {
      if (editingPet) {
        await updatePet({ ...data, petId: editingPet._id });
        toast.success("Mascota actualizada");
      } else {
        await createPet({ ...data, ownerId: userId });
        toast.success("Mascota agregada");
        // Growth 12/11: about half the owners have no zone, so the daily "cuidadores de tu zona" can't name anyone
        const sinZona = (user as any)?.latitude == null || (user as any)?.longitude == null;
        if (sinZona) {
          const nombre = String(data?.name ?? "").trim();
          window.setTimeout(() => abrirSelectorBarrioPara({
            titulo: nombre ? `¿En qué barrio vive ${nombre}?` : "¿En qué barrio vivís?",
            texto: "Así te recomendamos cuidadores de tu zona. Guardamos solo el barrio.",
          }), 400);
        }
      }
      setIsFormOpen(false);
      setEditingPet(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al procesar la mascota");
    }
  };

  const handleEdit = (pet: any) => {
    setEditingPet(pet);
    setIsFormOpen(true);
  };

  const handleDelete = async (id: any) => {
    try {
      await deletePet({ petId: id });
      toast.success("Mascota eliminada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar la mascota");
    }
  };

  if (userLoading || pets === undefined) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-48 rounded-xl" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!userId) return <Navigate to="/login" />;

  const filteredPets = pets.filter((pet) =>
    pet.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (pet.breed?.toLowerCase() ?? "").includes(searchQuery.toLowerCase())
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold text-pp-text">Mis Mascotas</h1>
            <p className="text-pp-muted mt-1">
              {pets.length > 0
                ? `Tenés ${pets.length} mascota${pets.length !== 1 ? "s" : ""} registrada${pets.length !== 1 ? "s" : ""}`
                : "Gestioná la información de tus compañeros"}
            </p>
          </div>
          <Dialog
            open={isFormOpen}
            onOpenChange={(open) => {
              setIsFormOpen(open);
              if (!open) setEditingPet(null);
            }}
          >
            <DialogTrigger asChild>
              <Button className="bg-pp-green hover:bg-pp-dark text-white rounded-full px-5 font-semibold gap-2 shadow-sm shrink-0">
                <Plus className="h-4 w-4" />
                Agregar mascota
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-pp-text font-bold">
                  {editingPet ? "Editar mascota" : "Agregar nueva mascota"}
                </DialogTitle>
              </DialogHeader>
              <PetForm
                initialData={editingPet}
                onSubmit={handleAddPet}
                onCancel={() => setIsFormOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </div>

        {/* La mascota del verano (21/12 al 31/1): solo se ve con el concurso abierto */}
        <ConcursoMisMascotas onAgregar={() => setIsFormOpen(true)} />

        {/* Search */}
        <div className="relative max-w-sm">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pp-muted" />
          <Input
            placeholder="Buscar por nombre o raza..."
            className="pl-10 rounded-full border-pp-border bg-white focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Grid or empty state */}
        {filteredPets.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPets.map((pet) => (
              <PetCard
                key={pet._id}
                pet={{
                  ...pet,
                  id: pet._id,
                  breed: pet.breed ?? "",
                  age: pet.age ?? 0,
                } as any}
                onEdit={handleEdit}
                onDelete={() => handleDelete(pet._id)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-pp-border bg-white py-16 px-8 text-center">
            <div className="bg-pp-mint rounded-2xl p-5 mb-5">
              <PawPrint className="h-10 w-10 text-pp-green" />
            </div>
            <h3 className="text-xl font-bold text-pp-text">
              {searchQuery ? "Sin resultados" : "No tenés mascotas aún"}
            </h3>
            <p className="mt-2 text-pp-muted max-w-xs">
              {searchQuery
                ? `No encontramos mascotas con "${searchQuery}". Probá con otro término.`
                : "Agregá a tu primer compañero para empezar a reservar servicios."}
            </p>
            {!searchQuery && (
              <Button
                className="mt-6 bg-pp-green hover:bg-pp-dark text-white rounded-full px-6 font-semibold"
                onClick={() => setIsFormOpen(true)}
              >
                Agregar mi primera mascota
              </Button>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
