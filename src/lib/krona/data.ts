import avatar1 from "@/assets/avatar-1.jpg";
import avatar2 from "@/assets/avatar-2.jpg";
import avatar3 from "@/assets/avatar-3.jpg";
import avatar4 from "@/assets/avatar-4.jpg";
import cover1 from "@/assets/cover-1.jpg";
import cover2 from "@/assets/cover-2.jpg";
import cover3 from "@/assets/cover-3.jpg";
import cover4 from "@/assets/cover-4.jpg";
import cover5 from "@/assets/cover-5.jpg";
import cover6 from "@/assets/cover-6.jpg";

import type { Genre, UploadMode } from "./rules";

export type Tone = "lime" | "hot" | "gold" | "sky" | "violet";

export interface Artist {
  id: string;
  name: string;
  handle: string;
  avatar?: string | undefined;
  tone: Tone;
  genre: Genre;
  role: "Artista" | "Productor" | "Ingeniero";
  city: string;
  votes: number;
  trend: number;
  clanId?: string | undefined;
  verified?: boolean;
}

export interface Song {
  id: string;
  title: string;
  artistId: string;
  collaboration?: boolean;
  collaborators?: { id: string; name: string; handle: string }[];
  genre: Genre;
  cover: string;
  likes: number;
  comments: number;
  shares: number;
  plays: number;
  duration: number;
  bpm: number;
  mode: UploadMode;
  trend: number;
  snippetStart: number;
  beatmaker?: string | undefined;
  mix?: string | undefined;
  link?: { platform: ExternalPlatform; url: string } | undefined;
  boosted?: boolean | undefined;
  /** When the current promotion was paid (ms). */
  boostedAt?: number | undefined;
  /** Upload time (ms), newest first in the feed. */
  createdAt?: number | undefined;
  /** Video uploads are exclusive to Verified users. */
  videoUrl?: string | undefined;
  /** Public audio link; when present the player streams it instead of the demo beat. */
  audioUrl?: string | undefined;
  /** True for songs saved in the Appwrite tracks table. */
  cloud?: boolean | undefined;
  /** Author shown for cloud songs from other users. */
  byline?: { name: string; handle: string; avatar?: string | undefined } | undefined;
  createdLabel: string;
}

export type ExternalPlatform = "BandLab" | "Spotify" | "YouTube" | "Instagram";

export interface Comment {
  id: string;
  songId: string;
  authorId: string;
  text: string;
  tags: string[];
  time: string;
}

export interface Clan {
  id: string;
  name: string;
  badge: "crown" | "flame" | "skull" | "zap" | "gem" | "moon" | "swords";
  tone: Tone;
  points: number;
  rank: number;
  memberIds: string[];
  extraMembers: number;
  focus: Genre;
  motto: string;
  weeklyWins: number;
}

export type CollabType = "Busco feat" | "Busco beat" | "Busco mezcla" | "Ofrezco beats";

export interface CollabPost {
  id: string;
  authorId: string;
  type: CollabType;
  genre: Genre;
  text: string;
  time: string;
  replies: number;
  budget?: string;
}

export interface ChatMessage {
  id: string;
  from: string; // "me" or artist id
  text: string;
  time: string;
}

export interface Chat {
  id: string;
  kind: "direct" | "clan";
  artistId?: string;
  clanId?: string | undefined;
  unread: number;
  messages: ChatMessage[];
  online?: boolean;
}

export const ME_ID = "kairo";

