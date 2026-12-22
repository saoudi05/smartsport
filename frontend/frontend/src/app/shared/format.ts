export const SPORTS = ['Fitness', 'Musculation', 'Football', 'Running', 'Yoga', 'Natation'];

const COLORS: Record<string, string> = {
  Fitness: '#FF6B2C',
  Musculation: '#3DA5FF',
  Football: '#C8F31D',
  Running: '#FFC857',
  Yoga: '#A78BFA',
  Natation: '#2EC4B6',
};
export const sportColor = (sport: string): string => COLORS[sport] ?? '#A3AED0';

const LEVELS: Record<string, string> = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Avancé',
};
export const levelLabel = (level: string): string => LEVELS[level] ?? level;

const TYPES: Record<string, string> = {
  video: 'Vidéo',
  exercise: 'Exercice',
  program: 'Programme',
  article: 'Article',
};
export const typeLabel = (type: string): string => TYPES[type] ?? type;

export function durationLabel(sec: number): string {
  if (!sec) return '';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

/** Duree affichee : pour un programme, c'est la duree d'une seance. */
export function contentDuration(c: { type: string; duration_sec: number }): string {
  const label = durationLabel(c.duration_sec);
  return label && c.type === 'program' ? `${label} / séance` : label;
}

export function mmss(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Extrait l'identifiant d'une URL youtube.com/watch?v=ID (ou youtu.be/ID). */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = /(?:[?&]v=|youtu\.be\/)([\w-]{11})/.exec(url);
  return match ? match[1] : null;
}