import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import { DataSource } from './models';

export interface Kpi {
  value: number | null;
  previous: number | null;
}

export interface DashboardDay {
  day: string;             // AAAA-MM-JJ
  interactions: number;
  users: number;
}

export interface DashboardData {
  data_source: DataSource;
  days: number;
  kpis: { active_users: Kpi; interactions: Kpi; watch_seconds: Kpi; signups: Kpi; avg_rating: Kpi };
  daily: DashboardDay[];
  sports: { sport: string; interactions: number }[];
  videos: { opened: number; viewed: number; completed: number };
  top_contents: { content_id: number; title: string; type: string; sport: string; is_published: boolean; users: number }[];
  catalogue: { published: number; hidden: number; never_used: number };
  members: { total: number; without_interaction: number };
  engine: {
    id: string;
    name: string;
    evaluated_at: string | null;
    users_evaluated: number;
    best_name: string | null;
    best_ndcg: number | null;
  };
}

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private http = inject(HttpClient);

  get(data: DataSource, days: number) {
    const params = new HttpParams()
      .set('data', data)
      .set('days', days)
      .set('tz_offset', -new Date().getTimezoneOffset());   // les jours suivent l'heure locale
    return this.http.get<DashboardData>(`${API_URL}/admin/dashboard`, { params });
  }
}