export const ARTISTS: Artist[] = [
  {
    id: "kairo",
    name: "Kairo Vex",
    handle: "@kairovex",
    avatar: avatar1,
    tone: "lime",
    genre: "Trap",
    role: "Artista",
    city: "Medellín",
    votes: 8420,
    trend: 3,
    clanId: "lima",
  },
  {
    id: "luna",
    name: "Luna Brava",
    handle: "@lunabrava",
    avatar: avatar2,
    tone: "hot",
    genre: "R&B",
    role: "Artista",
    city: "San Juan",
    votes: 15230,
    trend: 1,
    clanId: "reinas",
    verified: true,
  },
  {
    id: "bemba",
    name: "Dr. Bemba",
    handle: "@drbemba",
    avatar: avatar3,
    tone: "sky",
    genre: "Reggaetón",
    role: "Productor",
    city: "Santo Domingo",
    votes: 11980,
    trend: 2,
    clanId: "lima",
  },
  {
    id: "zafiro",
    name: "Zafiro Frío",
    handle: "@zafirofrio",
    avatar: avatar4,
    tone: "violet",
    genre: "Drill",
    role: "Artista",
    city: "Madrid",
    votes: 13410,
    trend: -1,
    clanId: "cuervos",
    verified: true,
  },
  {
    id: "malafama",
    name: "Mala Fama MC",
    handle: "@malafamamc",
    tone: "gold",
    genre: "Rap",
    role: "Artista",
    city: "Buenos Aires",
    votes: 9870,
    trend: 4,
    clanId: "sindicato",
  },
  {
    id: "yeiko",
    name: "Yeiko Blue",
    handle: "@yeikoblue",
    tone: "sky",
    genre: "Reggaetón",
    role: "Artista",
    city: "Panamá",
    votes: 12650,
    trend: -2,
    clanId: "nocturna",
  },
  {
    id: "santi",
    name: "Santi Bloque",
    handle: "@santibloque",
    tone: "hot",
    genre: "Drill",
    role: "Artista",
    city: "Santiago",
    votes: 10340,
    trend: 0,
    clanId: "cuervos",
  },
  {
    id: "ari",
    name: "Ari Neón",
    handle: "@arineon",
    tone: "violet",
    genre: "R&B",
    role: "Artista",
    city: "CDMX",
    votes: 7650,
    trend: 5,
    clanId: "reinas",
  },
  {
    id: "tano",
    name: "El Tano 13",
    handle: "@eltano13",
    tone: "gold",
    genre: "Rap",
    role: "Artista",
    city: "Rosario",
    votes: 6980,
    trend: -3,
    clanId: "sindicato",
  },
  {
    id: "mia",
    name: "Mía Kalle",
    handle: "@miakalle",
    tone: "lime",
    genre: "Reggaetón",
    role: "Artista",
    city: "Cali",
    votes: 14120,
    trend: 2,
    clanId: "nocturna",
  },
  {
    id: "bruno",
    name: "Bruno Grimm",
    handle: "@brunogrimm",
    tone: "sky",
    genre: "Drill",
    role: "Artista",
    city: "Barcelona",
    votes: 8890,
    trend: 1,
  },
  {
    id: "kiara",
    name: "Kiara Ríos",
    handle: "@kiararios",
    tone: "hot",
    genre: "Trap",
    role: "Artista",
    city: "Caracas",
    votes: 9540,
    trend: -1,
    clanId: "lima",
  },
  {
    id: "toxic",
    name: "Toxic Beats",
    handle: "@toxicbeats",
    tone: "lime",
    genre: "Trap",
    role: "Productor",
    city: "Lima",
    votes: 5420,
    trend: 2,
    clanId: "lima",
  },
  {
    id: "vela",
    name: "Vela Mix",
    handle: "@velamix",
    tone: "gold",
    genre: "R&B",
    role: "Ingeniero",
    city: "Bogotá",
    votes: 4310,
    trend: 1,
  },
];

