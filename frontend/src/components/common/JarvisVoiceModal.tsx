import React, { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Mic, MicOff, Volume2, VolumeX, X, Sparkles, Loader2, Calendar, CheckCircle2 } from 'lucide-react'
import { Holographic3DCore } from '../../features/public/Holographic3DCore'
import { sendChatMessageToApi } from '../../features/chat/chatMemoryStore'
import { apiPost, getAccessToken } from '../../lib/apiClient'
import { ChatMessage } from '../../types'

interface JarvisVoiceModalProps {
  isOpen: boolean
  onClose: () => void
  userId: string
  userName: string
  userRole: 'patient' | 'doctor' | 'admin' | 'xai' | 'public'
  patientCity: string
  hospitalName: string
  doctorSpecialty?: string
  history: ChatMessage[]
  onExchangeComplete: (userText: string, aiReply: string) => void
  orbLayoutId?: string
  autoGreet?: boolean
}

type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'

export const JarvisVoiceModal: React.FC<JarvisVoiceModalProps> = ({
  isOpen,
  onClose,
  userId,
  userName,
  userRole,
  patientCity,
  hospitalName,
  doctorSpecialty,
  history,
  onExchangeComplete,
  orbLayoutId,
  autoGreet = false,
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [transcript, setTranscript] = useState('')
  const [aiReply, setAiReply] = useState(
    userRole === 'public'
      ? "Welcome to MediAssist AI! Tap the mic and ask me anything about our platform, AI models, or features."
      : `Hello ${userName.split(' ')[0] || 'there'}. Tap the microphone and speak — I'm listening.`
  )
  const [ttsEnabled, setTtsEnabled] = useState(true)
  const [volume, setVolume] = useState(1.0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [pendingDoc, setPendingDoc] = useState<any | null>(null)
  const [bookedConfirmation, setBookedConfirmation] = useState<string | null>(null)
  const recognitionRef = useRef<any>(null)
  const bargeInRef = useRef<any>(null)
  const pendingDocRef = useRef<any | null>(null)
  const awaitingConfirmRef = useRef<boolean>(false)
  const silenceTimerRef = useRef<number | null>(null)
  const capturedTextRef = useRef<string>('')

  const stopBargeInListener = () => {
    try {
      bargeInRef.current?.stop()
    } catch {
      // ignore
    }
    bargeInRef.current = null
  }

  const startBargeInListener = (spokenLower: string) => {
    stopBargeInListener()
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRec) return
    const triggers = [
      'stop',
      'okay listen',
      'ok listen',
      "i've got a question",
      'i have a question',
      'excuse me',
    ].filter((phrase) => !spokenLower.includes(phrase))
    if (triggers.length === 0) return

    try {
      const rec = new SpeechRec()
      rec.lang = 'en-US'
      rec.continuous = true
      rec.interimResults = true
      rec.onresult = (event: any) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const heard = String(event.results[i][0].transcript || '').toLowerCase()
          if (triggers.some((t) => new RegExp(`\\b${t.replace(/'/g, "\\'")}\\b`, 'i').test(heard))) {
            stopBargeInListener()
            stopSpeaking()
            window.setTimeout(() => startListening(), 120)
            return
          }
        }
      }
      rec.onerror = () => {
        // ignore background barge-in errors
      }
      bargeInRef.current = rec
      rec.start()
    } catch {
      // ignore
    }
  }

  const stopSpeaking = () => {
    stopBargeInListener()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  const speakText = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceState('idle')
      return
    }
    stopSpeaking()
    const clean = text.replace(/\*\*/g, '').replace(/🚨/g, 'Alert: ')
    const utter = new SpeechSynthesisUtterance(clean)
    utter.rate = 1.28
    utter.pitch = 1.0
    utter.volume = ttsEnabled ? volume : 0
    utter.onstart = () => {
      setVoiceState('speaking')
      startBargeInListener(clean.toLowerCase())
    }
    utter.onend = () => {
      stopBargeInListener()
      setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev))
    }
    utter.onerror = () => {
      stopBargeInListener()
      setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev))
    }
    window.speechSynthesis.speak(utter)
  }

  const bookDoctorSlot = async (doc: any, slot: string, userUtterance: string) => {
    const slotLabel = slot.includes('T')
      ? new Date(slot).toLocaleString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : slot
    if (!getAccessToken() || !slot.includes('T')) {
      const msg = `Please sign in as a patient to confirm ${doc.name} for ${slotLabel}.`
      setAiReply(msg)
      speakText(msg)
      return
    }
    try {
      await apiPost('/api/v1/appointments', {
        doctor_id: doc.id,
        scheduled_at: slot,
        appointment_type: 'Consultation',
        reason: 'Booked via Jarvis Voice Assistant',
      })
      window.dispatchEvent(new Event('mediassist_appointments_updated'))
      const confirmMsg = `Appointment confirmed with ${doc.name} for ${slotLabel}. It is now live on the doctor's schedule.`
      setBookedConfirmation(confirmMsg)
      setAiReply(confirmMsg)
      setPendingDoc(null)
      pendingDocRef.current = null
      awaitingConfirmRef.current = false
      onExchangeComplete(userUtterance, confirmMsg)
      speakText(confirmMsg)
    } catch (err: any) {
      const failMsg = `Could not book ${slotLabel}: ${err?.message || 'Slot unavailable.'}`
      setErrorMsg(failMsg)
      setAiReply(failMsg)
      speakText(failMsg)
    }
  }

  const pickSlotFromSpeech = (spoken: string, slots: string[]): string | null => {
    const lower = spoken.toLowerCase()
    if (/\b(second|2nd)\b/.test(lower) && slots[1]) return slots[1]
    if (/\b(third|3rd)\b/.test(lower) && slots[2]) return slots[2]
    if (/\b(first|1st|earliest)\b/.test(lower) && slots[0]) return slots[0]
    for (const s of slots) {
      if (!s.includes('T')) continue
      const d = new Date(s)
      const h12 = d.getHours() % 12 || 12
      const min = String(d.getMinutes()).padStart(2, '0')
      if (lower.includes(`${h12}:${min}`) || lower.includes(`${h12} ${min}`) || (min === '00' && new RegExp(`\\b${h12}\\b`).test(lower))) {
        return s
      }
    }
    if (/\b(yes|yeah|yep|confirm|book it|go ahead|sure|okay|ok|please do)\b/i.test(lower)) {
      return slots[0] || null
    }
    return null
  }

  const formatSlotShort = (slot: string) =>
    slot.includes('T')
      ? new Date(slot).toLocaleString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : slot

  const processQuery = async (spokenText: string) => {
    const trimmed = spokenText.trim()
    if (!trimmed) {
      setVoiceState('idle')
      return
    }
    setVoiceState('thinking')
    setErrorMsg(null)
    setBookedConfirmation(null)

    // Step 2: Only book after Jarvis explicitly offered slots and user confirms or picks a time
    if (userRole === 'patient' && awaitingConfirmRef.current && pendingDocRef.current?.slots?.length > 0) {
      if (/\b(no|cancel|never mind|don't|stop)\b/i.test(trimmed)) {
        awaitingConfirmRef.current = false
        const cancelMsg = 'No problem, I did not book the appointment. Let me know if you want another doctor or time.'
        setAiReply(cancelMsg)
        onExchangeComplete(trimmed, cancelMsg)
        speakText(cancelMsg)
        return
      }
      const chosenSlot = pickSlotFromSpeech(trimmed, pendingDocRef.current.slots)
      if (chosenSlot) {
        await bookDoctorSlot(pendingDocRef.current, chosenSlot, trimmed)
        return
      }
    }

    const wantsBook = /\b(book|appoint|appointment|schedule|reserve)\b/i.test(trimmed)

    try {
      const result = await sendChatMessageToApi({
        userId,
        userName,
        userRole,
        patientCity,
        hospitalName,
        doctorSpecialty,
        message: trimmed,
        history,
        voiceMode: true,
      })
      const doc = result.recommendedDoctor || null
      if (userRole === 'patient' && doc) {
        setPendingDoc(doc)
        pendingDocRef.current = doc
      }

      // Step 1: Never auto-book! Offer available slots and ask for confirmation & preferred time
      if (userRole === 'patient' && doc?.slots?.length > 0 && wantsBook) {
        awaitingConfirmRef.current = true
        const slotLabels = doc.slots.slice(0, 3).map(formatSlotShort).join(', or ')
        const askMsg = `${doc.name} (${doc.specialty}) has slots at ${slotLabels}. Say "confirm" for the earliest slot, tell me which time you prefer, or tap a slot below.`
        setAiReply(askMsg)
        onExchangeComplete(trimmed, askMsg)
        speakText(askMsg)
        return
      }

      awaitingConfirmRef.current = false
      setAiReply(result.reply)
      onExchangeComplete(trimmed, result.reply)
      speakText(result.reply)
    } catch {
      setErrorMsg('Could not reach MediAssist AI backend.')
      setVoiceState('idle')
    }
  }

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
  }

  const startListening = () => {
    setErrorMsg(null)
    stopSpeaking()
    clearSilenceTimer()
    capturedTextRef.current = ''
    setTranscript('')
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRec) {
      setErrorMsg('Voice recognition requires Chrome or Edge.')
      return
    }
    try {
      const rec = new SpeechRec()
      rec.lang = 'en-US'
      rec.continuous = true
      rec.interimResults = true
      rec.maxAlternatives = 1

      let finalCaptured = ''
      rec.onstart = () => setVoiceState('listening')
      rec.onresult = (event: any) => {
        let interim = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript
          if (event.results[i].isFinal) {
            finalCaptured += piece + ' '
          } else {
            interim += piece
          }
        }
        const combined = (finalCaptured + interim).trim()
        capturedTextRef.current = combined
        setTranscript(combined)

        // Wait 1.6s of silence before auto-submitting so 1s pauses mid-sentence don't cut off
        clearSilenceTimer()
        if (combined) {
          silenceTimerRef.current = window.setTimeout(() => {
            try {
              rec.stop()
            } catch {
              // ignore
            }
          }, 1600)
        }
      }
      rec.onerror = (event: any) => {
        clearSilenceTimer()
        if (event.error !== 'aborted') {
          setErrorMsg(`Mic error: ${event.error}`)
        }
        setVoiceState('idle')
      }
      rec.onend = () => {
        clearSilenceTimer()
        const finalText = capturedTextRef.current.trim()
        capturedTextRef.current = ''
        if (finalText) {
          processQuery(finalText)
        } else {
          setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev))
        }
      }
      recognitionRef.current = rec
      rec.start()
    } catch {
      setErrorMsg('Could not start microphone.')
      setVoiceState('idle')
    }
  }

  const stopListening = () => {
    clearSilenceTimer()
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    if (!capturedTextRef.current.trim()) {
      setVoiceState('idle')
    }
  }

  useEffect(() => {
    if (!isOpen) {
      stopListening()
      stopSpeaking()
    } else if (autoGreet) {
      const timer = window.setTimeout(() => {
        speakText(aiReply)
      }, 350)
      return () => window.clearTimeout(timer)
    }
    return () => {
      stopListening()
      stopSpeaking()
    }
  }, [isOpen])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: 'easeInOut' }}
          className="fixed inset-0 z-[70] bg-slate-950/94 backdrop-blur-2xl flex flex-col items-center justify-between p-6 text-white"
        >
      {/* Top Bar */}
      <div className="w-full max-w-2xl flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold tracking-widest uppercase text-emerald-300">
            MediAssist Jarvis Voice •{' '}
            {userRole === 'public'
              ? 'Know About Us'
              : userRole === 'doctor'
              ? 'Doctor CDSS'
              : 'Patient Assistant'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 rounded-full px-2.5 py-1">
            <button
              type="button"
              onClick={() => {
                if (ttsEnabled) stopSpeaking()
                setTtsEnabled((v) => !v)
              }}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
              title={ttsEnabled ? 'Mute voice reply' : 'Enable voice reply'}
            >
              {ttsEnabled && volume > 0 ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={ttsEnabled ? volume : 0}
              onChange={(e) => {
                const v = Number(e.target.value)
                setVolume(v)
                setTtsEnabled(v > 0)
                if (v === 0) stopSpeaking()
              }}
              aria-label="Jarvis voice volume"
              className="w-16 sm:w-20 accent-emerald-400 cursor-pointer h-1"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              stopListening()
              stopSpeaking()
              onClose()
            }}
            className="p-2 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Close Jarvis Voice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center 3D Jarvis Orb & Live Transcript */}
      <div className="flex flex-col items-center text-center max-w-xl w-full space-y-5 my-auto">
        <motion.div
          layoutId={orbLayoutId}
          transition={{ type: 'spring', stiffness: 46, damping: 14, mass: 1.4 }}
          className="relative flex items-center justify-center"
        >
          {voiceState === 'listening' && (
            <span className="absolute w-64 h-64 rounded-full border-2 border-emerald-400/50 animate-ping" />
          )}
          {voiceState === 'speaking' && (
            <span className="absolute w-60 h-60 rounded-full border-2 border-sky-400/60 animate-pulse" />
          )}
          <Holographic3DCore
            size={215}
            accent={voiceState === 'speaking' ? 'blue' : 'emerald'}
            label={
              voiceState === 'listening'
                ? 'Listening to you...'
                : voiceState === 'thinking'
                ? 'Jarvis is thinking...'
                : voiceState === 'speaking'
                ? 'Speaking...'
                : 'Ready — Tap Mic'
            }
          />
        </motion.div>

        {transcript && (
          <div className="bg-slate-900/80 border border-slate-700/80 rounded-2xl px-4 py-2.5 text-xs text-slate-300 max-w-lg">
            <span className="text-emerald-400 font-semibold">You: </span>
            {transcript}
          </div>
        )}

        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl px-5 py-4 text-sm text-slate-100 leading-relaxed max-w-lg shadow-2xl">
          {voiceState === 'thinking' ? (
            <span className="inline-flex items-center gap-2 text-emerald-300">
              <Loader2 className="w-4 h-4 animate-spin" /> Jarvis is thinking...
            </span>
          ) : (
            aiReply.replace(/\*\*/g, '')
          )}
        </div>

        {bookedConfirmation && (
          <div className="inline-flex items-center gap-2 bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 px-4 py-2 rounded-xl text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Synced to PostgreSQL &amp; Doctor Portal</span>
          </div>
        )}

        {userRole === 'patient' && pendingDoc && pendingDoc.slots?.length > 0 && (
          <div className="bg-slate-900/80 border border-slate-700 rounded-2xl p-3 max-w-lg w-full space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> {pendingDoc.name} ({pendingDoc.specialty})
              </span>
              <span className="text-slate-400">Say &ldquo;Book it&rdquo; or tap slot</span>
            </div>
            <div className="flex flex-wrap gap-1.5 justify-center">
              {pendingDoc.slots.slice(0, 3).map((slot: string) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => bookDoctorSlot(pendingDoc, slot, `Book ${pendingDoc.name}`)}
                  className="px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 hover:text-slate-950 border border-emerald-500/40 text-[11px] font-semibold text-emerald-200 transition-colors cursor-pointer"
                >
                  {slot.includes('T')
                    ? new Date(slot).toLocaleString([], {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : slot}
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
      </div>

      {/* Bottom Mic Control */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={voiceState === 'listening' ? stopListening : startListening}
          disabled={voiceState === 'thinking'}
          className={`w-16 h-16 rounded-full flex items-center justify-center shadow-2xl transition-all cursor-pointer ${
            voiceState === 'listening'
              ? 'bg-rose-500 hover:bg-rose-600 scale-110 shadow-rose-500/40'
              : 'bg-gradient-to-br from-emerald-500 to-teal-400 hover:scale-105 text-slate-950 shadow-emerald-500/40'
          }`}
          title={voiceState === 'listening' ? 'Stop listening' : 'Tap to talk'}
        >
          {voiceState === 'listening' ? <MicOff className="w-7 h-7 text-white" /> : <Mic className="w-7 h-7" />}
        </button>
        <span className="text-[11px] text-slate-400">
          {voiceState === 'listening'
            ? 'Tap to stop'
            : voiceState === 'speaking'
            ? 'Say "Stop", "Okay listen", or "I\'ve got a question" to interrupt'
            : 'Tap microphone to talk with MediAssist'}
        </span>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default JarvisVoiceModal
