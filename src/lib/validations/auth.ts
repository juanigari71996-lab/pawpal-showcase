import * as z from "zod"

export const loginSchema = z.object({
  email: z.string().email({ message: "Email inválido" }),
  password: z.string().min(1, { message: "Ingresá tu contraseña" }),
})

export const forgotPasswordSchema = z.object({
  email: z.string().email({ message: "Email inválido" }),
})

const passwordValidator = z.string()
  .min(8, { message: "La contraseña debe tener al menos 8 caracteres" })
  .regex(/[a-zA-Z]/, { message: "La contraseña debe incluir al menos una letra" })
  .regex(/[0-9]/, { message: "La contraseña debe incluir al menos un número" });

export const resetPasswordSchema = z.object({
  password: passwordValidator,
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
})

const phoneValidator = z.string()
  .optional()
  .refine(
    (val) => !val || /^\+?\d{8,15}$/.test(val.replace(/[\s\-()]/g, "")),
    { message: "Teléfono inválido. Usá solo números (ej: +5491112345678)" }
  );

export const ownerSignupSchema = z.object({
  // Step 1
  email: z.string()
    .min(1, { message: "Email es requerido" })
    .email({ message: "Email inválido (ej: nombre@ejemplo.com)" }),
  password: passwordValidator,
  confirmPassword: z.string(),
  phone: phoneValidator,
  // Step 2
  fullName: z.string().min(2, { message: "Nombre completo es requerido" }),
  city: z.string().min(2, { message: "Ciudad es requerida" }),
  address: z.string().optional(),
  // Step 3
  petName: z.string().optional(),
  petType: z.enum(["Perro", "Gato", "Otro"]).optional(),
  breed: z.string().optional(),
  size: z.enum(["Pequeño", "Mediano", "Grande"]).optional(),
  age: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
})

export const sitterSignupSchema = z.object({
  // Step 1
  email: z.string()
    .min(1, { message: "Email es requerido" })
    .email({ message: "Email inválido (ej: nombre@ejemplo.com)" }),
  password: passwordValidator,
  confirmPassword: z.string(),
  phone: z.string()
    .min(1, { message: "Teléfono es requerido" })
    .refine(
      (val) => /^\+?\d{8,15}$/.test(val.replace(/[\s\-()]/g, "")),
      { message: "Teléfono inválido. Solo dígitos con prefijo (ej: +5491112345678)" }
    ),
  // Step 2
  fullName: z.string().min(2, { message: "Nombre completo es requerido" }),
  bio: z.string().min(20, { message: "La descripción debe tener al menos 20 caracteres (es lo que se muestra en Explorar)" }),
  city: z.string().min(2, { message: "Ciudad es requerida" }),
  experience: z.string().min(1, { message: "Años de experiencia es requerido" }),
  // Step 3
  services: z.array(z.string()).min(1, { message: "Elegí al menos un servicio" }),
  petTypes: z.array(z.string()).min(1, { message: "Elegí al menos un tipo de mascota" }),
  dogSizes: z.array(z.string()).optional(),
  // Step 4
  radius: z.array(z.number()),
  // One price per picked service: signup creates those services so the sitter appears in Explorar
  prices: z.record(z.string(), z.string()),
  availability: z.array(z.string()).min(1, { message: "Elegí al menos un día de disponibilidad" }),
  terms: z.boolean().refine((val) => val === true, {
    message: "Tenés que aceptar los términos y condiciones",
  }),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
}).refine((data) => data.services.every((t) => parseFloat(data.prices?.[t] ?? "") > 0), {
  message: "Poné un precio para cada servicio que ofrecés",
  path: ["prices"],
})
