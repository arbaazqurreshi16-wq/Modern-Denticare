/**
 * SINGLE SOURCE OF TRUTH for every clinic fact, list and photo on the website.
 * Edit this file only; pages and components read from it.

 */

/* ---------- Types ---------- */

export type Day =
  | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";

/** 24-hour "HH:MM". Use `null` for a closed day. */
export type OpeningHours = Record<Day, { open: string; close: string } | null>;

export interface Photo {
  /** Path under /public, for example "/images/clinic-1.jpg". */
  src: string;
  alt: string;
}

export interface Location {
  id: string;
  name: string;
  addressLines: string[];
  city: string;
  district: string;
  state: string;
  postalCode: string;
  /** Text used for the Google Maps link and embedded map. */
  mapQuery: string;
  /** Google Maps place ID, so links open the clinic listing. */
  googlePlaceId?: string;
  hours: OpeningHours;
}

export type CategoryId = "prevention" | "repair" | "replace" | "cosmetic";

/** A statement about the clinic. While `confirmed` is false it is tagged on screen. */
export interface Claim {
  icon: "dentist" | "hygiene" | "transparent" | "equipment" | "comfort" | "firstVisit";
  title: string;
  text: string;
  confirmed: boolean;
}

export interface Service {
  category: CategoryId;
  slug: string;
  name: string;
  icon: "checkup" | "filling" | "rootCanal" | "extraction" | "gum" | "crown" | "denture" | "implant" | "whitening";
  summary: string;
  /** What the procedure or visit involves. */
  overview: string;
  /** Who the treatment can help. */
  signs: string[];
  before: string[];
  duration: string;
  faqs: Faq[];
  steps: { title: string; detail: string }[];
  aftercare: string[];
  callUs: string[];
  photo: Photo;
  sources: { label: string; url: string }[];
}

export interface Doctor {
  id: string;
  name: string;
  role: string;
  qualifications: string;
  registrationNumber: string;
  bio: string;
  languages: string[];
}

export interface Faq { question: string; answer: string }

export interface Testimonial {
  id: string;
  quote: string;
  attribution: string;
  /** Samples are labelled on screen. Set false only for real feedback used with consent. */
  isSample: boolean;
}

/* ---------- Basics and contact ---------- */

export const clinic = {
  name: "Modern Denticare",
  type: "Dental Clinic",
  tagline: "Creating Beautiful smile since 1981",
  description:
    "Modern Denticare is a dental clinic in Rushi Nagar, Rajpardi (Bharuch). Check-ups, fillings, root canal treatment, extractions and more, explained in plain language.",
  /** The live web address, used for the sitemap and link previews. */
  siteUrl: "https://moderndenticare.in",
} as const;

export const contact = {
  /** Digits only, without country code. */
  phone: "9825475586",
  whatsapp: "9825475586",
  countryCode: "91",
  whatsappGreeting: "Hello Modern Denticare, I would like to book an appointment.",
};

/**
 * Social media. Put the clinic's Instagram name here (for example "yourclinicname", "@yourclinicname"
 * or the full profile address). While it is empty, no Instagram link is shown anywhere.
 */
export const social = {
  instagram: "modern_denticare",
};

/**
 * Tax registration, printed on bills. Leave empty unless the clinic is registered for GST:
 * while it is empty, no tax can be added to an invoice.
 */
export const taxDetails = {
  gstin: "",
};

/* ---------- Locations and hours ---------- */

const standardDay = { open: "09:30", close: "17:30" };

export const locations: Location[] = [
  {
    id: "rajpardi",
    name: "Modern Denticare, Rajpardi",
    addressLines: ["Rushi Nagar, Near MS Infotech", "Rajpardi–Rajpipla Road"],
    city: "Rajpardi",
    district: "Bharuch",
    state: "Gujarat",
    postalCode: "393145",
    mapQuery: "Modern Denticare, Rushi Nagar, Rajpardi, Bharuch 393145",
    googlePlaceId: "ChIJu54RHib3XzkR66rEiOP3aFs",
    hours: {
      Monday: standardDay,
      Tuesday: standardDay,
      Wednesday: standardDay,
      Thursday: standardDay,
      Friday: standardDay,
      Saturday: standardDay,
      Sunday: null,
    },
  },
];

export const timeZone = "Asia/Kolkata";

/* ---------- Appointment requests ---------- */

