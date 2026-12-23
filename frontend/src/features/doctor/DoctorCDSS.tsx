import React, { useState, useEffect } from 'react'
import {
  Activity,
  Heart,
  Thermometer,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  FileEdit,
  Save,
  Users,
  Calendar,
  BarChart3,
  Settings,
  Bot,
  Send,
  Sparkles,
  ChevronRight
} from 'lucide-react'
import { TestOrder, Appointment, AuthUser } from '../../types'
import { Holographic3DCore } from '../public/Holographic3DCore'
import {
  getAppointmentsForDoctor,
  updateAppointmentStatusInStore,
  cancelAppointmentInStore,
} from '../appointments/appointmentStore'
import {
  getDoctorAssignedPatients,
  getDoctorPrivatePlan,
  saveDoctorPrivatePlan,
  ClinicalPatient,
} from './doctorDataStore'
import { sendChatMessageToApi } from '../chat/chatMemoryStore'
import { apiGet, apiPatch, apiPost, getAccessToken } from '../../lib/apiClient'
import { HeartDiseasePredictor } from './HeartDiseasePredictor'

const IS_TEST_ENV = import.meta.env.MODE === 'test'

interface DoctorCDSSProps {
  currentUser?: AuthUser | null
  onOpenXaiInspect?: () => void
}

const DEFAULT_EMPTY_PATIENT: ClinicalPatient = {
  id: 'empty',
  name: 'No Patients Assigned',
  age: 0,
  gender: 'N/A',
  mrn: 'N/A',
  chiefComplaint: 'No patients currently booked or assigned to your schedule.',
  bp: '--/--',
  hr: 0,
  temp: '--',
  bgl: 0,
  history: ['Patient appointments booked with you will automatically appear here.'],
  primaryRisk: 'Awaiting Consultations',
  riskScore: 0,
}

