import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import { Content, DataSource, Paged } from './models';

export interface AdminContent extends Content {
  is_published: boolean;
  source: string;
  interactions: number;
}

export interface ContentForm {
  type: string;
  title: string;
  description: string;
  sport: string;
  level: string;
  duration_min: number | null;
  category: string;
  tags: string[];
  video_url: string;
  thumbnail_url: string;
  language: string;
  is_published: boolean;
}

export interface YoutubeInfo {
  video_url: string;
  title: string;
  duration_sec: number;      // 0 = inconnue
  thumbnail_url: string;
}

export interface Account {
  id: number;
  email: string;
  name: string;
  role: string;
  level: string | null;
  preferred_sports: string[];
  synthetic: boolean;
  interactions: number;
  last_activity: string | null;
  created_at: string;
}

export interface AccountForm {
  email: string;
  name: string;
  role: string;
  level: string | null;
  preferred_sports: string[];
  password: string | null;   // null en modification = mot de passe inchange
}

export interface Deleted {
  deleted: number;
  interactions_deleted: number;
}

type Query = Record<string, string | number | null>;

function toParams(query: Query): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== '') params = params.set(key, value);
  }
  return params;
}

/** Message affichable : celui du serveur s'il en donne un, sinon une phrase generale. */
export function errorText(err: { status?: number; error?: { detail?: unknown } }): string {
  const detail = err?.error?.detail;
  if (typeof detail === 'string') return detail;
  if (err?.status === 422) return 'Un champ est incomplet ou invalide. Vérifie le formulaire.';
  if (!err?.status) return 'Impossible de joindre le serveur.';
  return `L'opération a échoué (HTTP ${err.status}).`;
}

@Injectable({ providedIn: 'root' })
export class AdminCrud {
  private http = inject(HttpClient);
  private contentsUrl = `${API_URL}/admin/contents`;
  private accountsUrl = `${API_URL}/admin/accounts`;

  // --- contenus ---
  contents(query: Query) {
    return this.http.get<Paged<AdminContent>>(this.contentsUrl, { params: toParams(query) });
  }
  /** id = null : creation. */
  saveContent(id: number | null, body: ContentForm) {
    return id === null
      ? this.http.post<AdminContent>(this.contentsUrl, body)
      : this.http.put<AdminContent>(`${this.contentsUrl}/${id}`, body);
  }
  publish(id: number, isPublished: boolean) {
    return this.http.patch<AdminContent>(`${this.contentsUrl}/${id}`, { is_published: isPublished });
  }
  deleteContent(id: number) {
    return this.http.delete<Deleted>(`${this.contentsUrl}/${id}`);
  }
  youtube(url: string, exceptId: number | null) {
    return this.http.get<YoutubeInfo>(`${this.contentsUrl}/youtube`, { params: toParams({ url, except_id: exceptId }) });
  }

  // --- utilisateurs ---
  accounts(query: Query & { data: DataSource }) {
    return this.http.get<Paged<Account>>(this.accountsUrl, { params: toParams(query) });
  }
  saveAccount(id: number | null, body: AccountForm) {
    return id === null
      ? this.http.post<Account>(this.accountsUrl, body)
      : this.http.put<Account>(`${this.accountsUrl}/${id}`, body);
  }
  deleteAccount(id: number) {
    return this.http.delete<Deleted>(`${this.accountsUrl}/${id}`);
  }
}