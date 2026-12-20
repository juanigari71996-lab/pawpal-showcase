import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { breedsFor } from "@/lib/breeds";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PhotoUpload } from "@/components/ui/photo-upload";

const petSchema = z.object({
  name: z.string().min(2, "El nombre es muy corto"),
  type: z.enum(["dog", "cat", "other"]),
  breed: z.string().min(2, "Elegí una raza"),
  age: z.coerce.number().min(0),
  size: z.enum(["small", "medium", "large"]),
  temperament: z.string().min(10, "Contanos un poco más sobre su carácter"),
  medicalNotes: z.string().optional(),
  feedingInstructions: z.string().optional(),
  walkingNeeds: z.string().optional(),
});

type PetFormValues = z.infer<typeof petSchema>;

interface PetFormProps {
  initialData?: Partial<PetFormValues> & { photoUrl?: string; photoStorageId?: string };
  onSubmit: (data: PetFormValues & { photoStorageId?: string; photoUrl?: string }) => void;
  onCancel: () => void;
}

export function PetForm({ initialData, onSubmit, onCancel }: PetFormProps) {
  // photoStorageId is the persisted reference; used in the save payload.
  const [photoStorageId, setPhotoStorageId] = useState<string | undefined>(
    initialData?.photoStorageId
  );
  // photoDisplayUrl is only for showing the current/preview image inside the modal.
  const [photoDisplayUrl, setPhotoDisplayUrl] = useState<string | undefined>(
    initialData?.photoUrl ?? undefined
  );

  const form = useForm<any>({
    resolver: zodResolver(petSchema),
    defaultValues: {
      name: initialData?.name || "",
      type: initialData?.type || "dog",
      breed: initialData?.breed || "",
      age: initialData?.age || 0,
      size: initialData?.size || "medium",
      temperament: initialData?.temperament || "",
      medicalNotes: initialData?.medicalNotes || "",
      feedingInstructions: initialData?.feedingInstructions || "",
      walkingNeeds: initialData?.walkingNeeds || "",
    },
  });

  const handleFormSubmit = (data: PetFormValues) => {
    // Always send photoStorageId and photoUrl so the DB reference is never lost.
    onSubmit({ ...data, photoStorageId, photoUrl: photoDisplayUrl });
  };

  const petType = form.watch("type");

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-6">
        <div className="flex justify-center">
          <PhotoUpload
            variant="square"
            currentUrl={photoDisplayUrl}
            onUploadComplete={({ storageId, url }) => {
              setPhotoStorageId(storageId);
              setPhotoDisplayUrl(url);
            }}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre</FormLabel>
                <FormControl>
                  <Input placeholder="Ej: Max" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo de mascota</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Elegí el tipo" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="dog">Perro</SelectItem>
                    <SelectItem value="cat">Gato</SelectItem>
                    <SelectItem value="other">Otro</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="breed"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Raza</FormLabel>
                <FormControl>
                  <NativeSelect className="h-10 rounded-md border-input text-sm" {...field}>
                    <option value="">Elegí una raza</option>
                    {[...breedsFor(petType), ...(field.value && !breedsFor(petType).includes(field.value) ? [field.value] : [])].map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </NativeSelect>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="age"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Edad (años)</FormLabel>
                  <FormControl>
                    <Input type="number" inputMode="numeric" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="size"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tamaño</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Elegí" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="small">Pequeño</SelectItem>
                      <SelectItem value="medium">Mediano</SelectItem>
                      <SelectItem value="large">Grande</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <FormField
          control={form.control}
          name="temperament"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Temperamento</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Ej: Muy amigable, le gusta jugar con otros perros..."
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="medicalNotes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notas médicas (Opcional)</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Alergias, medicación, condiciones..."
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="feedingInstructions"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Instrucciones de alimentación (Opcional)</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Horarios, cantidad, marca de comida..."
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {petType === "dog" && (
          <FormField
            control={form.control}
            name="walkingNeeds"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Necesidades de paseo (Solo para perros)</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder="Frecuencia, duración, comportamiento con correa..."
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <div className="flex justify-end gap-3 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="border-pp-border text-pp-text hover:bg-pp-bg rounded-full font-semibold"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold"
          >
            Guardar mascota
          </Button>
        </div>
      </form>
    </Form>
  );
}