export const booking = {
  /** How far ahead a patient can ask for a date. */
  maxDaysAhead: 90,
  /** Time-of-day choices, kept inside opening hours. 24-hour "HH:MM". */
  slots: [
    { id: "morning", label: "Morning", start: "09:30", end: "12:00" },
    { id: "midday", label: "Midday", start: "12:00", end: "15:00" },
    { id: "late", label: "Late afternoon", start: "15:00", end: "17:30" },
  ],
};

/* ---------- Doctors ---------- */

export const doctors: Doctor[] = [
  {
    id: "dr-fahimuddin-qurreshi",
    name: "Dr. Fahimuddin Qurreshi",
    role: "Dentist",
    qualifications: "BDS",
    registrationNumber: "B-985 (Gujarat State Dental Council)",
    bio: "Dr. Qurreshi looks after patients at Modern Denticare. The aim of every visit is to listen first, explain the options in everyday words, and agree on a plan together.",
    languages: ["Gujarati", "Hindi", "English"],
  },
];

/* ---------- Pictures (files in public/images) ---------- */

// The five clinic-*.jpg files are real photos of the clinic. Service pictures are still illustrations.
const image = (file: string, alt: string): Photo => ({ src: `/images/${file}`, alt });

export const photos = {
  // The clinic's profile picture (header and home page). Replace the file with a real photo and update this text.
  profile: image("clinic-profile.jpg", "The treatment room at Modern Denticare with a dental chair covered in green"),
  hero: image("clinic-3.jpg", "The Modern Denticare building and signboards seen from the road"),
  trust: image("clinic-4.jpg", "The Modern Denticare clinic entrance in Rajpardi, with its signboards"),
  about: image("clinic-2.jpg", "The waiting area with steel seats and a green wall"),
  contact: image("clinic-3.jpg", "The Modern Denticare building and signboards seen from the road"),
  booking: image("clinic-5.jpg", "The Modern Denticare signboard listing dentures, implants, braces, fillings, extraction, root canal, crowns and whitening"),
};

/** Real photos of the clinic, shown in the home page gallery. Blur or crop anything private before adding. */
export const gallery: Photo[] = [
  photos.profile, photos.trust, photos.about, photos.booking,
  photos.contact,
];

/* ---------- Services ---------- */

const nhs = { label: "NHS: Dental treatments", url: "https://www.nhs.uk/live-well/healthy-teeth-and-gums/dental-treatments/" };
const cc = (label: string, path: string) => ({ label: `Cleveland Clinic: ${label}`, url: `https://my.clevelandclinic.org/health/treatments/${path}` });

export const categories: { id: CategoryId; name: string; description: string }[] = [
  { id: "prevention", name: "Check-ups and gum care", description: "Find problems early and keep gums healthy." },
  { id: "repair", name: "Pain relief and tooth repair", description: "For toothache, decay and damaged teeth." },
  { id: "replace", name: "Crowns and missing teeth", description: "Protect weak teeth and fill gaps." },
  { id: "cosmetic", name: "Cosmetic care", description: "Changes to how your teeth look." },
];

