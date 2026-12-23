import { AuthUser, UserRole } from '../../types'

export interface RegisteredAccount {
  id: string
  name: string
  username: string
  email: string
  password: string
  role: UserRole
  avatar: string
  hospitalName?: string
  city?: string
  practiceType?: 'Hospital' | 'Personal Private Clinic'
  department?: string
  mrn?: string
  pmdcLicense?: string
  phone?: string
}

const STORAGE_KEY = 'mediassist_registered_accounts_v3'

// Pre-configured verified baseline accounts
const DEFAULT_ACCOUNTS: RegisteredAccount[] = [
  {
    id: 'pat-1',
    name: 'Ahmed Al-Farsi',
    username: 'ahmed',
    email: 'ahmed@mediassist.pk',
    password: 'Patient@123',
    role: 'patient',
    avatar: 'AF',
    mrn: 'MRN #78421',
    phone: '0300-8547123',
    city: 'Islamabad',
  },
  {
    id: 'doc-1',
    name: 'Dr. Ali Khan',
    username: 'dr.ali',
    email: 'dr.ali@mediassist.pk',
    password: 'Doctor@123',
    role: 'doctor',
    avatar: 'AK',
    hospitalName: 'Shifa International Hospital',
    city: 'Islamabad',
    practiceType: 'Hospital',
    department: 'Cardiology',
    pmdcLicense: '48921-P',
  },
]

/**
 * Retrieve all registered accounts from localStorage (falls back to defaults).
 */
export const getRegisteredAccounts = (): RegisteredAccount[] => {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    if (!raw) {
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_ACCOUNTS))
      }
      return DEFAULT_ACCOUNTS
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
    }
  } catch (e) {
    console.warn('Could not read registered accounts from localStorage, using defaults', e)
  }
  return DEFAULT_ACCOUNTS
}

/**
 * Persist an updated account list to localStorage.
 */
export const saveAccount = (newAccount: RegisteredAccount): void => {
  try {
    const current = getRegisteredAccounts()
    const updated = [newAccount, ...current.filter((a) => a.id !== newAccount.id)]
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    }
  } catch (e) {
    console.error('Failed to save account to localStorage', e)
  }
}

export interface RegisterParams {
  name: string
  identifier: string // username or email
  password: string
  confirmPassword?: string
  role: UserRole
  hospitalName?: string
  city?: string
  practiceType?: 'Hospital' | 'Personal Private Clinic'
  department?: string
  phone?: string
  pmdcLicense?: string
}

/**
 * Register a new user into the platform.
 */
