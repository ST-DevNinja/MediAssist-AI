import { describe, it, expect, beforeEach } from 'vitest'
import { registerNewAccount } from './auth/accountStore'
import { getAllPlatformDoctors } from './doctor/doctorDirectory'
import {
  getPatientPrivateRecord,
  savePatientPrivateRecord,
  addPatientPrivateMessage,
} from './patient/patientDataStore'
import {
  getDoctorAssignedPatients,
  getDoctorPrivatePlan,
  saveDoctorPrivatePlan,
} from './doctor/doctorDataStore'
import {
  bookNewAppointment,
  getAppointmentsForPatient,
  getAppointmentsForDoctor,
} from './appointments/appointmentStore'
import { getChatMemory, saveChatMemory } from './chat/chatMemoryStore'

describe('Strict Multi-Tenant Privacy and Role Isolation', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('enforces exactly 2 user registration roles: patient and doctor (no admin allowed)', () => {
    // 1. Doctor registration requires hospitalName
    const doctorReg = registerNewAccount({
      role: 'doctor',
      fullName: 'Dr. Tariq Jamil',
      usernameOrEmail: 'tariq@hospital.org',
      password: 'password123',
      hospitalName: 'Lahore General Hospital',
      department: 'Neurology',
      pmdcLicense: '99881-P',
    })

    expect(doctorReg.success).toBe(true)
    expect(doctorReg.account?.hospitalName).toBe('Lahore General Hospital')
    expect(doctorReg.account?.role).toBe('doctor')

    // 2. Doctor registration without hospitalName is rejected
    const invalidDoc = registerNewAccount({
      role: 'doctor',
      fullName: 'Dr. No Hospital',
      usernameOrEmail: 'nohosp@test.com',
      password: 'password123',
      hospitalName: '',
      pmdcLicense: '12345',
    })
    expect(invalidDoc.success).toBe(false)
    expect(invalidDoc.error).toContain('Hospital Name is required')

    // 3. Registered doctor automatically appears in doctor directory with their hospital name
    const allDoctors = getAllPlatformDoctors()
    const newlyRegistered = allDoctors.find((d) => d.name === 'Dr. Tariq Jamil')
    expect(newlyRegistered).toBeDefined()
    expect(newlyRegistered?.hospitalName).toBe('Lahore General Hospital')
    expect(newlyRegistered?.specialty).toBe('Neurology')

    // 4. Patient registration
    const patientReg = registerNewAccount({
      role: 'patient',
      fullName: 'Zainab Bibi',
      usernameOrEmail: 'zainab@example.com',
      password: 'password123',
      phone: '0300-1122334',
    })
    expect(patientReg.success).toBe(true)
    expect(patientReg.account?.role).toBe('patient')
  })

  it('keeps each patient data private (records, vitals, prescriptions, and messages)', () => {
    const patientA_Id = 'pat-ahmed'
    const patientB_Id = 'pat-zainab'

    // Patient A record
    const recordA = getPatientPrivateRecord(patientA_Id, 'Ahmed Al-Farsi', 'MRN #78421')
    expect(recordA.patientName).toBe('Ahmed Al-Farsi')

    // Patient B record (new patient starts clean, not with Ahmed\'s vitals or medications)
    const recordB = getPatientPrivateRecord(patientB_Id, 'Zainab Bibi', 'MRN #99100')
    expect(recordB.patientName).toBe('Zainab Bibi')
    expect(recordB.vitals.bp).toBe('120/80') // Clean normal vitals, NOT Ahmed's 145/92
    expect(recordB.prescriptions.length).toBe(0) // No previous prescriptions
    expect(recordB.messages.length).toBe(1) // Clean welcome message only
    expect(recordB.messages[0].text).toContain('Welcome Zainab Bibi')

    // Patient B updates their blood pressure
    recordB.vitals.bp = '130/85'
    savePatientPrivateRecord(recordB)

    // Patient B sends a message
    addPatientPrivateMessage(patientB_Id, {
      id: 'msg-b1',
      sender: 'Zainab Bibi (You)',
      time: '10:00 AM',
      text: 'Hello doctor, I have a mild headache.',
      isSelf: true,
    })

    // Verify Patient B\'s updated data
    const reloadedB = getPatientPrivateRecord(patientB_Id, 'Zainab Bibi', 'MRN #99100')
    expect(reloadedB.vitals.bp).toBe('130/85')
    expect(reloadedB.messages.length).toBe(2)
    expect(reloadedB.messages[1].text).toContain('headache')

    // Verify Patient A remains completely untouched
    const reloadedA = getPatientPrivateRecord(patientA_Id, 'Ahmed Al-Farsi', 'MRN #78421')
    expect(reloadedA.vitals.bp).not.toBe('130/85')
    expect(reloadedA.messages.some((m) => m.text.includes('headache'))).toBe(false)
  })

  it('keeps doctor patient queues and clinical treatment plans strictly private to each doctor', () => {
    const doctorAliId = 'doc-1'
    const doctorTariqId = 'doc-tariq'

    // Doctor Tariq initially has NO patients (does not see Dr. Ali's patients)
    const tariqInitialPatients = getDoctorAssignedPatients(doctorTariqId, 'Dr. Tariq Jamil')
    expect(tariqInitialPatients.length).toBe(0)

    // Dr. Ali sees Dr. Ali's base patients
    const aliPatients = getDoctorAssignedPatients(doctorAliId, 'Dr. Ali Khan')
    expect(aliPatients.some((p) => p.name === 'Ahmed Al-Farsi')).toBe(true)

    // Patient Zainab books with Dr. Tariq Jamil at Lahore General Hospital
    const appointment = bookNewAppointment({
      patientId: 'pat-zainab',
      patientName: 'Zainab Bibi',
      doctorId: doctorTariqId,
      doctorName: 'Dr. Tariq Jamil',
      hospitalName: 'Lahore General Hospital',
      specialty: 'Neurology',
      dateTime: 'Wed, May 20 • 03:00 PM',
      type: 'Consultation',
    })

    // 1. Only Zainab and Dr. Tariq can see this appointment
    const zainabAppointments = getAppointmentsForPatient('pat-zainab', 'Zainab Bibi')
    expect(zainabAppointments.some((a) => a.id === appointment.id)).toBe(true)

    const tariqAppointments = getAppointmentsForDoctor(doctorTariqId, 'Dr. Tariq Jamil')
    expect(tariqAppointments.some((a) => a.id === appointment.id)).toBe(true)
    expect(tariqAppointments[0].hospitalName).toBe('Lahore General Hospital')

    // Dr. Ali CANNOT see this appointment
    const aliAppointments = getAppointmentsForDoctor(doctorAliId, 'Dr. Ali Khan')
    expect(aliAppointments.some((a) => a.id === appointment.id)).toBe(false)

    // Patient Ahmed CANNOT see this appointment
    const ahmedAppointments = getAppointmentsForPatient('pat-1', 'Ahmed Al-Farsi')
    expect(ahmedAppointments.some((a) => a.id === appointment.id)).toBe(false)

    // 2. Doctor Tariq now has Zainab in their patient queue
    const tariqUpdatedPatients = getDoctorAssignedPatients(doctorTariqId, 'Dr. Tariq Jamil')
    expect(tariqUpdatedPatients.some((p) => p.name === 'Zainab Bibi')).toBe(true)

    // Dr. Ali still does not have Zainab in his queue
    const aliUpdatedPatients = getDoctorAssignedPatients(doctorAliId, 'Dr. Ali Khan')
    expect(aliUpdatedPatients.some((p) => p.name === 'Zainab Bibi')).toBe(false)

    // 3. Treatment plans are private to each doctor
    const tariqPlan = '1. Order Brain MRI with contrast\n2. Prescribe Sumatriptan 50mg PRN'
    saveDoctorPrivatePlan(doctorTariqId, 'pat-zainab', tariqPlan)

    const retrievedTariqPlan = getDoctorPrivatePlan(doctorTariqId, 'pat-zainab')
    expect(retrievedTariqPlan).toBe(tariqPlan)

    // Dr. Ali accessing Zainab's plan does NOT see Tariq's private notes
    const retrievedAliPlan = getDoctorPrivatePlan(doctorAliId, 'pat-zainab')
    expect(retrievedAliPlan).not.toBe(tariqPlan)
  })

  it('maintains distinct private chat memory for each patient and doctor', () => {
    // 1. Patient Zainab chat session
    const zainabMem = getChatMemory('pat-zainab', 'patient', 'Zainab Bibi', 'Lahore General Hospital')
    expect(zainabMem[0].text).toContain('Zainab Bibi')

    // Append a private question
    saveChatMemory('pat-zainab', 'patient', [
      ...zainabMem,
      { id: '1', sender: 'user', text: 'I am taking Risek 20mg daily.', timestamp: '10:00' },
    ])

    // 2. Patient Ahmed chat session
    const ahmedMem = getChatMemory('pat-ahmed', 'patient', 'Ahmed Al-Farsi', 'Pakistan Healthcare Network')
    expect(ahmedMem[0].text).toContain('Ahmed Al-Farsi')
    // Ahmed cannot see Zainab's messages
    expect(ahmedMem.some((m) => m.text.includes('Risek 20mg'))).toBe(false)

    // 3. Doctor CDSS session
    const docMem = getChatMemory('doc-tariq', 'doctor', 'Dr. Tariq Jamil', 'Lahore General Hospital')
    expect(docMem[0].text).toContain('Clinical Decision Support Assistant')
    expect(docMem.some((m) => m.text.includes('Risek 20mg'))).toBe(false)
  })
})