export const SONGS: Song[] = [
  {
    id: "s1",
    title: "Azotea",
    artistId: "kairo",
    genre: "Trap",
    cover: cover1,
    likes: 4210,
    comments: 312,
    shares: 188,
    plays: 128400,
    duration: 174,
    bpm: 140,
    mode: "Lanzamiento",
    trend: 2,
    snippetStart: 42,
    beatmaker: "Toxic Beats",
    mix: "Vela Mix",
    link: { platform: "BandLab", url: "https://www.bandlab.com" },
    createdLabel: "hace 2 días",
  },
  {
    id: "s2",
    title: "Malibú 2AM",
    artistId: "yeiko",
    genre: "Reggaetón",
    cover: cover2,
    likes: 6890,
    comments: 541,
    shares: 402,
    plays: 245100,
    duration: 196,
    bpm: 94,
    mode: "Lanzamiento",
    trend: -1,
    snippetStart: 55,
    beatmaker: "Dr. Bemba",
    mix: "Dr. Bemba",
    createdLabel: "hace 5 h",
  },
  {
    id: "s3",
    title: "Humo Lento",
    artistId: "luna",
    genre: "R&B",
    cover: cover3,
    likes: 8120,
    comments: 690,
    shares: 515,
    plays: 301900,
    duration: 208,
    bpm: 72,
    mode: "Lanzamiento",
    trend: 1,
    snippetStart: 61,
    beatmaker: "Ari Neón",
    mix: "Vela Mix",
    createdLabel: "hace 1 día",
  },
  {
    id: "s4",
    title: "Micrófono Abierto",
    artistId: "malafama",
    genre: "Rap",
    cover: cover4,
    likes: 3560,
    comments: 428,
    shares: 140,
    plays: 98700,
    duration: 223,
    bpm: 88,
    mode: "Demo (Feedback)",
    trend: 4,
    snippetStart: 30,
    beatmaker: "El Tano 13",
    createdLabel: "hace 3 h",
  },
  {
    id: "s5",
    title: "Bloque 7",
    artistId: "santi",
    genre: "Drill",
    cover: cover5,
    likes: 5230,
    comments: 377,
    shares: 260,
    plays: 176300,
    duration: 168,
    bpm: 142,
    mode: "Reto / Batalla",
    trend: 0,
    snippetStart: 20,
    beatmaker: "Bruno Grimm",
    mix: "Vela Mix",
    createdLabel: "hace 8 h",
  },
  {
    id: "s6",
    title: "Cromo",
    artistId: "zafiro",
    genre: "Trap",
    cover: cover6,
    likes: 7340,
    comments: 602,
    shares: 333,
    plays: 214800,
    duration: 181,
    bpm: 145,
    mode: "Lanzamiento",
    trend: -2,
    snippetStart: 48,
    beatmaker: "Toxic Beats",
    createdLabel: "hace 1 día",
  },
  {
    id: "s7",
    title: "Perreo en la Lluvia",
    artistId: "mia",
    genre: "Reggaetón",
    cover: cover2,
    likes: 7710,
    comments: 480,
    shares: 610,
    plays: 268500,
    duration: 189,
    bpm: 96,
    mode: "Lanzamiento",
    trend: 3,
    snippetStart: 40,
    beatmaker: "Dr. Bemba",
    createdLabel: "hace 12 h",
  },
  {
    id: "s8",
    title: "Sin Filtro",
    artistId: "tano",
    genre: "Rap",
    cover: cover4,
    likes: 2980,
    comments: 255,
    shares: 98,
    plays: 74300,
    duration: 201,
    bpm: 90,
    mode: "Reto / Batalla",
    trend: -1,
    snippetStart: 35,
    createdLabel: "hace 2 días",
  },
  {
    id: "s9",
    title: "Niebla",
    artistId: "ari",
    genre: "R&B",
    cover: cover3,
    likes: 4470,
    comments: 318,
    shares: 207,
    plays: 132600,
    duration: 214,
    bpm: 70,
    mode: "Demo (Feedback)",
    trend: 5,
    snippetStart: 58,
    mix: "Vela Mix",
    createdLabel: "hace 6 h",
  },
  {
    id: "s10",
    title: "Línea Roja",
    artistId: "bruno",
    genre: "Drill",
    cover: cover5,
    likes: 3910,
    comments: 290,
    shares: 176,
    plays: 112900,
    duration: 159,
    bpm: 141,
    mode: "Lanzamiento",
    trend: 1,
    snippetStart: 25,
    createdLabel: "hace 4 días",
  },
  {
    id: "s11",
    title: "Lima Ácida",
    artistId: "kairo",
    genre: "Trap",
    cover: cover6,
    likes: 2650,
    comments: 190,
    shares: 120,
    plays: 61200,
    duration: 166,
    bpm: 138,
    mode: "Demo (Feedback)",
    trend: 3,
    snippetStart: 33,
    beatmaker: "Toxic Beats",
    createdLabel: "hace 1 semana",
  },
  {
    id: "s12",
    title: "Lunes de Barrio",
    artistId: "kairo",
    genre: "Rap",
    cover: cover4,
    likes: 1840,
    comments: 144,
    shares: 77,
    plays: 40800,
    duration: 192,
    bpm: 92,
    mode: "Lanzamiento",
    trend: -1,
    snippetStart: 50,
    beatmaker: "Dr. Bemba",
    mix: "Vela Mix",
    createdLabel: "hace 3 semanas",
  },
  {
    id: "s13",
    title: "Fuego Lento",
    artistId: "kiara",
    genre: "Trap",
    cover: cover1,
    likes: 3320,
    comments: 210,
    shares: 150,
    plays: 88200,
    duration: 177,
    bpm: 143,
    mode: "Lanzamiento",
    trend: -1,
    snippetStart: 44,
    createdLabel: "hace 2 días",
  },
];

