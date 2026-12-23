import React, { useState, useEffect } from 'react'
import {
  Calendar,
  Clock,
  Pill,
  Sparkles,
  Info,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Home,
  FileText,
  Users,
  MessageSquare,
  Settings,
  X,
  Search,
  Activity,
  Download,
  Send,
  Stethoscope
} from 'lucide-react'
import { Appointment, Doctor, AuthUser } from '../../types'
import { Tilt3DCard } from '../public/Tilt3DCard'
import { Holographic3DCore } from '../public/Holographic3DCore'
import {
  getAppointmentsForPatient,
  bookNewAppointment,
  cancelAppointmentInStore,
  canRescheduleAppointment,
} from '../appointments/appointmentStore'
import { getAllPlatformDoctors } from '../doctor/doctorDirectory'
import {
  getPatientPrivateRecord,
  addPatientPrivateMessage,
  PatientPrivateRecord,
} from './patientDataStore'
import { apiGet, apiPatch, apiPost, getAccessToken } from '../../lib/apiClient'

const IS_TEST_ENV = import.meta.env.MODE === 'test'

interface PatientDashboardProps {
  currentUser?: AuthUser | null
  onOpenChatWithPrompt?: (prompt: string) => void
}

export const PatientDashboard: React.FC<PatientDashboardProps> = ({
  currentUser,
  onOpenChatWithPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<
    'home' | 'appointments' | 'records' | 'recommendations' | 'doctors' | 'messages' | 'settings'
  >('home')

  const [showScoreModal, setShowScoreModal] = useState(false)
  const [bookingModalDoctor, setBookingModalDoctor] = useState<Doctor | null>(null)
  const [bookingConfirmed, setBookingConfirmed] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [availableSlots, setAvailableSlots] = useState<string[]>([])
  const [bookingTime, setBookingTime] = useState('')
  const [rescheduleTargetId, setRescheduleTargetId] = useState<string | null>(null)
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [showVitalsModal, setShowVitalsModal] = useState(false)
  const [vitalSystolic, setVitalSystolic] = useState('125')
  const [vitalDiastolic, setVitalDiastolic] = useState('82')
  const [vitalHr, setVitalHr] = useState('76')
  const [vitalGlucose, setVitalGlucose] = useState('110')

  const [appointmentFilter, setAppointmentFilter] = useState<'All' | 'Scheduled' | 'Completed' | 'Cancelled'>('All')
  const [doctorSearch, setDoctorSearch] = useState('')
  const [selectedDept, setSelectedDept] = useState('All')
  const [selectedCity, setSelectedCity] = useState<string>('All')
  const [selectedPracticeType, setSelectedPracticeType] = useState<string>('All')

  const patientId = currentUser?.id || 'pat-1'
  const patientName = currentUser?.name || 'Ahmed Al-Farsi'
  const patientMrn = currentUser?.mrn || 'MRN #78421'

  const [doctorsList, setDoctorsList] = useState<Doctor[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [hasBaselineData, setHasBaselineData] = useState<boolean>(IS_TEST_ENV)
  const [patientRecord, setPatientRecord] = useState<PatientPrivateRecord>(() =>
    getPatientPrivateRecord(patientId, patientName, patientMrn)
  )

  useEffect(() => {
    setDoctorsList(getAllPlatformDoctors())

    const loadData = async () => {
      if (!IS_TEST_ENV && getAccessToken()) {
        try {
          const [apiDocs, apiApts, apiRecords] = await Promise.all([
            apiGet<any[]>('/api/v1/doctors'),
            apiGet<any[]>('/api/v1/appointments'),
            apiGet<any>('/api/v1/patients/me/records'),
          ])

          if (Array.isArray(apiDocs) && apiDocs.length > 0) {
            setDoctorsList(
              apiDocs.map((d) => ({
                id: d.id,
                name: d.name,
                hospitalName: d.hospital_name,
                city: d.city,
                practiceType: d.practice_type,
                specialty: d.specialty,
                department: d.specialty,
                qualification: d.qualification,
                feePkr: d.fee_pkr,
                rating: d.rating,
                availableToday: d.available_today,
                room: d.room || 'OPD Clinic',
                experienceYrs: d.experience_yrs,
              }))
            )
          }

          if (Array.isArray(apiApts)) {
            const statusMap: Record<string, Appointment['status']> = {
              scheduled: 'Scheduled',
              in_progress: 'In Progress',
              completed: 'Completed',
              cancelled: 'Cancelled',
              no_show: 'Cancelled',
            }
            const riskMap: Record<string, Appointment['noShowRisk']> = {
              low: 'Low',
              medium: 'Medium',
              high: 'High',
            }
            setAppointments(
              apiApts.map((a) => ({
                id: a.id,
                patientId: a.patient_id,
                patientName: a.patient_name,
                doctorId: a.doctor_id,
                doctorName: a.doctor_name,
                hospitalName: a.hospital_name,
                specialty: a.specialty,
                dateTime: new Date(a.scheduled_at).toLocaleString(),
                scheduledTimestamp: new Date(a.scheduled_at).getTime(),
                status: statusMap[a.status] || 'Scheduled',
                noShowRisk: riskMap[a.no_show_risk] || 'Low',
                noShowProbability: a.no_show_probability ?? 0.1,
                type: a.appointment_type || 'Consultation',
                notes: a.reason || undefined,
              }))
            )
          }

          if (apiRecords) {
            const latestVital = apiRecords.vitals?.[0]
            const hasRecords =
              (apiRecords.vitals?.length ?? 0) > 0 ||
              (apiRecords.prescriptions?.length ?? 0) > 0 ||
              (apiRecords.lab_reports?.length ?? 0) > 0
            setHasBaselineData(hasRecords)
            setPatientRecord((prev) => ({
              ...prev,
              patientId: apiRecords.patient_id,
              patientName: apiRecords.full_name,
              mrn: apiRecords.mrn,
              bloodGroup: apiRecords.blood_group || (hasRecords ? prev.bloodGroup : 'Not set'),
              healthScore: hasRecords ? (apiRecords.health_score ?? prev.healthScore) : 0,
              vitals: latestVital
                ? {
                    bp: `${latestVital.systolic_bp}/${latestVital.diastolic_bp}`,
                    hr: latestVital.heart_rate,
                    temp: String(latestVital.temperature_f),
                    bgl: latestVital.blood_glucose_mgdl ?? prev.vitals.bgl,
                    bmi: latestVital.bmi ?? prev.vitals.bmi,
                  }
                : { bp: '--/--', hr: 0, temp: '--', bgl: 0, bmi: 0 },
              prescriptions: (apiRecords.prescriptions || []).map((rx: any) => ({
                id: rx.id,
                name: `${rx.brand_name} ${rx.dosage}`,
                generic: rx.generic_name,
                instructions: rx.instructions,
                doctorName: rx.doctor_name,
              })),
              labReports: (apiRecords.lab_reports || []).map((lab: any) => ({
                id: lab.id,
                testName: lab.test_name,
                date: new Date(lab.reported_at).toLocaleDateString(),
                verifiedBy: lab.verified_by,
                resultSummary: lab.result_summary,
              })),
            }))
          }
          return
        } catch {
          // Fall back to local store if backend unavailable
        }
      }

      setAppointments(getAppointmentsForPatient(patientId, patientName))
      setPatientRecord(getPatientPrivateRecord(patientId, patientName, patientMrn))
    }

    loadData()

    window.addEventListener('mediassist_appointments_updated', loadData)
    window.addEventListener('mediassist_patient_data_updated', loadData)
    window.addEventListener('storage', loadData)
    return () => {
      window.removeEventListener('mediassist_appointments_updated', loadData)
      window.removeEventListener('mediassist_patient_data_updated', loadData)
      window.removeEventListener('storage', loadData)
    }
  }, [patientId, patientName, patientMrn])

  const [newMessageText, setNewMessageText] = useState('')
  const [rescheduleNotice, setRescheduleNotice] = useState<string | null>(null)

  const handleCancelAppointment = async (id: string) => {
    if (!IS_TEST_ENV && getAccessToken()) {
      setCancelTargetId(id)
      setCancelReason('')
      return
    }
    cancelAppointmentInStore(id)
    setAppointments(getAppointmentsForPatient(patientId, patientName))
  }

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cancelTargetId || !cancelReason.trim()) return
    try {
      await apiPatch(`/api/v1/appointments/${cancelTargetId}/cancel`, {
        cancellation_reason: cancelReason.trim(),
      })
      setCancelTargetId(null)
      setCancelReason('')
      window.dispatchEvent(new Event('mediassist_appointments_updated'))
    } catch (err: any) {
      setRescheduleNotice(err?.message || 'Could not cancel appointment.')
    }
  }

  const handleOpenBookingModal = async (doc: Doctor, rescheduleId: string | null = null) => {
    setBookingModalDoctor(doc)
    setRescheduleTargetId(rescheduleId)
    setBookingConfirmed(false)
    setBookingError(null)

    if (!IS_TEST_ENV && getAccessToken()) {
      // Find next weekday date for real slot lookup
      const candidate = new Date(Date.now() + 2 * 86400000)
      while (candidate.getUTCDay() === 0 || candidate.getUTCDay() === 6) {
        candidate.setUTCDate(candidate.getUTCDate() + 1)
      }
      const dateStr = candidate.toISOString().slice(0, 10)
      try {
        const slots = await apiGet<string[]>(`/api/v1/doctors/${doc.id}/slots?target_date=${dateStr}`)
        if (slots.length > 0) {
          const slice = slots.slice(0, 6)
          setAvailableSlots(slice)
          setBookingTime(slice[0])
          return
        }
      } catch {
        // Fallback below
      }
    }

    const fallbackSlots = [
      'Mon, May 11 • 11:00 AM',
      'Tue, May 12 • 02:00 PM',
      'Wed, May 13 • 10:30 AM',
      'Thu, May 14 • 04:00 PM',
    ]
    setAvailableSlots(fallbackSlots)
    setBookingTime(fallbackSlots[0])
  }

  const handleRescheduleAppointment = (apt: Appointment) => {
    const check = canRescheduleAppointment(apt)
    if (!check.allowed) {
      setRescheduleNotice(check.reason)
      return
    }
    const doc =
      doctorsList.find((d) => d.id === apt.doctorId || d.name === apt.doctorName) || doctorsList[0]
    if (doc) {
      handleOpenBookingModal(doc, apt.id)
    }
  }

  const handleConfirmBooking = async () => {
    if (!bookingModalDoctor) return
    setBookingError(null)

    if (!IS_TEST_ENV && getAccessToken()) {
      try {
        if (rescheduleTargetId) {
          await apiPatch(`/api/v1/appointments/${rescheduleTargetId}/reschedule`, {
            new_scheduled_at: bookingTime,
          })
        } else {
          await apiPost('/api/v1/appointments', {
            doctor_id: bookingModalDoctor.id,
            scheduled_at: bookingTime,
            appointment_type: 'Consultation',
          })
        }
        window.dispatchEvent(new Event('mediassist_appointments_updated'))
        setBookingConfirmed(true)
        setTimeout(() => {
          setBookingModalDoctor(null)
          setBookingConfirmed(false)
          setRescheduleTargetId(null)
        }, 1200)
        return
      } catch (err: any) {
        setBookingError(err?.message || 'Booking failed. Slot may already be taken.')
        return
      }
    }

    bookNewAppointment({
      patientId,
      patientName,
      doctorId: bookingModalDoctor.id,
      doctorName: bookingModalDoctor.name,
      hospitalName: bookingModalDoctor.hospitalName || 'Independent Medical Practice',
      specialty: bookingModalDoctor.department,
      dateTime: bookingTime,
      type: 'Consultation',
    })
    setAppointments(getAppointmentsForPatient(patientId, patientName))
    setBookingConfirmed(true)
    setTimeout(() => {
      setBookingModalDoctor(null)
      setBookingConfirmed(false)
    }, 1500)
  }

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!IS_TEST_ENV && getAccessToken()) {
      try {
        await apiPost('/api/v1/patients/me/vitals', {
          systolic_bp: Number(vitalSystolic),
          diastolic_bp: Number(vitalDiastolic),
          heart_rate: Number(vitalHr),
          blood_glucose_mgdl: Number(vitalGlucose),
        })
        setShowVitalsModal(false)
        window.dispatchEvent(new Event('mediassist_patient_data_updated'))
      } catch (err: any) {
        setRescheduleNotice(err?.message || 'Could not log vitals.')
      }
    }
  }

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessageText.trim()) return
    const newMsg = {
      id: `msg-${Date.now()}`,
      sender: `${patientName} (You)`,
      time: 'Just now',
      text: newMessageText.trim(),
      isSelf: true,
    }
    addPatientPrivateMessage(patientId, newMsg)
    setPatientRecord(getPatientPrivateRecord(patientId, patientName, patientMrn))
    setNewMessageText('')
  }

  const filteredAppointments = appointments.filter((apt) => {
    if (appointmentFilter === 'All') return true
    return apt.status === appointmentFilter
  })

  const filteredDoctors = doctorsList.filter((doc) => {
    const matchesSearch =
      doc.name.toLowerCase().includes(doctorSearch.toLowerCase()) ||
      doc.specialty.toLowerCase().includes(doctorSearch.toLowerCase()) ||
      doc.hospitalName.toLowerCase().includes(doctorSearch.toLowerCase())
    const matchesDept = selectedDept === 'All' || doc.department === selectedDept || doc.specialty.toLowerCase().includes(selectedDept.toLowerCase())
    const matchesCity = selectedCity === 'All' || doc.city?.toLowerCase() === selectedCity.toLowerCase()
    const matchesPractice = selectedPracticeType === 'All' || doc.practiceType === selectedPracticeType
    return matchesSearch && matchesDept && matchesCity && matchesPractice
  })

  return (
    <div className="w-full h-full overflow-hidden flex bg-pearl-canvas">
      {/* Desktop Left Sidebar (3D Claymorphic Floating Dock) */}
      <aside className="w-56 clay-card m-2.5 mr-0 hidden md:flex flex-col justify-between shrink-0 p-3 h-[calc(100%-1.25rem)]">
        <div>
          <div className="text-base font-bold text-[#0B1426] mb-4 flex items-center gap-2 px-2">
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#071022] via-[#172554] to-[#0891B2] text-cyan-200 flex items-center justify-center text-xs shadow-sm">
              M
            </span>
            <span>MediAssist</span>
          </div>

          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab('home')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'home'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>

            <button
              onClick={() => setActiveTab('appointments')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'appointments'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>My Appointments</span>
            </button>

            <button
              onClick={() => setActiveTab('records')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'records'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>My Health Records</span>
            </button>

            <button
              onClick={() => setActiveTab('recommendations')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'recommendations'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>AI Recommendations</span>
            </button>

            <button
              onClick={() => setActiveTab('doctors')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'doctors'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Doctors Directory</span>
            </button>

            <button
              onClick={() => setActiveTab('messages')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'messages'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Messages</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] text-white shadow-md shadow-blue-900/20 font-semibold'
                  : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </nav>
        </div>

        {/* Patient Profile Card (Claymorphic Bottom Dock) */}
        <div className="p-2.5 rounded-2xl bg-white/75 border border-white shadow-inner flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white font-bold flex items-center justify-center text-xs shadow-sm">
            {currentUser?.avatar || 'AF'}
          </div>
          <div className="text-left min-w-0">
            <div className="text-xs font-semibold text-slate-900 leading-tight truncate">
              {currentUser?.name || 'Ahmed Al-Farsi'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {currentUser?.mrn || 'MRN #78421 • O+'}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Patient Content Area (Fits within 730px screen height with ZERO outer scrolling) */}
      <main className="flex-1 h-full overflow-hidden p-3 sm:p-4 flex flex-col justify-between max-w-7xl mx-auto w-full bg-pearl-canvas">
        {/* ==================================================================== */}
        {/* VIEW 1: HOME (Fit-to-Screen Dashboard Grid) */}
        {/* ==================================================================== */}
        {activeTab === 'home' && (
          <div className="h-full flex flex-col justify-between gap-2.5 overflow-hidden">
            {/* Top 3D Glassmorphic Navy/Cyan Hero Bento */}
            <div className="w-full glass-navy px-4 py-2.5 text-white flex items-center justify-between shrink-0 gap-3">
              <div className="flex items-center gap-3">
                <div className="hidden sm:block shrink-0 -my-2">
                  <Holographic3DCore size={76} accent="blue" label="" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-300/30 text-cyan-200">
                      Patient Intelligence Portal
                    </span>
                    <span className="hidden md:inline text-[10px] text-sky-200/90 font-medium">
                      {currentUser?.city ? `📍 ${currentUser.city}` : 'Pakistan Network'}
                    </span>
                  </div>
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                    Good morning, {currentUser?.name?.split(' ')[0] || 'Ahmed'}
                  </h1>
                  <p className="text-sky-100/85 text-xs">
                    3D clinical telemetry, FAISS RAG guidance, and real-time specialist booking.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onOpenChatWithPrompt?.('Hello MediAssist, help me check symptoms or find a doctor.')}
                  className="bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-300/40 text-cyan-100 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer backdrop-blur-md transition-all flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                  <span className="hidden sm:inline">Ask AI / Jarvis</span>
                </button>
                <button
                  onClick={() => setActiveTab('doctors')}
                  className="bg-gradient-to-r from-blue-500 to-cyan-400 hover:from-blue-400 hover:to-cyan-300 text-slate-950 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer shadow-lg shadow-cyan-500/25 transition-all"
                >
                  Book Appointment
                </button>
              </div>
            </div>

            {/* 4 Stat Cards Row (Compact) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
              {/* Stat 1: Upcoming Appointments */}
              {(() => {
                const upcomingApts = appointments.filter(
                  (a) => a.status !== 'Cancelled' && a.status !== 'Completed'
                )
                const nextApt = upcomingApts[0]
                return (
                  <Tilt3DCard
                    onClick={() => setActiveTab('appointments')}
                    className="clay-card p-3 flex flex-col justify-between cursor-pointer hover:border-blue-400/60 transition-all"
                  >
                    <div className="flex items-center justify-between text-slate-500 text-xs">
                      <span className="font-medium">Upcoming Appointments</span>
                      <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                        <Calendar className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{upcomingApts.length}</div>
                    <div
                      className={`text-xs font-semibold truncate ${
                        nextApt ? 'text-emerald-600' : 'text-slate-500'
                      }`}
                    >
                      {nextApt ? `Next: ${nextApt.dateTime} \u2192` : 'No upcoming visits \u2192'}
                    </div>
                  </Tilt3DCard>
                )
              })()}

              {/* Stat 2: Last Visit */}
              {(() => {
                const completedApts = appointments.filter((a) => a.status === 'Completed')
                const lastApt = completedApts[0]
                return (
                  <Tilt3DCard
                    onClick={() => setActiveTab('records')}
                    className="clay-card p-3 flex flex-col justify-between cursor-pointer hover:border-cyan-400/60 transition-all"
                  >
                    <div className="flex items-center justify-between text-slate-500 text-xs">
                      <span className="font-medium">Last Visit</span>
                      <span className="p-1.5 rounded-lg bg-cyan-50 text-cyan-600">
                        <Clock className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      {lastApt
                        ? lastApt.scheduledTimestamp
                          ? new Date(lastApt.scheduledTimestamp).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })
                          : lastApt.dateTime
                        : 'No visits yet'}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {lastApt ? `${lastApt.doctorName} \u2022 ${lastApt.specialty}` : 'Book your first checkup'}
                    </div>
                  </Tilt3DCard>
                )
              })()}

              {/* Stat 3: Prescriptions Active */}
              <Tilt3DCard
                onClick={() => setActiveTab('records')}
                className="clay-card p-3 flex flex-col justify-between cursor-pointer hover:border-indigo-400/60 transition-all"
              >
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span className="font-medium">Prescriptions Active</span>
                  <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                    <Pill className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-1">
                  {patientRecord.prescriptions.length}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {patientRecord.prescriptions.length > 0
                    ? patientRecord.prescriptions.map((p) => p.name).join(', ')
                    : 'No active prescriptions'}
                </div>
              </Tilt3DCard>

              {/* Stat 4: AI Health Score with Radial Gauge */}
              <Tilt3DCard
                onClick={() => setShowScoreModal(true)}
                className="clay-card p-3 flex items-center justify-between cursor-pointer hover:border-cyan-400/60 transition-all group"
              >
                <div>
                  <div className="flex items-center gap-1 text-slate-500 text-xs">
                    <span>AI Health Score</span>
                    <Info className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F6E56]" />
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-bold text-slate-900">
                      {hasBaselineData ? patientRecord.healthScore : '--'}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">/100</span>
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      hasBaselineData ? 'text-emerald-600' : 'text-slate-500'
                    }`}
                  >
                    {hasBaselineData
                      ? patientRecord.healthScore >= 75
                        ? 'Optimal Range'
                        : 'Needs Review'
                      : 'Pending baseline'}
                  </div>
                </div>

                <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-slate-100"
                      strokeWidth="3.5"
                      stroke="currentColor"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <path
                      className="text-[#0F6E56]"
                      strokeDasharray={`${hasBaselineData ? patientRecord.healthScore : 0}, 100`}
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      stroke="currentColor"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                  </svg>
                  <Sparkles className="w-3 h-3 text-[#0F6E56] absolute" />
                </div>
              </Tilt3DCard>
            </div>

            {/* Bento Specialty Discovery & Quick Actions Strip */}
            <div className="clay-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1 shrink-0">
                  Specialties:
                </span>
                {['Cardiologist', 'Dermatologist', 'General Physician', 'Pediatrician', 'Neurologist'].map((spec) => (
                  <button
                    key={spec}
                    onClick={() => {
                      setSelectedDept(spec)
                      setActiveTab('doctors')
                    }}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-[11px] font-semibold transition-all cursor-pointer shrink-0"
                  >
                    {spec}
                  </button>
                ))}
              </div>
              <button
                onClick={() => onOpenChatWithPrompt?.('What are the hospital booking and lab test fasting FAQs?')}
                className="text-[11px] font-semibold text-blue-600 hover:text-cyan-600 cursor-pointer shrink-0"
              >
                Hospital FAQs &amp; Lab Prep &rarr;
              </button>
            </div>

            {/* Split Screen 2-Column Bento Section (Fits in remaining space) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 overflow-hidden min-h-0">
              {/* Left Column: AI Recommendations (7 cols) */}
              <div className="lg:col-span-7 clay-card p-3.5 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h2 className="text-xs font-bold text-slate-900">AI Recommendations</h2>
                    <span className="text-[9px] bg-amber-100 text-amber-800 font-medium px-1.5 py-0.2 rounded">
                      Grounded
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveTab('recommendations')}
                    className="text-[11px] font-semibold text-[#0F6E56] hover:underline cursor-pointer"
                  >
                    View All &rarr;
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 overflow-hidden">
                  {patientRecord.recommendations.slice(0, 3).map((rec, rIdx) => (
                    <div key={rec.id || rIdx} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/70 flex flex-col justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-[#0F6E56] block">{rec.category}</span>
                        <span className="text-[11px] font-semibold text-slate-800 block line-clamp-1">{rec.title}</span>
                        <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{rec.description}</p>
                      </div>
                      <button
                        onClick={() => doctorsList[0] && handleOpenBookingModal(doctorsList[0])}
                        className="w-full mt-2 bg-[#0F6E56] text-white py-1 rounded text-[10px] font-semibold cursor-pointer"
                      >
                        Book Now
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Upcoming Appointments (5 cols) */}
              <div className="lg:col-span-5 clay-card p-3.5 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between mb-2 shrink-0">
                  <h2 className="text-xs font-bold text-slate-900">Upcoming Appointments</h2>
                  <button
                    onClick={() => setActiveTab('appointments')}
                    className="text-[11px] font-semibold text-[#0F6E56] hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Manage ({appointments.length})</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="space-y-1.5 flex-1 overflow-y-auto pr-1">
                  {appointments.slice(0, 3).map((apt) => (
                    <div
                      key={apt.id}
                      className="p-2 rounded-lg border border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900 text-xs truncate">{apt.doctorName}</span>
                          <span className="text-[9px] bg-emerald-50 text-emerald-800 font-semibold px-1.5 py-0.2 rounded border border-emerald-200">
                            🏥 {apt.hospitalName || 'Consultant Clinic'}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-medium ${
                              apt.status === 'In Progress'
                                ? 'bg-amber-100 text-amber-800'
                                : apt.status === 'Scheduled'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {apt.status}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">{apt.specialty} • {apt.dateTime}</div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {apt.status !== 'Cancelled' ? (
                          <>
                            {(() => {
                              const resCheck = canRescheduleAppointment(apt)
                              return (
                                <button
                                  onClick={() => handleRescheduleAppointment(apt)}
                                  title={resCheck.allowed ? 'Reschedule Appointment' : resCheck.reason}
                                  className={`px-2 py-0.8 text-[10px] font-medium rounded cursor-pointer transition-colors ${
                                    resCheck.allowed
                                      ? 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                                      : 'text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100'
                                  }`}
                                >
                                  {resCheck.allowed ? 'Reschedule' : 'Locked (<24h)'}
                                </button>
                              )
                            })()}
                            <button
                              onClick={() => handleCancelAppointment(apt.id)}
                              className="px-2 py-0.8 text-[10px] font-medium text-red-600 bg-red-50 rounded hover:bg-red-100 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] text-slate-400">Cancelled</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 2: MY APPOINTMENTS */}
        {/* ==================================================================== */}
        {activeTab === 'appointments' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">My Appointments Management</h1>
                <p className="text-[11px] text-slate-500">Live doctor schedule bookings with real-time slot availability.</p>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                  {(['All', 'Scheduled', 'Completed', 'Cancelled'] as const).map((status) => (
                    <button
                      key={status}
                      onClick={() => setAppointmentFilter(status)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                        appointmentFilter === status ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => doctorsList[0] && handleOpenBookingModal(doctorsList[0])}
                  className="bg-[#0F6E56] hover:bg-[#084838] text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Book Appointment</span>
                </button>
              </div>
            </div>

            {/* List */}
            <div className="space-y-2 flex-1 overflow-y-auto pr-1">
              {filteredAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0F6E56] flex items-center justify-center font-bold text-sm shrink-0">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 text-xs">{apt.doctorName}</h3>
                        <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-semibold">
                          🏥 {apt.hospitalName || 'Consultant Clinic'}
                        </span>
                        <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-medium">
                          {apt.specialty}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">({apt.type})</span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-[11px]">
                        <span className="font-semibold text-slate-800 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {apt.dateTime}
                        </span>
                        <span
                          className={`px-2 py-0.2 rounded-full font-bold text-[9px] ${
                            apt.noShowRisk === 'Low'
                              ? 'bg-emerald-50 text-[#0F6E56] border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          Attendance Estimate: {apt.noShowRisk} Risk
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                        apt.status === 'In Progress'
                          ? 'bg-amber-100 text-amber-800'
                          : apt.status === 'Scheduled'
                          ? 'bg-blue-100 text-blue-800'
                          : apt.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {apt.status}
                    </span>

                    {apt.status !== 'Cancelled' && apt.status !== 'Completed' && (
                      <>
                        {(() => {
                          const resCheck = canRescheduleAppointment(apt)
                          return (
                            <button
                              onClick={() => handleRescheduleAppointment(apt)}
                              title={resCheck.allowed ? 'Reschedule Appointment' : resCheck.reason}
                              className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                                resCheck.allowed
                                  ? 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                                  : 'text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100'
                              }`}
                            >
                              {resCheck.allowed ? 'Reschedule' : 'Locked (<24h)'}
                            </button>
                          )
                        })()}
                        <button
                          onClick={() => handleCancelAppointment(apt.id)}
                          className="px-2.5 py-1 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 3: MY HEALTH RECORDS */}
        {/* ==================================================================== */}
        {activeTab === 'records' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">Electronic Health Records (EHR)</h1>
                <p className="text-[11px] text-slate-500">
                  {patientRecord.patientName} • {patientRecord.mrn} • Blood Group: {patientRecord.bloodGroup}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowVitalsModal(true)}
                  className="bg-[#0F6E56] hover:bg-[#084838] text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  + Log Vitals
                </button>
                <button
                  onClick={() => window.print()}
                  className="bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            {/* Vitals Row */}
            <div className="grid grid-cols-4 gap-2 mb-2.5 shrink-0 text-xs">
              <div className="p-2.5 rounded-lg bg-red-50/60 border border-red-100">
                <span className="text-[10px] font-semibold text-red-700 block uppercase">Blood Pressure</span>
                <span className="text-lg font-bold text-red-950">{patientRecord.vitals.bp}</span>
                <span className="text-[9px] text-red-600 block">mmHg</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-semibold text-slate-600 block uppercase">Heart Rate</span>
                <span className="text-lg font-bold text-slate-900">{patientRecord.vitals.hr}</span>
                <span className="text-[9px] text-slate-500 block">bpm • Resting</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-semibold text-slate-600 block uppercase">Fasting Glucose</span>
                <span className="text-lg font-bold text-slate-900">{patientRecord.vitals.bgl}</span>
                <span className="text-[9px] text-slate-500 block">mg/dL</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-semibold text-slate-600 block uppercase">Body Mass Index</span>
                <span className="text-lg font-bold text-slate-900">{patientRecord.vitals.bmi}</span>
                <span className="text-[9px] text-slate-500 block">BMI Score</span>
              </div>
            </div>

            {/* Prescriptions & Reports Split */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 flex-1 overflow-hidden min-h-0">
              <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col justify-between overflow-hidden">
                <h3 className="text-xs font-bold text-slate-900 mb-1.5 flex items-center gap-1 shrink-0">
                  <Pill className="w-3.5 h-3.5 text-purple-600" />
                  <span>Active Prescriptions ({patientRecord.prescriptions.length})</span>
                </h3>
                <div className="space-y-1.5 flex-1 overflow-y-auto text-xs pr-1">
                  {patientRecord.prescriptions.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs">
                      No active prescriptions on file. Prescriptions given by your attending doctor will be recorded here.
                    </div>
                  ) : (
                    patientRecord.prescriptions.map((rx) => (
                      <div key={rx.id} className="p-2 rounded bg-slate-50 border border-slate-100">
                        <div className="font-bold text-slate-900">{rx.name} ({rx.generic})</div>
                        <div className="text-[11px] text-slate-600">{rx.instructions} • {rx.doctorName}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col justify-between overflow-hidden">
                <h3 className="text-xs font-bold text-slate-900 mb-1.5 flex items-center gap-1 shrink-0">
                  <Activity className="w-3.5 h-3.5 text-[#0F6E56]" />
                  <span>Verified Diagnostic Lab Reports ({patientRecord.labReports.length})</span>
                </h3>
                <div className="space-y-1.5 flex-1 overflow-y-auto text-xs pr-1">
                  {patientRecord.labReports.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs">
                      No verified lab reports on file yet. Tests ordered and completed will appear here privately.
                    </div>
                  ) : (
                    patientRecord.labReports.map((lab) => (
                      <div key={lab.id} className="p-2 rounded bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-slate-900">{lab.testName}</div>
                          <div className="text-[10px] text-slate-500">{lab.date} • {lab.resultSummary}</div>
                        </div>
                        <button onClick={() => alert(`Viewing ${lab.testName}...`)} className="text-[11px] text-[#0F6E56] font-semibold cursor-pointer">View</button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 4: AI RECOMMENDATIONS */}
        {/* ==================================================================== */}
        {activeTab === 'recommendations' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <div>
                  <h1 className="text-base font-bold text-slate-900">Personalized AI Health Recommendations</h1>
                  <p className="text-[11px] text-slate-500">Clinical guidelines mapped strictly to {patientRecord.patientName}'s EHR.</p>
                </div>
              </div>
              <span className="bg-emerald-50 text-[#0F6E56] text-xs font-bold px-2.5 py-1 rounded-lg border border-emerald-200">
                AI Health Score: {patientRecord.healthScore}/100
              </span>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto pr-1">
              {patientRecord.recommendations.map((rec) => (
                <div key={rec.id} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <div>
                      <span className="text-[10px] font-bold text-[#0F6E56] uppercase block">{rec.category}</span>
                      <h3 className="text-sm font-bold text-slate-900">{rec.title}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{rec.description}</p>
                    </div>
                    <button
                      onClick={() => doctorsList[0] && handleOpenBookingModal(doctorsList[0])}
                      className="bg-[#0F6E56] hover:bg-[#084838] text-white px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Book Specialist
                    </button>
                  </div>
                  <div className="p-2 bg-slate-50 rounded text-[10px] text-slate-500 font-mono">
                    Source: {rec.sourceDoc} (Confidence: {rec.confidence}%)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 5: DOCTORS DIRECTORY */}
        {/* ==================================================================== */}
        {activeTab === 'doctors' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-200 mb-2 gap-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">Verified Specialist Doctors & Clinics Directory</h1>
                <p className="text-[11px] text-slate-500">Find top consultants in hospitals and personal private clinics across Pakistan.</p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {/* City Filter */}
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:border-[#0F6E56]"
                >
                  <option value="All">📍 All Cities</option>
                  <option value="Islamabad">Islamabad</option>
                  <option value="Rawalpindi">Rawalpindi</option>
                  <option value="Lahore">Lahore</option>
                  <option value="Karachi">Karachi</option>
                  <option value="Peshawar">Peshawar</option>
                  <option value="Multan">Multan</option>
                  <option value="Faisalabad">Faisalabad</option>
                  <option value="Quetta">Quetta</option>
                </select>

                {/* Practice Type Filter */}
                <select
                  value={selectedPracticeType}
                  onChange={(e) => setSelectedPracticeType(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:border-[#0F6E56]"
                >
                  <option value="All">All Practice Types</option>
                  <option value="Hospital">Hospital Affiliated</option>
                  <option value="Personal Private Clinic">Personal Private Clinic</option>
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={doctorSearch}
                    onChange={(e) => setDoctorSearch(e.target.value)}
                    placeholder="Search doctor or clinic..."
                    className="pl-8 pr-3 py-1 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#0F6E56] w-40 sm:w-44"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 mb-2 text-xs font-semibold shrink-0">
              {['All', 'Cardiology', 'Pulmonology', 'General Medicine', 'Pediatrics', 'Orthopedics', 'Neurology', 'Dermatology', 'Gastroenterology'].map((dept) => (
                <button
                  key={dept}
                  onClick={() => setSelectedDept(dept)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] transition-all shrink-0 cursor-pointer ${
                    selectedDept === dept ? 'bg-[#0F6E56] text-white' : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 flex-1 overflow-y-auto pr-1">
              {filteredDoctors.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col justify-between hover:border-[#0F6E56] transition-all text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-900 text-xs truncate">{doc.name}</span>
                      <span className="text-[10px] text-amber-600 font-bold">★ {doc.rating}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                      {doc.city && (
                        <span className="text-[9px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-semibold">
                          📍 {doc.city}
                        </span>
                      )}
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                          doc.practiceType === 'Personal Private Clinic'
                            ? 'bg-purple-50 text-purple-800 border border-purple-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {doc.practiceType === 'Personal Private Clinic' ? '🩺 Private Clinic' : '🏥 Hospital'}
                      </span>
                    </div>

                    <div className="mb-1 text-[11px] font-semibold text-slate-700 truncate" title={doc.hospitalName}>
                      {doc.hospitalName}
                    </div>

                    <span className="text-[11px] font-semibold text-[#0F6E56] block">{doc.specialty}</span>
                    <span className="text-[10px] text-slate-500 block truncate">{doc.qualification}</span>
                    <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                      <span>{doc.experienceYrs || 10}+ yrs exp</span>
                      <span className="truncate max-w-[120px]">{doc.room}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 mt-2">
                    <span className="font-bold text-slate-900 text-[11px]">PKR {doc.feePkr?.toLocaleString()}</span>
                    <button
                      onClick={() => handleOpenBookingModal(doc)}
                      className="bg-[#0F6E56] hover:bg-[#084838] text-white px-2.5 py-1 rounded text-[10px] font-semibold cursor-pointer"
                    >
                      Book Consultation
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 6: MESSAGES */}
        {/* ==================================================================== */}
        {activeTab === 'messages' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">Consultation Messages & Assistant Threads</h1>
                <p className="text-[11px] text-slate-500">Communications with attending physician and MediAssist AI.</p>
              </div>

              <button
                onClick={() => onOpenChatWithPrompt?.('Hello MediAssist')}
                className="bg-[#0F6E56] text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Live AI Chat</span>
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs flex-1 flex flex-col justify-between overflow-hidden">
              <div className="flex-1 overflow-y-auto space-y-2 mb-2 pr-1">
                {patientRecord.messages.map((m, idx) => (
                  <div
                    key={m.id || idx}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed max-w-lg ${
                      m.sender.includes('You')
                        ? 'bg-[#0F6E56] text-white ml-auto rounded-tr-xs'
                        : 'bg-slate-50 border border-slate-200 text-slate-800 mr-auto rounded-tl-xs'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-0.5 font-semibold text-[10px]">
                      <span>{m.sender}</span>
                      <span className={m.sender.includes('You') ? 'text-emerald-100' : 'text-slate-400'}>{m.time}</span>
                    </div>
                    <p>{m.text}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendMessage} className="flex items-center gap-2 pt-2 border-t border-slate-200 shrink-0">
                <input
                  type="text"
                  value={newMessageText}
                  onChange={(e) => setNewMessageText(e.target.value)}
                  placeholder="Type an inquiry for your attending physician or care team..."
                  className="flex-1 text-xs py-1.5 px-3 rounded-lg border border-slate-200 focus:outline-none focus:border-[#0F6E56] bg-slate-50"
                />
                <button type="submit" className="bg-[#0F6E56] hover:bg-[#084838] text-white p-2 rounded-lg cursor-pointer">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 7: SETTINGS */}
        {/* ==================================================================== */}
        {activeTab === 'settings' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="pb-2 border-b border-slate-200 mb-2 shrink-0">
              <h1 className="text-base font-bold text-slate-900">Patient Profile & Hospital Preferences</h1>
              <p className="text-[11px] text-slate-500">Record Security, Language, and automated reminders.</p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs max-w-xl space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">Full Name</label>
                  <input
                    type="text"
                    defaultValue={patientRecord.patientName}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">MRN #</label>
                  <input
                    type="text"
                    disabled
                    defaultValue={patientRecord.mrn}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">Primary Phone</label>
                  <input
                    type="text"
                    defaultValue={currentUser?.phone || '0300-8547123'}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">Emergency Hotline</label>
                  <input
                    type="text"
                    disabled
                    defaultValue="051-9260000 (Hospital ER)"
                    className="w-full p-2 rounded-lg border border-slate-200 bg-emerald-50 text-[#0F6E56] font-bold"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-800 block">Automated Appointment SMS Reminders</span>
                  <span className="text-[10px] text-slate-500">Auto-dispatches SMS reminders before scheduled consultations</span>
                </div>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">Enabled</span>
              </div>

              <button
                onClick={() => alert('Preferences saved.')}
                className="bg-[#0F6E56] text-white px-4 py-2 rounded-lg font-semibold cursor-pointer"
              >
                Save Preferences
              </button>
            </div>
          </div>
        )}
      </main>

      {/* AI Health Score Formula Modal */}
      {showScoreModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0F6E56]" />
                <h3 className="font-bold text-slate-900 text-sm">AI Health Score Formula</h3>
              </div>
              <button onClick={() => setShowScoreModal(false)} className="text-slate-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-3">
              Your AI Health Score of{' '}
              <strong className="text-[#0F6E56]">
                {hasBaselineData ? `${patientRecord.healthScore}/100` : '--/100'}
              </strong>{' '}
              is an auditable composite:
            </p>

            <div className="space-y-2 mb-4 text-xs">
              <div className="flex justify-between p-2 rounded bg-slate-50">
                <span>Adherence to Consultations</span>
                <span className="font-bold text-[#0F6E56]">+35 pts</span>
              </div>
              <div className="flex justify-between p-2 rounded bg-slate-50">
                <span>Blood Pressure Stability</span>
                <span className="font-bold text-amber-600">+28 pts</span>
              </div>
              <div className="flex justify-between p-2 rounded bg-slate-50">
                <span>Prescription Compliance</span>
                <span className="font-bold text-[#0F6E56]">+24 pts</span>
              </div>
            </div>

            <button
              onClick={() => setShowScoreModal(false)}
              className="w-full bg-[#0F6E56] text-white py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Booking Slot Modal */}
      {bookingModalDoctor && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-900 text-sm">Book Appointment</h3>
              <button onClick={() => setBookingModalDoctor(null)} className="text-slate-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {bookingConfirmed ? (
              <div className="text-center py-4">
                <CheckCircle2 className="w-10 h-10 text-[#0F6E56] mx-auto mb-2 animate-bounce" />
                <h4 className="font-bold text-slate-900 text-sm">Appointment Confirmed!</h4>
                <p className="text-xs text-slate-500 mt-1">Scheduled with {bookingModalDoctor.name} for {bookingTime}.</p>
              </div>
            ) : (
              <div>
                <div className="p-2.5 bg-emerald-50 rounded-lg mb-3 text-xs text-emerald-900 border border-emerald-200">
                  <div className="font-bold text-slate-900 text-sm">{bookingModalDoctor.name}</div>
                  <div className="text-[11px] font-semibold text-[#0F6E56] mt-0.5">
                    🏥 {bookingModalDoctor.hospitalName}
                  </div>
                  <div className="text-[10px] text-slate-600 mt-0.5">
                    {bookingModalDoctor.specialty} • {bookingModalDoctor.room} • Fee: PKR {bookingModalDoctor.feePkr}
                  </div>
                </div>

                <div className="mb-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Slot</label>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {availableSlots.map((slot) => {
                      const label = slot.includes('T')
                        ? new Date(slot).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                        : slot
                      return (
                        <button
                          key={slot}
                          onClick={() => setBookingTime(slot)}
                          className={`p-1.5 rounded text-left transition-all cursor-pointer ${
                            bookingTime === slot
                              ? 'border-2 border-[#0F6E56] bg-emerald-50 text-[#0F6E56] font-semibold'
                              : 'border border-slate-200 text-slate-600'
                          }`}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {bookingError && (
                  <div className="p-2 mb-2 rounded bg-red-50 border border-red-200 text-[11px] text-red-700 font-medium">
                    {bookingError}
                  </div>
                )}

                <div className="p-2 bg-slate-50 rounded text-[10px] text-slate-500 mb-3 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Clinical AI Assistant estimates <strong>Low Risk (14%)</strong>.</span>
                </div>

                <button
                  onClick={handleConfirmBooking}
                  className="w-full bg-[#0F6E56] hover:bg-[#084838] text-white py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Confirm Booking
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reschedule Policy Alert Modal */}
      {rescheduleNotice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Hospital Rescheduling Policy</h3>
            <p className="text-xs text-slate-600 leading-relaxed bg-amber-50/60 border border-amber-200/60 p-3 rounded-xl text-left">
              {rescheduleNotice}
            </p>
            <div className="pt-2">
              <button
                onClick={() => setRescheduleNotice(null)}
                className="w-full py-2 bg-[#0F6E56] hover:bg-[#084838] text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors shadow-xs"
              >
                I Understand
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Appointment Reason Modal */}
      {cancelTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleConfirmCancel} className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Cancel Appointment</h3>
            <p className="text-xs text-slate-600">Please provide a reason for cancelling this consultation:</p>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Schedule conflict, feeling recovered..."
              className="w-full border border-slate-300 rounded-lg p-2 text-xs"
              rows={3}
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCancelTargetId(null)}
                className="py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer"
              >
                Keep Slot
              </button>
              <button
                type="submit"
                className="py-2 rounded-lg text-xs font-semibold bg-red-600 text-white cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Log Vitals Modal */}
      {showVitalsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveVitals} className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Log New Vital Signs</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Systolic BP</label>
                <input type="number" value={vitalSystolic} onChange={(e) => setVitalSystolic(e.target.value)} className="w-full border rounded p-1.5" required />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Diastolic BP</label>
                <input type="number" value={vitalDiastolic} onChange={(e) => setVitalDiastolic(e.target.value)} className="w-full border rounded p-1.5" required />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Heart Rate (bpm)</label>
                <input type="number" value={vitalHr} onChange={(e) => setVitalHr(e.target.value)} className="w-full border rounded p-1.5" required />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Glucose (mg/dL)</label>
                <input type="number" value={vitalGlucose} onChange={(e) => setVitalGlucose(e.target.value)} className="w-full border rounded p-1.5" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setShowVitalsModal(false)} className="py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="py-2 rounded-lg text-xs font-semibold bg-[#0F6E56] text-white cursor-pointer">
                Save Vitals
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Bottom Navigation (<768px) */}
      <nav aria-label="Mobile Navigation" className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around py-1.5 z-30">
        {[
          { id: 'home', label: 'Overview', icon: Home },
          { id: 'appointments', label: 'Appts', icon: Calendar },
          { id: 'records', label: 'EHR', icon: FileText },
          { id: 'doctors', label: 'Specialists', icon: Users },
          { id: 'messages', label: 'Chat', icon: MessageSquare },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as typeof activeTab)}
              className={`flex flex-col items-center text-[10px] px-2 py-0.5 cursor-pointer ${
                activeTab === item.id ? 'text-[#0F6E56] font-bold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
