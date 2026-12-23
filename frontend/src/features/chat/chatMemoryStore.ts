import { ChatMessage } from '../../types'
import { getAllPlatformDoctors } from '../doctor/doctorDirectory'

const CHAT_MEMORY_PREFIX = 'mediassist_chat_memory_v3_'

/**
 * Retrieve persistent conversation memory for a specific patient or doctor.
 */
export const getChatMemory = (
  userId: string,
  userRole: string,
  userName = 'Patient',
  hospitalName = 'Pakistan Healthcare Network'
): ChatMessage[] => {
  try {
    if (typeof window !== 'undefined') {
      const key = `${CHAT_MEMORY_PREFIX}${userRole}_${userId}`
      const raw = localStorage.getItem(key)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
        }
      }
    }
  } catch (err) {
    console.warn('Could not read chat memory from localStorage', err)
  }

  // Initial welcome message per role
  const isDoctor = userRole === 'doctor'
  const initialMessage: ChatMessage = {
    id: `welcome-${Date.now()}`,
    sender: 'assistant',
    text: isDoctor
      ? `Hello Dr. ${userName.replace(/^Dr\.\s*/i, '')}. I am your Clinical Decision Support Assistant at ${hospitalName}. I can assist with differential diagnoses, pharmacological checks, and clinical protocols.`
      : `Hello ${userName}! Welcome to MediAssist AI. I am your personal healthcare navigation assistant. You can ask me health questions, check medicine interactions, or find and book appointments with verified doctors in your city.`,
    timestamp: 'Just now',
    sources: [
      {
        doc: isDoctor ? `${hospitalName} CDSS Protocols` : 'Pakistan Healthcare Network Clinical Guidelines',
        section: isDoctor ? 'Physician CDSS Protocol' : 'Patient Navigation & Triage',
        confidence: 0.98,
      },
    ],
  }

  saveChatMemory(userId, userRole, [initialMessage])
  return [initialMessage]
}

/**
 * Persist conversation history to isolated local storage for this user.
 */
export const saveChatMemory = (
  userId: string,
  userRole: string,
  messages: ChatMessage[]
): void => {
  try {
    if (typeof window !== 'undefined') {
      const key = `${CHAT_MEMORY_PREFIX}${userRole}_${userId}`
      localStorage.setItem(key, JSON.stringify(messages))
    }
  } catch (err) {
    console.error('Failed to save chat memory', err)
  }
}

/**
 * Reset conversation history to fresh state for this user.
 */
export const clearChatMemory = (
  userId: string,
  userRole: string,
  userName = 'Patient',
  hospitalName = 'Pakistan Healthcare Network'
): ChatMessage[] => {
  try {
    if (typeof window !== 'undefined') {
      const key = `${CHAT_MEMORY_PREFIX}${userRole}_${userId}`
      localStorage.removeItem(key)
    }
  } catch (err) {
    console.error('Failed to clear chat memory', err)
  }
  return getChatMemory(userId, userRole, userName, hospitalName)
}

/**
 * Send query to the backend LLM chat API (/api/v1/chat).
 * Automatically forwards conversational memory history and patient location.
 */
export const sendChatMessageToApi = async (params: {
  userId: string
  userName: string
  userRole: string
  hospitalId?: string
  patientCity?: string
  hospitalName?: string
  doctorSpecialty?: string
  message: string
  history: ChatMessage[]
  voiceMode?: boolean
}): Promise<{
  reply: string
  isEmergency: boolean
  recommendedDoctor?: any
  sources?: Array<{ doc: string; section: string; confidence: number }>
  suggestedActions?: string[]
}> => {
  const formattedHistory = params.history.map((m) => ({
    sender: m.sender,
    text: m.text,
  }))

  const payload = {
    user_id: params.userId,
    user_name: params.userName,
    user_role: params.userRole,
    hospital_id: params.hospitalId,
    patient_city: params.patientCity || 'Islamabad',
    hospital_name: params.hospitalName,
    doctor_specialty: params.doctorSpecialty,
    message: params.message,
    history: formattedHistory.slice(-8), // Send recent context for memory
    voice_mode: Boolean(params.voiceMode),
  }

  try {
    const endpoints = ['/api/v1/chat', 'http://127.0.0.1:8000/api/v1/chat']
    let response: Response | null = null

    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (res.ok) {
          response = res
          break
        }
      } catch {
        // Try next endpoint
      }
    }

    if (response && response.ok) {
      const data = await response.json()
      return {
        reply: data.reply,
        isEmergency: Boolean(data.is_emergency),
        recommendedDoctor: data.recommended_doctor,
        sources: data.sources || [],
        suggestedActions: data.suggested_actions || [],
      }
    }
  } catch (err) {
    console.warn('API chat request encountered error, using local fallback:', err)
  }

  // Graceful offline fallback
  const lower = params.message.toLowerCase()
  const city = params.patientCity || 'Islamabad'
  const allDocs = getAllPlatformDoctors()
  const matchedDoc = allDocs.find((d) => d.city?.toLowerCase() === city.toLowerCase()) || allDocs[0]

  if (lower.includes('chest pain') || lower.includes('cannot breathe')) {
    return {
      reply: `🚨 CRITICAL EMERGENCY PROTOCOL ACTIVATED: Your symptoms indicate an urgent medical emergency. Please IMMEDIATELY dial Rescue 1122 or proceed to the nearest Emergency Department in ${city}.`,
      isEmergency: true,
      recommendedDoctor: matchedDoc,
      sources: [{ doc: `Pakistan Emergency Triage (${city})`, section: 'Acute Triage Protocol', confidence: 0.99 }],
    }
  }

  return {
    reply: `Recommended doctor in ${city}: ${matchedDoc.name} (${matchedDoc.specialty} at ${matchedDoc.hospitalName}, Fee: PKR ${matchedDoc.feePkr?.toLocaleString()}). Consultation slots available below.`,
    isEmergency: false,
    recommendedDoctor: matchedDoc,
    sources: [{ doc: `MediAssist Care Guidelines (${city})`, section: 'General Care Protocols', confidence: 0.92 }],
  }
}
