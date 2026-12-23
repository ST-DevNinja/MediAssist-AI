import React, { useEffect, useState } from 'react'
import { apiGet, apiPost, getAccessToken } from '../../lib/apiClient'

const IS_TEST_ENV = import.meta.env.MODE === 'test'
import {
  Sparkles,
  Sliders,
  FileSearch,
  Database,
  ArrowRight,
  Download,
  ArrowLeft
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts'

interface XaiCenterProps {
  onBack?: () => void
}

const SHAP_WATERFALL_DATA = [
  { feature: 'Chest Pain (Exertional)', impact: 0.68, type: 'risk' },
  { feature: 'Patient Age (52)', impact: 0.31, type: 'risk' },
  { feature: 'Systolic BP (145 mmHg)', impact: 0.22, type: 'risk' },
  { feature: 'LDL Cholesterol (162)', impact: 0.15, type: 'risk' },
  { feature: 'Non-Smoker Status', impact: -0.28, type: 'protective' },
  { feature: 'Active Physical Activity', impact: -0.14, type: 'protective' },
]

export const XaiCenter: React.FC<XaiCenterProps> = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState<'shap_dice' | 'rag' | 'audit'>('shap_dice')

  // Mutable features for DiCE Counterfactual Simulation
  const [systolicBp, setSystolicBp] = useState(145)
  const [glucose, setGlucose] = useState(142)
  const [bmi, setBmi] = useState(27.4)
  const [auditFilter, setAuditFilter] = useState('ALL')
  const [ragQuery, setRagQuery] = useState('chest pain cardiology triage')
  const [kbDocs, setKbDocs] = useState<Array<{ id: string; title: string; file_name: string; ingestion_status: string; chunk_count: number }>>([])
  const [ragHits, setRagHits] = useState<Array<{ doc: string; section: string; text: string; confidence: number }>>([])
  const [liveAuditLogs, setLiveAuditLogs] = useState<Array<{ id: string; actor_role: string; action: string; entity_type: string; details: Record<string, unknown>; created_at: string }>>([])
  const [shapData, setShapData] = useState<Array<{ feature: string; impact: number; type: string }>>(SHAP_WATERFALL_DATA)
  const [liveRiskTier, setLiveRiskTier] = useState<'LOW' | 'MEDIUM' | 'HIGH' | null>(null)
  const [liveRiskPercent, setLiveRiskPercent] = useState<number | null>(null)
  const [modelBadge, setModelBadge] = useState<string>('TreeSHAP Local Explanations')

  const loadEvidence = async (queryText?: string) => {
    if (IS_TEST_ENV || !getAccessToken()) return
    try {
      const q = queryText !== undefined ? `?query=${encodeURIComponent(queryText)}` : ''
      const res = await apiGet<{
        kb_documents: typeof kbDocs
        audit_logs: typeof liveAuditLogs
        rag_hits: typeof ragHits
      }>(`/api/v1/xai/evidence${q}`)
      setKbDocs(res.kb_documents || [])
      setLiveAuditLogs(res.audit_logs || [])
      if (res.rag_hits) setRagHits(res.rag_hits)
    } catch {
      // Keep fallback UI if offline
    }
  }

  useEffect(() => {
    loadEvidence(ragQuery)
  }, [])

  useEffect(() => {
    if (IS_TEST_ENV || !getAccessToken()) return
    const timer = setTimeout(() => {
      apiPost<{
        risk_percent: number
        risk_tier: 'LOW' | 'MEDIUM' | 'HIGH'
        shap_contributions: Array<{ feature: string; impact: number; type: string }>
        model_metrics: { test_roc_auc?: number }
      }>('/api/v1/xai/predict-heart-disease', {
        age: 52,
        sex_male: 1,
        systolic_bp: systolicBp,
        cholesterol_ldl: 162,
        fasting_glucose: glucose,
        heart_rate: 88,
        bmi,
        chest_pain_exertional: 1,
        smoker: 0,
        diabetes: glucose >= 126 ? 1 : 0,
      })
        .then((res) => {
          if (res.shap_contributions?.length) {
            setShapData(res.shap_contributions)
          }
          setLiveRiskTier(res.risk_tier)
          setLiveRiskPercent(res.risk_percent)
          if (res.model_metrics?.test_roc_auc) {
            setModelBadge(`XGBoost TreeSHAP (AUC ${res.model_metrics.test_roc_auc})`)
          }
        })
        .catch(() => {
          // Keep fallback if offline
        })
    }, 150)
    return () => clearTimeout(timer)
  }, [systolicBp, glucose, bmi])

  const handleExportAuditCsv = () => {
    const rows = liveAuditLogs.map((l) => [l.created_at, l.action, l.actor_role, l.entity_type, JSON.stringify(l.details)])
    const csv = [['Timestamp', 'Action', 'Role', 'Entity', 'Details'], ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'mediassist_audit_trail.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  // Dynamic counterfactual risk tier calculation (live XGBoost when online, rule fallback offline)
  const calculatedRiskTier =
    liveRiskTier ||
    (systolicBp < 130 && glucose < 110 && bmi < 25
      ? 'LOW'
      : systolicBp < 138 && glucose < 130
      ? 'MEDIUM'
      : 'HIGH')

  return (
    <div className="w-full h-full overflow-hidden flex flex-col justify-between bg-[#F8FAFC] p-3 sm:p-4 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Doctor CDSS</span>
            </button>
          )}

          <div>
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#0F6E56]" />
              <h1 className="text-base font-bold text-slate-900">Clinical Decision Evidence & Compliance Center</h1>
            </div>
            <p className="text-[11px] text-slate-500">
              {modelBadge} • Key clinical drivers, recommended treatment adjustments, and compliance audit trail.
            </p>
          </div>
        </div>

        {/* Sub Navigation Pills */}
        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
          <button
            onClick={() => setActiveTab('shap_dice')}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === 'shap_dice' ? 'bg-[#0F6E56] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3 h-3" />
            <span>Clinical Drivers & Recourse</span>
          </button>

          <button
            onClick={() => setActiveTab('rag')}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === 'rag' ? 'bg-[#0F6E56] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSearch className="w-3 h-3" />
            <span>Clinical Protocols</span>
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              activeTab === 'audit' ? 'bg-[#0F6E56] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3 h-3" />
            <span>Audit Trail</span>
          </button>
        </div>
      </div>

      {/* Main Tab Area */}
      <div className="flex-1 min-h-0 overflow-hidden pt-2 flex flex-col justify-between">
        {/* ==================================================================== */}
        {/* VIEW 1: SHAP WATERFALL & DiCE COUNTERFACTUALS */}
        {/* ==================================================================== */}
        {activeTab === 'shap_dice' && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-2 gap-2.5 overflow-hidden">
            {/* Left: SHAP Waterfall Chart */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between mb-1.5 shrink-0">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Key Diagnostic Drivers</h3>
                  <p className="text-[10px] text-slate-500">Ahmed Al-Farsi • Acute Coronary Syndrome (+0.75)</p>
                </div>
                <span className="text-[9px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-mono">
                  Baseline Reference = 0.12
                </span>
              </div>

              <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={shapData}
                    margin={{ top: 5, right: 20, left: 70, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                    <XAxis type="number" stroke="#94a3b8" fontSize={9} />
                    <YAxis dataKey="feature" type="category" stroke="#475569" fontSize={9} width={110} />
                    <Tooltip
                      formatter={(value: any) => [`${Number(value) > 0 ? '+' : ''}${value}`, 'SHAP Impact']}
                      contentStyle={{ fontSize: '10px' }}
                    />
                    <Bar dataKey="impact" radius={[3, 3, 3, 3]}>
                      {shapData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.impact > 0 ? '#E11D48' : '#0F6E56'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-center gap-4 pt-1.5 border-t border-slate-100 text-[10px] font-semibold text-slate-600 shrink-0">
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-red-600" />
                  <span>Elevates Risk (+Contribution)</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-[#0F6E56]" />
                  <span>Protective Factor (-Contribution)</span>
                </div>
              </div>
            </div>

            {/* Right: DiCE Counterfactual Simulation */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs flex flex-col justify-between overflow-hidden">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[#0F6E56]" />
                    <h3 className="text-xs font-bold text-slate-900">DiCE Actionable Recourse Simulator</h3>
                  </div>
                  <span className="text-[9px] bg-emerald-50 text-[#0F6E56] font-bold px-1.5 py-0.2 rounded">
                    Interactive Recourse
                  </span>
                </div>

                <p className="text-[10px] text-slate-500 mb-2.5">
                  Adjust patient's mutable physiological metrics to evaluate minimum feature shift required to transition risk category.
                </p>

                {/* Sliders */}
                <div className="space-y-2 mb-2.5 text-xs">
                  <div>
                    <div className="flex justify-between font-semibold text-[11px] mb-0.5">
                      <span className="text-slate-700">Systolic Blood Pressure</span>
                      <span className="text-slate-900 font-bold">{systolicBp} mmHg</span>
                    </div>
                    <input
                      type="range"
                      min="100"
                      max="180"
                      value={systolicBp}
                      onChange={(e) => setSystolicBp(Number(e.target.value))}
                      className="w-full accent-[#0F6E56] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold text-[11px] mb-0.5">
                      <span className="text-slate-700">Fasting Blood Glucose</span>
                      <span className="text-slate-900 font-bold">{glucose} mg/dL</span>
                    </div>
                    <input
                      type="range"
                      min="70"
                      max="220"
                      value={glucose}
                      onChange={(e) => setGlucose(Number(e.target.value))}
                      className="w-full accent-[#0F6E56] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold text-[11px] mb-0.5">
                      <span className="text-slate-700">Body Mass Index (BMI)</span>
                      <span className="text-slate-900 font-bold">{bmi}</span>
                    </div>
                    <input
                      type="range"
                      min="18"
                      max="38"
                      step="0.1"
                      value={bmi}
                      onChange={(e) => setBmi(Number(e.target.value))}
                      className="w-full accent-[#0F6E56] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Recourse Result Box */}
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase">Simulated Risk Category:</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      calculatedRiskTier === 'LOW'
                        ? 'bg-emerald-100 text-[#0F6E56]'
                        : calculatedRiskTier === 'MEDIUM'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {calculatedRiskTier} RISK{liveRiskPercent !== null ? ` (${liveRiskPercent}%)` : ''}
                  </span>
                </div>

                <div className="text-[10px] text-slate-700 flex items-start gap-1 leading-tight">
                  <ArrowRight className="w-3.5 h-3.5 text-[#0F6E56] shrink-0 mt-0.5" />
                  <span>
                    <strong>Clinical Recourse:</strong>{' '}
                    {calculatedRiskTier === 'LOW'
                      ? 'Target reached. Risk transitioned from HIGH to LOW with blood pressure and glucose normalization.'
                      : calculatedRiskTier === 'MEDIUM'
                      ? 'If Systolic BP drops below 130 mmHg and Glucose under 110 mg/dL, risk transitions from HIGH to LOW.'
                      : 'Current levels maintain patient in HIGH risk tier. Titrate anti-hypertensives.'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 2: RAG SOURCE TRACING */}
        {/* ==================================================================== */}
        {activeTab === 'rag' && (
          <div className="h-full flex flex-col justify-between overflow-hidden bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <FileSearch className="w-4 h-4 text-[#0F6E56]" />
                <h3 className="text-xs font-bold text-slate-900">RAG Grounded Source Attribution Inspector (FAISS)</h3>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  loadEvidence(ragQuery)
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="Test live FAISS query..."
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-1 w-56"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-[#0F6E56] text-white text-xs font-semibold cursor-pointer"
                >
                  Search FAISS
                </button>
              </form>
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto pr-1 text-xs">
              {ragHits.length > 0 ? (
                ragHits.map((hit, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-900 text-xs">{hit.doc}</span>
                      <span className="text-[#0F6E56] font-bold text-[11px]">
                        Cosine Similarity: {hit.confidence} ({hit.section})
                      </span>
                    </div>
                    <p className="text-slate-600 font-mono text-[10px] leading-relaxed">{hit.text}</p>
                  </div>
                ))
              ) : (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-500">
                  Run a FAISS query above to inspect live retrieved clinical chunks.
                </div>
              )}

              {kbDocs.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="text-[11px] font-bold text-slate-700 mb-1">
                    Indexed PostgreSQL Knowledge Base Documents ({kbDocs.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {kbDocs.map((d) => (
                      <div key={d.id} className="p-2 rounded bg-emerald-50/50 border border-emerald-200 text-[11px]">
                        <div className="font-semibold text-slate-900">{d.title}</div>
                        <div className="text-slate-500">
                          {d.ingestion_status} • {d.chunk_count} chunks
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 3: AUDIT TRAIL TABLE */}
        {/* ==================================================================== */}
        {activeTab === 'audit' && (
          <div className="h-full flex flex-col justify-between overflow-hidden bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <Database className="w-4 h-4 text-[#0F6E56]" />
                <h3 className="text-xs font-bold text-slate-900">AI Telemetry Audit Trail (Immutable)</h3>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value)}
                  className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 font-medium focus:outline-none"
                >
                  <option value="ALL">All Modules</option>
                  <option value="AI_RAG_QUERY">RAG Queries</option>
                  <option value="APPOINTMENT">Appointments</option>
                  <option value="EMERGENCY">Emergency Flags</option>
                  <option value="USER">Auth &amp; Users</option>
                </select>

                <button
                  onClick={handleExportAuditCsv}
                  className="bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 text-[11px] sticky top-0">
                  <tr>
                    <th className="py-1.5 px-2.5">Timestamp</th>
                    <th className="py-1.5 px-2.5">Action</th>
                    <th className="py-1.5 px-2.5">Role</th>
                    <th className="py-1.5 px-2.5">Entity</th>
                    <th className="py-1.5 px-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-[10px]">
                  {(liveAuditLogs.length > 0
                    ? liveAuditLogs.filter((l) => auditFilter === 'ALL' || l.action.includes(auditFilter))
                    : []
                  ).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 text-slate-500">{new Date(log.created_at).toLocaleString()}</td>
                      <td className="py-2 px-2.5 font-bold text-[#0F6E56]">{log.action}</td>
                      <td className="py-2 px-2.5 font-sans text-slate-800">{log.actor_role}</td>
                      <td className="py-2 px-2.5 font-sans text-slate-800">{log.entity_type}</td>
                      <td className="py-2 px-2.5 font-sans text-slate-600">{JSON.stringify(log.details)}</td>
                    </tr>
                  ))}
                  {liveAuditLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400 font-sans">
                        Sign in to view live PostgreSQL audit telemetry.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default XaiCenter
