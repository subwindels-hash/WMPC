/**
 * WMPC Health education library — original, general-information articles.
 * Education only: nothing here diagnoses, treats or replaces a clinician,
 * and every article says so. Content is reviewed copy served by the API so
 * wording can be corrected centrally without a frontend release.
 */

export interface HealthArticle {
  slug: string;
  title: string;
  summary: string;
  readMinutes: number;
  sections: Array<{ heading: string; body: string }>;
  whenToSeekCare: string;
}

export const HEALTH_ARTICLES: HealthArticle[] = [
  {
    slug: 'understanding-your-prescription',
    title: 'Understanding your prescription',
    summary: 'What each part of a prescription means, why pharmacists review it, and how refills work on WMPC.',
    readMinutes: 4,
    sections: [
      { heading: 'What a prescription contains', body: 'A valid prescription identifies the patient, the prescriber (including their licence or registration number), the medicine name, strength, dose, frequency, quantity and the date it was issued. WMPC requires these details so the dispensing pharmacy can verify the instruction is genuine and appropriate to dispense against.' },
      { heading: 'Why a pharmacist reviews it', body: 'Before dispensing, a licensed pharmacist checks the medicine, dose and duration, looks for interactions or duplications they are made aware of, and confirms the prescription is in date. This review is a legal and safety requirement — WMPC checkout cannot skip it, and an order can be paused or declined by the pharmacist.' },
      { heading: 'Refills and repeats', body: 'Some prescriptions authorise repeats; others are single-use. When a repeat is not authorised, you will need a new prescription from your prescriber. Keep your prescription reference from "My prescriptions" — it is the opaque reference the pharmacy uses, and no clinical detail is ever placed in a URL.' },
    ],
    whenToSeekCare: 'Contact your prescriber or pharmacist promptly if your medicine looks different from usual, the label does not match your prescription, or you feel unwell after starting it.',
  },
  {
    slug: 'blood-pressure-basics',
    title: 'Blood pressure: the basics',
    summary: 'What the two numbers mean, why hypertension is called a silent condition, and how monitoring works.',
    readMinutes: 4,
    sections: [
      { heading: 'Reading the numbers', body: 'Blood pressure is written as two numbers, such as 120/80 mmHg. The first (systolic) is the pressure when the heart beats; the second (diastolic) is the pressure when the heart rests between beats. A single reading does not diagnose anything — clinicians look at repeated measurements over time.' },
      { heading: 'Why it matters', body: 'Persistently high blood pressure (hypertension) usually causes no symptoms, yet over years it raises the risk of stroke, heart and kidney disease. That is why routine checks — at a clinic, pharmacy screening or a booked WMPC screening service — are worthwhile even when you feel well.' },
      { heading: 'Measuring well', body: 'For a reliable reading: rest five minutes first, sit with feet flat and arm supported at heart level, use the correct cuff size, and avoid caffeine, smoking and exercise for 30 minutes beforehand. Home readings should be discussed with a clinician, not self-interpreted.' },
    ],
    whenToSeekCare: 'Seek urgent care for very high readings accompanied by chest pain, breathlessness, vision changes or severe headache. Book a consultation to discuss persistently raised readings.',
  },
  {
    slug: 'living-with-diabetes',
    title: 'Living with diabetes: everyday foundations',
    summary: 'General information on monitoring, food, activity and foot care for people already diagnosed with diabetes.',
    readMinutes: 5,
    sections: [
      { heading: 'Know your numbers', body: 'People with diabetes commonly track blood glucose, and many also track HbA1c (an average over roughly three months), blood pressure and cholesterol. Your clinician sets your personal targets — population ranges in articles are not a substitute for your care plan.' },
      { heading: 'Food and activity', body: 'Regular meals with fibre-rich foods, vegetables and controlled portions of refined carbohydrates help steady glucose. Regular physical activity improves insulin sensitivity; build up gradually and follow your clinician\'s advice, especially if you use insulin or medicines that can cause low blood sugar.' },
      { heading: 'Feet, eyes and kidneys', body: 'Diabetes can affect circulation and sensation in the feet, vision, and kidney function. Daily foot checks, annual eye screening and regular kidney tests are standard parts of care — ask your provider what schedule applies to you.' },
    ],
    whenToSeekCare: 'Seek prompt care for foot wounds that do not heal, sudden vision changes, or symptoms of very low or very high blood sugar that you cannot correct following your care plan.',
  },
  {
    slug: 'antibiotics-and-resistance',
    title: 'Antibiotics and antimicrobial resistance',
    summary: 'Why antibiotics do not treat colds, why courses are prescribed the way they are, and how resistance develops.',
    readMinutes: 4,
    sections: [
      { heading: 'What antibiotics do', body: 'Antibiotics treat bacterial infections. They do not work against viruses, which cause most colds, flu and sore throats. Using them when they cannot help exposes you to side effects without benefit.' },
      { heading: 'How resistance develops', body: 'When antibiotics are overused or misused, bacteria that survive can multiply and become harder to treat. Resistant infections may need stronger, more expensive medicines — or may not respond at all. This is why WMPC only supplies antibiotics against a valid prescription reviewed by a pharmacist.' },
      { heading: 'Using them well', body: 'Take antibiotics exactly as prescribed, at the times directed, and tell your prescriber or pharmacist about allergies and other medicines you take. Never share antibiotics or keep leftovers for a future illness.' },
    ],
    whenToSeekCare: 'Seek care if symptoms worsen after 48–72 hours on an antibiotic, you develop a rash, swelling or difficulty breathing, or fever returns after improving.',
  },
  {
    slug: 'vaccination-essentials',
    title: 'Vaccination essentials',
    summary: 'How vaccines work, why schedules differ by age and country, and what to expect afterwards.',
    readMinutes: 4,
    sections: [
      { heading: 'How vaccines work', body: 'Vaccines present the immune system with a harmless form or part of a germ so it can learn to respond. If the real germ appears later, the immune system reacts faster and illness is prevented or made milder.' },
      { heading: 'Schedules', body: 'Recommended vaccines and timing differ by age, health condition, occupation and country programme. WMPC vaccination services are delivered by verified providers following the schedule that applies where you live; the provider confirms eligibility before administering anything.' },
      { heading: 'After vaccination', body: 'Mild pain at the injection site, low fever or tiredness for a day or two are common. Providers observe you briefly afterwards because serious allergic reactions, while rare, usually appear quickly and are treatable on site.' },
    ],
    whenToSeekCare: 'Seek urgent care for difficulty breathing, swelling of the lips or tongue, widespread hives or collapse after a vaccination — and tell the vaccination provider immediately if you are still on site.',
  },
  {
    slug: 'preparing-for-telehealth',
    title: 'Preparing for a virtual (telehealth) consultation',
    summary: 'How to get the most from a video or message consultation, and when in-person care is the better choice.',
    readMinutes: 3,
    sections: [
      { heading: 'Before the visit', body: 'Write down your symptoms and when they started, list your medicines and allergies, and have recent readings (temperature, blood pressure, glucose) if you have them. Test your camera, microphone and connection, and choose a private, quiet space.' },
      { heading: 'During the visit', body: 'Be specific about what you feel and what worries you most. The professional may ask you to show an affected area on camera or take a simple measurement. They will tell you honestly if your situation needs an in-person examination instead.' },
      { heading: 'When telehealth is not enough', body: 'Emergencies, conditions needing a physical examination, and some controlled treatments cannot be handled virtually. On WMPC, virtual services are only offered where the country policy explicitly enables telehealth, and providers can convert a booking to in-person referral when needed.' },
    ],
    whenToSeekCare: 'For chest pain, severe breathlessness, stroke symptoms, heavy bleeding or thoughts of harming yourself, call your local emergency number immediately rather than booking a virtual visit.',
  },
  {
    slug: 'storing-medicines-safely',
    title: 'Storing medicines safely at home',
    summary: 'Temperature, children, expiry dates and safe disposal — the household rules that keep medicines effective and safe.',
    readMinutes: 3,
    sections: [
      { heading: 'Temperature and light', body: 'Most medicines keep best in a cool, dry place away from sunlight — a bedroom drawer beats a steamy bathroom cabinet. Medicines marked for refrigeration (cold-chain items on WMPC say so) must stay in the fridge, never the freezer unless the label says so.' },
      { heading: 'Children and expiry', body: 'Store medicines locked or out of reach and sight of children, in their original containers with labels intact. Check expiry dates regularly: expired medicines may not work and some become unsafe. WMPC lists the nearest batch expiry before you buy.' },
      { heading: 'Disposal', body: 'Do not pour medicines into drains or throw loose tablets in household waste where local guidance says otherwise. Ask your pharmacy about medicine take-back or disposal arrangements in your area.' },
    ],
    whenToSeekCare: 'If a child swallows a medicine not meant for them, contact your local poison service or emergency number immediately and keep the container to show responders.',
  },
  {
    slug: 'mental-health-support',
    title: 'Finding mental-health support',
    summary: 'The kinds of professional support available, what to expect at a first appointment, and where urgent help fits.',
    readMinutes: 4,
    sections: [
      { heading: 'Kinds of support', body: 'Support ranges from counselling and structured talking therapies to psychiatric assessment and, where a licensed clinician judges it appropriate, medication. On WMPC these are offered by verified clinics and professionals — WMPC itself does not provide therapy.' },
      { heading: 'The first appointment', body: 'A first session usually covers what you are experiencing, how it affects daily life, your history and what you hope to change. You can ask about the professional\'s qualifications, approach, fees and how information is kept confidential before you commit.' },
      { heading: 'Between appointments', body: 'Regular sleep, activity, connection with trusted people and limiting alcohol all support mental wellbeing, but they complement rather than replace professional care when symptoms persist or worsen.' },
    ],
    whenToSeekCare: 'If you feel you may act on thoughts of harming yourself, call your local emergency number or go to the nearest hospital now. You deserve immediate, in-person support.',
  },
];

export function listHealthArticles() {
  return HEALTH_ARTICLES.map(({ slug, title, summary, readMinutes }) => ({ slug, title, summary, readMinutes }));
}

export function getHealthArticle(slug: string) {
  return HEALTH_ARTICLES.find((a) => a.slug === slug) ?? null;
}
