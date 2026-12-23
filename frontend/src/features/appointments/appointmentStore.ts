import { Appointment } from '../../types'

const APPOINTMENTS_STORAGE_KEY = 'mediassist_appointments_v3'

// Seed appointments default representation
const now = Date.now()
const DEFAULT_INITIAL_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt-seed-1',
    patientId: 'pat-1',
    patientName: 'Ahmed Al-Farsi',
    doctorId: 'doc-1',
    doctorName: 'Dr. Ali Khan',
    hospitalName: 'Shifa International Hospital, Islamabad',
    specialty: 'Cardiology',
    dateTime: 'Today • 10:00 AM',
    scheduledTimestamp: now + 2 * 3600 * 1000, // 2 hours from now (<24h)
    status: 'In Progress',
    noShowRisk: 'Low',
    noShowProbability: 0.12,
    type: 'Follow-up Consultation',
    notes: 'Hypertension follow-up and ECG evaluation.',
  },
  {
    id: 'apt-seed-2',
    patientId: 'pat-1',
    patientName: 'Ahmed Al-Farsi',
    doctorId: 'doc-2',
    doctorName: 'Dr. Sara Fatima',
    hospitalName: 'Ali Medical Centre & Private Clinic, Islamabad',
    specialty: 'Pulmonology',
    dateTime: 'Thu, May 21 • 02:30 PM',
    scheduledTimestamp: now + 72 * 3600 * 1000, // 3 days from now (>24h)
    status: 'Scheduled',
    noShowRisk: 'Low',
    noShowProbability: 0.08,
    type: 'Routine Assessment',
    notes: 'Post-viral bronchial checkup.',
  },
  {
    id: 'apt-seed-3',
    patientId: 'pat-other-1',
    patientName: 'Sarah Johnson',
    doctorId: 'doc-1',
    doctorName: 'Dr. Ali Khan',
    hospitalName: 'Shifa International Hospital, Islamabad',
    specialty: 'Cardiology',
    dateTime: 'Today • 09:00 AM',
    scheduledTimestamp: now - 3600 * 1000,
    status: 'Completed',
    noShowRisk: 'Low',
    noShowProbability: 0.06,
    type: 'Cardio Screening',
    notes: 'Routine exercise tolerance check.',
  },
  {
    id: 'apt-seed-4',
    patientId: 'pat-other-2',
    patientName: 'Muhammad Tariq',
    doctorId: 'doc-1',
    doctorName: 'Dr. Ali Khan',
    hospitalName: 'Shifa International Hospital, Islamabad',
    specialty: 'Cardiology',
    dateTime: 'Today • 11:30 AM',
    scheduledTimestamp: now + 3.5 * 3600 * 1000,
    status: 'Scheduled',
    noShowRisk: 'High',
    noShowProbability: 0.68,
    type: 'Hypertensive Urgency Review',
    notes: 'Elevated BP alert review.',
  },
]

/**
 * Robust date string parser that converts human appointment times into timestamps.
 */
export const parseAppointmentTimestamp = (dateTimeStr: string, explicitTimestamp?: number): number => {
  if (explicitTimestamp && !isNaN(explicitTimestamp)) {
    return explicitTimestamp
  }

  const currentDate = new Date()
  const lower = dateTimeStr.toLowerCase().trim()

  // Match time like "10:00 AM" or "02:30 PM"
  const timeMatch = dateTimeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
  let hours = 10
  let minutes = 0
  if (timeMatch) {
    hours = parseInt(timeMatch[1], 10)
    minutes = parseInt(timeMatch[2], 10)
    const isPm = timeMatch[3]?.toUpperCase() === 'PM'
    const isAm = timeMatch[3]?.toUpperCase() === 'AM'
    if (isPm && hours < 12) hours += 12
    if (isAm && hours === 12) hours = 0
  }

  if (lower.includes('today')) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate(), hours, minutes, 0, 0)
    return d.getTime()
  }

  if (lower.includes('tomorrow')) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() + 1, hours, minutes, 0, 0)
    return d.getTime()
  }

  // Check month names like "May 18" or "Wed, May 20"
  const monthMatch = dateTimeStr.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})/i)
  if (monthMatch) {
    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
    const mIndex = monthNames.indexOf(monthMatch[1].toLowerCase().slice(0, 3))
    const day = parseInt(monthMatch[2], 10)
    const d = new Date(currentDate.getFullYear(), mIndex, day, hours, minutes, 0, 0)
    // If that date was in the past beyond 30 days, roll to next year
    if (d.getTime() < currentDate.getTime() - 30 * 86400000) {
      d.setFullYear(currentDate.getFullYear() + 1)
    }
    return d.getTime()
  }

  const parsed = Date.parse(dateTimeStr.replace(/•/g, ' '))
  if (!isNaN(parsed)) {
    return parsed
  }

  return currentDate.getTime() + 48 * 3600 * 1000
}