// Remove any treatment the clinic stops offering.
export const services: Service[] = [
  {
    category: "prevention",
    slug: "check-up-and-cleaning",
    name: "Check-up and cleaning",
    icon: "checkup",
    summary: "A look at your teeth and gums, plus removal of plaque and hardened tartar.",
    overview: "A check-up looks for early signs of decay, gum disease and other mouth problems. Cleaning removes deposits that a toothbrush cannot.",
    duration: "Usually one visit of about 30 to 60 minutes. Many people are advised to return every six months.",
    before: ["Bring your medicine list and any old dental reports or X-rays", "Tell us about health conditions, allergies or pregnancy", "Note any pain, bleeding or sensitivity you want to ask about"],
    faqs: [
      { question: "Do I need a check-up if nothing hurts?", answer: "Yes. Some problems cause no pain early on, and a check-up can find them sooner." },
      { question: "Does cleaning hurt?", answer: "It should not. You may hear scraping or feel vibration. Tell us if you feel pain or sensitivity." },
      { question: "Will cleaning damage my teeth?", answer: "Professional scaling is meant to remove deposits, not tooth. Teeth can feel different or sensitive for a short time afterwards." },
    ],
    signs: ["It has been six months or more since your last visit", "Bleeding or swollen gums", "Bad breath that does not go away", "Stains or hard deposits on your teeth"],
    steps: [
      { title: "Talk and examine", detail: "We ask about your health and any worries, then check your teeth, gums and mouth." },
      { title: "X-rays if needed", detail: "These help find problems between teeth or under the gums." },
      { title: "Scaling", detail: "Plaque and tartar are removed with hand tools or a vibrating ultrasonic scaler. You may hear scraping." },
      { title: "Polishing", detail: "A soft rubber cup and polishing paste smooth the tooth surfaces." },
      { title: "Advice", detail: "We discuss brushing, cleaning between teeth, and when to come back." },
    ],
    aftercare: ["Brush twice a day with fluoride toothpaste", "Clean between your teeth daily", "Follow any advice about fluoride or sealants"],
    callUs: ["Gums keep bleeding", "A tooth feels loose", "You have toothache"],
    photo: image("check-up-and-cleaning.jpg", "Illustration of a tooth being examined with a dental mirror"),
    sources: [cc("Dental cleanings", "11187-dental-check-up"), nhs],
  },
  {
    category: "repair",
    slug: "tooth-fillings",
    name: "Tooth fillings",
    icon: "filling",
    summary: "Repairs a hole caused by decay, or a small chip or crack.",
    overview: "The decayed or damaged part of a tooth is cleaned away and the space is filled to restore its shape.",
    duration: "A direct filling usually takes one visit. A filling made in a laboratory usually takes two. Time depends on the size and number of fillings.",
    before: ["Tell us about allergies, health conditions and medicines", "Tell us if you are pregnant", "Ask which filling materials are suitable and what they cost"],
    faqs: [
      { question: "How long does a filling last?", answer: "It depends on the material, the size of the filling and daily care. Check-ups help spot wear." },
      { question: "Can I get a tooth-coloured filling?", answer: "Often, yes. Your dentist will advise what suits the tooth." },
      { question: "When can I eat?", answer: "It is safest to wait until numbness has worn off. Follow any specific advice from your dentist." },
    ],
    signs: ["Sensitivity to hot, cold or sweet food", "A visible hole or dark spot", "Food catching in one place", "Pain when biting"],
    steps: [
      { title: "Numbing", detail: "A local anaesthetic is used so the area does not hurt." },
      { title: "Removing decay", detail: "The damaged part of the tooth is cleared away." },
      { title: "Filling", detail: "The space is filled, often with tooth-coloured material." },
      { title: "Setting", detail: "Tooth-coloured resin is hardened with a special light." },
      { title: "Bite check", detail: "The filling is smoothed and your bite is checked." },
    ],
    aftercare: ["Wait for numbness to wear off before eating, so you do not bite your cheek", "Mild sensitivity is common and should settle within a week or two", "Ask us which pain relief is safe for you"],
    callUs: ["The filling breaks or falls out", "Strong or throbbing pain", "Swelling or fever"],
    photo: image("tooth-fillings.jpg", "Illustration of a tooth with a filling in its biting surface"),
    sources: [cc("Dental fillings", "17002-dental-fillings")],
  },
  {
    category: "repair",
    slug: "root-canal-treatment",
    name: "Root canal treatment",
    icon: "rootCanal",
    summary: "Treats infection inside a tooth so that the tooth can often be saved.",
    overview: "Infected or inflamed tissue inside the tooth is removed, the root canals are cleaned, and the tooth is sealed.",
    duration: "Often two or more visits, each about an hour or longer.",
    before: ["Tell us your medicines, allergies and health conditions", "Have a meal beforehand unless told otherwise", "Ask how many visits are expected and whether a crown may be needed"],
    faqs: [
      { question: "Will it hurt?", answer: "The area is numbed. Soreness afterwards is common. Tell us if you feel pain during treatment." },
      { question: "Can the tooth just be removed instead?", answer: "Removal can be an option. Your dentist can explain the benefits and drawbacks of each choice." },
      { question: "If the pain stops, can I skip the next visit?", answer: "No. Unfinished treatment can let infection return. Please complete all visits." },
    ],
    signs: ["Lingering pain from hot or cold", "Throbbing toothache", "Swelling or a pimple on the gum", "A tooth turning dark"],
    steps: [
      { title: "Assessment", detail: "We examine the tooth and take an X-ray." },
      { title: "Numbing and opening", detail: "The area is numbed and a small opening is made in the tooth." },
      { title: "Removing infection", detail: "The infected soft tissue (pulp) is removed and any abscess is drained." },
      { title: "Cleaning and shaping", detail: "The canals inside the root are cleaned and shaped. A temporary filling may be placed between visits." },
      { title: "Sealing", detail: "The tooth is filled and sealed. A crown may be advised to protect it." },
    ],
    aftercare: ["Numbness can last a few hours", "Soreness and swelling should gradually improve", "Avoid biting hard on the tooth until treatment is complete", "Attend every follow-up visit"],
    callUs: ["Pain or swelling that is getting worse or not settling", "Fever", "The temporary filling comes out"],
    photo: image("root-canal-treatment.jpg", "Illustration of a cut-away tooth showing the root canals being cleaned"),
    sources: [{ label: "NHS: Root canal treatment", url: "https://www.nhs.uk/tests-and-treatments/root-canal-treatment/what-happens/" }, nhs],
  },
  {
    category: "repair",
    slug: "tooth-extraction",
    name: "Tooth removal",
    icon: "extraction",
    summary: "Removal of a tooth that cannot be repaired or is causing problems, including some wisdom teeth.",
    overview: "The tooth is loosened and removed after the area is numbed. More complex cases may need a small surgical procedure.",
    duration: "About 30 to 60 minutes for a single tooth. Full healing takes weeks, sometimes months.",
    before: ["List all medicines, especially blood thinners. Do not stop any without medical advice", "Tell us about diabetes, heart disease, bleeding problems or pregnancy", "Eat beforehand unless told otherwise, and consider asking someone to come with you"],
    faqs: [
      { question: "When can I return to normal activities?", answer: "Many people can within two to three days. Healing of the socket takes longer." },
      { question: "Is some bleeding normal?", answer: "A little oozing in the first day can happen. Call if bleeding does not stop with firm pressure." },
      { question: "Should the missing tooth be replaced?", answer: "It depends on the tooth. Ask about a bridge, denture or implant." },
    ],
    signs: ["A badly broken or decayed tooth", "A very loose tooth", "A painful or stuck wisdom tooth"],
    steps: [
      { title: "Health check", detail: "Tell us about illnesses and medicines, especially blood thinners and diabetes." },
      { title: "Numbing", detail: "The tooth and nearby gum are numbed." },
      { title: "Removal", detail: "The tooth is gently loosened and lifted out. Some teeth need a small cut or removal in pieces." },
      { title: "Closing", detail: "The socket is cleaned. Stitches are sometimes used." },
    ],
    aftercare: ["Bite gently on folded gauze to control bleeding", "Eat soft food", "Do not smoke, use a straw, spit hard or touch the socket", "Take medicines exactly as advised"],
    callUs: ["Bleeding that does not stop", "Fever of 38°C (100.4°F) or higher", "Pus, or severe pain that medicine does not ease"],
    photo: image("tooth-extraction.jpg", "Illustration of a tooth being lifted out of the gum"),
    sources: [cc("Tooth extraction", "22120-tooth-extraction")],
  },
  {
    category: "prevention",
    slug: "gum-treatment",
    name: "Gum treatment (deep cleaning)",
    icon: "gum",
    summary: "Scaling and root planing cleans below the gum line to treat gum disease.",
    overview: "Deposits are removed from below the gum line and root surfaces are smoothed to help the gums heal.",
    duration: "About one to two hours in total, in one or two visits.",
    before: ["Tell us your medicines and health conditions, including diabetes", "Tell us if you smoke or use tobacco", "Mention any bleeding disorder or blood-thinning medicine"],
    faqs: [
      { question: "How is this different from a normal cleaning?", answer: "It reaches below the gum line and onto the roots, usually with the area numbed." },
      { question: "Is one treatment enough?", answer: "Gum disease often needs follow-up visits and careful daily cleaning." },
      { question: "Does tobacco matter?", answer: "Yes. Tobacco harms gum health and healing. Stopping helps." },
    ],
    signs: ["Gums that bleed when brushing", "Receding gums", "Loose teeth", "Persistent bad breath"],
    steps: [
      { title: "Gum measurement", detail: "We check the gaps between your gums and teeth." },
      { title: "Numbing", detail: "A local anaesthetic keeps you comfortable." },
      { title: "Scaling", detail: "Plaque and tartar are removed above and below the gum line." },
      { title: "Root planing", detail: "Root surfaces are smoothed so deposits are less likely to return." },
      { title: "Review", detail: "Medicine may be advised, and your gums are checked again later." },
    ],
    aftercare: ["Sore gums for a couple of days are common", "Some bleeding and sensitivity can happen while gums heal", "Keep cleaning gently every day"],
    callUs: ["Bleeding that does not stop", "Severe swelling", "Pain that medicine does not ease"],
    photo: image("gum-treatment.jpg", "Illustration of a scaler removing deposits below the gum line"),
    sources: [cc("Scaling and root planing", "23983-tooth-scaling-and-root-planing")],
  },
  {
    category: "replace",
    slug: "crowns-and-bridges",
    name: "Crowns and bridges",
    icon: "crown",
    summary: "A crown caps a weak tooth. A bridge fills a gap using the teeth on either side.",
    overview: "A crown covers one damaged tooth. A bridge replaces a missing tooth and is supported by neighbouring teeth.",
    duration: "Usually at least two visits, because the crown or bridge has to be made.",
    before: ["Any decay or gum disease may need treatment first", "Ask about materials, appearance, cost and number of visits", "Share your medicines and health conditions"],
    faqs: [
      { question: "Do healthy teeth need to be reshaped for a bridge?", answer: "For a traditional bridge, the supporting teeth are reshaped. Ask about other options." },
      { question: "What if the temporary crown comes off?", answer: "Keep it and contact the clinic soon." },
      { question: "Can a crowned tooth decay?", answer: "Yes, around its edges. Daily cleaning and check-ups remain important." },
    ],
    signs: ["A large filling or broken tooth", "A tooth after root canal treatment", "One or more missing teeth in a row"],
    steps: [
      { title: "Planning", detail: "We check the tooth and gums and discuss materials." },
      { title: "Preparing", detail: "The supporting tooth or teeth are reshaped." },
      { title: "Impression", detail: "A mould or scan is taken, and a temporary cover may be fitted." },
      { title: "Fitting", detail: "The finished crown or bridge is checked for fit and bite, then fixed in place." },
    ],
    aftercare: ["Be careful with sticky or very hard food while wearing a temporary", "Clean carefully around the edges and under a bridge", "Keep regular check-ups"],
    callUs: ["It feels loose or comes off", "Your bite feels high", "Pain or swelling"],
    photo: image("crowns-and-bridges.jpg", "Illustration of a crown being fitted over a prepared tooth"),
    sources: [nhs, cc("Restorative dentistry", "10924-dental-restorations")],
  },
  {
    category: "replace",
    slug: "dentures",
    name: "Dentures",
    icon: "denture",
    summary: "Removable false teeth that replace some or all missing teeth.",
    overview: "A removable appliance is made to fit your mouth and replace some or all missing teeth.",
    duration: "Several visits over a few weeks.",
    before: ["Bring any old denture", "Think about difficulties with chewing, speaking or appearance", "Loose or damaged teeth may need treatment first"],
    faqs: [
      { question: "How long does it take to get used to dentures?", answer: "It varies. Speaking and eating usually take some practice." },
      { question: "Should I wear them at night?", answer: "Dentists often advise removing them to rest the gums. Follow your dentist's advice." },
      { question: "What if a denture rubs?", answer: "Ask for an adjustment. Do not file or repair it yourself." },
    ],
    signs: ["Several or all teeth are missing", "Difficulty chewing", "An old denture that is loose or broken"],
    steps: [
      { title: "Discussion", detail: "We talk about full or partial dentures and check your mouth." },
      { title: "Impressions", detail: "Moulds and bite measurements are taken." },
      { title: "Trial", detail: "You may try a draft version so that shape and look can be adjusted." },
      { title: "Fitting", detail: "The finished denture is fitted, with later visits to ease sore spots." },
    ],
    aftercare: ["Clean dentures every day", "Start with soft food cut into small pieces", "Keep having mouth check-ups, even with no natural teeth"],
    callUs: ["Sore spots or ulcers", "A loose, cracked or broken denture"],
    photo: image("dentures.jpg", "Illustration of a full set of removable false teeth"),
    sources: [nhs, cc("Restorative dentistry", "10924-dental-restorations")],
  },
  {
    category: "replace",
    slug: "dental-implants",
    name: "Dental implants",
    icon: "implant",
    summary: "A small post placed in the jawbone to support a replacement tooth.",
    overview: "A post is placed in the jawbone. After healing, it supports a replacement tooth or denture.",
    duration: "Several visits. Healing commonly takes about 3 to 9 months.",
    before: ["An examination and X-rays or scans check your bone and gums", "Tell us about smoking, diabetes, bone conditions and all medicines", "Ask about stages, risks, total cost and alternatives"],
    faqs: [
      { question: "Is everyone suitable?", answer: "No. Bone, gum health, general health and tobacco use all matter." },
      { question: "Will I have a gap while healing?", answer: "A temporary tooth may be possible. Ask what applies to you." },
      { question: "Does an implant need cleaning?", answer: "Yes. The gums around an implant can become diseased." },
    ],
    signs: ["A missing tooth", "Looking for a fixed alternative to a removable denture"],
    steps: [
      { title: "Suitability check", detail: "We review your gums, bone and health. Smoking, uncontrolled diabetes and gum disease can affect healing." },
      { title: "Placing the implant", detail: "Under local anaesthetic, the gum is opened and the post is set into the bone." },
      { title: "Healing", detail: "The bone joins to the implant over several months." },
      { title: "Final tooth", detail: "A connector and the crown, bridge or denture are attached." },
    ],
    aftercare: ["Some swelling and discomfort are expected at first", "Brush and clean between teeth around the implant", "Attend review visits"],
    callUs: ["The implant feels loose", "Bleeding, swelling or pus", "Fever"],
    photo: image("dental-implants.jpg", "Illustration of an implant post in the jawbone with a replacement tooth"),
    sources: [cc("Dental implants", "10903-dental-implants"), nhs],
  },
  {
    category: "cosmetic",
    slug: "teeth-whitening",
    name: "Teeth whitening",
    icon: "whitening",
    summary: "A cosmetic treatment that lightens the colour of natural teeth.",
    overview: "A whitening gel is used to lighten the shade of natural teeth.",
    duration: "A clinic session takes about an hour. Home whitening takes a few weeks.",
    before: ["Have your teeth and gums checked first", "Tell us about sensitivity, pregnancy or breastfeeding", "Tell us about crowns, fillings or veneers on front teeth"],
    faqs: [
      { question: "Is the result permanent?", answer: "No. Colour can return over time, especially with tea, coffee or tobacco." },
      { question: "Will fillings and crowns whiten?", answer: "No. Whitening works on natural teeth." },
      { question: "Can children have it?", answer: "Whitening is generally not advised for children. Ask your dentist." },
    ],
    signs: ["Teeth stained or yellowed over time", "Wanting a lighter shade"],
    steps: [
      { title: "Check first", detail: "Decay and gum problems should be treated before whitening." },
      { title: "Choose a method", detail: "Whitening can be done at the clinic or at home with a custom tray from your dentist." },
      { title: "Treatment", detail: "A whitening gel is applied, taking care to protect your gums." },
      { title: "Review", detail: "The shade and any sensitivity are checked." },
    ],
    aftercare: ["Short-term sensitivity can happen", "Limit tea, coffee and tobacco to avoid new stains", "Fillings and crowns do not change colour"],
    callUs: ["Strong sensitivity", "Sore or irritated gums"],
    photo: image("teeth-whitening.jpg", "Illustration of a bright tooth next to a shade guide"),
    sources: [nhs],
  },
];

