import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import {
  AdminAlgorithms, AdminSettingsDto, AdminUser, BatchResult, CalibrationAnswer, CalibrationOut,
  Content, ContentPage, ContinueItem, DataSource, EvalResult, EvalRunBody, EventRow, ExportSummary, Facets, ImportResult, InteractionRow, Overview, Paged,
  PassageMap, Progress, Reco, RegisterBody, TopContent, TrackEvent, User,
} from './models';

type Query = Record<string, string | number | undefined | null>;

function toParams(query: Query): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  // --- auth ---
  register(body: RegisterBody) {
    return this.http.post<User>(`${API_URL}/auth/register`, body);
  }
  login(email: string, password: string) {
    return this.http.post<{ access_token: string }>(`${API_URL}/auth/login`, { email, password });
  }
  me() {
    return this.http.get<User>(`${API_URL}/me`);
  }

  // --- catalogue ---
  contents(filters: Query) {
    return this.http.get<ContentPage>(`${API_URL}/contents`, { params: toParams(filters) });
  }
  facets(filters: Query) {
    return this.http.get<Facets>(`${API_URL}/contents/facets`, { params: toParams(filters) });
  }
  content(id: number) {
    return this.http.get<Content>(`${API_URL}/contents/${id}`);
  }

  // --- recommandations (moteur actif) ---
  recommendations(limit = 8) {
    return this.http.get<Reco>(`${API_URL}/recommendations`, { params: { limit } });
  }

  // --- engagement ---
  click(id: number) {
    return this.http.post(`${API_URL}/interactions`, { content_id: id, type: 'click' });
  }
  continueWatching() {
    return this.http.get<ContinueItem[]>(`${API_URL}/progress/continue-watching`);
  }
  getProgress(id: number) {
    return this.http.get<Progress>(`${API_URL}/progress/${id}`);
  }
  saveProgress(id: number, lastPositionSec: number, percent: number) {
    return this.http.put<Progress>(`${API_URL}/progress/${id}`, {
      last_position_sec: lastPositionSec,
      percent,
    });
  }
  favorites() {
    return this.http.get<Content[]>(`${API_URL}/favorites`);
  }
  addFavorite(id: number) {
    return this.http.post(`${API_URL}/favorites/${id}`, {});
  }
  removeFavorite(id: number) {
    return this.http.delete(`${API_URL}/favorites/${id}`);
  }
  rate(id: number, stars: number) {
    return this.http.put(`${API_URL}/ratings/${id}`, { stars });
  }

  // --- evenements de lecture (play, pause, seek, heartbeat ...) ---
  sendEvents(events: TrackEvent[]) {
    return this.http.post<BatchResult>(`${API_URL}/events/batch`, { events });
  }

  // ======================= administration =======================
  adminAlgorithms() {
    return this.http.get<AdminAlgorithms>(`${API_URL}/admin/algorithms`);
  }
  setActiveAlgorithm(algorithm: string) {
    return this.http.put<{ active: string }>(`${API_URL}/admin/algorithms/active`, { algorithm });
  }
  adminPreview(algorithm: string, userId: number, limit = 8) {
    return this.http.get<Reco>(`${API_URL}/admin/algorithms/${algorithm}/preview`, {
      params: { user_id: userId, limit },
    });
  }
  adminSettings() {
    return this.http.get<AdminSettingsDto>(`${API_URL}/admin/settings`);
  }
  setDataSource(dataSource: DataSource) {
    return this.http.put<{ data_source: DataSource }>(`${API_URL}/admin/settings`, {
      data_source: dataSource,
    });
  }
  adminUsers(query: Query) {
    return this.http.get<AdminUser[]>(`${API_URL}/admin/users`, { params: toParams(query) });
  }
  overview(data?: DataSource | null) {
    return this.http.get<Overview>(`${API_URL}/admin/analytics/overview`, { params: toParams({ data }) });
  }
  /** URL sans "/analytics/events" : ce motif est bloque par les bloqueurs de publicite. */
  eventRows(query: Query) {
    return this.http.get<Paged<EventRow>>(`${API_URL}/admin/analytics/playback`, { params: toParams(query) });
  }
  interactionRows(query: Query) {
    return this.http.get<Paged<InteractionRow>>(`${API_URL}/admin/analytics/interactions`, {
      params: toParams(query),
    });
  }
  topContents(limit = 10, data?: DataSource | null) {
    return this.http.get<TopContent[]>(`${API_URL}/admin/analytics/top-contents`, { params: toParams({ limit, data }) });
  }
  passageMap(contentId: number, segment: number) {
    return this.http.get<PassageMap>(`${API_URL}/admin/analytics/passage-map`, {
      params: { content_id: contentId, segment },
    });
  }
  importInteractions(body: unknown) {
    return this.http.post<ImportResult>(`${API_URL}/admin/import/interactions`, body);
  }

  // --- calibrage de gouts ---
  calibration(count = 10) {
    return this.http.get<CalibrationOut>(`${API_URL}/calibration`, { params: { count } });
  }
  saveCalibration(answers: { content_id: number; answer: CalibrationAnswer }[]) {
    return this.http.post<{ saved: number }>(`${API_URL}/calibration`, { answers });
  }

  // --- evaluation offline (admin) ---
  runEvaluation(body: EvalRunBody) {
    return this.http.post<EvalResult>(`${API_URL}/admin/evaluation/run`, body);
  }
  lastEvaluation() {
    return this.http.get<EvalResult | null>(`${API_URL}/admin/evaluation/last`);
  }

  // --- export JSON des interactions (admin), avec filtre de periode ---
  exportInteractions(data: DataSource | null, includeEvents = true, since?: string | null, until?: string | null) {
    return this.http.get(`${API_URL}/admin/export/interactions`, {
      params: toParams({ data, include_events: includeEvents ? 'true' : 'false', since, until }),
      responseType: 'blob',
    });
  }
  exportSummary(data: DataSource | null, since?: string | null, until?: string | null) {
    return this.http.get<ExportSummary>(`${API_URL}/admin/export/summary`, {
      params: toParams({ data, since, until }),
    });
  }
}