export const QUICK_TAGS = [
  "Mix limpio",
  "Flow duro",
  "Letra 🔥",
  "Beat pesado",
  "Hook pegajoso",
  "Voz al frente",
  "Falta bajo",
  "Repetir 🔁",
];

export const COMMENTS: Comment[] = [
  {
    id: "c1",
    songId: "s1",
    authorId: "luna",
    text: "Ese drop a los 0:45 es otra cosa 🔥",
    tags: ["Flow duro"],
    time: "2 h",
  },
  {
    id: "c2",
    songId: "s1",
    authorId: "bemba",
    text: "Mezcla bien redonda, el 808 pega sin ensuciar.",
    tags: ["Mix limpio", "Beat pesado"],
    time: "5 h",
  },
  {
    id: "c3",
    songId: "s1",
    authorId: "malafama",
    text: "La segunda estrofa me voló la cabeza",
    tags: ["Letra 🔥"],
    time: "1 d",
  },
  {
    id: "c4",
    songId: "s2",
    authorId: "mia",
    text: "Esto suena a verano todo el año 🌴",
    tags: ["Hook pegajoso"],
    time: "1 h",
  },
  {
    id: "c5",
    songId: "s2",
    authorId: "kairo",
    text: "Subiría un poco la voz en el coro",
    tags: ["Voz al frente"],
    time: "3 h",
  },
  {
    id: "c6",
    songId: "s3",
    authorId: "ari",
    text: "Las armonías del final… lloré",
    tags: ["Mix limpio"],
    time: "4 h",
  },
  {
    id: "c7",
    songId: "s4",
    authorId: "tano",
    text: "Barras de verdad, nada de relleno",
    tags: ["Flow duro", "Letra 🔥"],
    time: "30 min",
  },
  {
    id: "c8",
    songId: "s5",
    authorId: "zafiro",
    text: "Ese slide del bajo es enfermo",
    tags: ["Beat pesado"],
    time: "6 h",
  },
];

export const CLANS: Clan[] = [
  {
    id: "reinas",
    name: "Reinas del Bloque",
    badge: "crown",
    tone: "hot",
    points: 48210,
    rank: 1,
    memberIds: ["luna", "ari"],
    extraMembers: 6,
    focus: "R&B",
    motto: "Corona o nada",
    weeklyWins: 14,
  },
  {
    id: "cuervos",
    name: "Cuervos 404",
    badge: "skull",
    tone: "violet",
    points: 45780,
    rank: 2,
    memberIds: ["zafiro", "santi"],
    extraMembers: 5,
    focus: "Drill",
    motto: "Error en el sistema",
    weeklyWins: 12,
  },
  {
    id: "lima",
    name: "Lima Ácida",
    badge: "zap",
    tone: "lime",
    points: 41960,
    rank: 3,
    memberIds: ["kairo", "bemba", "kiara", "toxic"],
    extraMembers: 2,
    focus: "Trap",
    motto: "Corrosivos desde el día uno",
    weeklyWins: 11,
  },
  {
    id: "nocturna",
    name: "Nocturna",
    badge: "moon",
    tone: "sky",
    points: 39320,
    rank: 4,
    memberIds: ["yeiko", "mia"],
    extraMembers: 4,
    focus: "Reggaetón",
    motto: "La calle de noche es nuestra",
    weeklyWins: 9,
  },
  {
    id: "sindicato",
    name: "Sindicato del Flow",
    badge: "swords",
    tone: "gold",
    points: 35110,
    rank: 5,
    memberIds: ["malafama", "tano"],
    extraMembers: 3,
    focus: "Rap",
    motto: "Barras con conciencia",
    weeklyWins: 8,
  },
  {
    id: "diamante",
    name: "Diamante Sur",
    badge: "gem",
    tone: "sky",
    points: 28740,
    rank: 6,
    memberIds: [],
    extraMembers: 4,
    focus: "Trap",
    motto: "Presión hace diamantes",
    weeklyWins: 5,
  },
  {
    id: "brasa",
    name: "Brasa Norte",
    badge: "flame",
    tone: "hot",
    points: 21980,
    rank: 7,
    memberIds: [],
    extraMembers: 3,
    focus: "Reggaetón",
    motto: "Siempre encendidos",
    weeklyWins: 3,
  },
];