/* ---------- Home page ---------- */

export const hero = {
  headline: clinic.tagline,
  subheadline: "From toothache to routine check-ups, we explain what is happening and what your choices are before treatment begins.",
};

// Public statements about the clinic. Set confirmed: false for anything that stops being true.
export const trustHighlights: Claim[] = [
  { icon: "dentist", title: "Qualified dental care", text: "Examination and treatment by Dr. Fahimuddin Qurreshi, BDS.", confirmed: true },
  { icon: "hygiene", title: "Hygiene and safety", text: "Care is taken to keep instruments and treatment areas clean.", confirmed: true },
  { icon: "transparent", title: "Clear explanations", text: "Ask about your options, the number of visits and the estimated cost before treatment.", confirmed: true },
];

export const trustReasons: Claim[] = [
  { icon: "equipment", title: "Equipment explained", text: "Ask us what any instrument or test is for before we use it.", confirmed: true },
  { icon: "hygiene", title: "Sterilisation and protection", text: "We follow cleaning and sterilisation routines for instruments, and use gloves and masks during treatment.", confirmed: true },
  { icon: "comfort", title: "Comfort if you feel nervous", text: "Tell us how you feel. Ask for each step to be explained, or signal for a pause.", confirmed: true },
  { icon: "firstVisit", title: "Your first visit", text: "We start with a conversation and an examination, then discuss a plan with you.", confirmed: true },
];