/**
 * Sorts appointments from nearest date/time to oldest.
 * Upcoming slots that are closer to the current time appear first.
 */
export const sortAppointmentsNearestToOldest = (appointments: Appointment[]): Appointment[] => {
  const currentTime = Date.now()
  return [...appointments].sort((a, b) => {
    const timeA = parseAppointmentTimestamp(a.dateTime, a.scheduledTimestamp)
    const timeB = parseAppointmentTimestamp(b.dateTime, b.scheduledTimestamp)

    const isUpcomingA = timeA >= currentTime - 1800000 && a.status !== 'Completed' && a.status !== 'Cancelled'
    const isUpcomingB = timeB >= currentTime - 1800000 && b.status !== 'Completed' && b.status !== 'Cancelled'

    // If both upcoming: closest time first
    if (isUpcomingA && isUpcomingB) {
      return timeA - timeB
    }
    // Upcoming comes before past/cancelled
    if (isUpcomingA && !isUpcomingB) return -1
    if (!isUpcomingA && isUpcomingB) return 1

    // Completed or past appointments: most recent first
    return timeB - timeA
  })
}

/**
 * Business Rule: Appointments cannot be rescheduled if less than 24 hours left.
 */
export const canRescheduleAppointment = (
  appointment: Appointment
): { allowed: boolean; reason: string; hoursRemaining: number } => {
  if (appointment.status === 'Cancelled' || appointment.status === 'Completed') {
    return {
      allowed: false,
      hoursRemaining: 0,
      reason: `Cannot reschedule an appointment that is already ${appointment.status.toLowerCase()}.`,
    }
  }

  const aptTime = parseAppointmentTimestamp(appointment.dateTime, appointment.scheduledTimestamp)
  const currentTime = Date.now()
  const diffMs = aptTime - currentTime
  const hoursRemaining = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)))

  // If appointment time is less than 24 hours away (or already started)
  if (diffMs < 24 * 60 * 60 * 1000) {
    return {
      allowed: false,
      hoursRemaining,
      reason: `Appointments cannot be rescheduled when less than 24 hours remain before the scheduled time (only ${hoursRemaining}h remaining). Please contact hospital administration directly.`,
    }
  }

  return {
    allowed: true,
    hoursRemaining,
    reason: '',
  }
}

/**
 * Retrieve all appointments currently stored in localStorage.
 */
export const getAllStoredAppointments = (): Appointment[] => {
  try {
    if (typeof window === 'undefined') return DEFAULT_INITIAL_APPOINTMENTS
    const raw = localStorage.getItem(APPOINTMENTS_STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(DEFAULT_INITIAL_APPOINTMENTS))
      return DEFAULT_INITIAL_APPOINTMENTS
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed
    }
  } catch (err) {
    console.warn('Could not read appointments from localStorage, using fallback', err)
  }
  return DEFAULT_INITIAL_APPOINTMENTS
}

/**
 * Persist appointments array into localStorage and dispatch a storage sync event.
 */
const persistAppointments = (appointments: Appointment[]): void => {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(appointments))
      // Trigger a window custom event so other components immediately update
      window.dispatchEvent(new Event('mediassist_appointments_updated'))
    }
  } catch (err) {
    console.error('Failed to persist appointments to localStorage', err)
  }
}