export const COLLABS: CollabPost[] = [
  {
    id: "p1",
    authorId: "luna",
    type: "Busco feat",
    genre: "R&B",
    text: "Tengo un tema lento a 72 BPM, falta una voz masculina para el puente. Algo tipo Brent Faiyaz.",
    time: "hace 20 min",
    replies: 12,
  },
  {
    id: "p2",
    authorId: "bemba",
    type: "Ofrezco beats",
    genre: "Reggaetón",
    text: "Pack de 5 dembows nuevos, exclusivos. Para artistas de clan, precio especial.",
    time: "hace 1 h",
    replies: 31,
    budget: "Desde 150 Krones",
  },
  {
    id: "p3",
    authorId: "zafiro",
    type: "Busco mezcla",
    genre: "Drill",
    text: "Necesito ingeniero que entienda 808 deslizados. Tema listo, solo falta mezcla y master.",
    time: "hace 3 h",
    replies: 7,
  },
  {
    id: "p4",
    authorId: "malafama",
    type: "Busco beat",
    genre: "Rap",
    text: "Busco boom bap sucio con samples de soul. Para disco que sale en diciembre.",
    time: "hace 5 h",
    replies: 18,
  },
  {
    id: "p5",
    authorId: "vela",
    type: "Busco feat",
    genre: "Trap",
    text: "Productor de Bogotá arma colaboración de 3 artistas trap. Quedan 2 cupos.",
    time: "hace 8 h",
    replies: 22,
  },
  {
    id: "p6",
    authorId: "toxic",
    type: "Ofrezco beats",
    genre: "Trap",
    text: "Beats oscuros a 140-150 BPM. Escucha el catálogo y escríbeme.",
    time: "hace 1 día",
    replies: 40,
  },
];

