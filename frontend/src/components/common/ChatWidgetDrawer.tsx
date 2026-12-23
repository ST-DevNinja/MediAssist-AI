import React, { useState, useEffect, useRef } from 'react'
import {
  MessageSquare,
  Send,
  X,
  Minus,
  Sparkles,
  AlertTriangle,
  RotateCcw,
  Mic,
  MicOff,
  Loader2,
  Calendar,
  CheckCircle2,
  MapPin,
} from 'lucide-react'
import { AuthUser, ChatMessage } from '../../types'
import {
  getChatMemory,
  saveChatMemory,
  clearChatMemory,
  sendChatMessageToApi,
} from '../../features/chat/chatMemoryStore'
import { bookNewAppointment } from '../../features/appointments/appointmentStore'
import { getAllPlatformDoctors } from '../../features/doctor/doctorDirectory'
import { apiPost, getAccessToken } from '../../lib/apiClient'
import { JarvisVoiceModal } from './JarvisVoiceModal'

const IS_TEST_ENV = import.meta.env.MODE === 'test'

interface ChatWidgetDrawerProps {
  currentUser?: AuthUser | null
  initialPrompt?: string
  onFlagEmergencyConversation?: (query: string) => void
}

export const ChatWidgetDrawer: React.FC<ChatWidgetDrawerProps> = ({
  currentUser,
  initialPrompt,
  onFlagEmergencyConversation,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [inputText, setInputText] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [isJarvisOpen, setIsJarvisOpen] = useState(false)
  const [bookedSlotMessage, setBookedSlotMessage] = useState<string | null>(null)
  const dictationRef = useRef<any>(null)
  const dictationTimerRef = useRef<number | null>(null)

  const userId = currentUser?.id || 'guest-user'
  const userRole = currentUser?.role || 'patient'
  const userName = currentUser?.name || 'Patient'
  const patientCity = currentUser?.city || 'Islamabad'
  const hospitalName =
    currentUser?.hospitalName ||
    (userRole === 'doctor' ? 'MediAssist Clinical Network' : 'Pakistan Healthcare Network')
  const doctorSpecialty = currentUser?.department || ''

  // Load isolated conversation memory for THIS user
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    getChatMemory(userId, userRole, userName, hospitalName)
  )

  const chatEndRef = useRef<HTMLDivElement>(null)

  // Re-sync memory when active user changes
  useEffect(() => {
    setMessages(getChatMemory(userId, userRole, userName, hospitalName))
  }, [userId, userRole, userName, hospitalName])

  useEffect(() => {
    if (initialPrompt) {
      setIsOpen(true)
      handleSendMessage(initialPrompt)
    }
  }, [initialPrompt])

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen, isThinking])

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim()
    if (!text || isThinking) return

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }

    const updatedWithUser = [...messages, userMsg]
    setMessages(updatedWithUser)
    saveChatMemory(userId, userRole, updatedWithUser)
    setInputText('')
    setIsThinking(true)

    try {
      // Call LLM Chatbot API with memory context and patient location
      const apiResult = await sendChatMessageToApi({
        userId,
        userName,
        userRole,
        hospitalId: currentUser?.hospitalId,
        patientCity,
        hospitalName,
        doctorSpecialty,
        message: text,
        history: updatedWithUser,
      })

      if (apiResult.isEmergency) {
        onFlagEmergencyConversation?.(text)
      }

      // Check if booking card should be rendered (Patients only — never for Doctors/Admins)
      let bookingForm = undefined
      if (userRole === 'patient') {
        if (apiResult.recommendedDoctor) {
          const doc = apiResult.recommendedDoctor
          bookingForm = {
            doctor: doc.name,
            doctorId: doc.id,
            specialty: doc.specialty || doc.department,
            hospitalName: doc.hospital_name || doc.hospitalName,
            city: doc.city,
            fee: doc.fee_pkr || doc.feePkr,
            slots:
              Array.isArray(doc.slots) && doc.slots.length > 0
                ? doc.slots
                : ['Today • 04:30 PM', 'Tomorrow • 11:00 AM', 'Thu • 02:00 PM'],
          }
        } else {
          const lower = text.toLowerCase()
          if (lower.includes('book') || lower.includes('appointment') || lower.includes('doctor')) {
            const allDocs = getAllPlatformDoctors()
            const matched =
              allDocs.find((d) => d.city?.toLowerCase() === patientCity.toLowerCase()) || allDocs[0]
            bookingForm = {
              doctor: matched.name,
              doctorId: matched.id,
              specialty: matched.specialty,
              hospitalName: matched.hospitalName,
              city: matched.city,
              fee: matched.feePkr,
              slots: ['Today • 04:30 PM', 'Tomorrow • 11:00 AM', 'Thu • 02:00 PM'],
            }
          }
        }
      }

      const assistantReply: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: apiResult.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isEmergency: apiResult.isEmergency,
        sources: apiResult.sources,
        bookingForm,
      }

      const finalMessages = [...updatedWithUser, assistantReply]
      setMessages(finalMessages)
      saveChatMemory(userId, userRole, finalMessages)
    } catch (err) {
      console.error('Chat error', err)
      const fallbackReply: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: `For specific clinical evaluation or prescription changes, consult a specialist doctor in ${patientCity}.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      const finalMessages = [...updatedWithUser, fallbackReply]
      setMessages(finalMessages)
      saveChatMemory(userId, userRole, finalMessages)
    } finally {
      setIsThinking(false)
    }
  }

  const handleBookFromChat = async (form: NonNullable<ChatMessage['bookingForm']>, slot: string) => {
    if (userRole !== 'patient') {
      alert('Please switch to the Patient Portal to book an appointment.')
      return
    }

    const allDocs = getAllPlatformDoctors()
    const targetDoc = allDocs.find((d) => d.id === form.doctorId || d.name === form.doctor)
    const docId = form.doctorId || targetDoc?.id || 'doc-1'
    const hosp = form.hospitalName || targetDoc?.hospitalName || 'Independent Medical Practice'
    const slotLabel = slot.includes('T')
      ? new Date(slot).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : slot

    if (!IS_TEST_ENV && getAccessToken() && slot.includes('T')) {
      try {
        await apiPost('/api/v1/appointments', {
          doctor_id: docId,
          scheduled_at: slot,
          appointment_type: 'Consultation',
          reason: `Booked via MediAssist AI Chatbot (${patientCity})`,
        })
        window.dispatchEvent(new Event('mediassist_appointments_updated'))
      } catch (err: any) {
        const errMsg: ChatMessage = {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          text: `⚠️ Could not book ${slotLabel}: ${err?.message || 'Slot unavailable or already booked.'}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
        const next = [...messages, errMsg]
        setMessages(next)
        saveChatMemory(userId, userRole, next)
        return
      }
    } else {
      bookNewAppointment({
        patientId: userId,
        patientName: userName,
        doctorId: docId,
        doctorName: form.doctor,
        hospitalName: hosp,
        specialty: form.specialty,
        dateTime: slot,
        type: 'Consultation',
        notes: `Booked via MediAssist AI Chatbot (${patientCity})`,
      })
    }

    setBookedSlotMessage(`Appointment with ${form.doctor} confirmed for ${slotLabel}!`)
    setTimeout(() => setBookedSlotMessage(null), 4000)

    const confirmationMsg: ChatMessage = {
      id: `confirm-${Date.now()}`,
      sender: 'assistant',
      text: `✅ Appointment Confirmed! You are booked with ${form.doctor} (${form.specialty} at ${hosp}) for ${slotLabel}. You can review and manage this consultation in your Appointments tab.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    const updated = [...messages, confirmationMsg]
    setMessages(updated)
    saveChatMemory(userId, userRole, updated)
  }

  const handleClearMemory = () => {
    if (window.confirm('Start a fresh conversation? This clears previous chat history.')) {
      const fresh = clearChatMemory(userId, userRole, userName, hospitalName)
      setMessages(fresh)
    }
  }

  const handleToggleVoice = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech recognition is not supported in this browser. Please type your message.')
      return
    }

    const clearTimer = () => {
      if (dictationTimerRef.current !== null) {
        window.clearTimeout(dictationTimerRef.current)
        dictationTimerRef.current = null
      }
    }

    if (!isRecording) {
      try {
        const SpeechRecognition =
          (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        const recognition = new SpeechRecognition()
        recognition.lang = 'en-US'
        recognition.continuous = true
        recognition.interimResults = true
        let finalTranscript = ''

        recognition.onstart = () => setIsRecording(true)
        recognition.onresult = (event: any) => {
          let interim = ''
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const piece = event.results[i][0].transcript
            if (event.results[i].isFinal) {
              finalTranscript += piece + ' '
            } else {
              interim += piece
            }
          }
          setInputText((finalTranscript + interim).trim())

          clearTimer()
          dictationTimerRef.current = window.setTimeout(() => {
            try {
              recognition.stop()
            } catch {
              // ignore
            }
          }, 2500)
        }
        recognition.onerror = () => {
          clearTimer()
          setIsRecording(false)
        }
        recognition.onend = () => {
          clearTimer()
          setIsRecording(false)
        }
        dictationRef.current = recognition
        recognition.start()
      } catch {
        setIsRecording(false)
      }
    } else {
      clearTimer()
      try {
        dictationRef.current?.stop()
      } catch {
        // ignore
      }
      setIsRecording(false)
    }
  }

  return (
    <>
      {/* Floating Action Button (Fixed Bottom-Right on all screens) */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="fixed bottom-6 right-6 z-50 bg-gradient-to-r from-[#0B1426] via-[#1E3A8A] to-[#0891B2] hover:from-[#172554] hover:to-[#06B6D4] text-white px-4 py-3 rounded-full border border-cyan-300/40 shadow-[0_16px_34px_-10px_rgba(8,145,178,0.55)] flex items-center gap-2.5 transition-all transform hover:scale-105 cursor-pointer"
      >
        <MessageSquare className="w-5 h-5 text-cyan-300" />
        <span className="font-semibold text-xs sm:text-sm">Ask MediAssist</span>
      </button>

      {/* Floating 3D Glassmorphic & Claymorphic Chat Drawer */}
      {isOpen && (
        <div className="fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[400px] max-w-lg h-[590px] bg-[#e8eff8]/92 backdrop-blur-2xl rounded-3xl shadow-[0_30px_65px_-15px_rgba(11,20,38,0.48)] border-2 border-white/85 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-6">
          {/* 3D Glass Navy Header */}
          <div className="bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] p-4 text-white flex items-center justify-between border-b border-cyan-400/30">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-400/20 border border-cyan-300/35 flex items-center justify-center shadow-inner">
                <Sparkles className="w-4 h-4 text-cyan-200" />
              </div>
              <div className="overflow-hidden">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold leading-tight truncate">MediAssist AI Chat</h3>
                  <span className="w-2 h-2 rounded-full bg-cyan-300 animate-pulse" />
                </div>
                <p className="text-[10px] text-cyan-100/90 truncate flex items-center gap-1">
                  {userRole === 'doctor' ? (
                    <span>🏥 {hospitalName} • CDSS</span>
                  ) : (
                    <span>📍 {patientCity} • FAISS RAG + Groq</span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={handleClearMemory}
                title="Start a new chat (clears memory)"
                className="text-cyan-100 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Minimize chat"
                className="text-cyan-100 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Close chat"
                className="text-cyan-100 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Medical Notice */}
          <div className="bg-amber-50 px-3 py-1.5 border-b border-amber-200/80 text-[10px] text-amber-900 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">Consultations require verification by a licensed doctor.</span>
          </div>

          {bookedSlotMessage && (
            <div className="bg-emerald-600 text-white px-3 py-2 text-xs flex items-center gap-2 shadow-sm animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{bookedSlotMessage}</span>
            </div>
          )}

          {/* Conversation History Area */}
          <div className="flex-1 p-3.5 overflow-y-auto no-scrollbar space-y-3 bg-pearl-canvas text-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-gradient-to-br from-blue-600 to-cyan-500 text-white rounded-br-xs shadow-lg shadow-blue-600/25 border border-cyan-300/40'
                      : msg.isEmergency
                      ? 'bg-red-50 text-red-950 border-2 border-red-400 rounded-bl-xs shadow-md'
                      : 'clay-card text-slate-800 rounded-bl-xs'
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.text}</p>

                  {/* Sources Footnote */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-1.5 border-t border-slate-100 text-[10px] text-slate-500">
                      <span className="font-semibold block mb-0.5">Clinical Sources:</span>
                      {msg.sources.map((src, i) => (
                        <div key={i} className="flex justify-between items-center text-[9px] text-slate-600">
                          <span className="truncate max-w-[180px]">{src.doc}</span>
                          <span className="font-mono text-emerald-700 font-bold ml-1">
                            {Math.round(src.confidence * 100)}% match
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Dynamic Location-Based Doctor Card within Chat */}
                  {msg.bookingForm && (
                    <div className="mt-3 p-3 bg-emerald-50/90 rounded-xl border border-emerald-200 text-slate-800 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F6E56]">
                          <Calendar className="w-4 h-4 text-[#0F6E56]" />
                          <span>Recommended Specialist</span>
                        </div>
                        {msg.bookingForm.city && (
                          <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" />
                            {msg.bookingForm.city}
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="font-bold text-slate-900 text-xs block">
                          {msg.bookingForm.doctor}
                        </span>
                        <span className="text-[11px] text-[#0F6E56] font-medium block">
                          {msg.bookingForm.specialty}
                        </span>
                        {msg.bookingForm.hospitalName && (
                          <span className="text-[10px] text-slate-600 block mt-0.5">
                            🏥 {msg.bookingForm.hospitalName}
                          </span>
                        )}
                        {msg.bookingForm.fee && (
                          <span className="text-[10px] font-bold text-slate-800 block mt-0.5">
                            Fee: PKR {msg.bookingForm.fee.toLocaleString()}
                          </span>
                        )}
                      </div>

                      <div className="pt-1">
                        <span className="text-[10px] font-semibold text-slate-600 block mb-1">
                          Select time to book consultation:
                        </span>
                        <div className="grid grid-cols-1 gap-1">
                          {msg.bookingForm.slots.map((slot) => (
                            <button
                              key={slot}
                              onClick={() => handleBookFromChat(msg.bookingForm!, slot)}
                              className="text-left px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-[11px] font-semibold text-emerald-950 hover:bg-emerald-100/70 transition-colors cursor-pointer flex items-center justify-between"
                            >
                              <span>
                                ✓{' '}
                                {slot.includes('T')
                                  ? new Date(slot).toLocaleString([], {
                                      weekday: 'short',
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : slot}
                              </span>
                              <span className="text-[10px] text-[#0F6E56] font-bold">Book Slot →</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <span className="text-[9px] text-slate-400 mt-1 px-1">{msg.timestamp}</span>
              </div>
            ))}

            {isThinking && (
              <div className="flex items-center gap-2 p-2 text-slate-600 text-xs clay-card max-w-[75%]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                <span className="text-[11px]">
                  {userRole === 'doctor'
                    ? 'Analyzing CDSS clinical protocols & FAISS knowledge base...'
                    : 'Finding best verified doctor & clinical advice...'}
                </span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Quick Consultation Chips (Role-Scoped) */}
          <div className="px-3 py-1.5 bg-white/80 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[10px] shrink-0">
            {(userRole === 'doctor'
              ? [
                  'Differential for chest pain',
                  'ECG & Troponin workup',
                  'Panadol & Risek interaction',
                  'Hypertension SOP',
                ]
              : [
                  'Best Cardiologist in Lahore',
                  'Can I take Panadol with Risek?',
                  'Doctor for breathing difficulty in Islamabad',
                  'Book an appointment',
                ]
            ).map((chip) => (
              <button
                key={chip}
                onClick={() => handleSendMessage(chip)}
                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors shrink-0 cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Chat Input Bar + Jarvis Voice Launcher */}
          <div className="p-2.5 bg-white/85 backdrop-blur-xl border-t border-white/80 space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleSendMessage()
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  userRole === 'doctor'
                    ? 'Ask CDSS (e.g. "Differential for chest pain", "Drug interaction")...'
                    : `Ask in ${patientCity} (e.g. "Best doctor in Lahore", "Fever in child")...`
                }
                className="flex-1 text-xs border border-slate-200/90 rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 bg-white/90 shadow-inner"
              />

              <button
                type="button"
                onClick={handleToggleVoice}
                title={isRecording ? 'Stop listening' : 'Dictate into text box'}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  isRecording
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="submit"
                disabled={!inputText.trim() || isThinking}
                className="p-2 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-40 text-white rounded-xl transition-all cursor-pointer shadow-md shadow-blue-600/20"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => setIsJarvisOpen(true)}
              className="w-full py-2 rounded-xl bg-gradient-to-r from-[#071022] via-[#172554] to-[#0891B2] hover:from-[#172554] hover:to-[#06B6D4] text-cyan-200 border border-cyan-400/40 text-[11px] font-bold flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/30 cursor-pointer transition-all"
            >
              <Mic className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
              <span>Open Jarvis 3D Voice Assistant</span>
            </button>
          </div>
        </div>
      )}

      <JarvisVoiceModal
        isOpen={isJarvisOpen}
        onClose={() => setIsJarvisOpen(false)}
        userId={userId}
        userName={userName}
        userRole={userRole}
        patientCity={patientCity}
        hospitalName={hospitalName}
        doctorSpecialty={doctorSpecialty}
        history={messages}
        onExchangeComplete={(userText, aiReply) => {
          const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          const next: ChatMessage[] = [
            ...messages,
            { id: `u-${Date.now()}`, sender: 'user', text: userText, timestamp: nowTime },
            { id: `a-${Date.now() + 1}`, sender: 'assistant', text: aiReply, timestamp: nowTime },
          ]
          setMessages(next)
          saveChatMemory(userId, userRole, next)
        }}
      />
    </>
  )
}

export default ChatWidgetDrawer
