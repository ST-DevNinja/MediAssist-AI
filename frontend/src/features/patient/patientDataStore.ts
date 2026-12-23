export interface PatientVitals {
  bp: string
  hr: number
  temp: string
  bgl: number
  bmi: number
}

export interface PatientPrescription {
  id: string
  name: string
  generic: string
  instructions: string
  doctorName: string
  hospitalName?: string
}

export interface PatientLabReport {
  id: string
  testName: string
  date: string
  verifiedBy: string
  resultSummary: string
  fileUrl?: string
}

export interface PatientMessage {
  id: string
  sender: string
  time: string
  text: string
  isSelf?: boolean
}

export interface PatientRecommendation {
  id: string
  title: string
  category: string
  description: string
  doctorName?: string
  sourceDoc: string
  confidence: number
}

export interface PatientPrivateRecord {
  patientId: string
  patientName: string
  mrn: string
  bloodGroup: string
  cnic: string
  healthScore: number
  vitals: PatientVitals
  prescriptions: PatientPrescription[]
  labReports: PatientLabReport[]
  messages: PatientMessage[]
  recommendations: PatientRecommendation[]
}

const PATIENT_DATA_KEY = 'mediassist_patient_data_records_v1'

const DEFAULT_AHMED_RECORD: PatientPrivateRecord = {
  patientId: 'pat-1',
  patientName: 'Ahmed Al-Farsi',
  mrn: 'MRN #78421',
  bloodGroup: 'O+',
  cnic: '61101-9876543-1',
  healthScore: 87,
  vitals: {
    bp: '145/92',
    hr: 88,
    temp: '98.6',
    bgl: 142,
    bmi: 27.4,
  },
  prescriptions: [
    {
      id: 'rx-1',
      name: 'Risek 20mg',
      generic: 'Omeprazole',
      instructions: '1 capsule daily before breakfast',
      doctorName: 'Dr. Usman Tariq',
      hospitalName: 'PIMS Hospital & Tariq Family Clinic',
    },
    {
      id: 'rx-2',
      name: 'Lipiget 10mg',
      generic: 'Atorvastatin',
      instructions: '1 tablet at bedtime',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
    },
    {
      id: 'rx-3',
      name: 'Panadol 500mg',
      generic: 'Paracetamol',
      instructions: '1 tablet as needed for headache',
      doctorName: 'Dr. Usman Tariq',
      hospitalName: 'PIMS Hospital & Tariq Family Clinic',
    },
  ],
  labReports: [
    {
      id: 'lab-1',
      testName: '12-Lead Electrocardiogram (ECG)',
      date: 'Mar 12, 2026',
      verifiedBy: 'Dr. Ali Khan',
      resultSummary: 'Sinus rhythm with borderline ST-changes in lead II',
    },
    {
      id: 'lab-2',
      testName: 'Fasting Lipid Profile + HbA1c',
      date: 'Feb 28, 2026',
      verifiedBy: 'Hospital Central Lab',
      resultSummary: 'Cholesterol: 210 mg/dL, HbA1c: 6.8%',
    },
  ],
  messages: [
    {
      id: 'msg-1',
      sender: 'Dr. Ali Khan (Cardiologist)',
      time: 'Yesterday 05:20 PM',
      text: 'Ahmed, please maintain your daily blood pressure log ahead of our consultation. Take Lipiget in the evening.',
    },
    {
      id: 'msg-2',
      sender: 'MediAssist AI Health Assistant',
      time: 'Today 08:00 AM',
      text: 'Good morning, Ahmed. Your appointment with Dr. Ali Khan is scheduled today at 10:00 AM. Bring previous ECG reports.',
    },
  ],
  recommendations: [
    {
      id: 'rec-1',
      title: 'Cardiology Blood Pressure Re-Evaluation',
      category: 'Priority Clinical Follow-up',
      description: 'Your latest recorded BP was 145/92 mmHg. Clinical protocol requires a 3-month review with a cardiologist.',
      doctorName: 'Dr. Ali Khan',
      sourceDoc: 'Faiz_Memorial_Cardiology_Clinical_Protocols.md',
      confidence: 94,
    },
    {
      id: 'rec-2',
      title: 'Renal Function & Serum Creatinine Review',
      category: 'Preventive Screening',
      description: 'Given concurrent hypertension and oral NSAID use, baseline serum creatinine monitoring is advised annually.',
      doctorName: 'Dr. Usman Tariq',
      sourceDoc: 'Hospital_Preventive_Medicine_Guidelines_2026.pdf',
      confidence: 89,
    },
  ],
}