/**
 * Strict Patient Isolation:
 * An appointment is ONLY visible to the patient who booked it,
 * sorted chronologically from nearest date to oldest.
 */
export const getAppointmentsForPatient = (patientId: string, patientName?: string): Appointment[] => {
  const all = getAllStoredAppointments()
  const filtered = all.filter((apt) => {
    const idMatch = apt.patientId === patientId
    const nameMatch = patientName && apt.patientName.trim().toLowerCase() === patientName.trim().toLowerCase()
    return idMatch || nameMatch
  })
  return sortAppointmentsNearestToOldest(filtered)
}

/**
 * Strict Doctor Isolation:
 * An appointment is ONLY visible to the specific doctor it was booked with,
 * sorted chronologically from nearest date to oldest.
 */
export const getAppointmentsForDoctor = (doctorId: string, doctorName?: string): Appointment[] => {
  const all = getAllStoredAppointments()
  const filtered = all.filter((apt) => {
    const idMatch = apt.doctorId === doctorId
    const nameMatch = doctorName && apt.doctorName.trim().toLowerCase() === doctorName.trim().toLowerCase()
    return idMatch || nameMatch
  })
  return sortAppointmentsNearestToOldest(filtered)
}

/**
 * Book an appointment between a patient and a doctor.
 */
export const bookNewAppointment = (params: {
  patientId: string
  patientName: string
  doctorId: string
  doctorName: string
  hospitalName: string
  specialty: string
  dateTime: string
  scheduledTimestamp?: number
  type?: string
  notes?: string
}): Appointment => {
  const all = getAllStoredAppointments()
  const scheduledTimestamp = params.scheduledTimestamp || parseAppointmentTimestamp(params.dateTime)

  const newAppointment: Appointment = {
    id: `apt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    patientId: params.patientId,
    patientName: params.patientName,
    doctorId: params.doctorId,
    doctorName: params.doctorName,
    hospitalName: params.hospitalName || 'Independent Medical Practice',
    specialty: params.specialty,
    dateTime: params.dateTime,
    scheduledTimestamp,
    status: 'Scheduled',
    noShowRisk: 'Low',
    noShowProbability: 0.12,
    type: params.type || 'Consultation',
    notes: params.notes,
  }

  const updated = [newAppointment, ...all]
  persistAppointments(updated)
  return newAppointment
}

/**
 * Reschedule an appointment, strictly validating that >=24 hours remain.
 */
export const rescheduleAppointmentInStore = (
  appointmentId: string,
  newDateTime: string,
  newTimestamp?: number
): { success: boolean; error?: string } => {
  const all = getAllStoredAppointments()
  const target = all.find((a) => a.id === appointmentId)
  if (!target) {
    return { success: false, error: 'Appointment not found.' }
  }

  const check = canRescheduleAppointment(target)
  if (!check.allowed) {
    return { success: false, error: check.reason }
  }

  const scheduledTimestamp = newTimestamp || parseAppointmentTimestamp(newDateTime)
  const updated = all.map((apt) =>
    apt.id === appointmentId
      ? {
          ...apt,
          dateTime: newDateTime,
          scheduledTimestamp,
          status: 'Scheduled' as const,
        }
      : apt
  )

  persistAppointments(updated)
  return { success: true }
}

/**
 * Cancel an appointment.
 */
export const cancelAppointmentInStore = (appointmentId: string): void => {
  const all = getAllStoredAppointments()
  const updated = all.map((apt) =>
    apt.id === appointmentId ? { ...apt, status: 'Cancelled' as const } : apt
  )
  persistAppointments(updated)
}

/**
 * Update an appointment's status (e.g. 'In Progress', 'Completed', 'Cancelled').
 */
export const updateAppointmentStatusInStore = (
  appointmentId: string,
  status: Appointment['status']
): void => {
  const all = getAllStoredAppointments()
  const updated = all.map((apt) => (apt.id === appointmentId ? { ...apt, status } : apt))
  persistAppointments(updated)
}
