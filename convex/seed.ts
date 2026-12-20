import { internalMutation, mutation } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { hasRole } from "./_helpers/auth";

// ─── TYPES ────────────────────────────────────────────────────────────────────

type ServiceType = "guarderia" | "paseo" | "visita" | "entrenamiento";
type PetSize = "small" | "medium" | "large";
type PetType = "dog" | "cat";
type PetGender = "male" | "female";

interface SeedService {
  type: ServiceType;
  name: string;
  price: number; // cents (USD × 100)
  duration: string;
  sizes: PetSize[];
  petTypes: PetType[];
}

interface SeedSitter {
  name: string; email: string; phone: string; avatarUrl: string;
  city: string; lat: number; lng: number;
  bio: string; headline: string;
  experienceYears: number; badge: string; rating: number;
  reviewCount: number; completedBookings: number;
  acceptsDogs: boolean; acceptsCats: boolean;
  acceptsSmall: boolean; acceptsMedium: boolean; acceptsLarge: boolean;
  hasYard: boolean; homeType: string; weekends: boolean;
  services: SeedService[];
}

interface SeedPet {
  name: string; type: PetType; breed: string;
  age: number; size: PetSize; gender: PetGender; weight: number;
}

interface SeedOwner {
  name: string; email: string; phone: string; avatarUrl: string;
  city: string; lat: number; lng: number;
  pets: SeedPet[];
}

// ─── SITTER DATA ──────────────────────────────────────────────────────────────

