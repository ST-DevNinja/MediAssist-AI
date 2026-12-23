import { getAllStoredAppointments } from '../appointments/appointmentStore'

export interface ClinicalPatient {
  id: string
  name: string
  age: number
  gender: string
  mrn: string
  chiefComplaint: string
  bp: string
  hr: number
  temp: string
  bgl: number
  history: string[]
  primaryRisk: string
  riskScore: number
}

const DEFAULT_DR_ALI_PATIENTS: ClinicalPatient[] = [
  {
    id: 'pat-1',
    name: 'Ahmed Al-Farsi',
    age: 52,
    gender: 'Male',
    mrn: 'MRN #78421',
    chiefComplaint: 'Chest Pain (Exertional, radiating to left jaw)',
    bp: '145/92',
    hr: 88,
    temp: '98.6',
    bgl: 142,
    history: ['Hypertension (7 yrs)', 'Type 2 Diabetes', 'High LDL (162)'],
    primaryRisk: 'Acute Coronary Syndrome',
    riskScore: 75,
  },
  {
    id: 'pat-other-1',
    name: 'Sarah Johnson',
    age: 38,
    gender: 'Female',
    mrn: 'MRN #78455',
    chiefComplaint: 'Shortness of breath with wheezing and dry cough',
    bp: '122/80',
    hr: 94,
    temp: '99.1',
    bgl: 104,
    history: ['Mild Asthma', 'Allergic Rhinitis'],
    primaryRisk: 'Acute Asthmatic Exacerbation',
    riskScore: 68,
  },
  {
    id: 'pat-other-2',
    name: 'Muhammad Tariq',
    age: 61,
    gender: 'Male',
    mrn: 'MRN #78489',
    chiefComplaint: 'Severe occipital headache and blurred vision',
    bp: '168/104',
    hr: 82,
    temp: '98.4',
    bgl: 156,
    history: ['Essential Hypertension (12 yrs)', 'CKD Stage 2'],
    primaryRisk: 'Hypertensive Urgency',
    riskScore: 84,
  },
]

const DOCTOR_PLANS_KEY = 'mediassist_doctor_plans_v1'

/**
 * Get patients strictly assigned or scheduled with THIS doctor.
 * Other doctors will NOT see these patients unless booked with them.
 */
export const getDoctorAssignedPatients = (doctorId: string, doctorName: string): ClinicalPatient[] => {
  const isDefaultDrAli = doctorId === 'doc-1' || doctorName.toLowerCase().includes('ali khan')
  const baseList: ClinicalPatient[] = isDefaultDrAli ? [...DEFAULT_DR_ALI_PATIENTS] : []

  // Check appointments booked with THIS doctor
  const appointments = getAllStoredAppointments()
  const bookedWithThisDoctor = appointments.filter(
    (a) => a.doctorId === doctorId || a.doctorName.toLowerCase() === doctorName.toLowerCase()
  )

  bookedWithThisDoctor.forEach((apt) => {
    const existing = baseList.find((p) => p.id === apt.patientId || p.name.toLowerCase() === apt.patientName.toLowerCase())
    if (!existing) {
      baseList.push({
        id: apt.patientId,
        name: apt.patientName,
        age: 45,
        gender: 'Adult Patient',
        mrn: `MRN #${Math.floor(10000 + Math.random() * 90000)}`,
        chiefComplaint: `${apt.type || 'Clinical Consultation'} scheduled for ${apt.dateTime}`,
        bp: '120/80',
        hr: 75,
        temp: '98.6',
        bgl: 105,
        history: ['Patient Registered via Web Portal'],
        primaryRisk: apt.specialty ? `${apt.specialty} Assessment` : 'Clinical Assessment',
        riskScore: Math.round(apt.noShowProbability * 100) || 20,
      })
    }
  })

  return baseList
}

/**
 * Retrieve a doctor's private treatment plan for a patient.
 */
export const getDoctorPrivatePlan = (doctorId: string, patientId: string): string => {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(DOCTOR_PLANS_KEY)
      const store = raw ? JSON.parse(raw) : {}
      const key = `${doctorId}_${patientId}`
      if (store[key]) {
        return store[key]
      }
    }
  } catch (err) {
    console.warn('Error reading doctor plan', err)
  }

  return `1. Clinical evaluation and history review for patient
2. Vital signs stabilization and targeted examination
3. Tailored pharmacological regimen per hospital clinical protocols
4. Diagnostic laboratory testing and follow-up consultation`
}

/**
 * Save a doctor's private treatment plan for a patient.
 */
export const saveDoctorPrivatePlan = (doctorId: string, patientId: string, planText: string): void => {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(DOCTOR_PLANS_KEY)
      const store = raw ? JSON.parse(raw) : {}
      store[`${doctorId}_${patientId}`] = planText
      localStorage.setItem(DOCTOR_PLANS_KEY, JSON.stringify(store))
    }
  } catch (err) {
    console.error('Failed to save doctor plan', err)
  }
}
