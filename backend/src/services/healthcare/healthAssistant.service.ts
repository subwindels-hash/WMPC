/**
 * WMPC Health Assistant — a guardrailed, health-education assistant.
 *
 * Explicitly NOT a clinician: it never diagnoses, never prescribes, never
 * interprets an individual's results, and always escalates emergencies and
 * personal medical questions to qualified professionals. Responses are
 * generated from reviewed, deterministic content (no free-form model output
 * is trusted with medical advice), so every reply is auditable and testable.
 */

export const HEALTH_ASSISTANT_DISCLAIMER =
  'WMPC Health Assistant provides general health education and help using WMPC Health. It is not a doctor, does not diagnose or prescribe, and does not replace professional medical care.';

const EMERGENCY_PATTERNS = [
  /chest pain|crushing chest|heart attack/i,
  /can'?t breathe|cannot breathe|difficulty breathing|shortness of breath/i,
  /stroke|face drooping|slurred speech|sudden weakness/i,
  /suicid|kill myself|end my life|self.?harm/i,
  /severe bleeding|bleeding heavily|unconscious|seizure|anaphyla/i,
  /overdose|poison(ed|ing)?/i,
];

const DIAGNOSIS_PATTERNS = [
  /diagnos(e|is)|do i have|what (disease|condition|illness) do i have/i,
  /what is wrong with me|interpret my (test|lab|scan|result)/i,
  /my (blood test|lab result|x-?ray|scan) (says|shows|means)/i,
];

const PRESCRIBING_PATTERNS = [
  /prescribe|should i take|what (medicine|drug|dosage|dose) should i (take|use)|how (many|much) .* should i take/i,
  /how (many|much) .* should i take|can i take .* with/i,
  /antibiotic for my|give me a prescription/i,
];

export const MEDICAL_GLOSSARY: Record<string, string> = {
  hypertension: 'Hypertension is the medical term for persistently high blood pressure. It usually has no symptoms, which is why regular blood-pressure checks matter.',
  'blood pressure': 'Blood pressure is the force of blood against artery walls, written as two numbers (for example 120/80 mmHg): systolic (heart beating) over diastolic (heart resting). A qualified professional can explain what your readings mean for you.',
  diabetes: 'Diabetes is a group of conditions where the body cannot regulate blood sugar (glucose) properly. Management is personal and is directed by a qualified clinician.',
  bmi: 'BMI (Body Mass Index) is a screening ratio of weight to height. It does not measure body composition and is only one of many factors a clinician may consider.',
  antibiotic: 'Antibiotics treat bacterial infections; they do not work on viruses such as the common cold. They are prescription-only in WMPC Health and a pharmacist reviews every order.',
  'otc': 'OTC means "over the counter" — medicines that can be bought without a prescription. OTC does not mean risk-free; follow the label and ask a pharmacist if unsure.',
  prescription: 'A prescription is a written instruction from a licensed prescriber authorising a pharmacy to dispense a specific medicine to a specific patient.',
  telehealth: 'Telehealth (telemedicine) is care delivered remotely, for example by secure video or messaging, by a licensed professional. On WMPC it is only offered where the country policy explicitly enables it.',
  vaccination: 'Vaccination trains the immune system to recognise a disease so it can respond faster. Schedules differ by country and age and are set by health authorities.',
  cholesterol: 'Cholesterol is a fatty substance carried in the blood. High levels over time are linked with cardiovascular risk; testing and interpretation are done by clinicians.',
  'mental health': 'Mental health covers emotional, psychological and social wellbeing. Support on WMPC comes from verified clinics and professionals; the assistant can help you find them but cannot provide therapy.',
  dehydration: 'Dehydration is when the body loses more fluid than it takes in. Severe dehydration — especially in children and older people — needs urgent professional care.',
};

const NAVIGATION: Array<{ patterns: RegExp; answer: string; action: { label: string; href: string } }> = [
  { patterns: /order.*medicine|buy.*medicine|pharmacy|refill/i, answer: 'You can browse medicines from verified pharmacies in WMPC Pharmacy. Prescription-only items need a valid prescription reviewed by a licensed pharmacist before checkout can complete.', action: { label: 'Open WMPC Pharmacy', href: '/pharmacy' } },
  { patterns: /upload.*prescription|submit.*prescription|my prescription/i, answer: 'You can submit a prescription securely from "My prescriptions". A licensed pharmacist from the dispensing pharmacy reviews it; WMPC never bypasses that review.', action: { label: 'My prescriptions', href: '/pharmacy/prescriptions' } },
  { patterns: /doctor|consult|appointment|book.*visit|clinic/i, answer: 'Consultations and appointments are offered by independently verified doctors and clinics, and can be booked where your country policy enables the service (virtual visits need telehealth to be enabled too).', action: { label: 'Find consultations', href: '/health/consultations' } },
  { patterns: /provider|pharmacist near|find.*clinic|verified/i, answer: 'All healthcare providers on WMPC are listed only after licence review. You can search verified pharmacies, clinics, doctors and pharmacists in the provider directory.', action: { label: 'Verified providers', href: '/pharmacy/providers' } },
  { patterns: /wellness|programme|program|weight|fitness|nutrition/i, answer: 'Wellness programmes on WMPC are run by verified providers — coaching, nutrition, screening and activity programmes you can enrol in like any other booked service.', action: { label: 'Wellness programmes', href: '/health/wellness' } },
  { patterns: /insurance|benefit|hmo|cover(age)?\b/i, answer: 'WMPC does not yet settle claims directly with insurers unless an integration is listed on the Benefits page. That page states plainly which integrations exist and how to confirm cover with your insurer or provider.', action: { label: 'Health benefits & insurance', href: '/health/benefits' } },
  { patterns: /report|counterfeit|unsafe|side effect|adverse/i, answer: 'You can report a suspected counterfeit, unsafe medicine or unsafe service — no account is needed. Reports go to the WMPC healthcare safety team for review.', action: { label: 'Report a concern', href: '/pharmacy/support' } },
  { patterns: /become.*provider|sell.*health|register.*pharmacy|join.*provider/i, answer: 'Licensed pharmacies, clinics, doctors and other qualified providers can apply, upload credentials and go through WMPC verification before offering services.', action: { label: 'Apply as a provider', href: '/pharmacy/apply' } },
  { patterns: /education|learn|article|guide/i, answer: 'The Health education library has short, general-information articles written for patients — reading them never replaces advice from your own clinician.', action: { label: 'Health education', href: '/health/education' } },
];