export const CHATS: Chat[] = [
  {
    id: "clan-lima",
    kind: "clan",
    clanId: "lima",
    unread: 5,
    messages: [
      {
        id: "m1",
        from: "bemba",
        text: "Gente, esta semana estamos a 3.800 puntos de Cuervos 👀",
        time: "21:02",
      },
      {
        id: "m2",
        from: "kiara",
        text: "Yo subo mi tema para duelos mañana temprano",
        time: "21:05",
      },
      {
        id: "m3",
        from: "toxic",
        text: "Les paso 2 beats nuevos para el reto del viernes",
        time: "21:11",
      },
      {
        id: "m4",
        from: "bemba",
        text: "Kairo, ¿te animas a impulsar Azotea? Está pegando",
        time: "21:14",
      },
      { id: "m5", from: "kiara", text: "Vamos Lima Ácida ⚡⚡", time: "21:15" },
    ],
  },
  {
    id: "dm-luna",
    kind: "direct",
    artistId: "luna",
    unread: 2,
    online: true,
    messages: [
      { id: "m1", from: "me", text: "Luna! Escuché Humo Lento, brutal 🙌", time: "19:40" },
      {
        id: "m2",
        from: "luna",
        text: "Graciaaas 🖤 vi tu post, ¿sigues buscando voz para un puente?",
        time: "20:02",
      },
      {
        id: "m3",
        from: "luna",
        text: "Te mando una idea de melodía por nota de voz",
        time: "20:03",
      },
    ],
  },
  {
    id: "dm-bemba",
    kind: "direct",
    artistId: "bemba",
    unread: 0,
    online: true,
    messages: [
      { id: "m1", from: "bemba", text: "Te dejé el stem del bajo en la carpeta", time: "Ayer" },
      { id: "m2", from: "me", text: "Perfecto, lo meto hoy en la sesión", time: "Ayer" },
    ],
  },
  {
    id: "dm-zafiro",
    kind: "direct",
    artistId: "zafiro",
    unread: 1,
    messages: [
      {
        id: "m1",
        from: "zafiro",
        text: "¿Duelo amistoso el sábado? Trap vs Drill 😈",
        time: "Lun",
      },
    ],
  },
  {
    id: "dm-malafama",
    kind: "direct",
    artistId: "malafama",
    unread: 0,
    messages: [
      { id: "m1", from: "me", text: "Tu demo está para lanzarla ya", time: "Dom" },
      { id: "m2", from: "malafama", text: "Le falta mezcla, pero gracias hermano 🤝", time: "Dom" },
    ],
  },
];

export const AUTO_REPLIES = [
  "De una 🔥",
  "Me encanta, hagámoslo",
  "Pásame el stem y lo escucho hoy",
  "Jajaja demasiado bueno",
  "Dale, ¿mañana en el estudio?",
  "Ese flow está duro 💯",
  "Te escribo apenas salga de sesión",
];

export const ACHIEVEMENTS = [
  { id: "a1", desc: "Llegaste al Top 10 del ranking de Trap con tus temas.", label: "Top 10 Trap", icon: "trophy", tone: "gold" as Tone },
  { id: "a2", desc: "Ganaste 5 duelos en la Arena con los votos de la comunidad.", label: "5 duelos ganados", icon: "swords", tone: "lime" as Tone },
  { id: "a3", desc: "Subiste tu primer tema a KRONA.", label: "Primer lanzamiento", icon: "rocket", tone: "sky" as Tone },
  { id: "a4", desc: "Te uniste a un clan y compites en la liga de clanes.", label: "Miembro de clan", icon: "shield", tone: "violet" as Tone },
  { id: "a5", desc: "Entraste a KRONA 7 días seguidos.", label: "Racha 7 días", icon: "flame", tone: "hot" as Tone },
  { id: "a6", desc: "Tus temas sumaron 100.000 reproducciones.", label: "100k reproducciones", icon: "headphones", tone: "lime" as Tone },
];

export interface DuelPair {
  id: string;
  genre: Genre;
  a: string;
  b: string;
  votesA: number;
  votesB: number;
}

export const DUELS: DuelPair[] = [
  { id: "d1", genre: "Trap", a: "s1", b: "s6", votesA: 1240, votesB: 1388 },
  { id: "d2", genre: "Reggaetón", a: "s2", b: "s7", votesA: 2210, votesB: 1990 },
  { id: "d3", genre: "Drill", a: "s5", b: "s10", votesA: 980, votesB: 1102 },
  { id: "d4", genre: "R&B", a: "s3", b: "s9", votesA: 1720, votesB: 1310 },
  { id: "d5", genre: "Rap", a: "s4", b: "s8", votesA: 860, votesB: 790 },
  { id: "d6", genre: "Trap", a: "s13", b: "s11", votesA: 640, votesB: 702 },
];

export const PLATFORMS: ExternalPlatform[] = ["BandLab", "Spotify", "YouTube", "Instagram"];

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(".0", "")}K`;
  return String(n);
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Deterministic pseudo-random waveform for a song id. */
export function waveformFor(seed: string, bars = 48): number[] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    const r = (h % 1000) / 1000;
    const envelope = 0.55 + 0.45 * Math.sin((i / bars) * Math.PI);
    out.push(Math.max(0.15, Math.min(1, r * 0.7 * envelope + 0.25)));
  }
  return out;
}
