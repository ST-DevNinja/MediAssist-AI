import React, { useState } from 'react'
import {
  Activity,
  User,
  Stethoscope,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  Mail,
  Key,
  LogIn,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Building2,
  MapPin,
  ShieldCheck,
  Eye,
  EyeOff
} from 'lucide-react'
import { AuthUser, UserRole } from '../../types'
import { authenticateUser, registerNewAccount, getRegisteredAccounts } from './accountStore'
import { PAKISTAN_POPULAR_HOSPITALS } from '../doctor/pakistanHospitals'
import { apiPost, mapBackendUserToAuthUser, saveAuthSession } from '../../lib/apiClient'

const IS_TEST_ENV = import.meta.env.MODE === 'test'

interface AuthScreenProps {
  onLogin: (user: AuthUser) => void
  onBackHome?: () => void
  initialRole?: 'patient' | 'doctor' | 'admin'
  initialMode?: 'signin' | 'register'
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin, onBackHome, initialRole, initialMode }) => {
  const [selectedRole, setSelectedRole] = useState<'patient' | 'doctor' | 'admin' | null>(initialRole ?? null)
  const [authMode, setAuthMode] = useState<'signin' | 'register'>(initialMode ?? 'signin')

  // Auth fields
  const [usernameOrEmail, setUsernameOrEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [lastRegisteredUser, setLastRegisteredUser] = useState<AuthUser | null>(null)
  const [fullName, setFullName] = useState('')
  const [hospitalName, setHospitalName] = useState(PAKISTAN_POPULAR_HOSPITALS[0])
  const [customHospitalName, setCustomHospitalName] = useState('')
  const [city, setCity] = useState('Islamabad')
  const [practiceType, setPracticeType] = useState<'Hospital' | 'Personal Private Clinic'>('Hospital')
  const [phone, setPhone] = useState('')
  const [pmdcLicense, setPmdcLicense] = useState('')
  const [specialty, setSpecialty] = useState('Cardiology')

  // Feedback states
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [pendingOtpEmail, setPendingOtpEmail] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null)

  const handleOpenAuth = (role: 'patient' | 'doctor' | 'admin', mode: 'signin' | 'register') => {
    setSelectedRole(role)
    setAuthMode(mode)
    setUsernameOrEmail('')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setLastRegisteredUser(null)
    setFullName('')
    setHospitalName(PAKISTAN_POPULAR_HOSPITALS[0])
    setCustomHospitalName('')
    setCity('Islamabad')
    setPracticeType('Hospital')
    setPhone('')
    setPmdcLicense('')
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  const handleSwitchMode = (mode: 'signin' | 'register') => {
    setAuthMode(mode)
    setErrorMessage(null)
    setSuccessMessage(null)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
  }

  const handleQuickDemoLogin = (role: 'patient' | 'doctor' | 'admin') => {
    const accounts = getRegisteredAccounts()
    const demo = accounts.find((a) => a.role === role)
    const fallbackUser: AuthUser = demo
      ? {
          id: demo.id,
          name: demo.name,
          email: demo.email,
          role: demo.role,
          avatar: demo.avatar,
          hospitalName: demo.hospitalName,
          city: demo.city || 'Islamabad',
          practiceType: demo.practiceType,
          department: demo.department,
          mrn: demo.mrn,
          pmdcLicense: demo.pmdcLicense,
          phone: demo.phone,
        }
      : role === 'patient'
      ? {
          id: 'pat-1',
          name: 'Ahmed Al-Farsi',
          email: 'ahmed@mediassist.pk',
          role: 'patient',
          avatar: 'AF',
          city: 'Islamabad',
          mrn: 'MRN #78421',
          phone: '0300-8547123',
        }
      : role === 'admin'
      ? {
          id: 'adm-1',
          name: 'Hospital Admin',
          email: 'admin@mediassist.pk',
          role: 'admin',
          avatar: 'HA',
          hospitalName: 'MediAssist Clinical Network',
          city: 'Islamabad',
        }
      : {
          id: 'doc-1',
          name: 'Dr. Ali Khan',
          email: 'dr.ali@mediassist.pk',
          role: 'doctor',
          avatar: 'AK',
          hospitalName: 'Shifa International Hospital',
          city: 'Islamabad',
          practiceType: 'Hospital',
          department: 'Cardiology',
          pmdcLicense: '48921-P',
        }

    onLogin(fallbackUser)

    if (!IS_TEST_ENV) {
      const creds =
        role === 'patient'
          ? { identifier: 'ahmed@mediassist.pk', password: 'Patient@123' }
          : role === 'admin'
          ? { identifier: 'admin@mediassist.pk', password: 'Admin@123' }
          : { identifier: 'dr.ali@mediassist.pk', password: 'Doctor@123' }

      apiPost<{ access_token: string; refresh_token: string; user: Record<string, any> }>(
        '/api/v1/auth/login',
        creds
      )
        .then((res) => {
          const realUser = {
            ...fallbackUser,
            ...mapBackendUserToAuthUser(res.user),
          }
          saveAuthSession(res.access_token, res.refresh_token, realUser)
          onLogin(realUser)
        })
        .catch(() => {
          // Keep offline demo session if backend is unavailable
        })
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedRole) return

    setErrorMessage(null)
    setSuccessMessage(null)

    if (authMode === 'register') {
      if (!fullName.trim()) {
        setErrorMessage('Full Name is required.')
        return
      }

      if (selectedRole === 'doctor') {
        const resolvedHospitalName =
          practiceType === 'Personal Private Clinic'
            ? (customHospitalName.trim() || `${fullName.trim()} Private Clinic`)
            : (hospitalName === 'OTHER' ? customHospitalName.trim() : hospitalName.trim())

        if (!resolvedHospitalName) {
          setErrorMessage('Hospital Name or Clinic Name is required for Doctor registration.')
          return
        }
        if (!pmdcLicense.trim()) {
          setErrorMessage('PMDC Registration / License number is required for verified doctors.')
          return
        }
      }

      if (selectedRole === 'patient') {
        if (!phone.trim()) {
          setErrorMessage('Contact Phone Number is required for patient appointment notifications.')
          return
        }
      }

      if (!usernameOrEmail.trim()) {
        setErrorMessage('Username or Email is required.')
        return
      }

      if (!password || password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.')
        return
      }

      if (!confirmPassword) {
        setErrorMessage('Please confirm your password.')
        return
      }

      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match. Please ensure both passwords match exactly.')
        return
      }

      const resolvedHospitalName =
        practiceType === 'Personal Private Clinic'
          ? (customHospitalName.trim() || `${fullName.trim()} Private Clinic`)
          : (hospitalName === 'OTHER' ? customHospitalName.trim() : hospitalName.trim())

      if (IS_TEST_ENV) {
        const result = registerNewAccount({
          fullName,
          usernameOrEmail,
          password: password.trim(),
          confirmPassword: confirmPassword.trim(),
          role: selectedRole,
          hospitalName: selectedRole === 'doctor' ? resolvedHospitalName : undefined,
          city,
          practiceType: selectedRole === 'doctor' ? practiceType : undefined,
          phone,
          pmdcLicense,
          department: selectedRole === 'doctor' ? specialty : undefined,
        })

        if (!result.success || !result.account) {
          setErrorMessage(result.error || 'Registration failed. Please check your inputs.')
          return
        }

        const registeredAcc = result.account
        const newAuthUser: AuthUser = {
          id: registeredAcc.id,
          name: registeredAcc.name,
          email: registeredAcc.email,
          role: registeredAcc.role,
          avatar: registeredAcc.avatar,
          hospitalName: registeredAcc.hospitalName,
          city: registeredAcc.city,
          practiceType: registeredAcc.practiceType,
          department: registeredAcc.department,
          mrn: registeredAcc.mrn,
          pmdcLicense: registeredAcc.pmdcLicense,
          phone: registeredAcc.phone,
        }

        setLastRegisteredUser(newAuthUser)
        setSuccessMessage(
          `Account created successfully for "${registeredAcc.name}"! Please enter your password to sign in.`
        )
        setAuthMode('signin')
        setUsernameOrEmail(registeredAcc.username || usernameOrEmail.trim())
        setPassword('')
        setConfirmPassword('')
        return
      }

      const emailPayload = usernameOrEmail.includes('@')
        ? usernameOrEmail.trim()
        : `${usernameOrEmail.trim()}@mediassist.pk`

      apiPost<{
        access_token: string
        refresh_token: string
        user: Record<string, any>
        otp_required?: boolean
        otp_delivery?: string
        dev_otp?: string | null
      }>(
        '/api/v1/auth/register',
        {
          full_name: fullName.trim(),
          email: emailPayload,
          username: usernameOrEmail.split('@')[0].trim(),
          password: password.trim(),
          role: selectedRole,
          phone: phone.trim() || undefined,
          city,
          specialty: selectedRole === 'doctor' ? specialty : undefined,
          pmdc_license: selectedRole === 'doctor' ? pmdcLicense.trim() : undefined,
          practice_type: selectedRole === 'doctor' ? practiceType : 'Hospital',
        }
      )
        .then((res) => {
          const registeredUser = {
            ...mapBackendUserToAuthUser(res.user),
            hospitalName: selectedRole === 'doctor' ? resolvedHospitalName : undefined,
          }
          setPendingOtpEmail(registeredUser.email)
          setOtpCode('')
          setDevOtpHint(res.dev_otp || null)
          setSuccessMessage(
            res.otp_delivery === 'smtp'
              ? `A 6-digit OTP has been sent to ${registeredUser.email}. Enter it below to verify.`
              : `OTP generated for ${registeredUser.email}. Enter the 6-digit code below to verify.`
          )
        })
        .catch((err) => {
          setErrorMessage(err?.message || 'Registration failed.')
        })
    } else {
      if (IS_TEST_ENV) {
        const authResult = authenticateUser(usernameOrEmail, password, selectedRole as UserRole)
        if (!authResult.success) {
          setErrorMessage(authResult.error || 'Authentication failed. Please verify credentials.')
          return
        }
        onLogin(authResult.user!)
        return
      }

      apiPost<{ access_token: string; refresh_token: string; user: Record<string, any> }>(
        '/api/v1/auth/login',
        {
          identifier: usernameOrEmail.trim(),
          password: password.trim(),
        }
      )
        .then((res) => {
          const loggedIn = mapBackendUserToAuthUser(res.user)
          if (loggedIn.role !== selectedRole) {
            setErrorMessage(
              `This account belongs to the "${loggedIn.role.toUpperCase()}" portal.`
            )
            return
          }
          saveAuthSession(res.access_token, res.refresh_token, loggedIn)
          onLogin(loggedIn)
        })
        .catch((err) => {
          setErrorMessage(err?.message || 'Authentication failed. Please verify credentials.')
        })
    }
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-radial from-emerald-950 via-slate-900 to-slate-950 flex flex-col justify-between p-3 sm:p-5 text-slate-100 font-sans">
      {/* Top Brand Header */}
      <div className="w-full max-w-4xl mx-auto flex items-center justify-between pb-2.5 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0F6E56] flex items-center justify-center text-white shadow-md">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base sm:text-lg font-bold tracking-tight text-white">MediAssist AI</span>
              <span className="text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                Healthcare Network
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Clinical Intelligence & Telemedicine Platform • Pakistan</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            >
              &larr; Back to Home
            </button>
          )}
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-800/60 px-3 py-1.5 rounded-xl border border-slate-700/60">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>Patient &amp; Doctor National Network</span>
          </div>
        </div>
      </div>

      {/* Main Center Area */}
      <div className="w-full max-w-4xl mx-auto my-auto flex-1 flex flex-col justify-center py-2 overflow-hidden">
        {/* Mandatory Medical Disclaimer Banner */}
        <div className="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5 mb-3 flex items-start gap-2.5 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
          <div className="text-xs text-amber-200 leading-relaxed">
            <span className="font-semibold text-amber-300">Mandatory Clinical Notice:</span> AI-generated recommendations must be verified by a licensed medical professional. MediAssist AI augments licensed physicians and never diagnoses or prescribes autonomously.
          </div>
        </div>

        {/* STEP 1: PORTAL SELECTION (Patient & Doctor Only) */}
        {!selectedRole ? (
          <div className="flex-1 flex flex-col justify-center">
            <div className="text-center mb-4">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mb-1">
                Select Your Portal to Continue
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
                Sign in to your account or register as a patient or doctor. Doctors receive appointments at their hospital or personal private clinic.
              </p>
            </div>

            {/* Exactly Two Category Cards: Patient & Doctor */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto mb-2 w-full">
              {/* Patient Role Card */}
              <div className="bg-slate-800/80 hover:bg-slate-800/90 border-2 border-slate-700/80 hover:border-[#0F6E56] rounded-2xl p-5 transition-all duration-150 flex flex-col justify-between shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />

                <div>
                  <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-3">
                    <User className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-bold text-white mb-1">Patient Portal</h2>
                  <p className="text-xs text-slate-400 leading-relaxed mb-3">
                    Find top verified doctors by city and specialty, book clinic or hospital appointments, and review medical records.
                  </p>

                  <div className="space-y-1 text-slate-300 text-xs mb-4">
                    <div className="flex items-center gap-1.5">
                      <span className="text-emerald-400">✓</span>
                      <span>Find verified specialists in your city</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-emerald-400">✓</span>
                      <span>Book clinic or hospital appointments</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-emerald-400">✓</span>
                      <span>Private clinical records & prescription tracking</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleOpenAuth('patient', 'signin')}
                      className="w-full bg-[#0F6E56] hover:bg-[#084838] text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In</span>
                    </button>
                    <button
                      onClick={() => handleOpenAuth('patient', 'register')}
                      className="w-full bg-slate-700/80 hover:bg-slate-700 text-slate-200 hover:text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-slate-600"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Register</span>
                    </button>
                  </div>

                  <button
                    onClick={() => handleQuickDemoLogin('patient')}
                    className="w-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 py-1.5 rounded-xl text-xs font-medium border border-emerald-500/30 transition-colors cursor-pointer"
                  >
                    ⚡ Instant Demo: Ahmed Al-Farsi (Patient)
                  </button>
                </div>
              </div>

              {/* Doctor Role Card */}
              <div className="bg-slate-800/80 hover:bg-slate-800/90 border-2 border-slate-700/80 hover:border-blue-500 rounded-2xl p-5 transition-all duration-150 flex flex-col justify-between shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />

                <div>
                  <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mb-3">
                    <Stethoscope className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-bold text-white mb-1">Doctor CDSS Portal</h2>
                  <p className="text-xs text-slate-400 leading-relaxed mb-3">
                    Manage appointments at your hospital or personal private clinic, access clinical decision support, and patient records.
                  </p>

                  <div className="space-y-1 text-slate-300 text-xs mb-4">
                    <div className="flex items-center gap-1.5">
                      <span className="text-blue-400">✓</span>
                      <span>Hospital or Personal Clinic appointments</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-blue-400">✓</span>
                      <span>Verified PMDC license registration</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-blue-400">✓</span>
                      <span>AI Clinical Decision Support (CDSS)</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleOpenAuth('doctor', 'signin')}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In</span>
                    </button>
                    <button
                      onClick={() => handleOpenAuth('doctor', 'register')}
                      className="w-full bg-slate-700/80 hover:bg-slate-700 text-slate-200 hover:text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-slate-600"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-blue-400" />
                      <span>Register</span>
                    </button>
                  </div>

                  <button
                    onClick={() => handleQuickDemoLogin('doctor')}
                    className="w-full bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 py-1.5 rounded-xl text-xs font-medium border border-blue-500/30 transition-colors cursor-pointer"
                  >
                    ⚡ Instant Demo: Dr. Ali Khan (Cardiology)
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* STEP 2: AUTHENTICATION FORM (PATIENT & DOCTOR ONLY) */
          <div className="max-w-md mx-auto w-full bg-slate-800/95 border border-slate-700 rounded-2xl p-5 shadow-2xl backdrop-blur-md max-h-[85vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-700">
              <div className="flex items-center gap-2.5">
                {selectedRole === 'patient' ? (
                  <User className="w-5 h-5 text-emerald-400" />
                ) : (
                  <Stethoscope className="w-5 h-5 text-blue-400" />
                )}
                <div>
                  <h3 className="font-bold text-white text-sm capitalize">
                    {selectedRole} Portal {authMode === 'register' ? 'Registration' : 'Sign In'}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {selectedRole === 'doctor' ? 'Practice & Schedule Management' : 'Healthcare Access & Booking'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {onBackHome && (
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="text-xs text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                  >
                    &larr; Home
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedRole(null)}
                  className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Change Role
                </button>
              </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex rounded-xl bg-slate-900 p-1 mb-3 border border-slate-800">
              <button
                type="button"
                onClick={() => handleSwitchMode('signin')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  authMode === 'signin'
                    ? selectedRole === 'patient'
                      ? 'bg-[#0F6E56] text-white'
                      : 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('register')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  authMode === 'register'
                    ? selectedRole === 'patient'
                      ? 'bg-[#0F6E56] text-white'
                      : 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Register New Account
              </button>
            </div>

            {/* Notifications */}
            {errorMessage && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-300 p-2.5 rounded-xl mb-3 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}
            {successMessage && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 p-2.5 rounded-xl mb-3 text-xs flex flex-col gap-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{successMessage}</span>
                </div>
                {lastRegisteredUser && (
                  <button
                    type="button"
                    onClick={() => onLogin(lastRegisteredUser)}
                    className="self-start text-[11px] font-semibold bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border border-emerald-500/40 px-2.5 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🚀 1-Click Instant Sign In as {lastRegisteredUser.name}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {/* Authentication Form or OTP Verification */}
            {pendingOtpEmail ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  setErrorMessage(null)
                  apiPost<{ access_token: string; refresh_token: string; user: Record<string, any> }>(
                    '/api/v1/auth/verify-otp',
                    { email: pendingOtpEmail, otp_code: otpCode.trim() }
                  )
                    .then((res) => {
                      const verifiedUser = mapBackendUserToAuthUser(res.user)
                      saveAuthSession(res.access_token, res.refresh_token, verifiedUser)
                      setPendingOtpEmail(null)
                      setDevOtpHint(null)
                      onLogin(verifiedUser)
                    })
                    .catch((err) => {
                      setErrorMessage(err?.message || 'Invalid or expired OTP code.')
                    })
                }}
                className="space-y-3"
              >
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-slate-300 space-y-1">
                  <div className="font-bold text-white">Verify Your Email (OTP)</div>
                  <div>
                    Enter the 6-digit code sent to <strong className="text-emerald-300">{pendingOtpEmail}</strong>.
                  </div>
                  {devOtpHint && (
                    <div className="text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2 py-1 mt-1">
                      SMTP not configured in <code>.env</code> — Dev OTP: <strong>{devOtpHint}</strong>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full text-center tracking-[0.4em] font-mono text-lg bg-slate-900 border border-slate-700 rounded-xl py-2.5 text-white focus:outline-none focus:border-emerald-500"
                  required
                />

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0F6E56] hover:bg-[#084838] text-white text-xs font-semibold cursor-pointer"
                >
                  Verify OTP &amp; Enter Portal
                </button>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      apiPost<{ dev_otp?: string | null }>('/api/v1/auth/resend-otp', {
                        email: pendingOtpEmail,
                      })
                        .then((res) => {
                          setDevOtpHint(res.dev_otp || null)
                          setSuccessMessage('A new 6-digit OTP has been sent.')
                        })
                        .catch((err) => setErrorMessage(err?.message || 'Could not resend OTP.'))
                    }}
                    className="text-emerald-400 hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingOtpEmail(null)
                      setDevOtpHint(null)
                    }}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Back to Registration
                  </button>
                </div>
              </form>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {authMode === 'register' && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1 text-xs">
                    Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={selectedRole === 'patient' ? 'e.g. Ahmed Al-Farsi' : 'e.g. Dr. Sara Fatima'}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                  />
                </div>
              )}

              {/* DOCTOR REGISTRATION FIELDS */}
              {authMode === 'register' && selectedRole === 'doctor' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-slate-300 font-medium text-xs mb-1">
                      Practice Type <span className="text-red-400">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPracticeType('Hospital')}
                        className={`py-1.5 px-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-center ${
                          practiceType === 'Hospital'
                            ? 'bg-[#0F6E56] border-emerald-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        🏥 Hospital Practice
                      </button>
                      <button
                        type="button"
                        onClick={() => setPracticeType('Personal Private Clinic')}
                        className={`py-1.5 px-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-center ${
                          practiceType === 'Personal Private Clinic'
                            ? 'bg-purple-700 border-purple-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        🩺 Personal Clinic
                      </button>
                    </div>
                  </div>

                  {practiceType === 'Hospital' ? (
                    <div>
                      <label htmlFor="affiliated-hospital-select" className="block text-slate-300 font-medium text-xs mb-1">
                        Affiliated Hospital <span className="text-red-400">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                        <select
                          id="affiliated-hospital-select"
                          value={hospitalName}
                          onChange={(e) => setHospitalName(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-8 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm appearance-none cursor-pointer"
                        >
                          {PAKISTAN_POPULAR_HOSPITALS.map((hosp) => (
                            <option key={hosp} value={hosp} className="bg-slate-900 text-white py-1">
                              {hosp}
                            </option>
                          ))}
                          <option value="OTHER" className="bg-slate-900 text-emerald-400 font-semibold py-1">
                            + Other (Specify Custom Hospital)
                          </option>
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 text-[10px]">
                          ▼
                        </div>
                      </div>

                      {hospitalName === 'OTHER' && (
                        <div className="pt-1.5">
                          <input
                            type="text"
                            value={customHospitalName}
                            onChange={(e) => setCustomHospitalName(e.target.value)}
                            placeholder="Type hospital name..."
                            className="w-full bg-slate-900 border border-emerald-500 rounded-xl px-3 py-2 text-white focus:outline-none text-xs sm:text-sm"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-slate-300 font-medium text-xs mb-1">
                        Personal Private Clinic Name <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={customHospitalName}
                        onChange={(e) => setCustomHospitalName(e.target.value)}
                        placeholder="e.g. Tariq Family Health Clinic"
                        className="w-full bg-slate-900 border border-purple-500 rounded-xl px-3 py-2 text-white focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-300 font-medium text-xs mb-1">
                        City <span className="text-red-400">*</span>
                      </label>
                      <div className="relative">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                        <select
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                        >
                          {['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Multan', 'Faisalabad', 'Quetta'].map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-300 font-medium text-xs mb-1">Specialty</label>
                      <select
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                      >
                        <option value="Cardiology">Cardiology</option>
                        <option value="General Medicine">General Medicine</option>
                        <option value="Pulmonology">Pulmonology</option>
                        <option value="Pediatrics">Pediatrics</option>
                        <option value="Orthopedics">Orthopedics</option>
                        <option value="Neurology">Neurology</option>
                        <option value="Dermatology">Dermatology</option>
                        <option value="Gastroenterology">Gastroenterology</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-medium mb-1 text-xs">
                      PMDC License # <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={pmdcLicense}
                      onChange={(e) => setPmdcLicense(e.target.value)}
                      placeholder="e.g. 48921-P"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                    />
                  </div>
                </div>
              )}

              {/* PATIENT REGISTRATION FIELDS */}
              {authMode === 'register' && selectedRole === 'patient' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-slate-300 font-medium text-xs mb-1">
                      Your City (for local doctor recommendations) <span className="text-red-400">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                      >
                        {['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Multan', 'Faisalabad', 'Quetta'].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-medium mb-1 text-xs">
                      Contact Phone Number <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 0300-8547123"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-medium mb-1 text-xs">
                  Username or Email <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={usernameOrEmail}
                    onChange={(e) => setUsernameOrEmail(e.target.value)}
                    placeholder={
                      authMode === 'register'
                        ? 'Choose a username or email'
                        : selectedRole === 'patient'
                        ? 'Enter registered username or email'
                        : 'Enter registered doctor username or email'
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1 text-xs">
                  Password <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authMode === 'register' ? 'Create a secure password (min 6 chars)' : 'Enter your password'}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-10 py-2 text-white focus:outline-none focus:border-[#0F6E56] text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* CONFIRM PASSWORD OPTION FOR BOTH DOCTOR AND PATIENT IN REGISTER SECTION */}
              {authMode === 'register' && (
                <div>
                  <label className="block text-slate-300 font-medium mb-1 text-xs">
                    Confirm Password <span className="text-red-400">*</span>
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password to confirm"
                      className={`w-full bg-slate-900 border ${
                        confirmPassword && confirmPassword !== password
                          ? 'border-red-500 focus:border-red-500'
                          : confirmPassword && confirmPassword === password
                          ? 'border-emerald-500 focus:border-emerald-500'
                          : 'border-slate-700 focus:border-[#0F6E56]'
                      } rounded-xl pl-9 pr-10 py-2 text-white focus:outline-none text-xs sm:text-sm`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                      title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPassword && confirmPassword !== password && (
                    <p className="text-[11px] text-red-400 mt-1">Passwords do not match.</p>
                  )}
                  {confirmPassword && confirmPassword === password && (
                    <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
                      <span className="font-bold">✓</span> Passwords match
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                className={`w-full py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer mt-2 ${
                  selectedRole === 'patient'
                    ? 'bg-[#0F6E56] hover:bg-[#084838]'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <span>
                  {authMode === 'signin'
                    ? `Sign In to ${selectedRole} Portal`
                    : `Create & Register ${selectedRole} Account`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
            )}

            {/* Quick Demo Credentials Hint */}
            {selectedRole !== 'admin' ? (
              <div className="mt-3 pt-2.5 border-t border-slate-700/80">
                <div className="flex items-start gap-1.5 text-[11px] text-slate-400 bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-300">Default Demo Accounts:</span>
                    <div className="text-slate-400 mt-0.5 space-y-0.5">
                      {selectedRole === 'patient' && <div>• Patient: <code className="text-emerald-300">ahmed</code> / <code className="text-emerald-300">Patient@123</code></div>}
                      {selectedRole === 'doctor' && <div>• Doctor: <code className="text-blue-300">dr.ali</code> / <code className="text-blue-300">Doctor@123</code></div>}
                    </div>
                  </div>
                </div>

                {/* Instant Demo Shortcut */}
                <div className="text-center mt-2">
                  <button
                    type="button"
                    onClick={() => handleQuickDemoLogin(selectedRole)}
                    className="text-xs text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                  >
                    ⚡ Or click for 1-Click Instant Demo Login
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 pt-2.5 border-t border-slate-700/80 text-center text-[11px] text-slate-400">
                Authorized hospital administrators only.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="w-full max-w-4xl mx-auto pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500 shrink-0">
        <span>&copy; 2026 MediAssist AI • Air University Final Year Project</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleOpenAuth('admin', 'signin')}
            className="text-slate-400 hover:text-emerald-300 underline cursor-pointer"
          >
            Admin Portal
          </button>
          <span>Doctor &amp; Patient Healthcare Network</span>
        </div>
      </div>
    </div>
  )
}

export default AuthScreen