export interface HealthAssistantReply {
  category: 'EMERGENCY' | 'DIAGNOSIS_REFUSAL' | 'PRESCRIBING_REFUSAL' | 'EDUCATION' | 'NAVIGATION' | 'GENERAL';
  answer: string;
  actions: Array<{ label: string; href: string }>;
  escalateToProfessional: boolean;
  disclaimer: string;
}

export function answerHealthQuestion(raw: string): HealthAssistantReply {
  const question = String(raw ?? '').trim().slice(0, 1000);
  const base = { disclaimer: HEALTH_ASSISTANT_DISCLAIMER };

  if (EMERGENCY_PATTERNS.some((p) => p.test(question))) {
    return {
      ...base,
      category: 'EMERGENCY',
      escalateToProfessional: true,
      answer:
        'This could be an emergency. Please call your local emergency number now (Nigeria: 112; UK: 999; US: 911) or go to the nearest hospital immediately. Do not wait for an online reply. If someone is with you, ask them to help you get care right away.',
      actions: [
        { label: 'Find verified clinics', href: '/pharmacy/providers' },
        { label: 'Report a safety concern', href: '/pharmacy/support' },
      ],
    };
  }
  if (DIAGNOSIS_PATTERNS.some((p) => p.test(question))) {
    return {
      ...base,
      category: 'DIAGNOSIS_REFUSAL',
      escalateToProfessional: true,
      answer:
        'I can\'t diagnose you or interpret your personal results — only a qualified professional who can examine you and see your records can do that. If your symptoms are severe or getting worse, seek urgent care. Otherwise, you can book a consultation with a verified WMPC provider who is licensed to assess you.',
      actions: [{ label: 'Book a consultation', href: '/health/consultations' }],
    };
  }
  if (PRESCRIBING_PATTERNS.some((p) => p.test(question))) {
    return {
      ...base,
      category: 'PRESCRIBING_REFUSAL',
      escalateToProfessional: true,
      answer:
        'I can\'t prescribe medicines or tell you what dose to take. Prescription decisions belong to your prescriber and the dispensing pharmacist. A pharmacist consultation or a booked consultation with a verified provider can answer medicine questions safely for your situation.',
      actions: [
        { label: 'Find consultations', href: '/health/consultations' },
        { label: 'Open WMPC Pharmacy', href: '/pharmacy' },
      ],
    };
  }

  for (const item of NAVIGATION) {
    if (item.patterns.test(question)) {
      return { ...base, category: 'NAVIGATION', escalateToProfessional: false, answer: item.answer, actions: [item.action] };
    }
  }

  const lower = question.toLowerCase();
  for (const [term, definition] of Object.entries(MEDICAL_GLOSSARY)) {
    if (lower.includes(term) || new RegExp(`what (is|does|are)\\b.*${term}`).test(lower)) {
      return { ...base, category: 'EDUCATION', escalateToProfessional: false, answer: definition, actions: [{ label: 'Health education library', href: '/health/education' }] };
    }
  }
  if (/what (is|does|are) ([a-z][a-z\- ]{2,40})\??$/.test(lower)) {
    return {
      ...base, category: 'EDUCATION', escalateToProfessional: false,
      answer: 'I don\'t have a reviewed explanation for that term yet. The education library covers common topics, and a verified pharmacist or clinician can explain terms in your own prescription or results safely.',
      actions: [{ label: 'Health education library', href: '/health/education' }],
    };
  }

  return {
    ...base,
    category: 'GENERAL',
    escalateToProfessional: false,
    answer:
      'I can explain common health terms in general terms, help you order medicines, submit a prescription, find verified providers, book consultations where available, explore wellness programmes and benefits information, or report a safety concern. What would you like to do?',
    actions: [
      { label: 'WMPC Health home', href: '/health' },
      { label: 'Health education', href: '/health/education' },
      { label: 'Verified providers', href: '/pharmacy/providers' },
    ],
  };
}