/* ---------- Urgent advice ---------- */

export const urgentAdvice = {
  title: "Knocked-out or badly broken tooth?",
  text: "Call straight away. An adult tooth has the best chance within 30 to 60 minutes. Hold it by the top, not the root. Put it back in the socket if you can, or carry it in milk. Do not put a baby tooth back.",
  emergency: "For heavy bleeding that will not stop, trouble breathing or swallowing, or fast-spreading swelling, go to the nearest hospital or call 108.",
  source: nhs,
};

/* ---------- FAQs ---------- */

export const faqs: Faq[] = [
  { question: "How do I book an appointment?", answer: "Call or send a WhatsApp message, or use the booking form. Your time is confirmed only when the clinic replies." },
  { question: "What are the clinic timings?", answer: "The clinic is open Monday to Saturday, 9:30 AM to 5:30 PM, and closed on Sunday. See the contact page for the weekly schedule, and call before visiting on holidays." },
  { question: "Will the treatment hurt?", answer: "Local anaesthetic is commonly used to numb the area. Tell us if you feel pain or feel nervous, and we can pause and talk it through." },
  { question: "How often should I have a check-up?", answer: "Many people are advised to come every six months. Your dentist may suggest a different gap based on your teeth and gums." },
  { question: "What should I bring?", answer: "Bring a list of your medicines, any past dental reports or X-rays, and tell us about conditions such as diabetes, heart disease or pregnancy." },
  { question: "How much will my treatment cost?", answer: "It depends on what you need. Ask for an estimate after your examination, before treatment begins." },
];

