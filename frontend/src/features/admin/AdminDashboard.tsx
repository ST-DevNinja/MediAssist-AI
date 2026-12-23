import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileText,
  ShieldCheck,
  Upload,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react'
import { AuthUser } from '../../types'
import { apiGet, apiPatch, apiPost, apiUpload } from '../../lib/apiClient'

interface PendingDoctor {
  doctor_id: string
  user_id: string
  full_name: string
  email: string
  specialty: string
  pmdc_license: string
  verification_status: string
}

interface FlaggedChatItem {
  id: string
  trigger_phrase: string
  reason: string
  severity: string
  status: string
  resolution_notes?: string
  created_at: string
}

interface AuditLogItem {
  id: string
  actor_role: string
  action: string
  entity_type: string
  entity_id?: string
  details: Record<string, unknown>
  created_at: string
}

interface KbDocument {
  id: string
  title: string
  file_name: string
  category: string
  ingestion_status: string
  chunk_count: number
}

interface AdminAccount {
  id: string
  full_name: string
  email: string
  phone?: string | null
  created_at: string
}

interface AdminDashboardProps {
  currentUser?: AuthUser | null
}

export const AdminDashboard: React.FC<AdminDashboardProps> = () => {
  const [tab, setTab] = useState<'triage' | 'doctors' | 'kb' | 'audit' | 'admins'>('triage')
  const [pendingDocs, setPendingDocs] = useState<PendingDoctor[]>([])
  const [flaggedChats, setFlaggedChats] = useState<FlaggedChatItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([])
  const [documents, setDocuments] = useState<KbDocument[]>([])
  const [admins, setAdmins] = useState<AdminAccount[]>([])
  const [newAdminName, setNewAdminName] = useState('')
  const [newAdminEmail, setNewAdminEmail] = useState('')
  const [newAdminPassword, setNewAdminPassword] = useState('')
  const [newAdminPhone, setNewAdminPhone] = useState('')
  const [kbTitle, setKbTitle] = useState('')
  const [kbFile, setKbFile] = useState<File | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const loadAll = async () => {
    try {
      const [docs, flags, logs, kb, adminList] = await Promise.all([
        apiGet<PendingDoctor[]>('/api/v1/admin/doctors/pending'),
        apiGet<FlaggedChatItem[]>('/api/v1/admin/flagged-chats'),
        apiGet<AuditLogItem[]>('/api/v1/admin/audit-logs?limit=50'),
        apiGet<KbDocument[]>('/api/v1/documents'),
        apiGet<AdminAccount[]>('/api/v1/admin/admins'),
      ])
      setPendingDocs(docs)
      setFlaggedChats(flags)
      setAuditLogs(logs)
      setDocuments(kb)
      setAdmins(adminList)
    } catch (err: any) {
      setStatusMessage(err?.message || 'Could not load admin telemetry.')
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const handleVerifyDoctor = async (doctorId: string, status: 'approved' | 'rejected') => {
    try {
      await apiPatch(`/api/v1/admin/doctors/${doctorId}/verify`, { status })
      setStatusMessage(`Doctor application ${status}.`)
      await loadAll()
    } catch (err: any) {
      setStatusMessage(err?.message || 'Verification update failed.')
    }
  }

  const handleResolveFlag = async (flagId: string) => {
    try {
      await apiPatch(`/api/v1/admin/flagged-chats/${flagId}`, {
        status: 'resolved',
        resolution_notes: 'Reviewed by Operations Desk — ER dispatch verified.',
      })
      setStatusMessage('Flagged conversation marked resolved.')
      await loadAll()
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to update triage flag.')
    }
  }

  const handleUploadKb = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!kbTitle.trim() || !kbFile) return
    const form = new FormData()
    form.append('title', kbTitle.trim())
    form.append('category', 'knowledge_base')
    form.append('file', kbFile)
    try {
      const res = await apiUpload<KbDocument>('/api/v1/documents/upload', form)
      setStatusMessage(`Indexed "${res.title}" (${res.chunk_count} chunks) into FAISS.`)
      setKbTitle('')
      setKbFile(null)
      await loadAll()
    } catch (err: any) {
      setStatusMessage(err?.message || 'KB upload failed.')
    }
  }

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newAdminName.trim() || !newAdminEmail.trim() || newAdminPassword.length < 8) {
      setStatusMessage('Please enter full name, email, and a password of at least 8 characters.')
      return
    }
    try {
      const created = await apiPost<AdminAccount>('/api/v1/admin/admins', {
        full_name: newAdminName.trim(),
        email: newAdminEmail.trim(),
        password: newAdminPassword,
        phone: newAdminPhone.trim() || undefined,
      })
      setStatusMessage(`Admin account created for ${created.full_name} (${created.email}).`)
      setNewAdminName('')
      setNewAdminEmail('')
      setNewAdminPassword('')
      setNewAdminPhone('')
      await loadAll()
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to create admin account.')
    }
  }

  return (
    <div className="w-full h-full flex flex-col bg-slate-50 overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl w-full mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Admin Dashboard</h1>
            <p className="text-xs text-slate-500">
              Live PostgreSQL + FAISS administration: Emergency Triage, PMDC Verification, Admin Access, KB Indexing, Audit Logs.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
            {[
              { id: 'triage', label: 'Emergency Triage', icon: AlertTriangle },
              { id: 'doctors', label: 'Doctor Approvals', icon: UserCheck },
              { id: 'admins', label: 'Manage Admins', icon: UserPlus },
              { id: 'kb', label: 'FAISS Knowledge Base', icon: FileText },
              { id: 'audit', label: 'Audit Trail', icon: Database },
            ].map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    tab === item.id ? 'bg-[#0F6E56] text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {statusMessage && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-3 py-2 rounded-lg flex items-center justify-between">
            <span>{statusMessage}</span>
            <button onClick={() => setStatusMessage(null)} className="font-bold cursor-pointer">
              ×
            </button>
          </div>
        )}

        {tab === 'triage' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Emergency Flagged Conversations</h2>
            {flaggedChats.length === 0 ? (
              <p className="text-xs text-slate-500">No flagged emergency conversations in PostgreSQL yet.</p>
            ) : (
              <div className="space-y-2">
                {flaggedChats.map((f) => (
                  <div
                    key={f.id}
                    className="border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-red-100 text-red-700">
                          {f.severity}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">&ldquo;{f.trigger_phrase}&rdquo;</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{f.reason}</p>
                    </div>
                    {f.status !== 'resolved' ? (
                      <button
                        onClick={() => handleResolveFlag(f.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0F6E56] text-white text-xs font-semibold cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'doctors' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Pending PMDC Doctor Applications</h2>
            {pendingDocs.length === 0 ? (
              <p className="text-xs text-slate-500">No pending doctor applications.</p>
            ) : (
              <div className="space-y-2">
                {pendingDocs.map((d) => (
                  <div
                    key={d.doctor_id}
                    className="border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{d.full_name}</div>
                      <div className="text-xs text-slate-500">
                        {d.specialty} • PMDC: {d.pmdc_license} • {d.email}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleVerifyDoctor(d.doctor_id, 'approved')}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => handleVerifyDoctor(d.doctor_id, 'rejected')}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'kb' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <form onSubmit={handleUploadKb} className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-48">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Document Title</label>
                <input
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  placeholder="e.g. Cardiology Acute Chest Pain SOP"
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">PDF / TXT File</label>
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={(e) => setKbFile(e.target.files?.[0] || null)}
                  className="text-xs"
                  required
                />
              </div>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F6E56] text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Upload &amp; Index FAISS
              </button>
            </form>

            <div className="space-y-2">
              {documents.map((doc) => (
                <div key={doc.id} className="border border-slate-200 rounded-lg p-2.5 flex justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{doc.title}</span>{' '}
                    <span className="text-slate-500">({doc.file_name})</span>
                  </div>
                  <span className="font-semibold text-[#0F6E56]">
                    {doc.ingestion_status} • {doc.chunk_count} chunks
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'audit' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Immutable Audit Logs (PostgreSQL)</h2>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2 text-xs flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900">{log.action}</span>{' '}
                    <span className="text-slate-500">({log.actor_role} → {log.entity_type})</span>
                  </div>
                  <span className="text-slate-400">{new Date(log.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'admins' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Provision Hospital Admin Account</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Only an existing logged-in Admin can authorize new hospital administrators (RBAC least-privilege).
              </p>
            </div>

            <form onSubmit={handleCreateAdmin} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <input
                type="text"
                placeholder="Full Name *"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                required
                className="border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
              <input
                type="email"
                placeholder="Admin Email *"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                required
                className="border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
              <input
                type="password"
                placeholder="Password (min 8 chars) *"
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                required
                minLength={8}
                className="border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Phone (optional)"
                value={newAdminPhone}
                onChange={(e) => setNewAdminPhone(e.target.value)}
                className="border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F6E56] hover:bg-[#084838] text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add Admin
              </button>
            </form>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-xs font-semibold text-slate-700">Authorized Admins ({admins.length})</h3>
              {admins.map((adm) => (
                <div key={adm.id} className="border border-slate-200 rounded-lg p-2.5 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{adm.full_name}</span>{' '}
                    <span className="text-slate-500">({adm.email})</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    Active Admin
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default AdminDashboard
