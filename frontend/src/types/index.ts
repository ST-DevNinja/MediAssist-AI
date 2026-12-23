export type UserRole = 'patient' | 'doctor' | 'admin' | 'xai'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: UserRole
  avatar: string
  hospitalId?: string
  patientId?: string
  doctorId?: string
  hospitalName?: string
  city?: string
  practiceType?: 'Hospital' | 'Personal Private Clinic'
  department?: string
  mrn?: string
  pmdcLicense?: string
  phone?: string
  doctorVerificationStatus?: string
}

export interface Doctor {
  id: string
  name: string
  hospitalName: string
  city?: string
  practiceType?: 'Hospital' | 'Personal Private Clinic'
  specialty: string
  department: string
  qualification: string
  feePkr: number
  rating: number
  availableToday: boolean
  room: string
  experienceYrs: number
}

export interface Appointment {
  id: string
  patientId: string
  patientName: string
  doctorId: string
  doctorName: string
  hospitalName: string
  specialty: string
  dateTime: string
  scheduledTimestamp?: number
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled'
  noShowRisk: 'Low' | 'Medium' | 'High'
  noShowProbability: number
  type: string
  notes?: string
}

export interface ActivePatient {
  id: string
  name: string
  age: number
  gender: string
  chiefComplaint: string
  vitals: {
    bp: string
    hr: number
    temp: string
    bmi: number
    bgl: number
  }
  history: string[]
}

export interface DiagnosisSuggestion {
  condition: string
  probability: number
  indicators: {
    feature: string
    impact: 'Strong' | 'Moderate' | 'Mild'
    score: number
  }[]
}

export interface TestOrder {
  id: string
  name: string
  urgency: 'High' | 'Medium' | 'Low'
  status: 'Pending' | 'Ordered'
}

export interface FlaggedChat {
  id: string
  patientName: string
  time: string
  severity: 'Critical' | 'High' | 'Medium'
  triggerPhrase: string
  reason: string
  status: 'Pending Review' | 'Reviewed' | 'Resolved'
}

export interface ChatMessage {
  id: string
  sender: 'user' | 'assistant' | 'system'
  text: string
  timestamp: string
  sources?: { doc: string; section: string; confidence: number }[]
  isEmergency?: boolean
  bookingForm?: {
    doctor: string
    doctorId?: string
    specialty: string
    hospitalName?: string
    city?: string
    fee?: number
    slots: string[]
  }
}
