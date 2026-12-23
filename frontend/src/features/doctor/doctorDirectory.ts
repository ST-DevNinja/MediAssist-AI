import { Doctor } from '../../types'
import { getRegisteredAccounts } from '../auth/accountStore'

// Base verified doctors across Pakistan available on the platform
export const BASE_HOSPITAL_DOCTORS: Doctor[] = [
  // Islamabad & Rawalpindi
  {
    id: 'doc-1',
    name: 'Dr. Ali Khan',
    hospitalName: 'Shifa International Hospital',
    city: 'Islamabad',
    practiceType: 'Hospital',
    specialty: 'Cardiologist',
    department: 'Cardiology',
    qualification: 'MBBS, FCPS (Cardiology), FACC',
    feePkr: 2500,
    rating: 4.9,
    availableToday: true,
    room: 'Room 204, OPD Block',
    experienceYrs: 14,
  },
  {
    id: 'doc-2',
    name: 'Dr. Sara Fatima',
    hospitalName: 'Ali Medical Centre & Private Clinic',
    city: 'Islamabad',
    practiceType: 'Personal Private Clinic',
    specialty: 'Pulmonologist',
    department: 'Pulmonology',
    qualification: 'MBBS, MRCP (UK), FCPS',
    feePkr: 2200,
    rating: 4.8,
    availableToday: true,
    room: 'Suite 108, F-8 Markaz',
    experienceYrs: 11,
  },
  {
    id: 'doc-3',
    name: 'Dr. Usman Tariq',
    hospitalName: 'PIMS Hospital & Tariq Family Clinic',
    city: 'Islamabad',
    practiceType: 'Personal Private Clinic',
    specialty: 'General Physician',
    department: 'General Medicine',
    qualification: 'MBBS, MCPS, MD (Internal Med)',
    feePkr: 1800,
    rating: 4.7,
    availableToday: true,
    room: 'Clinic Room 102, G-9',
    experienceYrs: 16,
  },
  {
    id: 'doc-4',
    name: 'Dr. Ayesha Noor',
    hospitalName: 'Maroof International Hospital',
    city: 'Islamabad',
    practiceType: 'Hospital',
    specialty: 'Pediatrician',
    department: 'Pediatrics',
    qualification: 'MBBS, DCH, FCPS (Pediatrics)',
    feePkr: 2000,
    rating: 4.9,
    availableToday: false,
    room: 'Room 210, 2nd Floor',
    experienceYrs: 12,
  },
  {
    id: 'doc-5',
    name: 'Dr. Kamran Bashir',
    hospitalName: 'Rawalpindi Institute of Cardiology (RIC)',
    city: 'Rawalpindi',
    practiceType: 'Hospital',
    specialty: 'Cardiologist',
    department: 'Cardiology',
    qualification: 'MBBS, FCPS, MS Cardiology',
    feePkr: 2400,
    rating: 4.9,
    availableToday: true,
    room: 'Room 12, Cardiac OPD',
    experienceYrs: 15,
  },
  {
    id: 'doc-6',
    name: 'Dr. Tariq Mehmood',
    hospitalName: 'Holy Family Hospital & Private Practice',
    city: 'Rawalpindi',
    practiceType: 'Personal Private Clinic',
    specialty: 'Orthopedic Surgeon',
    department: 'Orthopedics',
    qualification: 'MBBS, MS (Ortho), Fellowship Arthroscopy',
    feePkr: 2500,
    rating: 4.8,
    availableToday: true,
    room: 'Room 305, Saidpur Road Clinic',
    experienceYrs: 18,
  },

  // Lahore & Punjab
  {
    id: 'doc-7',
    name: 'Dr. Bilal Asif',
    hospitalName: 'Punjab Institute of Cardiology (PIC)',
    city: 'Lahore',
    practiceType: 'Hospital',
    specialty: 'Cardiologist',
    department: 'Cardiology',
    qualification: 'MBBS, FCPS (Cardiology), FSCAI',
    feePkr: 3000,
    rating: 5.0,
    availableToday: true,
    room: 'Consultant Clinic Suite 4, Jail Road',
    experienceYrs: 19,
  },
  {
    id: 'doc-8',
    name: 'Dr. Zainab Malik',
    hospitalName: 'Doctors Hospital & Medical Center',
    city: 'Lahore',
    practiceType: 'Hospital',
    specialty: 'Neurologist',
    department: 'Neurology',
    qualification: 'MBBS, FCPS (Neurology)',
    feePkr: 3000,
    rating: 4.9,
    availableToday: true,
    room: 'Room 312, Johar Town',
    experienceYrs: 15,
  },
  {
    id: 'doc-9',
    name: 'Dr. Hamza Farooq',
    hospitalName: 'Shaukat Khanum Memorial Cancer Hospital',
    city: 'Lahore',
    practiceType: 'Hospital',
    specialty: 'Oncologist',
    department: 'Oncology',
    qualification: 'MBBS, FRCP (Oncology), Diplomate ABIM',
    feePkr: 3500,
    rating: 4.9,
    availableToday: true,
    room: 'OPD Suite 208',
    experienceYrs: 17,
  },
  {
    id: 'doc-10',
    name: 'Dr. Asad Rauf',
    hospitalName: 'Nishtar Hospital & Rauf Executive Clinic',
    city: 'Multan',
    practiceType: 'Personal Private Clinic',
    specialty: 'General Physician',
    department: 'General Medicine',
    qualification: 'MBBS, FCPS (Internal Medicine)',
    feePkr: 1800,
    rating: 4.8,
    availableToday: true,
    room: 'Nishtar Road Executive Clinic',
    experienceYrs: 13,
  },
  {
    id: 'doc-11',
    name: 'Dr. Shahbaz Ahmed',
    hospitalName: 'Allied Hospital & Faisalabad Medical Practice',
    city: 'Faisalabad',
    practiceType: 'Personal Private Clinic',
    specialty: 'General Physician',
    department: 'General Medicine',
    qualification: 'MBBS, MCPS (Medicine)',
    feePkr: 1500,
    rating: 4.7,
    availableToday: true,
    room: 'Jail Road Clinic Suite 5',
    experienceYrs: 12,
  },

  // Karachi & Sindh
  {
    id: 'doc-12',
    name: 'Dr. Farhan Siddiqui',
    hospitalName: 'Tabba Heart Institute & South City Clinic',
    city: 'Karachi',
    practiceType: 'Personal Private Clinic',
    specialty: 'Cardiologist',
    department: 'Cardiology',
    qualification: 'MBBS, Diplomate American Board (Cardiology)',
    feePkr: 3200,
    rating: 5.0,
    availableToday: true,
    room: 'Clifton Medical Complex, Suite 301',
    experienceYrs: 20,
  },
  {
    id: 'doc-13',
    name: 'Dr. Mahnoor Javed',
    hospitalName: 'Aga Khan University Hospital (AKUH)',
    city: 'Karachi',
    practiceType: 'Hospital',
    specialty: 'Gynecologist',
    department: 'Gynecology',
    qualification: 'MBBS, MRCOG (London), FCPS',
    feePkr: 2800,
    rating: 4.9,
    availableToday: true,
    room: 'Stadium Road Consulting Clinic 4',
    experienceYrs: 14,
  },
  {
    id: 'doc-14',
    name: 'Dr. Murtaza Shah',
    hospitalName: 'Liaquat National Hospital',
    city: 'Karachi',
    practiceType: 'Hospital',
    specialty: 'Dermatologist',
    department: 'Dermatology',
    qualification: 'MBBS, MCPS (Dermatology)',
    feePkr: 2200,
    rating: 4.7,
    availableToday: false,
    room: 'National Stadium Road Clinic 11',
    experienceYrs: 10,
  },

  // Khyber Pakhtunkhwa & Balochistan
  {
    id: 'doc-15',
    name: 'Dr. Imran Afridi',
    hospitalName: 'Northwest General Hospital & Research Centre',
    city: 'Peshawar',
    practiceType: 'Hospital',
    specialty: 'Cardiologist',
    department: 'Cardiology',
    qualification: 'MBBS, FCPS (Cardiology)',
    feePkr: 2500,
    rating: 4.8,
    availableToday: true,
    room: 'Hayatabad Phase 5 Consulting Suite',
    experienceYrs: 16,
  },
  {
    id: 'doc-16',
    name: 'Dr. Gul Rukh',
    hospitalName: 'Lady Reading Hospital (LRH) & Children Clinic',
    city: 'Peshawar',
    practiceType: 'Personal Private Clinic',
    specialty: 'Pediatrician',
    department: 'Pediatrics',
    qualification: 'MBBS, DCH, FCPS',
    feePkr: 2000,
    rating: 4.9,
    availableToday: true,
    room: 'LRH Gate 2 Private Clinic',
    experienceYrs: 11,
  },
  {
    id: 'doc-17',
    name: 'Dr. Jameel Mengal',
    hospitalName: 'Bolan Medical Complex & Mengal Clinic',
    city: 'Quetta',
    practiceType: 'Personal Private Clinic',
    specialty: 'General Physician',
    department: 'General Medicine',
    qualification: 'MBBS, FCPS (Medicine)',
    feePkr: 1600,
    rating: 4.8,
    availableToday: true,
    room: 'Brewery Road Clinic 3',
    experienceYrs: 14,
  },
]

