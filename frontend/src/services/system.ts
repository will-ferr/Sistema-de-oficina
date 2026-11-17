import { api } from './api'

export interface HealthReport {
  status: 'Healthy' | 'Degraded' | 'Unhealthy'
  durationMs: number
  checks: Record<string, string>
}

export async function getReadiness(): Promise<HealthReport> {
  // 503 still carries the report body, so it is not treated as an error here.
  const response = await api.get<HealthReport>('/health/ready', { validateStatus: (s) => s === 200 || s === 503 })
  return response.data
}
