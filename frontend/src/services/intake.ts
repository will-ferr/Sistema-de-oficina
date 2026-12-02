import { api } from './api'

export type FuelLevel = 'Reserve' | 'Quarter' | 'Half' | 'ThreeQuarters' | 'Full'

export const fuelLevelLabels: Record<FuelLevel, string> = {
  Reserve: 'Reserva',
  Quarter: '1/4',
  Half: '1/2',
  ThreeQuarters: '3/4',
  Full: 'Cheio',
}

export interface Inspection {
  fuelLevel: FuelLevel | null
  presentItems: string[]
  damages: string | null
  belongings: string | null
  inspectedBy: string | null
  updatedAt: string | null
  checklistItems: string[]
}

export interface Photo {
  id: string
  contentType: string
  sizeBytes: number
  caption: string | null
  uploadedBy: string | null
  createdAt: string
}

const base = (id: string) => `/api/work-orders/${id}`

export const intakeService = {
  inspection: (orderId: string) => api.get<Inspection>(`${base(orderId)}/inspection`).then((r) => r.data),
  saveInspection: (
    orderId: string,
    input: { fuelLevel: FuelLevel | null; presentItems: string[]; damages: string | null; belongings: string | null },
  ) => api.put<Inspection>(`${base(orderId)}/inspection`, input).then((r) => r.data),
  photos: (orderId: string) => api.get<Photo[]>(`${base(orderId)}/photos`).then((r) => r.data),
  upload: (orderId: string, file: File, caption: string | null) => {
    const form = new FormData()
    form.append('file', file)
    if (caption) form.append('caption', caption)
    return api.post<Photo>(`${base(orderId)}/photos`, form).then((r) => r.data)
  },
  /** Photos require login, so they are fetched with the token and shown through an object URL. */
  photoBlob: (orderId: string, photoId: string) =>
    api.get<Blob>(`${base(orderId)}/photos/${photoId}`, { responseType: 'blob' }).then((r) => r.data),
  removePhoto: (orderId: string, photoId: string) => api.delete(`${base(orderId)}/photos/${photoId}`),
}
