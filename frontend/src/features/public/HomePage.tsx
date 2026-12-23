import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  Heart,
  LogIn,
  MapPin,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserPlus,
  Workflow,
} from 'lucide-react'
import { apiGet } from '../../lib/apiClient'
import { Scene3DBackground } from './Scene3DBackground'
import { Tilt3DCard } from './Tilt3DCard'
import { Holographic3DCore } from './Holographic3DCore'
import { JarvisVoiceModal } from '../../components/common/JarvisVoiceModal'

interface PublicDoctor {
  id: string
  name: string
  specialty: string
  hospital_name: string
  city: string
  fee_pkr: number
  rating: number
}

const FALLBACK_SPECIALISTS: PublicDoctor[] = [
  {
    id: 'doc-1',
    name: 'Dr. Ali Khan',
    specialty: 'Cardiologist',
    hospital_name: 'MediAssist Clinical Network',
    city: 'Islamabad',
    fee_pkr: 2500,
    rating: 4.9,
  },
  {
    id: 'doc-2',
    name: 'Dr. Sara Fatima',
    specialty: 'Pulmonologist',
    hospital_name: 'Ali Medical Centre & Private Clinic',
    city: 'Islamabad',
    fee_pkr: 2200,
    rating: 4.8,
  },
  {
    id: 'doc-7',
    name: 'Dr. Bilal Asif',
    specialty: 'Cardiologist',
    hospital_name: 'Punjab Institute of Cardiology (PIC)',
    city: 'Lahore',
    fee_pkr: 3000,
    rating: 5.0,
  },
  {
    id: 'doc-12',
    name: 'Dr. Maryam Siddiqui',
    specialty: 'Gynecologist',
    hospital_name: 'South City Hospital',
    city: 'Karachi',
    fee_pkr: 2800,
    rating: 4.9,
  },
]

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Patient Triage & Voice/Text Query',
    detail: 'Patient describes symptoms in chat or via browser voice. Emergency red flags immediately trigger Rescue 1122 & Admin triage.',
    metric: '< 10ms Safety Check',
  },
  {
    step: '02',
    title: 'FAISS + MiniLM RAG Retrieval',
    detail: 'Queries per-hospital FAISS index (all-MiniLM-L6-v2) to ground every answer in verified hospital SOPs with source citations.',
    metric: '384-dim Dense Vectors',
  },
  {
    step: '03',
    title: 'Transactional PostgreSQL Booking',
    detail: 'Matches approved specialists by city/specialty, computes live open schedule slots, and locks the slot atomically via SELECT FOR UPDATE.',
    metric: 'Zero Double-Bookings',
  },
  {
    step: '04',
    title: 'Doctor CDSS + UCI XGBoost & TreeSHAP',
    detail: 'Doctors review EHR, prescribe medications, and run live Heart Disease Risk predictions (0.9107 Test ROC-AUC) with TreeSHAP explanations.',
    metric: '920 Real UCI Patients',
  },
]

