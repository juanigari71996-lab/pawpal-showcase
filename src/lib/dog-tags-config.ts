export interface DogTag {
  id: string;
  label: string;
}

export interface DogTagGroup {
  label: string;
  color: string;
  tags: DogTag[];
  exclusive?: string[]; // IDs that are mutually exclusive within this group
}

export const DOG_TAG_GROUPS: DogTagGroup[] = [
  {
    label: "Temperamento",
    color: "emerald",
    tags: [
      { id: "tranquilo", label: "Tranquilo" },
      { id: "energetico", label: "Energético" },
      { id: "ansioso", label: "Ansioso" },
      { id: "agresivo", label: "Agresivo" },
      { id: "sociable", label: "Sociable" },
      { id: "timido", label: "Tímido" },
    ],
  },
  {
    label: "Hábitos",
    color: "blue",
    tags: [
      { id: "necesidades_afuera", label: "Hace sus necesidades afuera" },
      { id: "necesidades_adentro", label: "Adentro" },
      { id: "avisa_para_salir", label: "Avisa para salir" },
    ],
    exclusive: ["necesidades_afuera", "necesidades_adentro"],
  },
  {
    label: "Manejo",
    color: "amber",
    tags: [
      { id: "facil_de_manejar", label: "Fácil de manejar" },
      { id: "tira_de_la_correa", label: "Tira de la correa" },
      { id: "se_escapa", label: "Se escapa" },
      { id: "no_le_gustan_otros_perros", label: "No le gustan otros perros" },
    ],
  },
  {
    label: "Alertas",
    color: "red",
    tags: [
      { id: "muerde", label: "Muerde" },
      { id: "ladra_mucho", label: "Ladra mucho" },
      { id: "destructivo", label: "Destructivo" },
      { id: "necesita_medicacion", label: "Necesita medicación" },
    ],
  },
];

export const ALL_DOG_TAGS = DOG_TAG_GROUPS.flatMap((g) => g.tags);
export const ALL_DOG_TAG_IDS = ALL_DOG_TAGS.map((t) => t.id);

const tagMap = new Map(ALL_DOG_TAGS.map((t) => [t.id, t]));

export function getTagLabel(id: string): string {
  return tagMap.get(id)?.label ?? id;
}

export function getTagColor(id: string): string {
  for (const group of DOG_TAG_GROUPS) {
    if (group.tags.some((t) => t.id === id)) {
      return group.color;
    }
  }
  return "gray";
}

const alertIds = new Set(DOG_TAG_GROUPS.find((g) => g.label === "Alertas")!.tags.map((t) => t.id));
export const ALERT_TAG_IDS = alertIds;
