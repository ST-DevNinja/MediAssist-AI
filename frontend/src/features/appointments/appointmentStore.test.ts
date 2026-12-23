import { describe, it, expect, beforeEach } from 'vitest'
import {
  getAppointmentsForPatient,
  getAppointmentsForDoctor,
  bookNewAppointment,
  updateAppointmentStatusInStore,
  canRescheduleAppointment,
  rescheduleAppointmentInStore,
} from './appointmentStore'

describe('Appointment Visibility & Isolation Store', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('guarantees appointment isolation between patient and doctor', () => {
    // 1. Patient Ahmed (pat-1) books an appointment with Dr. Ali Khan (doc-1) at Shifa International Hospital
    const apt = bookNewAppointment({
      patientId: 'pat-1',
      patientName: 'Ahmed Al-Farsi',
      doctorId: 'doc-1',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Cardiology',
      dateTime: 'Mon, May 18 • 11:00 AM',
      type: 'Consultation',
    })

    expect(apt.id).toBeDefined()
    expect(apt.hospitalName).toBe('Shifa International Hospital')

    // 2. Patient Ahmed must see this appointment
    const ahmedAppointments = getAppointmentsForPatient('pat-1', 'Ahmed Al-Farsi')
    expect(ahmedAppointments.some((a) => a.id === apt.id)).toBe(true)

    // 3. Doctor Ali Khan must see this appointment
    const drAliAppointments = getAppointmentsForDoctor('doc-1', 'Dr. Ali Khan')
    expect(drAliAppointments.some((a) => a.id === apt.id)).toBe(true)

    // 4. ANOTHER patient (e.g. pat-99) must NOT see this appointment
    const otherPatientAppointments = getAppointmentsForPatient('pat-99', 'Sara Johnson')
    expect(otherPatientAppointments.some((a) => a.id === apt.id)).toBe(false)

    // 5. ANOTHER doctor (e.g. doc-99) must NOT see this appointment
    const otherDoctorAppointments = getAppointmentsForDoctor('doc-99', 'Dr. Usman Tariq')
    expect(otherDoctorAppointments.some((a) => a.id === apt.id)).toBe(false)
  })

  it('allows doctor or patient to update appointment status and preserves isolation', () => {
    const apt = bookNewAppointment({
      patientId: 'pat-10',
      patientName: 'Kashif Mehmood',
      doctorId: 'doc-20',
      doctorName: 'Dr. Ayesha Noor',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Pediatrics',
      dateTime: 'Tue, May 19 • 02:00 PM',
    })

    // Doctor marks appointment as Completed
    updateAppointmentStatusInStore(apt.id, 'Completed')

    const docApts = getAppointmentsForDoctor('doc-20', 'Dr. Ayesha Noor')
    const updated = docApts.find((a) => a.id === apt.id)
    expect(updated?.status).toBe('Completed')

    // Patient views the updated status
    const patApts = getAppointmentsForPatient('pat-10', 'Kashif Mehmood')
    const patUpdated = patApts.find((a) => a.id === apt.id)
    expect(patUpdated?.status).toBe('Completed')
    expect(patUpdated?.hospitalName).toBe('Shifa International Hospital')
  })

  it('enforces 24-hour advance notice rule: locks rescheduling when <24 hours remain', () => {
    const now = Date.now()

    // 1. Appointment scheduled in 4 hours (< 24h)
    const urgentApt = bookNewAppointment({
      patientId: 'pat-rule',
      patientName: 'Test Patient',
      doctorId: 'doc-1',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Cardiology',
      dateTime: 'Today • 02:00 PM',
      scheduledTimestamp: now + 4 * 3600 * 1000,
    })

    const checkUrgent = canRescheduleAppointment(urgentApt)
    expect(checkUrgent.allowed).toBe(false)
    expect(checkUrgent.reason).toContain('less than 24 hours')

    // Attempting to reschedule in store is rejected
    const resResult = rescheduleAppointmentInStore(urgentApt.id, 'Tomorrow • 10:00 AM')
    expect(resResult.success).toBe(false)
    expect(resResult.error).toContain('less than 24 hours')

    // 2. Appointment scheduled in 3 days (> 24h)
    const futureApt = bookNewAppointment({
      patientId: 'pat-rule',
      patientName: 'Test Patient',
      doctorId: 'doc-1',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Cardiology',
      dateTime: 'Thu, May 28 • 11:00 AM',
      scheduledTimestamp: now + 72 * 3600 * 1000,
    })

    const checkFuture = canRescheduleAppointment(futureApt)
    expect(checkFuture.allowed).toBe(true)

    // Rescheduling succeeds
    const futureResResult = rescheduleAppointmentInStore(
      futureApt.id,
      'Fri, May 29 • 02:00 PM',
      now + 96 * 3600 * 1000
    )
    expect(futureResResult.success).toBe(true)

    const updatedApts = getAppointmentsForPatient('pat-rule', 'Test Patient')
    const rescheduledItem = updatedApts.find((a) => a.id === futureApt.id)
    expect(rescheduledItem?.dateTime).toBe('Fri, May 29 • 02:00 PM')
  })

  it('lists appointments ordered chronologically from nearest date/time to oldest', () => {
    const now = Date.now()

    // Book 3 appointments in arbitrary order
    const aptIn3Days = bookNewAppointment({
      patientId: 'pat-sort',
      patientName: 'Sort Patient',
      doctorId: 'doc-1',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Cardiology',
      dateTime: 'Day 3 Slot',
      scheduledTimestamp: now + 72 * 3600 * 1000, // 3 days away
    })

    const aptToday = bookNewAppointment({
      patientId: 'pat-sort',
      patientName: 'Sort Patient',
      doctorId: 'doc-1',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Cardiology',
      dateTime: 'Today 11:00 AM Slot',
      scheduledTimestamp: now + 2 * 3600 * 1000, // 2 hours away (closest)
    })

    const aptTomorrow = bookNewAppointment({
      patientId: 'pat-sort',
      patientName: 'Sort Patient',
      doctorId: 'doc-1',
      doctorName: 'Dr. Ali Khan',
      hospitalName: 'Shifa International Hospital',
      specialty: 'Cardiology',
      dateTime: 'Tomorrow Slot',
      scheduledTimestamp: now + 26 * 3600 * 1000, // 26 hours away
    })

    const list = getAppointmentsForPatient('pat-sort', 'Sort Patient')
    expect(list.length).toBe(3)

    // Nearest (closest) appointment must be first!
    expect(list[0].id).toBe(aptToday.id)
    expect(list[1].id).toBe(aptTomorrow.id)
    expect(list[2].id).toBe(aptIn3Days.id)
  })
})