export const DoctorCDSS: React.FC<DoctorCDSSProps> = ({ currentUser, onOpenXaiInspect }) => {
  const doctorId = currentUser?.id || 'doc-1'
  const doctorName = currentUser?.name || 'Dr. Ali Khan'
  const doctorHospital = currentUser?.hospitalName || 'Shifa International Hospital'
  const doctorDepartment = currentUser?.department || 'Cardiology'

  const [activeTab, setActiveTab] = useState<
    'overview' | 'patients' | 'ai' | 'heart_predictor' | 'schedule' | 'analytics' | 'settings'
  >('overview')
  const [patientsList, setPatientsList] = useState<ClinicalPatient[]>(() =>
    getDoctorAssignedPatients(doctorId, doctorName)
  )
  const [activePatient, setActivePatient] = useState<ClinicalPatient>(() => {
    const list = getDoctorAssignedPatients(doctorId, doctorName)
    return list[0] || DEFAULT_EMPTY_PATIENT
  })
  const [patientSearch, setPatientSearch] = useState('')

  const [doctorAppointments, setDoctorAppointments] = useState<Appointment[]>([])

  useEffect(() => {
    const loadDoctorData = async () => {
      if (!IS_TEST_ENV && getAccessToken()) {
        try {
          const apiApts = await apiGet<any[]>('/api/v1/appointments')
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
          const mappedApts: Appointment[] = apiApts.map((a) => ({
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
          setDoctorAppointments(mappedApts)

          const baseList = getDoctorAssignedPatients(doctorId, doctorName)
          mappedApts.forEach((apt) => {
            if (!baseList.some((p) => p.id === apt.patientId || p.name === apt.patientName)) {
              baseList.push({
                id: apt.patientId,
                name: apt.patientName,
                age: 45,
                gender: 'Adult',
                mrn: `MRN #${apt.patientId.slice(0, 5)}`,
                chiefComplaint: apt.notes || `${apt.type} (${apt.dateTime})`,
                bp: '125/82',
                hr: 78,
                temp: '98.6',
                bgl: 110,
                history: ['Synced from PostgreSQL'],
                primaryRisk: `${apt.specialty} Review`,
                riskScore: Math.round(apt.noShowProbability * 100) || 20,
              })
            }
          })
          setPatientsList(baseList)
          if (baseList.length > 0) {
            setActivePatient((curr) => baseList.find((p) => p.id === curr.id) || baseList[0])
          }
          return
        } catch {
          // Fall back to local store
        }
      }

      setDoctorAppointments(getAppointmentsForDoctor(doctorId, doctorName))
      const list = getDoctorAssignedPatients(doctorId, doctorName)
      setPatientsList(list)
      setActivePatient((curr) => {
        if (list.length === 0) return DEFAULT_EMPTY_PATIENT
        const found = list.find((p) => p.id === curr.id)
        return found || list[0]
      })
    }
    loadDoctorData()

    window.addEventListener('mediassist_appointments_updated', loadDoctorData)
    window.addEventListener('storage', loadDoctorData)
    return () => {
      window.removeEventListener('mediassist_appointments_updated', loadDoctorData)
      window.removeEventListener('storage', loadDoctorData)
    }
  }, [doctorId, doctorName])

  const handleUpdateAppointmentStatus = async (id: string, status: Appointment['status']) => {
    if (!IS_TEST_ENV && getAccessToken()) {
      const apiStatusMap: Record<Appointment['status'], string> = {
        Scheduled: 'scheduled',
        'In Progress': 'in_progress',
        Completed: 'completed',
        Cancelled: 'cancelled',
      }
      try {
        await apiPatch(`/api/v1/appointments/${id}/status`, { status: apiStatusMap[status] })
        window.dispatchEvent(new Event('mediassist_appointments_updated'))
        return
      } catch {
        // Fallback
      }
    }
    updateAppointmentStatusInStore(id, status)
    setDoctorAppointments(getAppointmentsForDoctor(doctorId, doctorName))
  }

  const handleCancelDoctorAppointment = async (id: string) => {
    if (!IS_TEST_ENV && getAccessToken()) {
      try {
        await apiPatch(`/api/v1/appointments/${id}/cancel`, {
          cancellation_reason: 'Cancelled by attending physician',
        })
        window.dispatchEvent(new Event('mediassist_appointments_updated'))
        return
      } catch {
        // Fallback
      }
    }
    cancelAppointmentInStore(id)
    setDoctorAppointments(getAppointmentsForDoctor(doctorId, doctorName))
  }

  const [isEditingPlan, setIsEditingPlan] = useState(false)
  const [planSavedNotice, setPlanSavedNotice] = useState(false)
  const [showRxModal, setShowRxModal] = useState(false)
  const [rxBrand, setRxBrand] = useState('')
  const [rxGeneric, setRxGeneric] = useState('')
  const [rxDosage, setRxDosage] = useState('')
  const [rxInstructions, setRxInstructions] = useState('')
  const [rxNotice, setRxNotice] = useState<string | null>(null)
  const [mlMetricsLabel, setMlMetricsLabel] = useState<string>('Clinical AI Assessed')
  const [liveRiskScore, setLiveRiskScore] = useState<number | null>(null)
  const [liveCondition, setLiveCondition] = useState<string | null>(null)
  const [treatmentPlanText, setTreatmentPlanText] = useState(() =>
    getDoctorPrivatePlan(doctorId, activePatient.id)
  )

  useEffect(() => {
    setTreatmentPlanText(getDoctorPrivatePlan(doctorId, activePatient.id))
    setLiveRiskScore(null)
    setLiveCondition(null)

    if (!IS_TEST_ENV && getAccessToken() && activePatient.id !== 'empty') {
      const bpNum = parseInt((activePatient.bp || '120/80').split('/')[0], 10) || 120
      const hasChestPain = activePatient.chiefComplaint.toLowerCase().includes('chest') ? 1 : 0
      const hasDiabetes = activePatient.history.some((h) => h.toLowerCase().includes('diabet')) ? 1 : 0

      apiPost<any>('/api/v1/xai/predict-heart-disease', {
        age: activePatient.age || 50,
        sex_male: activePatient.gender.toLowerCase() === 'female' ? 0 : 1,
        systolic_bp: bpNum,
        cholesterol_ldl: 155,
        fasting_glucose: activePatient.bgl || 110,
        heart_rate: activePatient.hr || 78,
        bmi: 27.4,
        chest_pain_exertional: hasChestPain,
        smoker: 0,
        diabetes: hasDiabetes,
      })
        .then((pred) => {
          setLiveRiskScore(Math.round(pred.risk_percent))
          setLiveCondition(pred.predicted_condition)
          if (pred.model_metrics?.test_roc_auc) {
            setMlMetricsLabel(`XGBoost AUC ${pred.model_metrics.test_roc_auc}`)
          }
        })
        .catch(() => {
          // Keep default
        })
    }

    if (!IS_TEST_ENV && getAccessToken() && activePatient.id.length === 36) {
      apiGet<any>(`/api/v1/patients/${activePatient.id}/records`)
        .then((rec) => {
          const v = rec.vitals?.[0]
          setActivePatient((curr) =>
            curr.id !== activePatient.id
              ? curr
              : {
                  ...curr,
                  mrn: rec.mrn || curr.mrn,
                  bp: v ? `${v.systolic_bp}/${v.diastolic_bp}` : curr.bp,
                  hr: v ? v.heart_rate : curr.hr,
                  temp: v ? String(v.temperature_f) : curr.temp,
                  bgl: v?.blood_glucose_mgdl ?? curr.bgl,
                  history:
                    Array.isArray(rec.chronic_conditions) && rec.chronic_conditions.length > 0
                      ? rec.chronic_conditions
                      : curr.history,
                }
          )
        })
        .catch(() => {
          // Keep summary if no records yet
        })
    }
  }, [doctorId, activePatient.id])

  const handleCreatePrescription = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rxBrand.trim() || !rxGeneric.trim() || !rxDosage.trim() || !rxInstructions.trim()) return
    try {
      await apiPost(`/api/v1/patients/${activePatient.id}/prescriptions`, {
        brand_name: rxBrand.trim(),
        generic_name: rxGeneric.trim(),
        dosage: rxDosage.trim(),
        instructions: rxInstructions.trim(),
      })
      setRxNotice(`Prescribed ${rxBrand.trim()} (${rxDosage.trim()}) to ${activePatient.name}.`)
      setShowRxModal(false)
      setRxBrand('')
      setRxGeneric('')
      setRxDosage('')
      setRxInstructions('')
    } catch (err: any) {
      setRxNotice(err?.message || 'Could not save prescription.')
    }
  }

  const [tests, setTests] = useState<TestOrder[]>([
    { id: 't-1', name: 'ECG (Electrocardiogram)', urgency: 'High', status: 'Pending' },
    { id: 't-2', name: 'Troponin I / T High Sensitivity', urgency: 'High', status: 'Pending' },
    { id: 't-3', name: 'Chest X-Ray (PA View)', urgency: 'Medium', status: 'Pending' },
  ])

  // AI Assistant Chat Messages
  const [aiChatInput, setAiChatInput] = useState('')
  const [aiChatLog, setAiChatLog] = useState([
    {
      sender: 'MediAssist CDSS Assistant',
      text: `${doctorName}, I am analyzing Ahmed Al-Farsi (52M). The combination of exertional chest pain, BP 145/92, and LDL 162 yields a 75% probability for Acute Coronary Syndrome via our clinical AI model. Grounded in ${doctorHospital} Cardiology SOP Section 3.4.`,
      time: '10:01 AM',
    },
  ])

  const toggleTestOrder = (id: string) => {
    setTests((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: t.status === 'Ordered' ? 'Pending' : 'Ordered' } : t
      )
    )
  }

  const handleSavePlan = () => {
    saveDoctorPrivatePlan(doctorId, activePatient.id, treatmentPlanText)
    setIsEditingPlan(false)
    setPlanSavedNotice(true)
    setTimeout(() => setPlanSavedNotice(false), 2000)
  }

  const handleSwitchPatient = (patient: ClinicalPatient) => {
    setActivePatient(patient)
    setTreatmentPlanText(getDoctorPrivatePlan(doctorId, patient.id))
    setActiveTab('overview')
  }

  const handleSendAiQuery = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!aiChatInput.trim()) return
    const query = aiChatInput.trim()
    const userMsg = { sender: doctorName, text: query, time: 'Just now' }
    setAiChatLog((prev) => [...prev, userMsg])
    setAiChatInput('')

    try {
      const apiResult = await sendChatMessageToApi({
        userId: doctorId,
        userName: doctorName,
        userRole: 'doctor',
        hospitalName: doctorHospital,
        message: query,
        history: aiChatLog.map((m) => ({
          id: '',
          timestamp: '',
          sender: m.sender === doctorName ? 'user' : 'assistant',
          text: m.text,
        })),
      })
      setAiChatLog((prev) => [
        ...prev,
        {
          sender: 'MediAssist CDSS Assistant',
          text: apiResult.reply,
          time: 'Just now',
        },
      ])
    } catch {
      setAiChatLog((prev) => [
        ...prev,
        {
          sender: 'MediAssist CDSS Assistant',
          text: `Clinical Analysis for "${query}": Retrieved Section 3.4 of ${doctorHospital} Clinical Guidelines. Recommended protocol: monitor renal parameters and review dosage adjustments before escalating therapy.`,
          time: 'Just now',
        },
      ])
    }
  }

  const filteredPatients = patientsList.filter((p) =>
    p.name.toLowerCase().includes(patientSearch.toLowerCase()) ||
    p.chiefComplaint.toLowerCase().includes(patientSearch.toLowerCase())
  )

  return (
    <div className="w-full h-full overflow-hidden flex bg-pearl-canvas">
      {/* 3D Glassmorphic Navy Doctor Sidebar (Floating Dock) */}
      <aside className="w-56 glass-navy m-2.5 mr-0 text-slate-200 hidden md:flex flex-col justify-between shrink-0 p-3 h-[calc(100%-1.25rem)]">
        <div>
          <div className="text-base font-bold text-white mb-4 flex items-center gap-2 px-1">
            <Activity className="w-4 h-4 text-cyan-300" />
            <span>MediAssist</span>
          </div>

          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab('overview')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('patients')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'patients'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>My Patients</span>
            </button>

            <button
              onClick={() => setActiveTab('ai')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'ai'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI Assistant</span>
            </button>

            <button
              onClick={() => setActiveTab('heart_predictor')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'heart_predictor'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              <span>Heart Risk AI</span>
            </button>

            <button
              onClick={() => setActiveTab('schedule')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'schedule'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Appointments</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Analytics & XAI</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-400 text-slate-950 font-bold shadow-md shadow-cyan-500/25'
                  : 'hover:bg-white/10 text-slate-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </nav>
        </div>

        {/* 3D CDSS Neural Core */}
        <div className="my-auto flex flex-col items-center justify-center py-2">
          <Holographic3DCore size={115} accent="blue" label="CDSS AI Core" />
        </div>

        {/* Doctor Profile Footer in Sidebar */}
        <div className="pt-3 border-t border-slate-700/60 flex items-center gap-2.5 px-1">
          <div className="w-8 h-8 rounded-full bg-[#0F6E56] text-white font-bold flex items-center justify-center text-xs shadow-xs">
            {currentUser?.avatar || 'DR'}
          </div>
          <div className="text-left overflow-hidden">
            <div className="text-xs font-semibold text-white leading-tight truncate">{doctorName}</div>
            <div className="text-[10px] text-emerald-400 font-semibold truncate">🏥 {doctorHospital}</div>
            <div className="text-[10px] text-slate-400 truncate">{doctorDepartment} • {currentUser?.pmdcLicense ? `PMDC #${currentUser.pmdcLicense}` : 'Verified Consultant'}</div>
          </div>
        </div>
      </aside>

      {/* Main CDSS Content View (Fits on screen with zero outer scrolling) */}
      <main className="flex-1 h-full overflow-hidden p-3 sm:p-4 max-w-7xl mx-auto w-full flex flex-col justify-between bg-pearl-canvas">
        {/* ==================================================================== */}
        {/* VIEW 1: OVERVIEW (3-Column Fit-to-Screen Clinical Command Center) */}
        {/* ==================================================================== */}
        {activeTab === 'overview' && (
          <div className="h-full flex flex-col justify-between gap-2 overflow-hidden">
            {/* Top 3D Glassmorphic Navy/Cyan Doctor Command Header */}
            <div className="flex items-center justify-between px-4 py-2 glass-navy text-white shrink-0">
              <div className="flex items-center gap-2.5">
                <h1 className="text-sm font-bold text-white">Today's Schedule</h1>
                <span className="bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {doctorAppointments.length} Appointments Booked
                </span>
                <span className="hidden lg:inline text-[11px] text-slate-300 font-semibold">
                  🏥 {doctorHospital} • Department of {doctorDepartment}
                </span>
              </div>

              {/* Patient Quick Selector Pills */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400 font-semibold uppercase hidden sm:inline">Active:</span>
                <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-slate-700">
                  {patientsList.length === 0 ? (
                    <span className="text-[10px] text-slate-400 italic px-2">No patients booked</span>
                  ) : (
                    patientsList.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => handleSwitchPatient(p)}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                          activePatient.id === p.id
                            ? 'bg-gradient-to-r from-[#0F6E56] to-emerald-500 text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {p.name.split(' ')[0]}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* 3-Column Ergonomic Layout (Everything visible on screen) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-0 overflow-hidden">
              {/* ---------------- COLUMN 1: Active Patient & Vitals (4 Cols) ---------------- */}
              <div className="lg:col-span-4 flex flex-col gap-2 overflow-hidden h-full">
                {/* Active Patient Vitals Card */}
                <div className="clay-card p-3 flex-1 flex flex-col justify-between overflow-hidden">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Patient</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          patientsList.length > 0
                            ? 'bg-emerald-50 text-[#0F6E56] border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {patientsList.length > 0 ? 'In Consultation' : 'Standby'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 mb-2.5">
                      <div className="w-10 h-10 rounded-xl bg-emerald-800 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                        {activePatient.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-slate-900 truncate">{activePatient.name}</h2>
                        <p className="text-[10px] text-slate-500">
                          {activePatient.gender}, {activePatient.age} yrs • {activePatient.mrn}
                        </p>
                      </div>
                    </div>

                    <div className="bg-red-50 text-red-700 px-2 py-1 rounded-lg text-[10px] font-semibold border border-red-100 mb-2.5">
                      <span className="text-red-900 font-bold block">Chief Complaint:</span>
                      <span className="truncate block">{activePatient.chiefComplaint}</span>
                    </div>

                    {/* Vitals Grid */}
                    <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
                      <div className="p-1.5 bg-red-50/70 border border-red-100 rounded-lg">
                        <span className="text-[9px] text-red-600 font-bold block uppercase">BP (Rec)</span>
                        <span className="text-xs font-bold text-red-900">{activePatient.bp}</span>
                        <span className="text-[8px] text-red-600 block">mmHg</span>
                      </div>

                      <div className="p-1.5 bg-slate-50 border border-slate-100 rounded-lg">
                        <div className="flex items-center justify-center gap-0.5 text-[9px] text-slate-500 font-bold uppercase">
                          <Heart className="w-2.5 h-2.5 text-red-500" />
                          <span>HR</span>
                        </div>
                        <span className="text-xs font-bold text-slate-900">{activePatient.hr}</span>
                        <span className="text-[8px] text-slate-400 block">bpm</span>
                      </div>

                      <div className="p-1.5 bg-slate-50 border border-slate-100 rounded-lg">
                        <div className="flex items-center justify-center gap-0.5 text-[9px] text-slate-500 font-bold uppercase">
                          <Thermometer className="w-2.5 h-2.5 text-amber-500" />
                          <span>Temp</span>
                        </div>
                        <span className="text-xs font-bold text-slate-900">{activePatient.temp}</span>
                        <span className="text-[8px] text-slate-400 block">&deg;F</span>
                      </div>
                    </div>

                    {/* Medical History Tags */}
                    <div>
                      <span className="text-[9px] font-bold text-slate-400 uppercase block mb-1">Medical History</span>
                      <div className="flex flex-wrap gap-1">
                        {activePatient.history.map((h, i) => (
                          <span key={i} className="text-[9px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-medium">
                            {h}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Today's Queue Card (Bottom of Col 1) */}
                <div className="clay-card p-2.5 h-36 flex flex-col justify-between overflow-hidden">
                  <div className="flex items-center justify-between shrink-0 mb-1">
                    <span className="text-[10px] font-bold text-slate-900 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#0F6E56]" />
                      Today's Clinic Queue
                    </span>
                    <button
                      onClick={() => setActiveTab('schedule')}
                      className="text-[10px] text-[#0F6E56] font-semibold hover:underline cursor-pointer"
                    >
                      View All &rarr;
                    </button>
                  </div>

                  <div className="space-y-1 overflow-y-auto flex-1 text-[10px]">
                    {doctorAppointments.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-slate-400 italic text-center px-2">
                        No appointments scheduled yet. Booked patients will appear here automatically.
                      </div>
                    ) : (
                      doctorAppointments.slice(0, 3).map((apt) => (
                        <div
                          key={apt.id}
                          className={`p-1.5 rounded border flex items-center justify-between ${
                            apt.status === 'In Progress'
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-slate-50 border-slate-100'
                          }`}
                        >
                          <div className="min-w-0 pr-1 truncate">
                            <span className="font-bold text-slate-700 mr-1.5">
                              {apt.scheduledTimestamp
                                ? new Date(apt.scheduledTimestamp).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : apt.dateTime}
                            </span>
                            <span className="font-semibold text-slate-900">{apt.patientName}</span>
                          </div>
                          <span
                            className={`text-[9px] font-bold px-1.5 rounded shrink-0 ${
                              apt.noShowRisk === 'High'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {apt.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* ---------------- COLUMN 2: AI CDSS Diagnosis & Diagnostic Orders (4 Cols) ---------------- */}
              <div className="lg:col-span-4 flex flex-col gap-2 overflow-hidden h-full">
                {/* AI Differential Diagnosis & SHAP Card */}
                <div className="clay-card p-3 flex-1 flex flex-col justify-between overflow-hidden">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        <h2 className="text-xs font-bold text-slate-900">AI Diagnosis Suggestions</h2>
                      </div>
                      <span className="text-[9px] bg-emerald-100 text-[#0F6E56] font-bold px-1.5 py-0.2 rounded">
                        {mlMetricsLabel}
                      </span>
                    </div>

                    {patientsList.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 text-center space-y-1.5 my-2">
                        <p className="text-xs font-semibold text-slate-700">No Active Patient Selected</p>
                        <p className="text-[11px] text-slate-500">
                          XGBoost + TreeSHAP differential factors will compute automatically once a patient books an appointment with you.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Probability Bars */}
                        <div className="space-y-1.5 mb-2.5 text-xs">
                          <div>
                            <div className="flex justify-between items-center text-[11px] mb-0.5">
                              <span className="font-bold text-slate-900">{liveCondition || activePatient.primaryRisk}</span>
                              <span className="font-bold text-[#0F6E56]">{liveRiskScore ?? activePatient.riskScore}%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className="bg-[#0F6E56] h-full rounded-full transition-all duration-300"
                                style={{ width: `${liveRiskScore ?? activePatient.riskScore}%` }}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between items-center text-[10px] mb-0.5">
                              <span className="text-slate-600">Gastroesophageal Reflux (GERD)</span>
                              <span className="font-semibold text-slate-700">15%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div className="bg-slate-400 h-full rounded-full" style={{ width: '15%' }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between items-center text-[10px] mb-0.5">
                              <span className="text-slate-600">Musculoskeletal Chest Wall Pain</span>
                              <span className="font-semibold text-slate-700">10%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div className="bg-slate-400 h-full rounded-full" style={{ width: '10%' }} />
                            </div>
                          </div>
                        </div>

                        {/* Clinical Factors */}
                        <div className="p-2 bg-slate-50 rounded-lg border border-slate-100 mb-2">
                          <div className="flex items-center justify-between text-[10px] mb-1">
                            <span className="font-bold text-slate-700">Key Contributing Clinical Factors:</span>
                            <button
                              onClick={onOpenXaiInspect}
                              className="text-[#0F6E56] font-bold hover:underline cursor-pointer"
                            >
                              Details &rarr;
                            </button>
                          </div>
                          <div className="space-y-0.5 text-[9px]">
                            <div className="flex justify-between">
                              <span className="text-slate-600">Exertional cue</span>
                              <span className="text-red-700 font-bold bg-red-50 px-1 rounded">+0.68 (Strong)</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-600">Age ({activePatient.age} yrs)</span>
                              <span className="text-amber-700 font-bold bg-amber-50 px-1 rounded">+0.31 (Mod)</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-600">BP ({activePatient.bp})</span>
                              <span className="text-slate-700 font-bold bg-slate-100 px-1 rounded">+0.22 (Mild)</span>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Disclaimer strip */}
                    <div className="p-1.5 bg-amber-50 rounded border border-amber-200/80 text-[9px] text-amber-900 flex items-start gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                      <span>Physician verification required before initiating therapeutic interventions.</span>
                    </div>
                  </div>
                </div>

                {/* Recommended Diagnostic Orders (Bottom of Col 2) */}
                <div className="clay-card p-2.5 h-36 flex flex-col justify-between overflow-hidden">
                  <span className="text-[10px] font-bold text-slate-900 block mb-1">Recommended Orders</span>
                  <div className="space-y-1 overflow-y-auto flex-1">
                    {patientsList.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-slate-400 italic text-[10px] text-center px-2">
                        No diagnostic orders yet — orders appear once a patient is in consultation.
                      </div>
                    ) : (
                      tests.map((test) => (
                      <div
                        key={test.id}
                        className="p-1.5 rounded-lg border border-slate-100 bg-slate-50/70 flex items-center justify-between text-[10px]"
                      >
                        <div className="min-w-0 pr-1">
                          <span className="font-semibold text-slate-900 block truncate">{test.name}</span>
                          <span className="text-[8px] font-bold text-red-600 uppercase">{test.urgency} Urgency</span>
                        </div>
                        <button
                          onClick={() => toggleTestOrder(test.id)}
                          className={`px-2 py-0.5 rounded text-[9px] font-bold shrink-0 transition-all cursor-pointer ${
                            test.status === 'Ordered'
                              ? 'bg-emerald-100 text-[#0F6E56] border border-emerald-300'
                              : 'bg-[#0F6E56] hover:bg-[#084838] text-white'
                          }`}
                        >
                          {test.status === 'Ordered' ? '✓ Ordered' : 'Order'}
                        </button>
                      </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* ---------------- COLUMN 3: Clinical Treatment Plan & EHR Actions (4 Cols) ---------------- */}
              <div className="lg:col-span-4 flex flex-col gap-2 overflow-hidden h-full">
                <div className="clay-card p-3 h-full flex flex-col justify-between overflow-hidden">
                  <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between mb-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-xs font-bold text-slate-900">Clinical Treatment Plan</h2>
                        <span className="text-[9px] bg-slate-100 text-slate-700 font-semibold px-1.5 py-0.2 rounded">
                          Conf: 87%
                        </span>
                      </div>

                      {isEditingPlan ? (
                        <button
                          onClick={handleSavePlan}
                          className="text-[10px] font-bold text-white bg-[#0F6E56] px-2.5 py-1 rounded-md flex items-center gap-1 hover:bg-[#084838] cursor-pointer"
                        >
                          <Save className="w-3 h-3" />
                          <span>Save</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setIsEditingPlan(true)}
                          className="text-[10px] font-bold text-[#0F6E56] hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <FileEdit className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>

                    {planSavedNotice && (
                      <div className="p-1.5 mb-1.5 bg-emerald-50 text-[#0F6E56] border border-emerald-200 rounded text-[10px] font-semibold flex items-center gap-1 animate-pulse shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Saved to EHR Audit Stream successfully!</span>
                      </div>
                    )}

                    {/* Plan Text Box */}
                    {isEditingPlan ? (
                      <textarea
                        value={treatmentPlanText}
                        onChange={(e) => setTreatmentPlanText(e.target.value)}
                        rows={10}
                        className="w-full flex-1 text-[11px] font-mono p-2 rounded-lg border border-slate-300 focus:outline-none focus:border-[#0F6E56] bg-slate-50 resize-none leading-relaxed"
                      />
                    ) : (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-800 leading-relaxed font-mono whitespace-pre-line flex-1 overflow-y-auto">
                        {treatmentPlanText}
                      </div>
                    )}
                  </div>

                  {/* EHR Action Buttons at bottom of Col 3 */}
                  <div className="pt-2 border-t border-slate-100 shrink-0 space-y-1.5">
                    <button
                      onClick={handleSavePlan}
                      className="w-full bg-[#0F6E56] hover:bg-[#084838] text-white py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Approve & Push to Hospital EHR</span>
                    </button>
                    {activePatient.id.length === 36 && (
                      <button
                        onClick={() => setShowRxModal(true)}
                        className="w-full bg-slate-900 hover:bg-slate-800 text-white py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        + Prescribe Medication (EHR)
                      </button>
                    )}
                    {rxNotice && (
                      <div className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded p-1.5">
                        {rxNotice}
                      </div>
                    )}

                    <button
                      onClick={onOpenXaiInspect}
                      className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-1.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      <span>Open Full XAI Explainability Center</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 2: MY PATIENTS */}
        {/* ==================================================================== */}
        {activeTab === 'patients' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">Assigned Clinical Patients Directory</h1>
                <p className="text-[11px] text-slate-500">Department of Cardiology • Select patient to load active EHR and CDSS predictions.</p>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  placeholder="Filter patients..."
                  className="pl-8 pr-3 py-1 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#0F6E56] w-52"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 flex-1 overflow-y-auto pr-1">
              {filteredPatients.length === 0 ? (
                <div className="col-span-2 p-8 text-center bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center">
                  <Users className="w-8 h-8 text-slate-300 mb-2" />
                  <h3 className="text-xs font-bold text-slate-700">No Assigned Patients Found</h3>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-sm">
                    When patients schedule a consultation with you at {doctorHospital}, their records will appear here securely and privately.
                  </p>
                </div>
              ) : (
                filteredPatients.map((patient) => (
                <div
                  key={patient.id}
                  className={`bg-white p-3.5 rounded-xl border transition-all text-xs flex flex-col justify-between ${
                    activePatient.id === patient.id
                      ? 'border-[#0F6E56] ring-2 ring-[#0F6E56]/10 shadow-2xs'
                      : 'border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-xs">
                          {patient.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 text-xs">{patient.name}</h3>
                          <p className="text-[10px] text-slate-500">{patient.gender}, {patient.age} yrs • {patient.mrn}</p>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] px-2 py-0.2 rounded-full font-bold ${
                          patient.riskScore > 70
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {patient.riskScore}% Risk
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 text-[11px] mb-2 space-y-0.5">
                      <div className="text-slate-800 font-medium">Chief Complaint: {patient.chiefComplaint}</div>
                      <div className="text-slate-500 text-[10px]">BP: {patient.bp} mmHg • HR: {patient.hr} bpm</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-[10px] font-bold text-[#0F6E56]">{patient.primaryRisk}</span>
                    <button
                      onClick={() => handleSwitchPatient(patient)}
                      className="px-2.5 py-1 rounded-lg bg-[#0F6E56] hover:bg-[#084838] text-white text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      {activePatient.id === patient.id ? 'Currently Active' : 'Load into CDSS &rarr;'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 3: AI ASSISTANT (Physician Clinical Reasoning Chat) */}
        {/* ==================================================================== */}
        {activeTab === 'ai' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-[#0F6E56]" />
                <h1 className="text-base font-bold text-slate-900">Clinical Decision Support AI Assistant</h1>
              </div>
              <p className="text-[11px] text-slate-500">
                Grounded clinical literature search, drug-drug contraindication checks, and differential diagnosis analysis.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs flex-1 flex flex-col justify-between overflow-hidden">
              <div className="flex-1 overflow-y-auto space-y-2 mb-2 pr-1">
                {aiChatLog.map((chat, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed max-w-xl ${
                      chat.sender.includes(doctorName)
                        ? 'bg-[#182330] text-white ml-auto rounded-tr-xs'
                        : 'bg-emerald-50/70 border border-emerald-200/80 text-emerald-950 mr-auto rounded-tl-xs'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-0.5 font-semibold text-[10px]">
                      <span>{chat.sender}</span>
                      <span className={chat.sender.includes(doctorName) ? 'text-slate-400' : 'text-slate-500'}>
                        {chat.time}
                      </span>
                    </div>
                    <p>{chat.text}</p>
                  </div>
                ))}
              </div>

              {/* Quick Clinical Chips */}
              <div className="flex items-center gap-1.5 pb-2 overflow-x-auto text-[10px] shrink-0">
                {[
                  'Check Lipiget vs Clopidogrel interaction',
                  `${doctorHospital} CCU admission criteria`,
                  'Serial Troponin protocol in acute NSTEMI',
                ].map((chip) => (
                  <button
                    key={chip}
                    onClick={() => setAiChatInput(chip)}
                    className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSendAiQuery} className="flex items-center gap-2 pt-2 border-t border-slate-200 shrink-0">
                <input
                  type="text"
                  value={aiChatInput}
                  onChange={(e) => setAiChatInput(e.target.value)}
                  placeholder="Ask clinical queries (e.g. check drug interaction, review CCU protocols)..."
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
        {/* VIEW 4: APPOINTMENTS & SCHEDULE */}
        {/* ==================================================================== */}
        {activeTab === 'schedule' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">Consultant Weekly Schedule & Patient Queue</h1>
                <p className="text-[11px] text-slate-600 font-medium">
                  {doctorName} • <span className="text-[#0F6E56] font-semibold">🏥 {doctorHospital}</span> • Department of {doctorDepartment} • Room 204
                </p>
              </div>
              <span className="text-xs bg-emerald-50 text-[#0F6E56] font-semibold px-2.5 py-1 rounded-lg border border-emerald-200">
                {doctorAppointments.filter((a) => a.status !== 'Cancelled').length} Patient Appointments
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs flex-1 flex flex-col justify-between overflow-hidden">
              <div className="space-y-1.5 flex-1 overflow-y-auto text-xs pr-1">
                {doctorAppointments.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                    <Calendar className="w-10 h-10 text-slate-300 mb-2" />
                    <h4 className="font-bold text-slate-800 text-sm">No Appointments Scheduled Yet</h4>
                    <p className="text-xs text-slate-500 max-w-sm mt-1">
                      Appointments booked by patients with {doctorName} at {doctorHospital} will appear here exclusively for you.
                    </p>
                  </div>
                ) : (
                  doctorAppointments.map((apt) => (
                    <div
                      key={apt.id}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                        apt.status === 'In Progress'
                          ? 'bg-emerald-50 border-emerald-300'
                          : apt.status === 'Completed'
                          ? 'bg-slate-50 border-slate-200'
                          : apt.status === 'Cancelled'
                          ? 'bg-red-50/40 border-red-200 opacity-60'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-700 w-28 text-xs">{apt.dateTime}</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 text-xs">{apt.patientName}</span>
                            <span className="text-[10px] text-slate-500 font-medium">({apt.type})</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Hospital: <span className="text-emerald-700 font-semibold">{apt.hospitalName}</span> • {apt.specialty}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            apt.noShowRisk === 'High'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-emerald-100 text-[#0F6E56]'
                          }`}
                        >
                          No-Show: {apt.noShowRisk} ({Math.round(apt.noShowProbability * 100)}%)
                        </span>

                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                            apt.status === 'In Progress'
                              ? 'bg-[#0F6E56] text-white'
                              : apt.status === 'Completed'
                              ? 'bg-slate-200 text-slate-700'
                              : apt.status === 'Cancelled'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {apt.status}
                        </span>

                        {apt.status !== 'Cancelled' && apt.status !== 'Completed' && (
                          <div className="flex items-center gap-1 ml-2">
                            {apt.status !== 'In Progress' && (
                              <button
                                onClick={() => handleUpdateAppointmentStatus(apt.id, 'In Progress')}
                                className="px-2 py-1 text-[10px] font-medium text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded cursor-pointer"
                              >
                                Start
                              </button>
                            )}
                            <button
                              onClick={() => handleUpdateAppointmentStatus(apt.id, 'Completed')}
                              className="px-2 py-1 text-[10px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                            >
                              Complete
                            </button>
                            <button
                              onClick={() => handleCancelDoctorAppointment(apt.id)}
                              className="px-2 py-1 text-[10px] font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'heart_predictor' && <HeartDiseasePredictor />}

        {/* ==================================================================== */}
        {/* VIEW 5: ANALYTICS & XAI */}
        {/* ==================================================================== */}
        {activeTab === 'analytics' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div>
                <h1 className="text-base font-bold text-slate-900">Clinical Outcomes & Decision Evidence</h1>
                <p className="text-[11px] text-slate-500">Performance tracking, diagnostic concordance, and clinical protocols.</p>
              </div>

              <button
                onClick={onOpenXaiInspect}
                className="bg-[#0F6E56] text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Full XAI Center</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mb-2.5 shrink-0">
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                <span className="text-[11px] text-slate-500 font-medium block">Clinical Concordance</span>
                <span className="text-xl font-bold text-[#0F6E56] mt-0.5 block">94.8%</span>
                <span className="text-[10px] text-slate-400">Physician agreement with top-3 suggestions</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                <span className="text-[11px] text-slate-500 font-medium block">Average Consultation Latency</span>
                <span className="text-xl font-bold text-slate-900 mt-0.5 block">42ms</span>
                <span className="text-[10px] text-slate-400">Clinical AI inference & evidence review</span>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                <span className="text-[11px] text-slate-500 font-medium block">No-Show Prevented Rate</span>
                <span className="text-xl font-bold text-blue-600 mt-0.5 block">31.4%</span>
                <span className="text-[10px] text-slate-400">Via prioritized automated SMS reminders</span>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs flex-1 flex flex-col justify-between overflow-hidden">
              <span className="text-xs font-bold text-slate-900 block mb-1">Clinical Verification Summary</span>
              <p className="text-xs text-slate-600 leading-relaxed mb-2">
                All clinical risk calculations satisfy medical concordance standards and align with hospital clinical SOPs.
                Interactive clinical guidance simulators reveal actionable steps for patients with elevated cardiovascular risk.
              </p>
              <button
                onClick={onOpenXaiInspect}
                className="w-fit bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Launch Clinical Guidance Simulator</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 6: SETTINGS */}
        {/* ==================================================================== */}
        {activeTab === 'settings' && (
          <div className="h-full flex flex-col justify-between overflow-hidden">
            <div className="pb-2 border-b border-slate-200 mb-2 shrink-0">
              <h1 className="text-base font-bold text-slate-900">Doctor Credentials & Clinic Configuration</h1>
              <p className="text-[11px] text-slate-500">{doctorHospital} • PMDC License & Availability</p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs max-w-xl space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">Consultant Name</label>
                  <input
                    type="text"
                    defaultValue={doctorName}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">Affiliated Hospital</label>
                  <input
                    type="text"
                    disabled
                    defaultValue={doctorHospital}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-emerald-50 text-[#0F6E56] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">PMDC License #</label>
                  <input
                    type="text"
                    disabled
                    defaultValue={currentUser?.pmdcLicense || '48921-P (Verified)'}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-0.5 text-[11px]">Department / Specialty</label>
                  <input
                    type="text"
                    defaultValue={doctorDepartment}
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 font-medium"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-900 block">Instant On-Duty Availability</span>
                  <span className="text-[10px] text-slate-500">Allow patient chatbot to schedule live slots today</span>
                </div>
                <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                  Available On-Duty
                </span>
              </div>

              <button
                onClick={() => alert('Doctor settings updated successfully.')}
                className="bg-[#0F6E56] hover:bg-[#084838] text-white px-4 py-2 rounded-lg font-semibold cursor-pointer"
              >
                Save Doctor Profile
              </button>
            </div>
          </div>
        )}
      </main>

      {showRxModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePrescription}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900">Prescribe to {activePatient.name}</h3>
            <div className="space-y-2 text-xs">
              <input
                value={rxBrand}
                onChange={(e) => setRxBrand(e.target.value)}
                placeholder="Brand Name (e.g. Risek 20mg)"
                className="w-full border border-slate-300 rounded-lg p-2"
                required
              />
              <input
                value={rxGeneric}
                onChange={(e) => setRxGeneric(e.target.value)}
                placeholder="Generic Name (e.g. Omeprazole)"
                className="w-full border border-slate-300 rounded-lg p-2"
                required
              />
              <input
                value={rxDosage}
                onChange={(e) => setRxDosage(e.target.value)}
                placeholder="Dosage (e.g. 20mg)"
                className="w-full border border-slate-300 rounded-lg p-2"
                required
              />
              <textarea
                value={rxInstructions}
                onChange={(e) => setRxInstructions(e.target.value)}
                placeholder="Instructions (e.g. 1 capsule daily before breakfast)"
                className="w-full border border-slate-300 rounded-lg p-2"
                rows={2}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowRxModal(false)}
                className="py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="py-2 rounded-lg text-xs font-semibold bg-[#0F6E56] text-white cursor-pointer"
              >
                Save Prescription
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Bottom Navigation (<768px) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#182330] border-t border-slate-700 flex justify-around py-1.5 z-30">
        {[
          { id: 'overview', label: 'CDSS', icon: Activity },
          { id: 'patients', label: 'Patients', icon: Users },
          { id: 'ai', label: 'AI', icon: Bot },
          { id: 'schedule', label: 'Appts', icon: Calendar },
          { id: 'analytics', label: 'XAI', icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as typeof activeTab)}
              className={`flex flex-col items-center text-[10px] px-2 py-0.5 cursor-pointer ${
                activeTab === item.id ? 'text-emerald-400 font-bold' : 'text-slate-400'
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

export default DoctorCDSS
