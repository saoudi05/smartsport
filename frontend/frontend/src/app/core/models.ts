export interface User {
  id: number;
  email: string;
  name: string;
  role: string;
  level: string | null;
  goal: string | null;
  preferred_sports: string[];
}

export interface Content {
  id: number;
  type: string;
  title: string;
  description: string;
  sport: string;
  level: string;
  duration_sec: number;
  category: string | null;
  tags: string[];
  video_url: string | null;
  thumbnail_url: string | null;
  language: string;
  avg_rating: number | null;
  ratings_count: number;
}

export interface ContentPage {
  items: Content[];
  total: number;
  page: number;
  page_size: number;
}

export interface ContinueItem {
  content: Content;
  last_position_sec: number;
  percent: number;
}

export interface Progress {
  content_id: number;
  last_position_sec: number;
  percent: number;
}

export interface RegisterBody {
  email: string;
  password: string;
  name: string;
  level: string | null;
  preferred_sports: string[];
}

/** Reponse de GET /recommendations (moteur actif choisi par l'admin). */
export interface RecoItem extends Content {
  score: number;
  reason: string;
}
export interface Reco {
  algorithm: string;
  algorithm_name: string;
  reason: string;
  fallback: boolean;
  items: RecoItem[];
  data_source?: string;
  users_in_matrix?: number;
}

/** Evenement de lecture (contrat : play, playing, pause, seek, heartbeat, ...). */
export type TrackEventType =
  | 'play' | 'playing' | 'pause' | 'seek' | 'rate_change'
  | 'heartbeat' | 'waiting' | 'visibility_change' | 'ended';

export interface TrackEvent {
  schema_version: 1;
  event_id: string;
  session_id: string;
  sequence: number;
  content_id: number;
  event_type: TrackEventType;
  occurred_at: string;
  position_seconds: number;
  payload: Record<string, unknown>;
}

export interface BatchResult {
  results: { event_id: string; status: string }[];
}

// ======================= Administration =======================
export type DataSource = 'real' | 'synthetic' | 'all';

export interface AlgorithmParam {
  key: string;
  label: string;
  default: number;
  min: number;
  max: number;
}

export interface AlgorithmInfo {
  id: string;
  name: string;
  family: string;
  summary: string;
  steps: string[];
  limits: string[];
  needs_user: boolean;
  params: AlgorithmParam[];
  available: boolean;
  unavailable_reason: string;
  active: boolean;
}

export interface AdminAlgorithms {
  active: string;
  data_source: DataSource;
  algorithms: AlgorithmInfo[];
}

export interface AdminSettingsDto {
  data_source: DataSource;
  active_algorithm: string;
  data_sources: string[];
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: string;
  synthetic: boolean;
  interactions: number;
}

export interface Overview {
  data_source: DataSource;
  users: number;
  contents: number;
  interactions: number;
  interactions_by_type: Record<string, number>;
  events: number;
  events_by_type: Record<string, number>;
  favorites: number;
  watch_seconds: number;
}

export interface Paged<T> {
  total: number;
  page: number;
  page_size: number;
  items: T[];
}

export interface EventRow {
  id: number;
  event_type: string;
  user: string;
  user_id: number;
  synthetic: boolean;
  content_id: number;
  content: string;
  position_seconds: number;
  payload: Record<string, unknown>;
  occurred_at: string;
}

export interface InteractionRow {
  id: number;
  type: string;
  user: string;
  user_id: number;
  synthetic: boolean;
  content_id: number;
  content: string;
  value: number;
  watch_percent: number;
  created_at: string;
}

export interface TopContent {
  content_id: number;
  title: string;
  sport: string;
  users: number;
  views: number;
  completes: number;
  favorites: number;
  avg_rating: number | null;
  ratings: number;
  watch_seconds: number;
}

export interface PassageSegment {
  index: number;
  start: number;
  end: number;
  viewers: number;
  reviewed: number;
  skipped: number;
}

export interface PassageMap {
  content_id: number;
  title: string;
  duration_sec: number;
  segment_seconds: number;
  participants: number;
  viewers_total: number;
  segments: PassageSegment[];
}

export interface ImportResult {
  created_users: number;
  interactions_added: number;
  events_added: number;
  events_skipped: number;
  skipped: { index: number; reason: string }[];
  skipped_total: number;
}

// ======================= Etape 8 : calibrage + evaluation =======================
export type CalibrationAnswer = 'like' | 'meh' | 'dislike';

export interface CalibrationOut {
  done: boolean;
  items: Content[];
}

export interface EvalMetrics {
  precision: number;
  recall: number;
  hit_rate: number;
  ndcg: number;
  coverage?: number;
}

export interface EvalRow {
  algorithm: string;
  name: string;
  family: string;
  metrics: EvalMetrics;
  ci95: EvalMetrics;
}

export interface EvalResult {
  config: { k: number; threshold: number; holdout: number; max_users: number; min_positives: number; seed: number; data: DataSource };
  users_in_matrix: number;
  users_evaluated: number;
  seconds: number;
  warnings: string[];
  results: EvalRow[];
  ran_at: string;
}

export interface EvalRunBody {
  data?: DataSource;
  k: number;
  threshold: number;
  max_users: number;
  seed: number;
}

// ======================= Etape 8b : filtres avec compteurs + export =======================
export interface Facets {
  sport: Record<string, number>;
  level: Record<string, number>;
  type: Record<string, number>;
  duration: Record<string, number>;
  total: number;
}
export interface ExportSummary {
  data_source: DataSource;
  interactions: number;
  users: number;
  events: number;
  max_rows: number;
}