/* ---------- Testimonials ---------- */

export const showSampleTestimonials = false;

/** Add only real patient feedback, in the patient's own words, with their permission. */
export const testimonials: Testimonial[] = [];

/* ---------- AYAN, the chat helper ---------- */

export const assistant = {
  name: "AYAN",
  greeting: "Hi, I’m AYAN, the Modern Denticare helper. I can explain treatments, check clinic timings, prepare a booking link or quiz you on tooth care. What shall we do?",
  privacy: "AYAN is an automated helper, not a dentist. Chats may be processed by an AI service, so please don’t type names, phone numbers or medical records in messages. To request a visit, use the booking card: its details go to the clinic, not the AI.",
  suggestions: ["Is the clinic open now?", "Tell me about root canal", "I want to book a visit", "Give me a brushing tip"],
  tips: [
    "Brush twice a day for about 2 minutes with fluoride toothpaste.",
    "After brushing, spit out the toothpaste and don’t rinse straight away.",
    "Clean between your teeth every day with floss or interdental brushes.",
    "Keep sugary food and drinks to mealtimes and have them less often.",
    "Tobacco harms gums and healing. Ask us or a doctor for help to stop.",
  ],
  quiz: [
    { question: "How often should you brush?", options: ["Once a week", "Twice a day", "Only when teeth hurt"], answer: 1, why: "Twice a day, including last thing at night." },
    { question: "How long should each brushing take?", options: ["About 2 minutes", "10 seconds", "20 minutes"], answer: 0, why: "About 2 minutes lets you reach every surface." },
    { question: "What should you do after brushing?", options: ["Rinse with lots of water", "Eat a sweet", "Spit, don’t rinse"], answer: 2, why: "Leaving some fluoride on your teeth helps protect them." },
    { question: "A grown-up tooth is knocked out. What helps?", options: ["Wait a few days", "See a dentist at once and keep it in milk", "Scrub the root"], answer: 1, why: "Act fast, hold it by the top, and keep it in its socket or in milk." },
  ],
};

/* ---------- Moving banner under the header ---------- */

/** Messages that slide across the top of every page, in this order. */
export const bannerMessages = [
  clinic.name,
  "From 1981",
  // TODO(confirm): 1981 to 2026 is 45 years. Check what "36 years" refers to.
  "36 years of dentistry",
  clinic.tagline,
];

/* ---------- Navigation ---------- */

export const navLinks = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Treatments" },
  { href: "/about", label: "Our dentist" },
  { href: "/faqs", label: "FAQs" },
  { href: "/reviews", label: "Reviews" },
  { href: "/contact", label: "Contact" },
];
