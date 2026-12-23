import React, { useState } from 'react'
import { Activity, User, Stethoscope, AlertTriangle, LogOut, X } from 'lucide-react'
import { AuthUser, UserRole } from '../../types'

interface HeaderBarProps {
  currentUser: AuthUser | null
  currentRole: UserRole
  onLogout: () => void
  flaggedCount?: number
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  currentUser,
  currentRole,
  onLogout,
}) => {
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  const portalName =
    currentRole === 'patient'
      ? 'Patient Portal'
      : currentRole === 'admin'
      ? 'Admin Portal'
      : 'Doctor CDSS Portal'

  return (
    <>
      <header className="w-full bg-white/80 backdrop-blur-xl border-b border-white/90 shrink-0 z-40 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.12)]">
        <div className="w-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          {/* Brand & Hospital Identity */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-8.5 h-8.5 rounded-xl bg-gradient-to-br from-[#071022] via-[#172554] to-[#0891B2] flex items-center justify-center text-cyan-200 shadow-md shadow-blue-900/20">
              <Activity className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm tracking-tight">MediAssist AI</span>
                <span className="text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/70 px-2 py-0.5 rounded-full">
                  Healthcare Platform
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Air University Islamabad • Clinical Network</p>
            </div>
          </div>

          {/* Center: Clinical Notice Strip (Compact) */}
          <div className="hidden md:flex items-center gap-2 bg-amber-50 border border-amber-200/80 px-3.5 py-1.5 rounded-full text-xs text-amber-900 mx-auto">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Mandatory Clinical Notice:</strong> AI outputs must be verified by a licensed medical professional.
            </span>
          </div>

          {/* Right: Current Portal Scope & User Profile with Sign Out */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Active Portal Badge (Strictly Scoped: Patient or Doctor) */}
            {currentRole === 'patient' && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-50/90 text-blue-800 font-semibold text-xs border border-blue-200/80 shadow-2xs">
                <User className="w-3.5 h-3.5 text-cyan-600" />
                <span>Patient Portal</span>
              </div>
            )}

            {currentRole === 'doctor' && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#182330] text-emerald-400 font-semibold text-xs border border-slate-700">
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Doctor CDSS Portal</span>
              </div>
            )}

            {currentRole === 'admin' && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold text-xs border border-amber-200">
                <span>Admin Portal</span>
              </div>
            )}

            {/* User Details & Sign Out Button */}
            <div className="flex items-center gap-2.5 pl-2.5 border-l border-slate-200">
              <div className="w-7.5 h-7.5 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center">
                {currentUser?.avatar || (currentRole === 'patient' ? 'AF' : 'AK')}
              </div>
              <div className="hidden lg:block text-left">
                <div className="text-xs font-semibold text-slate-900 leading-tight">
                  {currentUser?.name || (currentRole === 'patient' ? 'Ahmed Al-Farsi' : 'Dr. Ali Khan')}
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  {currentRole === 'patient'
                    ? `Patient • 📍 ${currentUser?.city || 'Islamabad'} • ${currentUser?.mrn || 'MRN #78421'}`
                    : `${currentUser?.practiceType === 'Personal Private Clinic' ? '🩺' : '🏥'} ${currentUser?.hospitalName || 'Independent Medical Practice'} • ${currentUser?.department || 'Cardiology'}`}
                </div>
              </div>

              {/* Prominent Sign Out Button with Confirmation Modal Trigger */}
              <button
                onClick={() => setShowLogoutConfirm(true)}
                title="Sign Out / Switch Account"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer ml-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Confirmation Window for Sign Out */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 text-center relative animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => setShowLogoutConfirm(false)}
              className="absolute top-3.5 right-3.5 text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 mx-auto mb-3 flex items-center justify-center shadow-xs">
              <LogOut className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-slate-900 mb-1.5">Confirm Sign Out</h3>
            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              Are you sure you want to sign out of the <strong className="text-slate-900">{portalName}</strong>?
              Your current session will end and you will be returned to the portal selection screen.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                data-testid="cancel-signout-btn"
                onClick={() => setShowLogoutConfirm(false)}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                data-testid="confirm-signout-btn"
                onClick={() => {
                  setShowLogoutConfirm(false)
                  onLogout()
                }}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-xs cursor-pointer"
              >
                Yes, Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default HeaderBar
