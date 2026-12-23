import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach } from 'vitest'
import App from './App'

describe('MediAssist AI Master Authentication & Navigation', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('renders initial role selection screen with exactly patient and doctor options (No Admin)', () => {
    render(<App />)
    expect(screen.getByText('MediAssist AI')).toBeInTheDocument()
    expect(screen.getByText(/Select Your Portal to Continue/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Patient Portal/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Doctor CDSS/i).length).toBeGreaterThan(0)

    // Verify Admin Portal is completely removed from the UI
    expect(screen.queryByText(/Hospital Administration & IT Staff/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Admin Sign In/i)).not.toBeInTheDocument()
  })

  it('renders the mandatory clinical notice banner on auth screen', () => {
    render(<App />)
    expect(
      screen.getByText(/AI-generated recommendations must be verified by a licensed medical professional/i)
    ).toBeInTheDocument()
  })

  it('logs into Patient Portal and switches left panel tabs properly', () => {
    render(<App />)
    // Click instant demo login for patient
    const patientDemoBtn = screen.getByText(/Instant Demo: Ahmed Al-Farsi/i)
    fireEvent.click(patientDemoBtn)

    // Patient Home view is now active
    expect(screen.getByText('Good morning, Ahmed')).toBeInTheDocument()
    expect(screen.getByText('AI Health Score')).toBeInTheDocument()

    // Test Left Panel: My Appointments
    const appointmentsTab = screen.getByRole('button', { name: /My Appointments/i })
    fireEvent.click(appointmentsTab)
    expect(screen.getByText('My Appointments Management')).toBeInTheDocument()

    // Test Left Panel: My Health Records
    const recordsTab = screen.getByRole('button', { name: /My Health Records/i })
    fireEvent.click(recordsTab)
    expect(screen.getByText('Electronic Health Records (EHR)')).toBeInTheDocument()

    // Test Left Panel: AI Recommendations
    const recommendationsTab = screen.getByRole('button', { name: /AI Recommendations/i })
    fireEvent.click(recommendationsTab)
    expect(screen.getByText('Personalized AI Health Recommendations')).toBeInTheDocument()

    // Test Left Panel: Doctors Directory
    const doctorsTab = screen.getByRole('button', { name: /Doctors/i })
    fireEvent.click(doctorsTab)
    expect(screen.getByText('Verified Specialist Doctors & Clinics Directory')).toBeInTheDocument()

    // Test Left Panel: Messages
    const messagesTab = screen.getByRole('button', { name: /Messages/i })
    fireEvent.click(messagesTab)
    expect(screen.getByText('Consultation Messages & Assistant Threads')).toBeInTheDocument()

    // Test Left Panel: Settings
    const settingsTab = screen.getByRole('button', { name: /Settings/i })
    fireEvent.click(settingsTab)
    expect(screen.getByText('Patient Profile & Hospital Preferences')).toBeInTheDocument()

    // Return to Home
    const homeTab = screen.getByRole('button', { name: /Home/i })
    fireEvent.click(homeTab)
    expect(screen.getByText('Good morning, Ahmed')).toBeInTheDocument()
  })

  it('logs out back to the authentication portal when logout button is clicked', () => {
    render(<App />)
    // Log in
    const patientDemoBtn = screen.getByText(/Instant Demo: Ahmed Al-Farsi/i)
    fireEvent.click(patientDemoBtn)
    expect(screen.getByText('Good morning, Ahmed')).toBeInTheDocument()

    // Click Sign Out
    const logoutBtn = screen.getByTitle('Sign Out / Switch Account')
    fireEvent.click(logoutBtn)

    // Confirmation modal should appear
    expect(screen.getByText('Confirm Sign Out')).toBeInTheDocument()

    // Clicking Cancel preserves session
    const cancelBtn = screen.getByTestId('cancel-signout-btn')
    fireEvent.click(cancelBtn)
    expect(screen.getByText('Good morning, Ahmed')).toBeInTheDocument()

    // Click Sign Out again and confirm
    fireEvent.click(logoutBtn)
    const confirmBtn = screen.getByTestId('confirm-signout-btn')
    fireEvent.click(confirmBtn)

    // Must return to Role Selection / Login window
    expect(screen.getByText(/Select Your Portal to Continue/i)).toBeInTheDocument()
  })

  it('validates empty inputs and unregistered accounts on sign in', () => {
    render(<App />)
    // Click Sign In on the Patient Card
    const patientSignInBtns = screen.getAllByRole('button', { name: /Sign In/i })
    fireEvent.click(patientSignInBtns[0])

    // Try submitting without entering any credentials
    const submitBtn = screen.getByRole('button', { name: /Sign In to patient Portal/i })
    fireEvent.click(submitBtn)

    // Displays validation error for empty fields
    expect(screen.getByText(/Please enter your Username or Email/i)).toBeInTheDocument()

    // Type an unregistered username
    const usernameInput = screen.getByPlaceholderText(/Enter registered username or email/i)
    fireEvent.change(usernameInput, { target: { value: 'unknown.user' } })

    const passwordInput = screen.getByPlaceholderText(/Enter your password/i)
    fireEvent.change(passwordInput, { target: { value: 'Secret@123' } })

    fireEvent.click(submitBtn)

    // Displays validation error for unregistered user
    expect(
      screen.getByText(/No account found with username or email "unknown.user"/i)
    ).toBeInTheDocument()
  })

  it('allows registering a new doctor with hospital name and logging in', () => {
    render(<App />)
    // Click Register on the Doctor Card
    const registerBtns = screen.getAllByRole('button', { name: /Register/i })
    fireEvent.click(registerBtns[1])

    // Fill in registration form
    const nameInput = screen.getByPlaceholderText(/e.g. Dr. Sara Fatima/i)
    fireEvent.change(nameInput, { target: { value: 'Dr. Tariq Mehmood' } })

    // Hospital dropdown select
    const hospitalSelect = screen.getByLabelText(/Affiliated Hospital/i)
    fireEvent.change(hospitalSelect, { target: { value: 'Pakistan Institute of Medical Sciences (PIMS), Islamabad' } })

    const usernameInput = screen.getByPlaceholderText(/Choose a username or email/i)
    fireEvent.change(usernameInput, { target: { value: 'dr.tariq' } })

    const passwordInput = screen.getByPlaceholderText(/Create a secure password/i)
    fireEvent.change(passwordInput, { target: { value: 'Tariq@2026' } })

    const confirmPasswordInput = screen.getByPlaceholderText(/Re-enter your password to confirm/i)
    fireEvent.change(confirmPasswordInput, { target: { value: 'Tariq@2026' } })

    const pmdcInput = screen.getByPlaceholderText(/e.g. 48921-P/i)
    fireEvent.change(pmdcInput, { target: { value: '99214-P' } })

    // Submit registration
    const registerSubmitBtn = screen.getByRole('button', { name: /Create & Register doctor Account/i })
    fireEvent.click(registerSubmitBtn)

    // Account creation success message is displayed
    expect(
      screen.getByText(/Account created successfully for "Dr. Tariq Mehmood"/i)
    ).toBeInTheDocument()

    // Now sign in with the newly registered details
    const signinPasswordInput = screen.getByPlaceholderText(/Enter your password/i)
    fireEvent.change(signinPasswordInput, { target: { value: 'Tariq@2026' } })

    const signInBtn = screen.getByRole('button', { name: /Sign In to doctor Portal/i })
    fireEvent.click(signInBtn)

    // Successfully logged into Doctor CDSS with the new account and hospital name!
    expect(screen.getAllByText('Dr. Tariq Mehmood').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Pakistan Institute of Medical Sciences \(PIMS\), Islamabad/i).length).toBeGreaterThan(0)
    expect(screen.getByText('Doctor CDSS Portal')).toBeInTheDocument()
  })

  it('allows signing in with pre-seeded demo credentials when entered', () => {
    render(<App />)
    // Click Sign In on the Patient Card
    const patientSignInBtns = screen.getAllByRole('button', { name: /Sign In/i })
    fireEvent.click(patientSignInBtns[0])

    // Enter known demo credentials
    const usernameInput = screen.getByPlaceholderText(/Enter registered username or email/i)
    fireEvent.change(usernameInput, { target: { value: 'ahmed' } })

    const passwordInput = screen.getByPlaceholderText(/Enter your password/i)
    fireEvent.change(passwordInput, { target: { value: 'Patient@123' } })

    const submitBtn = screen.getByRole('button', { name: /Sign In to patient Portal/i })
    fireEvent.click(submitBtn)

    // Successfully logged into Patient Portal!
    expect(screen.getByText('Good morning, Ahmed')).toBeInTheDocument()
  })

  it('logs into Doctor CDSS and displays schedule and hospital name', () => {
    render(<App />)
    const doctorDemoBtn = screen.getByText(/Instant Demo: Dr. Ali Khan/i)
    fireEvent.click(doctorDemoBtn)

    // Doctor Overview is active
    expect(screen.getByText(/AI Diagnosis Suggestions/i)).toBeInTheDocument()
    expect(screen.getByText(/Acute Coronary Syndrome/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Shifa International Hospital/i).length).toBeGreaterThan(0)

    // Test Doctor Left Panel: My Patients
    const patientsTab = screen.getByRole('button', { name: /My Patients/i })
    fireEvent.click(patientsTab)
    expect(screen.getByText('Assigned Clinical Patients Directory')).toBeInTheDocument()

    // Test Doctor Left Panel: Appointments / Schedule
    const scheduleTab = screen.getByRole('button', { name: /Appointments/i })
    fireEvent.click(scheduleTab)
    expect(screen.getByText(/Consultant Weekly Schedule & Patient Queue/i)).toBeInTheDocument()
  })

  it('validates password and confirm password matching during registration', () => {
    render(<App />)
    // Click Register on the Patient Card
    const registerBtns = screen.getAllByRole('button', { name: /Register/i })
    fireEvent.click(registerBtns[0])

    const nameInput = screen.getByPlaceholderText(/e.g. Ahmed Al-Farsi/i)
    fireEvent.change(nameInput, { target: { value: 'Fatima Noor' } })

    const phoneInput = screen.getByPlaceholderText(/e.g. 0300-8547123/i)
    fireEvent.change(phoneInput, { target: { value: '0312-9988776' } })

    const usernameInput = screen.getByPlaceholderText(/Choose a username or email/i)
    fireEvent.change(usernameInput, { target: { value: 'fatima.noor' } })

    const passwordInput = screen.getByPlaceholderText(/Create a secure password/i)
    fireEvent.change(passwordInput, { target: { value: 'SecurePass@123' } })

    const confirmPasswordInput = screen.getByPlaceholderText(/Re-enter your password to confirm/i)
    fireEvent.change(confirmPasswordInput, { target: { value: 'Mismatch@999' } })

    // Submit with mismatching passwords
    const submitBtn = screen.getByRole('button', { name: /Create & Register patient Account/i })
    fireEvent.click(submitBtn)

    // Verification error message is shown (both in top alert and below input)
    expect(screen.getAllByText(/Passwords do not match/i).length).toBeGreaterThan(0)
  })

  it('allows registering a new patient with confirm password and signing in', () => {
    render(<App />)
    // Click Register on the Patient Card
    const registerBtns = screen.getAllByRole('button', { name: /Register/i })
    fireEvent.click(registerBtns[0])

    const nameInput = screen.getByPlaceholderText(/e.g. Ahmed Al-Farsi/i)
    fireEvent.change(nameInput, { target: { value: 'Fatima Noor' } })

    const phoneInput = screen.getByPlaceholderText(/e.g. 0300-8547123/i)
    fireEvent.change(phoneInput, { target: { value: '0312-9988776' } })

    const usernameInput = screen.getByPlaceholderText(/Choose a username or email/i)
    fireEvent.change(usernameInput, { target: { value: 'fatima.noor' } })

    const passwordInput = screen.getByPlaceholderText(/Create a secure password/i)
    fireEvent.change(passwordInput, { target: { value: 'Fatima@123' } })

    const confirmPasswordInput = screen.getByPlaceholderText(/Re-enter your password to confirm/i)
    fireEvent.change(confirmPasswordInput, { target: { value: 'Fatima@123' } })

    // Passwords match indicator is visible
    expect(screen.getByText(/Passwords match/i)).toBeInTheDocument()

    // Submit registration
    const submitBtn = screen.getByRole('button', { name: /Create & Register patient Account/i })
    fireEvent.click(submitBtn)

    // Account creation success message is displayed
    expect(
      screen.getByText(/Account created successfully for "Fatima Noor"/i)
    ).toBeInTheDocument()

    // Now sign in with the new credentials
    const signinPasswordInput = screen.getByPlaceholderText(/Enter your password/i)
    fireEvent.change(signinPasswordInput, { target: { value: 'Fatima@123' } })

    const signInBtn = screen.getByRole('button', { name: /Sign In to patient Portal/i })
    fireEvent.click(signInBtn)

    // Successfully entered Patient Portal as newly registered user Fatima Noor!
    expect(screen.getByText('Good morning, Fatima')).toBeInTheDocument()
    expect(screen.getAllByText('Fatima Noor').length).toBeGreaterThan(0)
  })
})
