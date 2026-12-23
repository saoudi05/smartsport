import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import { DataSource } from './models';

export interface Segment {
  id: number;
  name: string;
  size: number;
  share: number;
  sports: Record<string, number>;
  levels: Record<string, number>;
  avg_items: number;
  avg_intensity: number;
  top_contents: { content_id: number; title: string; reach: number; overall: number }[];
}

export interface Segmentation {
  data_source: DataSource;
  ready: boolean;
  users_segmented: number;
  users_total: number;
  min_users: number;
  min_items: number;
  // champs presents seulement si ready = true
  k?: number;
  k_auto?: number;
  auto?: boolean;
  silhouette?: number;
  silhouettes?: { k: number; score: number }[];
  explained?: number;
  segments?: Segment[];
  points?: { user_id: number; segment: number; x: number; y: number }[];
}

@Injectable({ providedIn: 'root' })
export class SegmentsApi {
  private http = inject(HttpClient);

  /** k = null : le serveur choisit le nombre de segments (score de silhouette). */
  get(data: DataSource, k: number | null) {
    let params = new HttpParams().set('data', data);
    if (k !== null) params = params.set('k', k);
    return this.http.get<Segmentation>(`${API_URL}/admin/segments`, { params });
  }
}