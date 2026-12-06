import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/ui";
import { clinic } from "@/data/clinic";

export const metadata: Metadata = { title: "Privacy notice" };

const items = [
  ["Account", "Your name, email and a password (stored securely by our sign-in provider, Supabase)."],
  ["Reviews and comments", "The text, rating and name you choose to show. You do not need an account to send one. They are public only after the clinic approves them. You can ask the clinic to remove yours."],
  ["AYAN chats", "When you are logged in, your messages and AYAN’s replies are saved so AYAN can remember them. You can delete them from your account page. Chat text may be processed by an AI service to produce replies. Please do not share phone numbers or private medical details."],
  ["AYAN usage statistics", "For each answer we record how long it took, which clinic topics it used, whether it fell back to a simple reply and, if you tap it, a thumbs up or down. We do not record your message text or who you are."],
  ["Appointment request form", "The request form on the booking page stores nothing. Details are shared only if you send them to the clinic on WhatsApp."],
  ["Doctor workspace", "If you request doctor access or are invited, we store your name, email, role and approval status. Approved doctors can see clinic service contacts and restocking records, and their name is shown on restocking changes. Ask the clinic to remove your details at any time."],
  ["Patient records and X-rays", "With the patient’s consent, the clinic may keep a record for treatment: name, phone number, age, sex, blood group, clinic branch, allergies, medical history, treatments, and X-rays or dental photos. Approved doctors and the clinic admin can see it. Images are kept in private storage with Supabase, and changes to records are logged. You can ask the clinic to see, correct or delete your record, subject to any legal duty to keep it. A short history of when records were changed is kept after deletion."],
  ["Bills and clinic accounts", "When the clinic bills you, it records your name, phone number if given, the treatments or items, amounts, payments and dates. Approved doctors and the clinic admin can see bills. If your patient record is deleted, bills already issued are kept, with your name and phone, for the clinic’s accounts."],
  ["WhatsApp messages to AYAN", "If you message the clinic’s WhatsApp number, WhatsApp (Meta) delivers your message to us, and AYAN, an automated helper, may answer it using an AI service. Please do not send names, medical records or photos. We do not store your message or phone number: only a scrambled code of each message id is kept for a week, so we never answer the same message twice. The clinic’s own WhatsApp account may still show the conversation."],
  ["Case discussions between doctors", "With a patient’s agreement, approved doctors may record a case to discuss treatment: age, sex, the complaint, clinical notes, photos and comments. Names and contact details are left out. Only approved doctors and the clinic admin can see them, and photos are kept in private storage. You can ask the clinic to delete a case about you."],
  ["Booking card in the chat", "If you send a request from the chat, we save the patient name, mobile number, treatment, preferred date and time, any notes and when you agreed. Only the clinic team can see it, to contact you. These details are not sent to the AI service. You can ask the clinic to delete them."],
  ["Not medical advice", "AYAN and this website give general information. They do not replace an examination by a dentist."],
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privacy notice" intro={`How ${clinic.name} handles your information on this website.`} />
      <Section><dl className="max-w-3xl space-y-6">{items.map(([t, d]) => <div key={t}><dt className="text-xl font-bold">{t}</dt><dd className="mt-1 text-slate-body">{d}</dd></div>)}</dl>
        <p className="mt-8 text-slate-body">To delete your account or data, contact the clinic using the details on the contact page.</p></Section>
    </>
  );
}