interface HomePageProps {
  onNavigateAuth: (presetRole?: 'patient' | 'doctor' | 'admin', mode?: 'signin' | 'register') => void
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigateAuth }) => {
  const [doctors, setDoctors] = useState<PublicDoctor[]>(FALLBACK_SPECIALISTS)
  const [doctorQuery, setDoctorQuery] = useState('')
  const [isJarvisOpen, setIsJarvisOpen] = useState(false)
  const [activePipeline, setActivePipeline] = useState(0)

  useEffect(() => {
    apiGet<PublicDoctor[]>('/api/v1/doctors')
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const existingNames = new Set(list.map((d) => d.name.toLowerCase()))
          const extras = FALLBACK_SPECIALISTS.filter((f) => !existingNames.has(f.name.toLowerCase()))
          setDoctors([...list, ...extras].slice(0, 8))
        }
      })
      .catch(() => {
        // Keep fallback specialists if backend offline
      })
  }, [])

  const visibleDoctors = doctors.filter((d) => {
    const q = doctorQuery.trim().toLowerCase()
    if (!q) return true
    return (
      d.name.toLowerCase().includes(q) ||
      d.specialty.toLowerCase().includes(q) ||
      d.city.toLowerCase().includes(q) ||
      d.hospital_name.toLowerCase().includes(q)
    )
  })

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#040914] via-[#071126] to-[#040914] text-slate-100 font-sans overflow-y-auto relative">
      {/* Ambient Gradient Mesh Orbs for Rich Glassmorphism */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-28 -left-28 w-[420px] h-[420px] rounded-full bg-cyan-500/18 blur-[120px]" />
        <div className="absolute top-1/3 -right-24 w-[460px] h-[460px] rounded-full bg-blue-600/20 blur-[130px]" />
        <div className="absolute bottom-0 left-1/3 w-[380px] h-[380px] rounded-full bg-emerald-500/14 blur-[120px]" />
      </div>

      {/* Live 60fps 3D DNA Double Helix + Neural Particles Canvas */}
      <Scene3DBackground />

      {/* Top Public Navbar — Frosted Glass + Gradient Accents */}
      <header className="sticky top-0 z-40 bg-slate-950/60 backdrop-blur-2xl border-b border-cyan-400/15 shadow-[0_10px_30px_-15px_rgba(6,182,212,0.3)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 via-cyan-500 to-emerald-400 flex items-center justify-center text-white shadow-lg shadow-cyan-500/30">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base tracking-tight text-white">MediAssist AI</span>
                <span className="hidden sm:inline text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  Pakistan Clinical Network
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Clinical Intelligence &amp; Hospital Automation • Pakistan</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <a href="#overview" className="hover:text-emerald-400 transition-colors">Overview</a>
            <a href="#ai-architecture" className="hover:text-emerald-400 transition-colors">AI &amp; ML</a>
            <a href="#automation" className="hover:text-emerald-400 transition-colors">Automation</a>
            <a href="#doctors" className="hover:text-emerald-400 transition-colors">Specialists</a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onNavigateAuth(undefined, 'signin')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-100 bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md cursor-pointer transition-all"
            >
              <LogIn className="w-3.5 h-3.5 text-cyan-300" />
              <span>Sign In</span>
            </button>
            <button
              onClick={() => onNavigateAuth(undefined, 'register')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 shadow-lg shadow-cyan-500/30 cursor-pointer transition-all"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Sign Up</span>
            </button>
          </div>
        </div>
      </header>

      {/* Emergency & Clinical Notice Strip */}
      <div className="relative z-10 bg-amber-500/10 backdrop-blur-sm border-b border-amber-500/20 py-2 px-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Mandatory Clinical Notice:</strong> AI outputs support licensed physicians and never replace professional medical judgment.
            </span>
          </div>
          <span className="font-semibold text-rose-300">24/7 Emergency Helpline: Rescue 1122</span>
        </div>
      </div>

      {/* Hero Section with 3D Floating Stacked Telemetry Deck */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <motion.div
          initial={{ opacity: 0, x: -160 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1.45, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 space-y-5 text-left"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5" />
            <span>BS Artificial Intelligence FYP • Air University Islamabad</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
            Next-Gen{' '}
            <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 bg-clip-text text-transparent">
              Clinical AI
            </span>{' '}
            &amp; Automated Hospital Intelligence
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Grounded in hospital protocols with <strong>FAISS RAG</strong>, protected by a <strong>1122 Safety Guardrail</strong>, powered by a trained <strong>UCI XGBoost Heart Disease Predictor</strong> + <strong>TreeSHAP</strong>, and backed by transactional <strong>PostgreSQL 16</strong>.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="#ai-architecture"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F6E56] to-emerald-600 hover:from-[#084838] hover:to-[#0F6E56] text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-emerald-950/70"
            >
              <span>Explore AI Architecture</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
            <a
              href="#automation"
              className="px-5 py-2.5 rounded-xl bg-slate-900/80 backdrop-blur-md hover:bg-slate-800 text-slate-200 text-xs font-semibold border border-slate-700"
            >
              Interactive Workflow
            </a>
          </div>
        </motion.div>

        {/* Right Hero: 3D Holographic Core + Stacked Glassmorphic Layers */}
        <motion.div
          initial={{ opacity: 0, x: 180, rotateY: 28, scale: 0.9 }}
          animate={{ opacity: isJarvisOpen ? 0.08 : 1, x: 0, rotateY: 0, scale: isJarvisOpen ? 0.95 : 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          style={{ perspective: 1200 }}
          className="lg:col-span-6 relative"
        >
          <div className="flex justify-center -mb-6 relative z-20 min-h-[175px]">
            {!isJarvisOpen && (
              <motion.div
                layoutId="hero-jarvis-orb"
                transition={{ type: 'spring', stiffness: 46, damping: 14, mass: 1.4 }}
                onClick={() => setIsJarvisOpen(true)}
                className="cursor-pointer"
                title="Click to talk with Jarvis"
              >
                <Holographic3DCore size={175} accent="emerald" label="3D Neural &amp; ECG Telemetry" />
              </motion.div>
            )}
          </div>
          <Tilt3DCard className="bg-gradient-to-br from-slate-900/90 via-slate-900/75 to-emerald-950/60 backdrop-blur-xl border border-emerald-500/35 rounded-3xl p-6 pt-8 shadow-2xl shadow-emerald-950/60">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                Live Clinical AI Stack
              </span>
              <span className="text-[11px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2.5 py-1 rounded-full">
                UCI Test AUC: 0.9107
              </span>
            </div>

            <div className="space-y-3">
              {/* Layer 1 */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Brain className="w-5 h-5 text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold text-white">FAISS + all-MiniLM-L6-v2</div>
                    <div className="text-[10px] text-slate-400">Hospital-Isolated Semantic RAG</div>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">ACTIVE</span>
              </div>

              {/* Layer 2 */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Heart className="w-4 h-4 text-rose-400 animate-pulse" />
                    <span className="text-xs font-bold text-white">XGBoost Heart Risk + TreeSHAP</span>
                  </div>
                  <span className="text-xs font-bold text-sky-400">82.1% Acc</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: '30%' }}
                    animate={{ width: '91%' }}
                    transition={{ duration: 2, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
                    className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400 rounded-full"
                  />
                </div>
              </div>

              {/* Layer 3 */}
              <div className="grid grid-cols-3 gap-2 text-[10px]">
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-slate-400">Primary DB</div>
                  <div className="font-bold text-white mt-0.5">PostgreSQL 16</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-slate-400">Concurrency</div>
                  <div className="font-bold text-emerald-300 mt-0.5">FOR UPDATE</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-slate-400">Emergency</div>
                  <div className="font-bold text-rose-300 mt-0.5">1122 Guard</div>
                </div>
              </div>
            </div>
          </Tilt3DCard>
        </motion.div>
      </section>

      {/* Prominent Centered "Know About Us" Jarvis CTA */}
      <div className="relative z-20 max-w-6xl mx-auto px-4 pb-8 flex justify-center">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsJarvisOpen(true)}
          className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 text-sm font-extrabold flex items-center gap-3 cursor-pointer shadow-[0_18px_45px_-10px_rgba(6,182,212,0.55)] border border-white/40 transition-all"
        >
          <Mic className="w-5 h-5 text-slate-950 animate-pulse" />
          <span>Know About Us — Talk to Jarvis</span>
        </motion.button>
      </div>

      {/* Metrics Ribbon (Frosted Glass + 3D Flip-In + Subtle Float) */}
      <motion.section
        initial={{ opacity: 0, y: 120, rotateX: 28 }}
        whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
        viewport={{ once: false, amount: 0.25 }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
        style={{ perspective: 1200 }}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pb-10"
      >
        <motion.div
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white/[0.06] backdrop-blur-2xl border border-cyan-400/25 rounded-2xl p-4 text-center shadow-[0_22px_55px_-14px_rgba(6,182,212,0.3)]"
        >
          <motion.div initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false }} transition={{ duration: 1.0, delay: 0.15 }}>
            <div className="text-2xl font-extrabold text-emerald-400">920</div>
            <div className="text-[11px] text-slate-400">Real UCI Clinical Patients</div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false }} transition={{ duration: 1.0, delay: 0.32 }}>
            <div className="text-2xl font-extrabold text-sky-400">0.9107</div>
            <div className="text-[11px] text-slate-400">Holdout Test ROC-AUC</div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false }} transition={{ duration: 1.0, delay: 0.48 }}>
            <div className="text-2xl font-extrabold text-white">14</div>
            <div className="text-[11px] text-slate-400">PostgreSQL Relational Tables</div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false }} transition={{ duration: 1.0, delay: 0.64 }}>
            <div className="text-2xl font-extrabold text-rose-400">100%</div>
            <div className="text-[11px] text-slate-400">Double-Booking Protected</div>
          </motion.div>
        </motion.div>
      </motion.section>

      {/* Section 1: Project Overview (3D Flip & Slide from Afar on Scroll) */}
      <motion.section
        id="overview"
        initial={{ opacity: 0, y: 120 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false, amount: 0.2 }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 border-t border-slate-800/80"
      >
        <div className="text-center max-w-2xl mx-auto mb-7">
          <h2 className="text-xl sm:text-2xl font-bold text-white">Platform Overview</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
            Three role-isolated portals unified on React 19, FastAPI, PostgreSQL 16, and FAISS.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs" style={{ perspective: 1200 }}>
          <motion.div
            initial={{ opacity: 0, x: -170, rotateY: -32 }}
            whileInView={{ opacity: 1, x: 0, rotateY: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 1.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard className="bg-gradient-to-br from-white/[0.08] to-white/[0.02] backdrop-blur-2xl border border-white/15 hover:border-cyan-400/50 rounded-2xl p-5 shadow-[0_20px_45px_-15px_rgba(6,182,212,0.25)]">
              <Bot className="w-6 h-6 text-cyan-300 mb-2" />
              <h3 className="text-sm font-bold text-white mb-1.5">Patient Care &amp; Navigation</h3>
              <p className="text-slate-300 leading-relaxed">
                Conversational triage assistant (text + browser voice), city-aware specialist discovery, conflict-free slot booking, and private EHR vitals &amp; prescription tracking.
              </p>
            </Tilt3DCard>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 130, rotateX: 28 }}
            whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 1.4, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard className="bg-gradient-to-br from-white/[0.08] to-white/[0.02] backdrop-blur-2xl border border-white/15 hover:border-blue-400/50 rounded-2xl p-5 shadow-[0_20px_45px_-15px_rgba(37,99,235,0.25)]">
              <Stethoscope className="w-6 h-6 text-sky-400 mb-2" />
              <h3 className="text-sm font-bold text-white mb-1.5">Doctor CDSS Workspace</h3>
              <p className="text-slate-300 leading-relaxed">
                Peer-to-peer clinical AI assistant, assigned patient queue, EHR prescribing, weekly schedule management, and live UCI XGBoost Heart Disease risk assessment.
              </p>
            </Tilt3DCard>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: 170, rotateY: 32 }}
            whileInView={{ opacity: 1, x: 0, rotateY: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 1.4, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard className="bg-gradient-to-br from-white/[0.08] to-white/[0.02] backdrop-blur-2xl border border-white/15 hover:border-emerald-400/50 rounded-2xl p-5 shadow-[0_20px_45px_-15px_rgba(16,185,129,0.25)]">
              <Database className="w-6 h-6 text-emerald-400 mb-2" />
              <h3 className="text-sm font-bold text-white mb-1.5">Operations &amp; Governance</h3>
              <p className="text-slate-300 leading-relaxed">
                PMDC doctor credential approval queue, emergency 1122 triage resolution, hospital PDF/SOP indexing into FAISS, and immutable PostgreSQL audit logs.
              </p>
            </Tilt3DCard>
          </motion.div>
        </div>
      </motion.section>

      {/* Section 2: How AI Is Implemented */}
      <motion.section
        id="ai-architecture"
        initial={{ opacity: 0, y: 130, rotateX: 22 }}
        whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
        viewport={{ once: false, amount: 0.2 }}
        transition={{ duration: 1.45, ease: [0.22, 1, 0.36, 1] }}
        style={{ perspective: 1200 }}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 border-t border-slate-800/80"
      >
        <div className="text-center max-w-2xl mx-auto mb-7">
          <h2 className="text-xl sm:text-2xl font-bold text-white">How the AI &amp; ML Models Work</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
            Combining Retrieval-Augmented Generation (RAG) for hospital protocols with trained supervised ML + Explainable AI.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <Tilt3DCard className="bg-slate-900/85 backdrop-blur-xl border border-slate-800 rounded-xl p-4 shadow-lg">
            <Brain className="w-5 h-5 text-emerald-400 mb-1.5" />
            <div className="font-bold text-white mb-1">1. FAISS + MiniLM RAG</div>
            <p className="text-slate-400 leading-relaxed">
              Hospital SOPs are chunked and embedded locally using <code className="text-emerald-300">all-MiniLM-L6-v2</code> into separate per-hospital FAISS indices.
            </p>
          </Tilt3DCard>
          <Tilt3DCard className="bg-slate-900/85 backdrop-blur-xl border border-slate-800 rounded-xl p-4 shadow-lg">
            <Heart className="w-5 h-5 text-rose-400 mb-1.5" />
            <div className="font-bold text-white mb-1">2. Trained XGBoost Heart AI</div>
            <p className="text-slate-400 leading-relaxed">
              Trained on 920 real UCI Heart Disease patients (<strong className="text-white">0.9107 Test ROC-AUC</strong>, 82.1% accuracy) with resting defaults for fast clinical entry.
            </p>
          </Tilt3DCard>
          <Tilt3DCard className="bg-slate-900/85 backdrop-blur-xl border border-slate-800 rounded-xl p-4 shadow-lg">
            <Sparkles className="w-5 h-5 text-amber-400 mb-1.5" />
            <div className="font-bold text-white mb-1">3. TreeSHAP &amp; DiCE XAI</div>
            <p className="text-slate-400 leading-relaxed">
              Every prediction outputs exact <code className="text-emerald-300">TreeSHAP</code> feature contributions plus interactive what-if risk simulation &amp; RAG citations.
            </p>
          </Tilt3DCard>
          <Tilt3DCard className="bg-slate-900/85 backdrop-blur-xl border border-slate-800 rounded-xl p-4 shadow-lg">
            <ShieldCheck className="w-5 h-5 text-red-400 mb-1.5" />
            <div className="font-bold text-white mb-1">4. 1122 Safety Guardrail</div>
            <p className="text-slate-400 leading-relaxed">
              Acute cardiac/respiratory red flags bypass LLM generation, return Rescue 1122 guidance, and auto-flag the case to Admin.
            </p>
          </Tilt3DCard>
        </div>
      </motion.section>

      {/* Section 3: Interactive 3D Automation Pipeline */}
      <motion.section
        id="automation"
        initial={{ opacity: 0, x: -170 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: false, amount: 0.2 }}
        transition={{ duration: 1.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 border-t border-slate-800/80"
      >
        <div className="text-center max-w-2xl mx-auto mb-7">
          <h2 className="text-xl sm:text-2xl font-bold text-white">Interactive Automation Pipeline</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
            Click any stage below to inspect how MediAssist AI automates clinical care end-to-end.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-5 space-y-2">
            {PIPELINE_STEPS.map((item, idx) => (
              <button
                key={item.step}
                onClick={() => setActivePipeline(idx)}
                className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                  activePipeline === idx
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-white shadow-lg shadow-emerald-950/40'
                    : 'bg-slate-900/75 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs font-extrabold text-emerald-400 font-mono">{item.step}</span>
                  <span className="text-xs font-bold">{item.title}</span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            ))}
          </div>

          <motion.div
            key={activePipeline}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="lg:col-span-7"
          >
            <Tilt3DCard className="bg-gradient-to-br from-white/[0.08] to-cyan-950/35 backdrop-blur-2xl border border-cyan-400/30 rounded-2xl p-6 flex flex-col justify-between shadow-2xl">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-emerald-400 font-mono">
                    STAGE {PIPELINE_STEPS[activePipeline].step}
                  </span>
                  <span className="text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                    {PIPELINE_STEPS[activePipeline].metric}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2">{PIPELINE_STEPS[activePipeline].title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {PIPELINE_STEPS[activePipeline].detail}
                </p>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Workflow className="w-4 h-4 text-emerald-400" />
                  Automated PostgreSQL + FAISS Pipeline
                </span>
                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                </span>
              </div>
            </Tilt3DCard>
          </motion.div>
        </div>
      </motion.section>

      {/* Section 4: Verified Specialists Directory (Always Rendered & Interactive) */}
      <motion.section
        id="doctors"
        initial={{ opacity: 0, y: 130 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false, amount: 0.15 }}
        transition={{ duration: 1.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 border-t border-slate-800/80"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">Verified Specialists Network</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Search PMDC-verified consultants by name, specialty, or city.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={doctorQuery}
              onChange={(e) => setDoctorQuery(e.target.value)}
              placeholder="Search doctor, specialty, city..."
              className="w-full bg-slate-900/90 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleDoctors.map((d) => (
            <Tilt3DCard
              key={d.id}
              className="bg-slate-900/85 backdrop-blur-xl border border-slate-800 hover:border-emerald-500/50 rounded-xl p-4 text-xs shadow-lg"
            >
              <div className="flex flex-col justify-between h-full">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-white text-sm">{d.name}</div>
                    <span className="text-[10px] font-bold text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded">
                      ★ {d.rating}
                    </span>
                  </div>
                  <div className="text-emerald-400 font-semibold mt-0.5">{d.specialty}</div>
                  <div className="text-slate-400 mt-1">{d.hospital_name}</div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {d.city}
                    </span>
                    <span className="font-bold text-white">PKR {d.fee_pkr.toLocaleString()}</span>
                  </div>
                  <button
                    onClick={() => onNavigateAuth('patient', 'signin')}
                    className="w-full py-1.5 rounded-lg bg-emerald-500/15 hover:bg-[#0F6E56] text-emerald-300 hover:text-white font-semibold border border-emerald-500/30 transition-colors cursor-pointer"
                  >
                    Book Consultation &rarr;
                  </button>
                </div>
              </div>
            </Tilt3DCard>
          ))}
        </div>
      </motion.section>

      {/* Footer */}
      <footer className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>&copy; 2026 MediAssist AI • Air University Islamabad (BS AI FYP)</span>
        <button
          onClick={() => onNavigateAuth('admin', 'signin')}
          className="text-slate-400 hover:text-emerald-300 underline cursor-pointer"
        >
          Admin Portal
        </button>
      </footer>

      <JarvisVoiceModal
        isOpen={isJarvisOpen}
        onClose={() => setIsJarvisOpen(false)}
        userId="public-visitor"
        userName="Visitor"
        userRole="public"
        patientCity="Islamabad"
        hospitalName="MediAssist Clinical Network"
        history={[]}
        orbLayoutId="hero-jarvis-orb"
        autoGreet={true}
        onExchangeComplete={() => {
          // Intentionally do not save any history or DB records for public visitors
        }}
      />
    </div>
  )
}

export default HomePage