const SITTERS: SeedSitter[] = [
  {
    name: "Valentina García", email: "valentina.garcia@seed.pawpal.com",
    phone: "+54 9 11 4523-7891", avatarUrl: "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5834, lng: -58.4227,
    bio: "Soy veterinaria en formación con 5 años cuidando mascotas. Mi hogar en Palermo tiene jardín amplio, ideal para perros activos. Cada mascota recibe atención personalizada y fotos diarias.",
    headline: "Cuidadora apasionada con jardín en Palermo",
    experienceYears: 5, badge: "nuevo", rating: 4.9, reviewCount: 47, completedBookings: 89,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 1800, duration: "día", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "paseo", name: "Paseo", price: 1200, duration: "45 min", sizes: ["small","medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 2000, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Matías López", email: "matias.lopez@seed.pawpal.com",
    phone: "+54 9 11 5612-3478", avatarUrl: "https://images.unsplash.com/photo-1564564321837-a57b7070ac4f?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5610, lng: -58.4582,
    bio: "Crecí en una granja en Entre Ríos rodeado de animales. Ahora en Belgrano ofrezco paseos energéticos y guardería. Mi golden retriever Bono es el compañero perfecto para los visitantes.",
    headline: "Paseos y guardería en Belgrano con perro de compañía",
    experienceYears: 3, badge: "nuevo", rating: 4.7, reviewCount: 31, completedBookings: 54,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "paseo", name: "Paseo", price: 1000, duration: "30 min", sizes: ["small","medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 1800, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Camila Fernández", email: "camila.fernandez@seed.pawpal.com",
    phone: "+598 91 234 567", avatarUrl: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.9167, lng: -56.1667,
    bio: "Bióloga con especialización en comportamiento animal. En Pocitos cuido mascotas con atención especial para razas que requieren manejo delicado y animales mayores con necesidades especiales.",
    headline: "Bióloga especializada en mascotas con necesidades especiales",
    experienceYears: 6, badge: "nuevo", rating: 4.8, reviewCount: 53, completedBookings: 102,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "visita", name: "Alimentación / visita", price: 1500, duration: "45 min", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2200, duration: "noche", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 1600, duration: "día", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Santiago Rodríguez", email: "santiago.rodriguez@seed.pawpal.com",
    phone: "+54 9 11 4789-2314", avatarUrl: "https://images.unsplash.com/photo-1531891437562-4301cf35b7e4?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5875, lng: -58.3930,
    bio: "Chef de día, cuidador de mascotas por vocación. Mi departamento en Recoleta es tranquilo y luminoso, perfecto para gatos y perros pequeños con temperamento calmado.",
    headline: "Ambiente tranquilo y seguro en Recoleta",
    experienceYears: 2, badge: "nuevo", rating: 4.5, reviewCount: 18, completedBookings: 31,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: false, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 2000, duration: "día", sizes: ["small"], petTypes: ["dog","cat"] },
      { type: "visita", name: "Alimentación / visita", price: 1200, duration: "30 min", sizes: ["small"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Luciana González", email: "luciana.gonzalez@seed.pawpal.com",
    phone: "+54 9 11 3345-6712", avatarUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6198, lng: -58.4367,
    bio: "Estudiante de etología con 4 años de experiencia. Me especializo en mascotas con ansiedad por separación usando técnicas de refuerzo positivo. Caballito, cerca de todo.",
    headline: "Especialista en ansiedad por separación en Caballito",
    experienceYears: 4, badge: "nuevo", rating: 4.8, reviewCount: 39, completedBookings: 67,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Diurna", price: 2200, duration: "8 hs", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2400, duration: "noche", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "paseo", name: "Paseo", price: 1300, duration: "40 min", sizes: ["small","medium"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Nicolás Martínez", email: "nicolas.martinez@seed.pawpal.com",
    phone: "+598 92 345 678", avatarUrl: "https://images.unsplash.com/photo-1504257432389-52343af06ae3?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.9269, lng: -56.1703,
    bio: "Ex entrenador canino con 7 años de experiencia. En Punta Carretas ofrezco paseos de alta energía para razas grandes que necesitan mucho ejercicio y estimulación diaria.",
    headline: "Ex entrenador canino en Punta Carretas",
    experienceYears: 7, badge: "nuevo", rating: 4.9, reviewCount: 61, completedBookings: 134,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: false, acceptsMedium: true, acceptsLarge: true,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "paseo", name: "Paseo", price: 1400, duration: "60 min", sizes: ["medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 2500, duration: "8 hs", sizes: ["medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2000, duration: "día", sizes: ["medium","large"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Martina Pérez", email: "martina.perez@seed.pawpal.com",
    phone: "+54 9 11 4156-8923", avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5820, lng: -58.4280,
    bio: "Veterinaria recibida en la UBA con 3 años en clínica. En Palermo Soho brindo atención profesional con monitoreo de salud incluido. Ideal para mascotas con condiciones médicas.",
    headline: "Veterinaria recibida en Palermo Soho",
    experienceYears: 3, badge: "nuevo", rating: 4.7, reviewCount: 28, completedBookings: 48,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "visita", name: "Alimentación / visita", price: 1800, duration: "45 min", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2200, duration: "día", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Franco Torres", email: "franco.torres@seed.pawpal.com",
    phone: "+54 9 11 5789-4561", avatarUrl: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6218, lng: -58.3710,
    bio: "Diseñador freelance que trabaja desde casa en San Telmo. Tengo patio compartido y acepto perros de cualquier tamaño. Mi horario flexible me permite cuidarlos con total dedicación.",
    headline: "Trabajo desde casa con patio en San Telmo",
    experienceYears: 2, badge: "nuevo", rating: 4.4, reviewCount: 14, completedBookings: 22,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Diurna", price: 1600, duration: "8 hs", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2000, duration: "noche", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Sofía Díaz", email: "sofia.diaz@seed.pawpal.com",
    phone: "+598 93 456 789", avatarUrl: "https://images.unsplash.com/photo-1489424731084-a5d8b219a5bb?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.9180, lng: -56.1630,
    bio: "Profesora de yoga que practica el trato compasivo. En Pocitos cuido gatos y perros pequeños con una energía tranquila y calmante, ideal para mascotas nerviosas o tímidas.",
    headline: "Cuidado zen para mascotas tranquilas en Pocitos",
    experienceYears: 4, badge: "nuevo", rating: 4.6, reviewCount: 22, completedBookings: 38,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: false, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "visita", name: "Alimentación / visita", price: 1300, duration: "30 min", sizes: ["small"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 1700, duration: "día", sizes: ["small"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Agustín Ruiz", email: "agustin.ruiz@seed.pawpal.com",
    phone: "+54 9 11 3678-5412", avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6064, lng: -58.4869,
    bio: "Educador físico con pasión por los animales. En Villa del Parque los paseos son una aventura: corremos, jugamos y exploramos. Especialista en razas que necesitan mucho ejercicio diario.",
    headline: "Paseos enérgicos con profe de educación física",
    experienceYears: 3, badge: "nuevo", rating: 4.5, reviewCount: 20, completedBookings: 35,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: false, acceptsMedium: true, acceptsLarge: true,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "paseo", name: "Paseo", price: 1100, duration: "45 min", sizes: ["medium","large"], petTypes: ["dog"] },
      { type: "paseo", name: "Paseo", price: 1500, duration: "90 min", sizes: ["medium","large"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Florencia Morales", email: "florencia.morales@seed.pawpal.com",
    phone: "+54 9 11 4234-9078", avatarUrl: "https://images.unsplash.com/photo-1502767089025-6572583495f9?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6350, lng: -58.4631,
    bio: "Tengo dos gatos y un beagle en mi casa de Flores. Cuidar mascotas es mi pasión desde la adolescencia. Cada animal se siente en familia y recibe el cariño que merece.",
    headline: "Hogar cálido con mascotas propias en Flores",
    experienceYears: 5, badge: "nuevo", rating: 4.8, reviewCount: 42, completedBookings: 78,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 1500, duration: "día", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 1800, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "visita", name: "Alimentación / visita", price: 1200, duration: "30 min", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Sebastián Suárez", email: "sebastian.suarez@seed.pawpal.com",
    phone: "+598 94 567 890", avatarUrl: "https://images.unsplash.com/photo-1528892952291-009c663ce843?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.8800, lng: -56.0700,
    bio: "Me dedico al cuidado de mascotas a tiempo completo desde hace 6 años. En Carrasco tengo casa grande con jardín y acepto hasta 3 perros simultáneamente. Referencias verificadas disponibles.",
    headline: "Casa grande con jardín en Carrasco",
    experienceYears: 6, badge: "nuevo", rating: 4.9, reviewCount: 58, completedBookings: 121,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 2500, duration: "día", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 2200, duration: "8 hs", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "paseo", name: "Paseo", price: 900, duration: "45 min", sizes: ["small","medium"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Rocío Castro", email: "rocio.castro@seed.pawpal.com",
    phone: "+54 9 11 5901-2345", avatarUrl: "https://images.unsplash.com/photo-1534751516642-a1af1ef26a56?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5845, lng: -58.4315,
    bio: "Trabajadora social con vocación de cuidado. En Palermo Hollywood cuido mascotas con dedicación total: fotos, videos y actualizaciones durante el día para que te quedes tranquilo.",
    headline: "Cuidado con amor y reportes constantes en Palermo",
    experienceYears: 3, badge: "nuevo", rating: 4.6, reviewCount: 25, completedBookings: 43,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "visita", name: "Alimentación / visita", price: 1400, duration: "40 min", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2100, duration: "noche", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Lucas Romero", email: "lucas.romero@seed.pawpal.com",
    phone: "+54 9 11 4012-6789", avatarUrl: "https://images.unsplash.com/photo-1557862921-37829c790f19?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5625, lng: -58.4560,
    bio: "Fotógrafo de naturaleza con pasión por los animales. En Belgrano los paseos incluyen fotos memorables. Me encantan los perros grandes y activos que disfrutan al aire libre.",
    headline: "Paseos fotográficos con recuerdos incluidos en Belgrano",
    experienceYears: 4, badge: "nuevo", rating: 4.7, reviewCount: 33, completedBookings: 60,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: false, acceptsMedium: true, acceptsLarge: true,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "paseo", name: "Paseo", price: 1300, duration: "60 min", sizes: ["medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 2000, duration: "8 hs", sizes: ["medium","large"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Belén Herrera", email: "belen.herrera@seed.pawpal.com",
    phone: "+598 95 678 901", avatarUrl: "https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.8936, lng: -56.1203,
    bio: "Técnica veterinaria con 8 años de experiencia clínica. En Malvín cuido mascotas con rigor profesional. Especializada en animales mayores, post-operatorios y mascotas con medicación.",
    headline: "Técnica veterinaria especializada en Malvín",
    experienceYears: 8, badge: "nuevo", rating: 5.0, reviewCount: 72, completedBookings: 178,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 2400, duration: "día", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "visita", name: "Alimentación / visita", price: 1700, duration: "45 min", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2500, duration: "noche", sizes: ["small","medium","large"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Tomás Vargas", email: "tomas.vargas@seed.pawpal.com",
    phone: "+54 9 11 3456-7890", avatarUrl: "https://images.unsplash.com/photo-1548372290-8d01b6c8e78c?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5860, lng: -58.3960,
    bio: "Arquitecto con home-office en Recoleta. Mi departamento amplio es perfecto para mascotas medianas. Puntual y comunicativo, con informes diarios sobre la rutina de tu mascota.",
    headline: "Espacio amplio y ordenado en Recoleta",
    experienceYears: 2, badge: "nuevo", rating: 4.3, reviewCount: 9, completedBookings: 14,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "paseo", name: "Paseo", price: 1000, duration: "30 min", sizes: ["small","medium"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 1700, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Carolina Molina", email: "carolina.molina@seed.pawpal.com",
    phone: "+54 9 11 4678-1230", avatarUrl: "https://images.unsplash.com/photo-1558898479-33c0057a5d12?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6210, lng: -58.4380,
    bio: "Maestra con mucha paciencia y ternura. En Caballito tengo casa con patio interior. Los gatos son mi especialidad pero también amo a los perros pequeños y muy tranquilos.",
    headline: "Paciencia y ternura para mascotas en Caballito",
    experienceYears: 5, badge: "nuevo", rating: 4.7, reviewCount: 36, completedBookings: 65,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: false, acceptsLarge: false,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 1600, duration: "día", sizes: ["small"], petTypes: ["dog","cat"] },
      { type: "visita", name: "Alimentación / visita", price: 1300, duration: "35 min", sizes: ["small"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 1800, duration: "8 hs", sizes: ["small"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Gonzalo Ríos", email: "gonzalo.rios@seed.pawpal.com",
    phone: "+598 96 789 012", avatarUrl: "https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.9058, lng: -56.1944,
    bio: "Músico independiente disponible durante el día. Centro de Montevideo, fácil acceso en transporte. Especializado en gatos y perros pequeños con muchas referencias de clientes satisfechos.",
    headline: "Disponible de día en el Centro de Montevideo",
    experienceYears: 3, badge: "nuevo", rating: 4.5, reviewCount: 17, completedBookings: 29,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: false, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "visita", name: "Alimentación / visita", price: 1200, duration: "30 min", sizes: ["small"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 1500, duration: "día", sizes: ["small"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Daniela Méndez", email: "daniela.mendez@seed.pawpal.com",
    phone: "+54 9 11 5234-8901", avatarUrl: "https://images.unsplash.com/photo-1496440737103-cd596325d314?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5840, lng: -58.4260,
    bio: "Nutricionista con pasión por los animales saludables. En Palermo me aseguro de respetar la dieta de cada mascota al detalle. Incluyo registro de alimentación en cada estadía.",
    headline: "Cuidado con registro nutricional en Palermo",
    experienceYears: 4, badge: "nuevo", rating: 4.8, reviewCount: 41, completedBookings: 73,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 2000, duration: "día", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2300, duration: "noche", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "visita", name: "Alimentación / visita", price: 1100, duration: "30 min", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Facundo Silva", email: "facundo.silva@seed.pawpal.com",
    phone: "+54 9 11 4345-6723", avatarUrl: "https://images.unsplash.com/photo-1618641986557-1ecd230959aa?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6225, lng: -58.3720,
    bio: "Profesional con horario flexible viviendo en San Telmo, a pasos del Parque Lezama. Paseos matutinos y guardería en departamento tranquilo. Primer servicio con descuento.",
    headline: "Departamento tranquilo junto al Parque Lezama",
    experienceYears: 1, badge: "nuevo", rating: 4.2, reviewCount: 7, completedBookings: 11,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "paseo", name: "Paseo", price: 1000, duration: "30 min", sizes: ["small","medium"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 1600, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Elena Flores", email: "elena.flores@seed.pawpal.com",
    phone: "+598 97 890 123", avatarUrl: "https://images.unsplash.com/photo-1509967419530-da38b4704bc6?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.9155, lng: -56.1650,
    bio: "Psicóloga con especialización en vínculo humano-animal. En Pocitos brindo cuidado consciente con rutinas estructuradas para reducir el estrés de la separación. Metodología positiva.",
    headline: "Psicóloga especializada en vínculo humano-animal",
    experienceYears: 5, badge: "nuevo", rating: 4.9, reviewCount: 44, completedBookings: 86,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Diurna", price: 2200, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2400, duration: "noche", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 1900, duration: "día", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Leandro Benítez", email: "leandro.benitez@seed.pawpal.com",
    phone: "+54 9 11 3789-4512", avatarUrl: "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.6080, lng: -58.4850,
    bio: "Me dedico a tiempo completo al cuidado de mascotas en Villa del Parque. Tengo terreno amplio donde los perros corren libres. Acepto hasta 4 perros simultáneamente con espacio garantizado.",
    headline: "Terreno amplio para hasta 4 perros en Villa del Parque",
    experienceYears: 7, badge: "nuevo", rating: 4.8, reviewCount: 66, completedBookings: 143,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: true, homeType: "house", weekends: true,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 1700, duration: "día", sizes: ["small","medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 2000, duration: "8 hs", sizes: ["small","medium","large"], petTypes: ["dog"] },
      { type: "paseo", name: "Paseo", price: 800, duration: "45 min", sizes: ["small","medium","large"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Fernanda Ortega", email: "fernanda.ortega@seed.pawpal.com",
    phone: "+54 9 11 4512-3678", avatarUrl: "https://images.unsplash.com/photo-1499952127939-9bbf5af6c51c?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5605, lng: -58.4595,
    bio: "Diseñadora con ojo para los detalles y amor por los animales. Mi departamento en Belgrano Chico está impecable y es perfecto para mascotas que necesitan un ambiente ordenado y seguro.",
    headline: "Departamento impecable en Belgrano Chico",
    experienceYears: 2, badge: "nuevo", rating: 4.4, reviewCount: 12, completedBookings: 19,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: false, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: false,
    services: [
      { type: "guarderia", name: "Guardería — Por noche", price: 2100, duration: "día", sizes: ["small"], petTypes: ["dog","cat"] },
      { type: "visita", name: "Alimentación / visita", price: 1400, duration: "35 min", sizes: ["small"], petTypes: ["dog","cat"] },
    ],
  },
  {
    name: "Ezequiel Jiménez", email: "ezequiel.jimenez@seed.pawpal.com",
    phone: "+598 98 901 234", avatarUrl: "https://images.unsplash.com/photo-1519058082700-08a0b56da9b4?w=200&h=200&fit=crop&crop=face",
    city: "Montevideo", lat: -34.9260, lng: -56.1710,
    bio: "Instructor de deportes acuáticos que ama los animales en tierra. En Punta Carretas cuido perros con la misma calma y seguridad que transmito a mis alumnos. Paseos relajantes garantizados.",
    headline: "Calma y seguridad garantizada en Punta Carretas",
    experienceYears: 3, badge: "nuevo", rating: 4.5, reviewCount: 16, completedBookings: 27,
    acceptsDogs: true, acceptsCats: false, acceptsSmall: true, acceptsMedium: true, acceptsLarge: true,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "paseo", name: "Paseo", price: 1100, duration: "45 min", sizes: ["small","medium","large"], petTypes: ["dog"] },
      { type: "guarderia", name: "Guardería — Diurna", price: 1800, duration: "8 hs", sizes: ["small","medium"], petTypes: ["dog"] },
    ],
  },
  {
    name: "Guadalupe Rojas", email: "guadalupe.rojas@seed.pawpal.com",
    phone: "+54 9 11 5890-2341", avatarUrl: "https://images.unsplash.com/photo-1485875437071-bb711905f5eb?w=200&h=200&fit=crop&crop=face",
    city: "Buenos Aires", lat: -34.5870, lng: -58.3945,
    bio: "Periodista freelance que trabaja desde casa en Recoleta hace 10 años. Puntual, comunicativa y con muchas referencias verificables. Tu mascota estará en las mejores manos.",
    headline: "Confiable y comunicativa en Recoleta",
    experienceYears: 4, badge: "nuevo", rating: 4.7, reviewCount: 30, completedBookings: 52,
    acceptsDogs: true, acceptsCats: true, acceptsSmall: true, acceptsMedium: true, acceptsLarge: false,
    hasYard: false, homeType: "apartment", weekends: true,
    services: [
      { type: "visita", name: "Alimentación / visita", price: 1500, duration: "4 hs", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 1900, duration: "día", sizes: ["small","medium"], petTypes: ["dog","cat"] },
      { type: "guarderia", name: "Guardería — Por noche", price: 2200, duration: "noche", sizes: ["small","medium"], petTypes: ["dog","cat"] },
    ],
  },
];

// ─── OWNER DATA ────────────────────────────────────────────────────────────────

const OWNERS: SeedOwner[] = [
  {
    name: "Agustina López", email: "agustina.lopez@seed.pawpal.com",
    phone: "+54 9 11 4523-1234", avatarUrl: "https://randomuser.me/api/portraits/women/20.jpg",
    city: "Buenos Aires", lat: -34.5841, lng: -58.4230,
    pets: [
      { name: "Mochi", type: "dog", breed: "Labrador Retriever", age: 3, size: "large", gender: "female", weight: 28 },
    ],
  },
  {
    name: "Pablo García", email: "pablo.garcia@seed.pawpal.com",
    phone: "+54 9 11 5612-5678", avatarUrl: "https://randomuser.me/api/portraits/men/20.jpg",
    city: "Buenos Aires", lat: -34.5615, lng: -58.4575,
    pets: [
      { name: "Benito", type: "dog", breed: "Beagle", age: 2, size: "medium", gender: "male", weight: 12 },
      { name: "Luna", type: "cat", breed: "Siamés", age: 4, size: "small", gender: "female", weight: 4 },
    ],
  },
  {
    name: "Jimena Rodríguez", email: "jimena.rodriguez@seed.pawpal.com",
    phone: "+598 91 345 678", avatarUrl: "https://randomuser.me/api/portraits/women/21.jpg",
    city: "Montevideo", lat: -34.9170, lng: -56.1660,
    pets: [
      { name: "Toti", type: "dog", breed: "Cocker Spaniel", age: 5, size: "medium", gender: "male", weight: 14 },
    ],
  },
  {
    name: "Hernán Martínez", email: "hernan.martinez@seed.pawpal.com",
    phone: "+54 9 11 4789-9012", avatarUrl: "https://randomuser.me/api/portraits/men/21.jpg",
    city: "Buenos Aires", lat: -34.5880, lng: -58.3935,
    pets: [
      { name: "Rocky", type: "dog", breed: "Pastor Alemán", age: 4, size: "large", gender: "male", weight: 35 },
      { name: "Mia", type: "dog", breed: "Dachshund", age: 2, size: "small", gender: "female", weight: 7 },
    ],
  },
  {
    name: "Karen Torres", email: "karen.torres@seed.pawpal.com",
    phone: "+54 9 11 3345-3456", avatarUrl: "https://randomuser.me/api/portraits/women/22.jpg",
    city: "Buenos Aires", lat: -34.6200, lng: -58.4370,
    pets: [
      { name: "Cleo", type: "cat", breed: "Persa", age: 6, size: "small", gender: "female", weight: 3 },
    ],
  },
  {
    name: "Emiliano Pérez", email: "emiliano.perez@seed.pawpal.com",
    phone: "+598 92 456 789", avatarUrl: "https://randomuser.me/api/portraits/men/22.jpg",
    city: "Montevideo", lat: -34.9275, lng: -56.1700,
    pets: [
      { name: "Simba", type: "dog", breed: "Golden Retriever", age: 1, size: "large", gender: "male", weight: 25 },
      { name: "Nala", type: "cat", breed: "Doméstico", age: 3, size: "small", gender: "female", weight: 3.5 },
    ],
  },
  {
    name: "Laura Díaz", email: "laura.diaz@seed.pawpal.com",
    phone: "+54 9 11 4156-7890", avatarUrl: "https://randomuser.me/api/portraits/women/23.jpg",
    city: "Buenos Aires", lat: -34.5830, lng: -58.4285,
    pets: [
      { name: "Tobías", type: "dog", breed: "Shih Tzu", age: 4, size: "small", gender: "male", weight: 6 },
    ],
  },
  {
    name: "Cristian Ruiz", email: "cristian.ruiz@seed.pawpal.com",
    phone: "+54 9 11 5789-1234", avatarUrl: "https://randomuser.me/api/portraits/men/23.jpg",
    city: "Buenos Aires", lat: -34.6220, lng: -58.3715,
    pets: [
      { name: "Farruco", type: "dog", breed: "Bull Terrier", age: 3, size: "medium", gender: "male", weight: 22 },
      { name: "Manchas", type: "cat", breed: "Doméstico", age: 5, size: "small", gender: "male", weight: 4.5 },
    ],
  },
  {
    name: "Micaela Morales", email: "micaela.morales@seed.pawpal.com",
    phone: "+598 93 567 890", avatarUrl: "https://randomuser.me/api/portraits/women/24.jpg",
    city: "Montevideo", lat: -34.9175, lng: -56.1640,
    pets: [
      { name: "Coqueta", type: "dog", breed: "Caniche", age: 7, size: "small", gender: "female", weight: 5 },
    ],
  },
  {
    name: "Gabriel Castro", email: "gabriel.castro@seed.pawpal.com",
    phone: "+54 9 11 3678-8901", avatarUrl: "https://randomuser.me/api/portraits/men/24.jpg",
    city: "Buenos Aires", lat: -34.6355, lng: -58.4625,
    pets: [
      { name: "Bronco", type: "dog", breed: "Rottweiler", age: 2, size: "large", gender: "male", weight: 40 },
    ],
  },
  {
    name: "Natalia Romero", email: "natalia.romero@seed.pawpal.com",
    phone: "+54 9 11 4234-5678", avatarUrl: "https://randomuser.me/api/portraits/women/25.jpg",
    city: "Buenos Aires", lat: -34.5618, lng: -58.4568,
    pets: [
      { name: "Merlot", type: "cat", breed: "Británico de Pelo Corto", age: 2, size: "small", gender: "male", weight: 5 },
      { name: "Chardonnay", type: "cat", breed: "Angora Turco", age: 3, size: "small", gender: "female", weight: 3.5 },
    ],
  },
  {
    name: "Daniel Herrera", email: "daniel.herrera@seed.pawpal.com",
    phone: "+598 94 678 901", avatarUrl: "https://randomuser.me/api/portraits/men/25.jpg",
    city: "Montevideo", lat: -34.8810, lng: -56.0695,
    pets: [
      { name: "Trucha", type: "dog", breed: "Labrador Retriever", age: 5, size: "large", gender: "female", weight: 26 },
    ],
  },
  {
    name: "Paola Vargas", email: "paola.vargas@seed.pawpal.com",
    phone: "+54 9 11 5901-6789", avatarUrl: "https://randomuser.me/api/portraits/women/26.jpg",
    city: "Buenos Aires", lat: -34.5835, lng: -58.4320,
    pets: [
      { name: "Pistacho", type: "dog", breed: "Poodle", age: 1, size: "small", gender: "male", weight: 4 },
    ],
  },
  {
    name: "Ignacio Molina", email: "ignacio.molina@seed.pawpal.com",
    phone: "+54 9 11 4012-2345", avatarUrl: "https://randomuser.me/api/portraits/men/26.jpg",
    city: "Buenos Aires", lat: -34.5865, lng: -58.3950,
    pets: [
      { name: "Tango", type: "dog", breed: "Border Collie", age: 3, size: "medium", gender: "male", weight: 18 },
      { name: "Milonga", type: "dog", breed: "Border Collie", age: 2, size: "medium", gender: "female", weight: 16 },
    ],
  },
  {
    name: "Renata Ríos", email: "renata.rios@seed.pawpal.com",
    phone: "+598 95 789 012", avatarUrl: "https://randomuser.me/api/portraits/women/27.jpg",
    city: "Montevideo", lat: -34.8940, lng: -56.1210,
    pets: [
      { name: "Perla", type: "cat", breed: "Maine Coon", age: 4, size: "medium", gender: "female", weight: 6 },
    ],
  },
  {
    name: "Marcos Méndez", email: "marcos.mendez@seed.pawpal.com",
    phone: "+54 9 11 3456-0123", avatarUrl: "https://randomuser.me/api/portraits/men/27.jpg",
    city: "Buenos Aires", lat: -34.6205, lng: -58.4385,
    pets: [
      { name: "Rufus", type: "dog", breed: "Bulldog Francés", age: 2, size: "medium", gender: "male", weight: 11 },
    ],
  },
  {
    name: "Sandra Silva", email: "sandra.silva@seed.pawpal.com",
    phone: "+54 9 11 4678-4567", avatarUrl: "https://randomuser.me/api/portraits/women/28.jpg",
    city: "Buenos Aires", lat: -34.5843, lng: -58.4255,
    pets: [
      { name: "Dulce", type: "dog", breed: "Bichón Frisé", age: 6, size: "small", gender: "female", weight: 5 },
      { name: "Amaro", type: "cat", breed: "Doméstico", age: 8, size: "small", gender: "male", weight: 4 },
    ],
  },
  {
    name: "Javier Flores", email: "javier.flores@seed.pawpal.com",
    phone: "+598 96 890 123", avatarUrl: "https://randomuser.me/api/portraits/men/28.jpg",
    city: "Montevideo", lat: -34.9065, lng: -56.1938,
    pets: [
      { name: "Ñoño", type: "dog", breed: "Dálmata", age: 3, size: "large", gender: "male", weight: 28 },
    ],
  },
  {
    name: "Tamara Benítez", email: "tamara.benitez@seed.pawpal.com",
    phone: "+54 9 11 5234-7890", avatarUrl: "https://randomuser.me/api/portraits/women/29.jpg",
    city: "Buenos Aires", lat: -34.5622, lng: -58.4573,
    pets: [
      { name: "Copito", type: "dog", breed: "Samoyedo", age: 1, size: "large", gender: "male", weight: 20 },
    ],
  },
  {
    name: "Kevin Ortega", email: "kevin.ortega@seed.pawpal.com",
    phone: "+54 9 11 4345-9012", avatarUrl: "https://randomuser.me/api/portraits/men/29.jpg",
    city: "Buenos Aires", lat: -34.6230, lng: -58.3725,
    pets: [
      { name: "Lola", type: "dog", breed: "Yorkshire Terrier", age: 4, size: "small", gender: "female", weight: 3 },
      { name: "Coco", type: "cat", breed: "Ragdoll", age: 2, size: "small", gender: "male", weight: 5.5 },
    ],
  },
  {
    name: "Valeria Jiménez", email: "valeria.jimenez@seed.pawpal.com",
    phone: "+598 97 901 234", avatarUrl: "https://randomuser.me/api/portraits/women/30.jpg",
    city: "Montevideo", lat: -34.9165, lng: -56.1655,
    pets: [
      { name: "Frida", type: "dog", breed: "Salchicha", age: 3, size: "small", gender: "female", weight: 8 },
    ],
  },
  {
    name: "Luis Rojas", email: "luis.rojas@seed.pawpal.com",
    phone: "+54 9 11 3789-3456", avatarUrl: "https://randomuser.me/api/portraits/men/30.jpg",
    city: "Buenos Aires", lat: -34.6072, lng: -58.4858,
    pets: [
      { name: "Kiara", type: "dog", breed: "Husky Siberiano", age: 2, size: "large", gender: "female", weight: 22 },
    ],
  },
  {
    name: "María Fernández", email: "maria.fernandez@seed.pawpal.com",
    phone: "+54 9 11 4512-6789", avatarUrl: "https://randomuser.me/api/portraits/women/31.jpg",
    city: "Buenos Aires", lat: -34.5858, lng: -58.3962,
    pets: [
      { name: "Manchita", type: "cat", breed: "Calicó", age: 5, size: "small", gender: "female", weight: 3.5 },
      { name: "Gordo", type: "dog", breed: "Basset Hound", age: 4, size: "medium", gender: "male", weight: 20 },
    ],
  },
  {
    name: "Maximiliano González", email: "maximiliano.gonzalez@seed.pawpal.com",
    phone: "+598 98 012 345", avatarUrl: "https://randomuser.me/api/portraits/men/31.jpg",
    city: "Montevideo", lat: -34.9265, lng: -56.1715,
    pets: [
      { name: "Thor", type: "dog", breed: "Akita Inu", age: 3, size: "large", gender: "male", weight: 32 },
    ],
  },
  {
    name: "Inés Suárez", email: "ines.suarez@seed.pawpal.com",
    phone: "+54 9 11 5890-0123", avatarUrl: "https://randomuser.me/api/portraits/women/32.jpg",
    city: "Buenos Aires", lat: -34.5838, lng: -58.4270,
    pets: [
      { name: "Cannoli", type: "cat", breed: "Europeo Común", age: 2, size: "small", gender: "male", weight: 4 },
      { name: "Perlita", type: "dog", breed: "Maltés", age: 5, size: "small", gender: "female", weight: 4 },
    ],
  },
];

// ─── SERVICE DESCRIPTIONS ─────────────────────────────────────────────────────

function svcDesc(type: ServiceType): string {
  const m: Record<ServiceType, string> = {
    guarderia:     "Tu mascota se queda conmigo en un ambiente familiar. Cuidado completo y mucho cariño.",
    paseo:         "Paseo seguro con correa y reporte de fotos. Ruta adaptada al ritmo de tu mascota.",
    visita:        "Visita a domicilio para alimentar, jugar y asegurarse de que todo esté bien.",
    entrenamiento: "Sesiones de adiestramiento con técnicas de refuerzo positivo.",
  };
  return m[type];
}

// ─── MUTATIONS ────────────────────────────────────────────────────────────────

export const seedSitters = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    const guard = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "valentina.garcia@seed.pawpal.com"))
      .first();
    if (guard) return { skipped: true, message: "Sitters already seeded." };

    let sitterCount = 0;

    for (const s of SITTERS) {
      const userId = await ctx.db.insert("users", {
        email: s.email,
        name: s.name,
        phone: s.phone,
        avatarUrl: s.avatarUrl,
        role: "sitter",
        roles: ["sitter"],
        city: s.city,
        latitude: s.lat,
        longitude: s.lng,
        isActive: true,
        isEmailVerified: true,
        updatedAt: now,
      });

      await ctx.db.insert("sitterProfiles", {
        userId,
        bio: s.bio,
        headline: s.headline,
        experienceYears: s.experienceYears,
        serviceRadius: 10,
        isAvailable: true,
        instantBooking: true,
        acceptsDogs: s.acceptsDogs,
        acceptsCats: s.acceptsCats,
        acceptsSmallDogs: s.acceptsSmall,
        acceptsMediumDogs: s.acceptsMedium,
        acceptsLargeDogs: s.acceptsLarge,
        maxPetsPerBooking: 3,
        hasYard: s.hasYard,
        homeType: s.homeType,
        hasOtherPets: false,
        rating: s.rating,
        reviewCount: s.reviewCount,
        responseRate: 96,
        responseTime: "< 1 hora",
        completedBookings: s.completedBookings,
        repeatClientRate: 62,
        galleryUrls: [],
        badge: s.badge,
        updatedAt: now,
      });

      for (const svc of s.services) {
        await ctx.db.insert("sitterServices", {
          sitterId: userId,
          type: svc.type,
          name: svc.name,
          description: svcDesc(svc.type),
          basePrice: svc.price,
          additionalPetPrice: Math.round(svc.price * 0.4),
          duration: svc.duration,
          maxPets: 3,
          petTypesAccepted: svc.petTypes,
          petSizesAccepted: svc.sizes,
          isEnabled: true,
          updatedAt: now,
        });
      }

      // Mon–Fri availability
      for (let day = 1; day <= 5; day++) {
        await ctx.db.insert("sitterAvailability", {
          sitterId: userId,
          dayOfWeek: day,
          startTime: "08:00",
          endTime: "18:00",
          isRecurring: true,
          isAvailable: true,
          updatedAt: now,
        });
      }
      // Weekends for some
      if (s.weekends) {
        await ctx.db.insert("sitterAvailability", {
          sitterId: userId,
          dayOfWeek: 6,
          startTime: "09:00",
          endTime: "14:00",
          isRecurring: true,
          isAvailable: true,
          updatedAt: now,
        });
      }

      sitterCount++;
    }

    return { skipped: false, message: `Seeded ${sitterCount} sitters.` };
  },
});

export const seedOwners = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    const guard = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "agustina.lopez@seed.pawpal.com"))
      .first();
    if (guard) return { skipped: true, message: "Owners already seeded." };

    let ownerCount = 0;
    let petCount = 0;

    for (const o of OWNERS) {
      const userId = await ctx.db.insert("users", {
        email: o.email,
        name: o.name,
        phone: o.phone,
        avatarUrl: o.avatarUrl,
        role: "owner",
        roles: ["owner"],
        city: o.city,
        latitude: o.lat,
        longitude: o.lng,
        isActive: true,
        isEmailVerified: true,
        updatedAt: now,
      });

      await ctx.db.insert("ownerProfiles", {
        userId,
        totalBookings: 0,
        totalSpent: 0,
        notificationPreferences: { email: true, push: true, sms: false },
        updatedAt: now,
      });

      for (const pet of o.pets) {
        await ctx.db.insert("pets", {
          ownerId: userId,
          name: pet.name,
          type: pet.type,
          breed: pet.breed,
          age: pet.age,
          size: pet.size,
          gender: pet.gender,
          weight: pet.weight,
          isNeutered: true,
          isVaccinated: true,
          isActive: true,
          updatedAt: now,
        });
        petCount++;
      }

      ownerCount++;
    }

    return { skipped: false, message: `Seeded ${ownerCount} owners and ${petCount} pets.` };
  },
});

// ─── FIX SEED DATA ────────────────────────────────────────────────────────────

// Avatar URL map: email prefix → Unsplash portrait path
const AVATAR_MAP: Record<string, string> = {
  "valentina.garcia":   "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=200&h=200&fit=crop&crop=face",
  "matias.lopez":       "https://images.unsplash.com/photo-1564564321837-a57b7070ac4f?w=200&h=200&fit=crop&crop=face",
  "camila.fernandez":   "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&h=200&fit=crop&crop=face",
  "santiago.rodriguez": "https://images.unsplash.com/photo-1531891437562-4301cf35b7e4?w=200&h=200&fit=crop&crop=face",
  "luciana.gonzalez":   "https://images.unsplash.com/photo-1544717305-2782549b5136?w=200&h=200&fit=crop&crop=face",
  "nicolas.martinez":   "https://images.unsplash.com/photo-1504257432389-52343af06ae3?w=200&h=200&fit=crop&crop=face",
  "martina.perez":      "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&h=200&fit=crop&crop=face",
  "franco.torres":      "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&h=200&fit=crop&crop=face",
  "sofia.diaz":         "https://images.unsplash.com/photo-1489424731084-a5d8b219a5bb?w=200&h=200&fit=crop&crop=face",
  "agustin.ruiz":       "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&h=200&fit=crop&crop=face",
  "florencia.morales":  "https://images.unsplash.com/photo-1502767089025-6572583495f9?w=200&h=200&fit=crop&crop=face",
  "sebastian.suarez":   "https://images.unsplash.com/photo-1528892952291-009c663ce843?w=200&h=200&fit=crop&crop=face",
  "rocio.castro":       "https://images.unsplash.com/photo-1534751516642-a1af1ef26a56?w=200&h=200&fit=crop&crop=face",
  "lucas.romero":       "https://images.unsplash.com/photo-1557862921-37829c790f19?w=200&h=200&fit=crop&crop=face",
  "belen.herrera":      "https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43?w=200&h=200&fit=crop&crop=face",
  "tomas.vargas":       "https://images.unsplash.com/photo-1548372290-8d01b6c8e78c?w=200&h=200&fit=crop&crop=face",
  "carolina.molina":    "https://images.unsplash.com/photo-1558898479-33c0057a5d12?w=200&h=200&fit=crop&crop=face",
  "gonzalo.rios":       "https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=200&h=200&fit=crop&crop=face",
  "daniela.mendez":     "https://images.unsplash.com/photo-1496440737103-cd596325d314?w=200&h=200&fit=crop&crop=face",
  "facundo.silva":      "https://images.unsplash.com/photo-1618641986557-1ecd230959aa?w=200&h=200&fit=crop&crop=face",
  "elena.flores":       "https://images.unsplash.com/photo-1509967419530-da38b4704bc6?w=200&h=200&fit=crop&crop=face",
  "leandro.benitez":    "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&h=200&fit=crop&crop=face",
  "fernanda.ortega":    "https://images.unsplash.com/photo-1499952127939-9bbf5af6c51c?w=200&h=200&fit=crop&crop=face",
  "ezequiel.jimenez":   "https://images.unsplash.com/photo-1519058082700-08a0b56da9b4?w=200&h=200&fit=crop&crop=face",
  "guadalupe.rojas":    "https://images.unsplash.com/photo-1485875437071-bb711905f5eb?w=200&h=200&fit=crop&crop=face",
};

// Market-rate prices (raw ARS integers) by city and service type (±20% variation per sitter)
const BA_PRICES: Record<ServiceType, number[]> = {
  guarderia:      [20000, 16000, 22000, 18000, 20000, 24000, 20000, 22000, 16000, 20000, 18000, 22000, 20000, 24000, 16000, 20000, 18000, 22000, 20000, 16000, 22000, 18000, 20000, 24000, 18000],
  paseo:          [10000,  8000, 11000,  9000, 10000, 12000, 10000, 11000,  8000, 10000,  9000, 11000, 10000, 12000,  8000, 10000,  9000, 11000, 10000,  8000, 11000,  9000, 10000, 12000,  9000],
  visita:         [ 8000,  6000,  9000,  7000,  8000, 10000,  8000,  9000,  6000,  8000,  7000,  9000,  8000, 10000,  6000,  8000,  7000,  9000,  8000,  6000,  9000,  7000,  8000, 10000,  7000],
  entrenamiento:  [15000, 12000, 16000, 13000, 15000, 18000, 15000, 16000, 12000, 15000, 13000, 16000, 15000, 18000, 12000, 15000, 13000, 16000, 15000, 12000, 16000, 13000, 15000, 18000, 13000],
};

const MVD_PRICES: Record<ServiceType, number[]> = {
  guarderia:      [14000, 11000, 17000, 13000, 14000, 16000, 14000, 17000, 11000, 14000, 13000, 16000, 14000, 17000, 11000, 14000, 13000, 16000, 14000, 11000, 17000, 13000, 14000, 16000, 13000],
  paseo:          [ 8000,  6000,  9000,  7000,  8000, 10000,  8000,  9000,  6000,  8000,  7000,  9000,  8000, 10000,  6000,  8000,  7000,  9000,  8000,  6000,  9000,  7000,  8000, 10000,  7000],
  visita:         [ 7000,  6000,  8000,  6000,  7000,  8000,  7000,  8000,  6000,  7000,  6000,  8000,  7000,  8000,  6000,  7000,  6000,  8000,  7000,  6000,  8000,  6000,  7000,  8000,  6000],
  entrenamiento:  [11000,  9000, 13000, 10000, 11000, 13000, 11000, 13000,  9000, 11000, 10000, 13000, 11000, 13000,  9000, 11000, 10000, 13000, 11000,  9000, 13000, 10000, 11000, 13000, 10000],
};

export const fixSeedData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const SEED_DOMAIN = "@seed.pawpal.com";
    let avatarFixed = 0;
    let pricesFixed = 0;

    // Get all seeded sitter users by their emails
    const sitterEmails = Object.keys(AVATAR_MAP).map(k => k + SEED_DOMAIN);

    for (let idx = 0; idx < sitterEmails.length; idx++) {
      const email = sitterEmails[idx];
      const prefix = email.replace(SEED_DOMAIN, "");
      const user = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .first();
      if (!user) continue;

      // Fix avatar URL
      const correctAvatar = AVATAR_MAP[prefix];
      if (correctAvatar && user.avatarUrl !== correctAvatar) {
        await ctx.db.patch(user._id, { avatarUrl: correctAvatar });
        avatarFixed++;
      }

      // Remove badge from seed sitters (badges are earned, not given)
      const profile = await ctx.db
        .query("sitterProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .first();
      if (profile && profile.badge) {
        await ctx.db.patch(profile._id, { badge: undefined } as any);
      }

      // Determine city for price table
      const isMontevideo = (user.city ?? "").toLowerCase().includes("montevideo");
      const priceTable = isMontevideo ? MVD_PRICES : BA_PRICES;

      // Fix service prices
      const services = await ctx.db
        .query("sitterServices")
        .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
        .collect();

      for (const svc of services) {
        const typeKey = svc.type as ServiceType;
        const priceRow = priceTable[typeKey];
        if (!priceRow) continue;
        const newPrice = priceRow[idx % priceRow.length];
        await ctx.db.patch(svc._id, {
          basePrice: newPrice,
        });
        pricesFixed++;
      }
    }

    return { avatarFixed, pricesFixed };
  },
});

export const runFixSeedData = mutation({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Not authenticated");

    const user = await ctx.db.get(authUserId);
    if (!user || !hasRole(user, "admin")) throw new Error("Not authorized: admin only");

    const SEED_DOMAIN = "@seed.pawpal.com";
    let avatarFixed = 0;
    let pricesFixed = 0;

    const sitterEmails = Object.keys(AVATAR_MAP).map(k => k + SEED_DOMAIN);

    for (let idx = 0; idx < sitterEmails.length; idx++) {
      const email = sitterEmails[idx];
      const prefix = email.replace(SEED_DOMAIN, "");
      const sitterUser = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .first();
      if (!sitterUser) continue;

      // Fix avatar URL
      const correctAvatar = AVATAR_MAP[prefix];
      if (correctAvatar && sitterUser.avatarUrl !== correctAvatar) {
        await ctx.db.patch(sitterUser._id, { avatarUrl: correctAvatar });
        avatarFixed++;
      }

      // Determine city for price table
      const isMontevideo = (sitterUser.city ?? "").toLowerCase().includes("montevideo");
      const priceTable = isMontevideo ? MVD_PRICES : BA_PRICES;

      // Fix service prices
      const services = await ctx.db
        .query("sitterServices")
        .withIndex("by_sitterId", (q) => q.eq("sitterId", sitterUser._id))
        .collect();

      for (const svc of services) {
        const typeKey = svc.type as ServiceType;
        const priceRow = priceTable[typeKey];
        if (!priceRow) continue;
        const newPrice = priceRow[idx % priceRow.length];
        await ctx.db.patch(svc._id, {
          basePrice: newPrice,
        });
        pricesFixed++;
      }
    }

    return { avatarFixed, pricesFixed };
  },
});