export const CITIES_OF_PAKISTAN = [
  'All Cities',
  'Islamabad',
  'Rawalpindi',
  'Lahore',
  'Karachi',
  'Peshawar',
  'Multan',
  'Faisalabad',
  'Quetta',
]

/**
 * Infer city from hospital or clinic name.
 */
export const inferCityFromHospital = (hospitalName?: string): string => {
  if (!hospitalName) return 'Islamabad'
  const lower = hospitalName.toLowerCase()
  if (lower.includes('lahore')) return 'Lahore'
  if (lower.includes('karachi')) return 'Karachi'
  if (lower.includes('rawalpindi')) return 'Rawalpindi'
  if (lower.includes('peshawar')) return 'Peshawar'
  if (lower.includes('multan')) return 'Multan'
  if (lower.includes('faisalabad')) return 'Faisalabad'
  if (lower.includes('quetta')) return 'Quetta'
  if (lower.includes('islamabad')) return 'Islamabad'
  return 'Islamabad'
}

/**
 * Retrieve all doctors available on the platform, seamlessly combining
 * verified clinical staff with newly registered doctors from the website.
 */
export const getAllPlatformDoctors = (): Doctor[] => {
  const registeredAccounts = getRegisteredAccounts()
  const registeredDoctors = registeredAccounts.filter((a) => a.role === 'doctor')

  const dynamicDoctors: Doctor[] = registeredDoctors.map((docAcc) => {
    const existing = BASE_HOSPITAL_DOCTORS.find(
      (b) => b.id === docAcc.id || b.name.toLowerCase() === docAcc.name.toLowerCase()
    )
    if (existing) {
      return {
        ...existing,
        hospitalName: docAcc.hospitalName || existing.hospitalName,
        city: inferCityFromHospital(docAcc.hospitalName || existing.hospitalName),
      }
    }

    const hosp = docAcc.hospitalName || 'Independent Medical Practice'
    const isClinic = hosp.toLowerCase().includes('clinic') || hosp.toLowerCase().includes('practice')

    return {
      id: docAcc.id,
      name: docAcc.name,
      hospitalName: hosp,
      city: inferCityFromHospital(hosp),
      practiceType: isClinic ? 'Personal Private Clinic' : 'Hospital',
      specialty: docAcc.department || 'General Medicine',
      department: docAcc.department || 'General Medicine',
      qualification: docAcc.pmdcLicense ? `MBBS, PMDC #${docAcc.pmdcLicense}` : 'MBBS, Certified Consultant',
      feePkr: 2000,
      rating: 5.0,
      availableToday: true,
      room: 'Private Clinic Room 1',
      experienceYrs: 8,
    }
  })

  // Combine base doctors and newly created doctors without duplicates
  const allMap = new Map<string, Doctor>()
  BASE_HOSPITAL_DOCTORS.forEach((d) => allMap.set(d.id, d))
  dynamicDoctors.forEach((d) => allMap.set(d.id, d))

  return Array.from(allMap.values())
}
