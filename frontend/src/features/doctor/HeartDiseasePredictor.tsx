import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, AlertTriangle, CheckCircle2, Heart, Sparkles, Zap } from 'lucide-react'
import { apiPost } from '../../lib/apiClient'
import { Holographic3DCore } from '../public/Holographic3DCore'

interface ShapContribution {
  feature: string
  raw_feature: string
  impact: number
  type: 'risk' | 'protective'
}

interface PredictionResult {
  risk_probability: number
  risk_percent: number
  risk_tier: 'LOW' | 'MEDIUM' | 'HIGH'
  predicted_condition: string
  shap_contributions: ShapContribution[]
  model_metrics: {
    model_name?: string
    dataset?: string
    n_total?: number
    n_train?: number
    n_test?: number
    cv_roc_auc?: number
    test_roc_auc?: number
    test_accuracy?: number
    test_f1?: number
  }
}

export const HeartDiseasePredictor: React.FC = () => {
  // Normal resting clinical defaults so a doctor can adjust only 1-3 known inputs
  const [age, setAge] = useState(45)
  const [sexMale, setSexMale] = useState(1)
  const [cp, setCp] = useState(2)
  const [trestbps, setTrestbps] = useState(120)
  const [chol, setChol] = useState(190)
  const [fbs, setFbs] = useState(0)
  const [restecg, setRestecg] = useState(0)
  const [thalach, setThalach] = useState(150)
  const [exang, setExang] = useState(0)
  const [oldpeak, setOldpeak] = useState(0.0)

  const [loading, setLoading] = useState(false)
  const [scanStep, setScanStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<PredictionResult | null>(null)

  const applyHighRiskPreset = () => {
    setAge(60)
    setSexMale(1)
    setCp(4)
    setTrestbps(158)
    setChol(274)
    setFbs(1)
    setRestecg(2)
    setThalach(118)
    setExang(1)
    setOldpeak(2.6)
  }

  const applyLowRiskPreset = () => {
    setAge(36)
    setSexMale(0)
    setCp(2)
    setTrestbps(116)
    setChol(178)
    setFbs(0)
    setRestecg(0)
    setThalach(168)
    setExang(0)
    setOldpeak(0.0)
  }

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setScanStep(1)
    setError(null)
    const stepTimer1 = window.setTimeout(() => setScanStep(2), 350)
    const stepTimer2 = window.setTimeout(() => setScanStep(3), 700)
    try {
      const [res] = await Promise.all([
        apiPost<PredictionResult>('/api/v1/xai/predict-heart-disease', {
          age: Number(age),
          sex_male: Number(sexMale),
          cp: Number(cp),
          systolic_bp: Number(trestbps),
          cholesterol_ldl: Number(chol),
          fasting_glucose: fbs === 1 ? 145 : 95,
          heart_rate: Number(thalach),
          restecg: Number(restecg),
          exang: Number(exang),
          oldpeak: Number(oldpeak),
          chest_pain_exertional: exang,
          diabetes: fbs,
        }),
        new Promise((resolve) => window.setTimeout(resolve, 1050)),
      ])
      setResult(res)
    } catch (err: any) {
      setError(err?.message || 'Prediction failed. Ensure you are signed in as a Doctor.')
    } finally {
      window.clearTimeout(stepTimer1)
      window.clearTimeout(stepTimer2)
      setLoading(false)
      setScanStep(0)
    }
  }

  return (
    <div className="h-full flex flex-col justify-between overflow-y-auto no-scrollbar pr-1 space-y-3">
      {/* Top 3D Glass Navy Banner */}
      <div className="glass-navy px-4 py-3 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center shadow-inner">
            <Heart className="w-5 h-5 text-rose-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Cardiology Heart Disease Risk Predictor
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-300/35 text-cyan-200">
                XGBoost + TreeSHAP
              </span>
            </div>
            <p className="text-[11px] text-sky-100/85">
              Trained on 920 real UCI Heart Disease patients • Live explainable AI feature attributions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={applyHighRiskPreset}
            className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-rose-500/20 text-rose-200 border border-rose-400/40 hover:bg-rose-500/35 transition-all cursor-pointer backdrop-blur-md"
          >
            Preset: High-Risk Cardiac
          </button>
          <button
            type="button"
            onClick={applyLowRiskPreset}
            className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-cyan-400/20 text-cyan-100 border border-cyan-300/40 hover:bg-cyan-400/35 transition-all cursor-pointer backdrop-blur-md"
          >
            Preset: Healthy Profile
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* Input Form (7 cols - Claymorphic Bento) */}
        <form
          onSubmit={handlePredict}
          className="lg:col-span-7 clay-card p-4 flex flex-col justify-between space-y-3"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Age (yrs)</label>
              <input
                type="number"
                min={18}
                max={100}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Biological Sex</label>
              <select
                value={sexMale}
                onChange={(e) => setSexMale(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              >
                <option value={1}>Male</option>
                <option value={0}>Female</option>
              </select>
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Chest Pain Type (cp)</label>
              <select
                value={cp}
                onChange={(e) => setCp(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              >
                <option value={1}>1 - Typical Angina</option>
                <option value={2}>2 - Atypical Angina</option>
                <option value={3}>3 - Non-Anginal Pain</option>
                <option value={4}>4 - Asymptomatic / Severe</option>
              </select>
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Resting BP (mmHg)</label>
              <input
                type="number"
                min={70}
                max={240}
                value={trestbps}
                onChange={(e) => setTrestbps(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Cholesterol (mg/dL)</label>
              <input
                type="number"
                min={80}
                max={600}
                value={chol}
                onChange={(e) => setChol(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Peak Heart Rate (bpm)</label>
              <input
                type="number"
                min={50}
                max={220}
                value={thalach}
                onChange={(e) => setThalach(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Fasting Sugar &gt;120</label>
              <select
                value={fbs}
                onChange={(e) => setFbs(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              >
                <option value={0}>No (&le; 120 mg/dL)</option>
                <option value={1}>Yes (&gt; 120 mg/dL)</option>
              </select>
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Resting ECG</label>
              <select
                value={restecg}
                onChange={(e) => setRestecg(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              >
                <option value={0}>0 - Normal</option>
                <option value={1}>1 - ST-T Wave Abnormality</option>
                <option value={2}>2 - LV Hypertrophy</option>
              </select>
            </div>

            <div className="p-2.5 rounded-2xl bg-white/85 border border-white shadow-sm">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Exercise Angina</label>
              <select
                value={exang}
                onChange={(e) => setExang(Number(e.target.value))}
                className="w-full bg-slate-50/80 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              >
                <option value={0}>No</option>
                <option value={1}>Yes</option>
              </select>
            </div>

            <div className="col-span-2 sm:col-span-3 p-3 rounded-2xl bg-white/85 border border-white shadow-sm">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-slate-700">
                  ST Depression Induced by Exercise (<code className="text-blue-600">oldpeak</code>)
                </label>
                <span className="text-xs font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                  {oldpeak.toFixed(1)} mm
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={6}
                step={0.1}
                value={oldpeak}
                onChange={(e) => setOldpeak(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Live Clinical Telemetry Strip */}
          <div className="grid grid-cols-3 gap-2 text-[10px]">
            <div className="p-2 rounded-xl bg-white/75 border border-white flex items-center justify-between">
              <span className="text-slate-500 font-semibold">BP Status</span>
              <span className={`font-bold ${trestbps >= 140 ? 'text-rose-600' : trestbps >= 125 ? 'text-amber-600' : 'text-blue-600'}`}>
                {trestbps >= 140 ? 'Hypertensive' : trestbps >= 125 ? 'Elevated' : 'Normal'}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-white/75 border border-white flex items-center justify-between">
              <span className="text-slate-500 font-semibold">Lipid</span>
              <span className={`font-bold ${chol >= 240 ? 'text-rose-600' : chol >= 200 ? 'text-amber-600' : 'text-blue-600'}`}>
                {chol >= 240 ? 'High' : chol >= 200 ? 'Borderline' : 'Optimal'}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-white/75 border border-white flex items-center justify-between">
              <span className="text-slate-500 font-semibold">Max HR</span>
              <span className="font-bold text-slate-800">{thalach} bpm</span>
            </div>
          </div>

          {error && (
            <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] hover:from-[#172554] hover:to-[#06B6D4] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg shadow-blue-900/25 transition-all"
          >
            <Sparkles className="w-4 h-4 text-cyan-300" />
            <span>{loading ? 'Running XGBoost + TreeSHAP...' : 'Run XGBoost Heart Disease Prediction'}</span>
          </button>
        </form>

        {/* Results & TreeSHAP Panel (5 cols - Claymorphic Bento + Superhero Scan Animation) */}
        <div className="lg:col-span-5 clay-card p-4 flex flex-col justify-between space-y-3 overflow-y-auto no-scrollbar">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="scanning"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-4"
              >
                <div className="relative p-4 rounded-3xl bg-gradient-to-br from-[#071022] via-[#172554] to-[#0891B2] border border-cyan-400/50 shadow-[0_24px_50px_-12px_rgba(6,182,212,0.5)] overflow-hidden">
                  <motion.div
                    animate={{ y: [-70, 70, -70] }}
                    transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                    className="pointer-events-none absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_16px_#22d3ee]"
                  />
                  <Holographic3DCore size={140} accent="blue" label="Scanning Cardiac Risk..." />
                </div>

                <div className="w-full max-w-xs space-y-1.5 text-left text-[11px]">
                  {[
                    { step: 1, label: 'Normalizing 10 UCI Clinical Features' },
                    { step: 2, label: 'Evaluating XGBoost Gradient Trees' },
                    { step: 3, label: 'Computing Exact TreeSHAP Attributions' },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 transition-all ${
                        scanStep >= s.step
                          ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
                          : 'bg-white/60 border-slate-200 text-slate-400'
                      }`}
                    >
                      {scanStep >= s.step ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                      ) : (
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{s.label}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : !result ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col items-center justify-center text-center p-4"
              >
                <div className="p-3 rounded-3xl bg-gradient-to-br from-[#071022] to-[#172554] border border-cyan-400/35 shadow-xl mb-3">
                  <Holographic3DCore size={125} accent="blue" label="XGBoost Engine Ready" />
                </div>
                <p className="text-xs font-bold text-slate-800">Enter Patient Clinical Metrics</p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                  Click <strong>Run XGBoost Heart Disease Prediction</strong> to compute live cardiovascular risk and TreeSHAP feature attributions.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3"
              >
                <div className="p-3.5 rounded-2xl glass-navy text-white flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider">Predicted Risk</span>
                    <div className="text-3xl font-extrabold text-white mt-0.5">{result.risk_percent}%</div>
                    <div className="text-xs font-semibold text-sky-200 mt-0.5">{result.predicted_condition}</div>
                  </div>
                  <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-white/15"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <motion.path
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: result.risk_percent / 100 }}
                        transition={{ duration: 1.0, ease: 'easeOut' }}
                        className={
                          result.risk_tier === 'HIGH'
                            ? 'text-rose-400'
                            : result.risk_tier === 'MEDIUM'
                            ? 'text-amber-400'
                            : 'text-cyan-300'
                        }
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <Activity className="w-5 h-5 text-cyan-200 absolute" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h3 className="text-xs font-bold text-slate-900">Explainable AI (TreeSHAP Drivers)</h3>
                    <span className="text-[10px] text-slate-500 font-medium">+Risk / -Protective</span>
                  </div>
                  <div className="space-y-1.5">
                    {result.shap_contributions.map((item, idx) => {
                      const widthPct = Math.min(100, Math.round(Math.abs(item.impact) * 80))
                      const isRisk = item.impact >= 0
                      return (
                        <motion.div
                          key={item.raw_feature}
                          initial={{ opacity: 0, x: -16 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.4, delay: idx * 0.08 }}
                          className="text-[11px] p-2 rounded-xl bg-white/85 border border-white shadow-sm space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-800">{item.feature}</span>
                            <span className={`font-bold font-mono ${isRisk ? 'text-rose-600' : 'text-blue-600'}`}>
                              {isRisk ? `+${item.impact}` : item.impact}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: '0%' }}
                              animate={{ width: `${Math.max(8, widthPct)}%` }}
                              transition={{ duration: 0.75, delay: 0.1 + idx * 0.08 }}
                              className={`h-full rounded-full ${
                                isRisk
                                  ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                                  : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                              }`}
                            />
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                </div>

                <div className="p-2.5 rounded-2xl bg-blue-50/80 border border-blue-200/70 space-y-1.5">
                  <div className="text-[10px] font-bold text-blue-900 uppercase tracking-wide">
                    Model Validation Proof ({result.model_metrics.n_total || 920} UCI Patients)
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="bg-white/95 rounded-xl p-1.5 border border-white shadow-sm">
                      <div className="text-xs font-bold text-slate-900">
                        {Math.round((result.model_metrics.test_accuracy || 0) * 1000) / 10}%
                      </div>
                      <div className="text-[9px] text-slate-500">Accuracy</div>
                    </div>
                    <div className="bg-white/95 rounded-xl p-1.5 border border-white shadow-sm">
                      <div className="text-xs font-bold text-blue-600">{result.model_metrics.test_roc_auc}</div>
                      <div className="text-[9px] text-slate-500">Test AUC</div>
                    </div>
                    <div className="bg-white/95 rounded-xl p-1.5 border border-white shadow-sm">
                      <div className="text-xs font-bold text-slate-900">{result.model_metrics.cv_roc_auc}</div>
                      <div className="text-[9px] text-slate-500">5-Fold CV</div>
                    </div>
                    <div className="bg-white/95 rounded-xl p-1.5 border border-white shadow-sm">
                      <div className="text-xs font-bold text-slate-900">{result.model_metrics.test_f1}</div>
                      <div className="text-[9px] text-slate-500">F1 Score</div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

export default HeartDiseasePredictor