export const registerAccount = (
  params: RegisterParams
): { success: boolean; error?: string; account?: RegisteredAccount } => {
  const name = params.name.trim()
  const identifier = params.identifier.trim()
  const password = params.password.trim()

  // 1. Validations
  if (!name) {
    return { success: false, error: 'Full Name is required.' }
  }
  if (!identifier) {
    return { success: false, error: 'Username or Email is required.' }
  }
  if (!password || password.length < 6) {
    return {
      success: false,
      error: 'Password must be at least 6 characters long.',
    }
  }
  if (params.confirmPassword !== undefined && params.confirmPassword.trim() !== password) {
    return {
      success: false,
      error: 'Passwords do not match. Please ensure both passwords match exactly.',
    }
  }

  if (params.role === 'doctor') {
    if (!params.hospitalName || !params.hospitalName.trim()) {
      return {
        success: false,
        error: 'Hospital Name is required for Doctor registration.',
      }
    }
    if (!params.pmdcLicense || !params.pmdcLicense.trim()) {
      return {
        success: false,
        error: 'PMDC Registration / License number is required for verified doctors.',
      }
    }
  }

  const isEmail = identifier.includes('@')
  const username = isEmail ? identifier.split('@')[0].trim() : identifier
  const email = isEmail ? identifier : `${username}@mediassist.pk`

  // 2. Uniqueness check
  const existing = getRegisteredAccounts()
  const duplicate = existing.find(
    (a) =>
      a.username.toLowerCase() === identifier.toLowerCase() ||
      a.email.toLowerCase() === identifier.toLowerCase() ||
      a.username.toLowerCase() === username.toLowerCase() ||
      a.email.toLowerCase() === email.toLowerCase()
  )
  if (duplicate) {
    return {
      success: false,
      error: `An account with username or email "${identifier}" is already registered. Please sign in instead.`,
    }
  }

  // 3. Build Account
  const initials =
    name
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || (params.role === 'patient' ? 'PT' : 'DR')

  const hosp = params.role === 'doctor' ? (params.hospitalName?.trim() || 'Independent Medical Practice') : undefined
  const isClinic = hosp ? hosp.toLowerCase().includes('clinic') || hosp.toLowerCase().includes('practice') : false

  const newAccount: RegisteredAccount = {
    id: `acc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name,
    username: username.toLowerCase(),
    email: email.toLowerCase(),
    password,
    role: params.role,
    avatar: initials,
    hospitalName: hosp,
    city: params.city?.trim() || 'Islamabad',
    practiceType: params.role === 'doctor' ? (params.practiceType || (isClinic ? 'Personal Private Clinic' : 'Hospital')) : undefined,
    department: params.role === 'doctor' ? (params.department || 'Cardiology') : undefined,
    mrn: params.role === 'patient' ? `MRN #${Math.floor(10000 + Math.random() * 90000)}` : undefined,
    phone: params.phone?.trim(),
    pmdcLicense: params.pmdcLicense?.trim(),
  }

  saveAccount(newAccount)
  return { success: true, account: newAccount }
}

export const registerNewAccount = (params: {
  fullName: string
  usernameOrEmail: string
  password: string
  confirmPassword?: string
  role: UserRole
  hospitalName?: string
  city?: string
  practiceType?: 'Hospital' | 'Personal Private Clinic'
  department?: string
  phone?: string
  pmdcLicense?: string
}) => {
  return registerAccount({
    name: params.fullName,
    identifier: params.usernameOrEmail,
    password: params.password,
    confirmPassword: params.confirmPassword,
    role: params.role,
    hospitalName: params.hospitalName,
    city: params.city,
    practiceType: params.practiceType,
    department: params.department,
    phone: params.phone,
    pmdcLicense: params.pmdcLicense,
  })
}

/**
 * Authenticate login credentials against registered accounts.
 */
export const authenticateUser = (
  usernameOrEmail: string,
  password: string,
  role: UserRole
): { success: boolean; error?: string; user?: AuthUser } => {
  const identifier = usernameOrEmail.trim().toLowerCase()
  const trimmedPassword = password.trim()

  if (!identifier) {
    return { success: false, error: 'Please enter your Username or Email.' }
  }
  if (!trimmedPassword) {
    return { success: false, error: 'Please enter your Password.' }
  }

  const accounts = getRegisteredAccounts()

  // Find user matching identifier
  const match = accounts.find(
    (a) =>
      a.username.toLowerCase() === identifier ||
      a.email.toLowerCase() === identifier
  )

  if (!match) {
    return {
      success: false,
      error: `No account found with username or email "${usernameOrEmail.trim()}". Please click "Register Account" to create an account first.`,
    }
  }

  // Check portal role matching
  if (match.role !== role) {
    return {
      success: false,
      error: `This account is registered for the "${match.role.toUpperCase()}" portal. Please switch to the ${match.role} portal to sign in.`,
    }
  }

  // Check password
  if (match.password.trim() !== trimmedPassword) {
    return {
      success: false,
      error: 'Incorrect password. Please verify your credentials and try again.',
    }
  }

  // Success: convert to AuthUser
  const authUser: AuthUser = {
    id: match.id,
    name: match.name,
    email: match.email,
    role: match.role,
    avatar: match.avatar,
    hospitalName: match.hospitalName,
    city: match.city,
    practiceType: match.practiceType,
    department: match.department,
    mrn: match.mrn,
    pmdcLicense: match.pmdcLicense,
    phone: match.phone,
  }

  return { success: true, user: authUser }
}