/**
 * Retrieve the private clinical record for a specific patient.
 * If the patient is newly registered, creates their own fresh private record.
 */
export const getPatientPrivateRecord = (patientId: string, patientName: string, mrn?: string): PatientPrivateRecord => {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(PATIENT_DATA_KEY)
      let store: Record<string, PatientPrivateRecord> = {}
      if (raw) {
        store = JSON.parse(raw)
      } else {
        store['pat-1'] = DEFAULT_AHMED_RECORD
        localStorage.setItem(PATIENT_DATA_KEY, JSON.stringify(store))
      }

      if (store[patientId]) {
        return store[patientId]
      }

      // Check if this is the default Ahmed account
      if (patientId === 'pat-1' || patientName.toLowerCase().includes('ahmed')) {
        store[patientId] = { ...DEFAULT_AHMED_RECORD, patientId, patientName }
        localStorage.setItem(PATIENT_DATA_KEY, JSON.stringify(store))
        return store[patientId]
      }

      // Fresh private record for a newly registered patient!
      const newRecord: PatientPrivateRecord = {
        patientId,
        patientName,
        mrn: mrn || `MRN #${Math.floor(10000 + Math.random() * 90000)}`,
        bloodGroup: 'Pending Entry',
        cnic: 'Not Recorded',
        healthScore: 95,
        vitals: {
          bp: '120/80',
          hr: 72,
          temp: '98.6',
          bgl: 95,
          bmi: 22.4,
        },
        prescriptions: [],
        labReports: [],
        messages: [
          {
            id: `msg-${Date.now()}`,
            sender: 'MediAssist AI Health Assistant',
            time: 'Just now',
            text: `Welcome ${patientName} to MediAssist AI. Your patient health portal is now active. You can browse hospital doctors and book consultations anytime.`,
          },
        ],
        recommendations: [
          {
            id: 'rec-new-1',
            title: 'Schedule Comprehensive Health Baseline',
            category: 'Preventive Wellness',
            description: 'Welcome to the platform. Schedule a routine checkup with a General Physician to verify vitals and baseline lab values.',
            sourceDoc: 'Hospital_General_Wellness_SOP.md',
            confidence: 96,
          },
        ],
      }

      store[patientId] = newRecord
      localStorage.setItem(PATIENT_DATA_KEY, JSON.stringify(store))
      return newRecord
    }
  } catch (err) {
    console.warn('Error reading patient private record', err)
  }

  return DEFAULT_AHMED_RECORD
}

/**
 * Save updated record for a specific patient.
 */
export const savePatientPrivateRecord = (record: PatientPrivateRecord): void => {
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(PATIENT_DATA_KEY)
      const store: Record<string, PatientPrivateRecord> = raw ? JSON.parse(raw) : {}
      store[record.patientId] = record
      localStorage.setItem(PATIENT_DATA_KEY, JSON.stringify(store))
      window.dispatchEvent(new Event('mediassist_patient_data_updated'))
    }
  } catch (err) {
    console.error('Failed to save patient private record', err)
  }
}

/**
 * Add a consultation message to a patient's private thread.
 */
export const addPatientPrivateMessage = (patientId: string, message: PatientMessage): void => {
  const current = getPatientPrivateRecord(patientId, message.sender)
  current.messages.push(message)
  savePatientPrivateRecord(current)
}
