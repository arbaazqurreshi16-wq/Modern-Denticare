# Modern Denticare — Clinical Operations & GenAI Platform

**Live Production:** [moderndenticare.in](https://moderndenticare.in)

An enterprise-grade dental practice management, Electronic Health Record (EHR), and GenAI patient assistant platform built with **Next.js App Router**, **TypeScript**, **Supabase (Postgres, pgvector, Row-Level Security, Private Storage)**, and **Vitest / Playwright**.

---

## System Architecture

```mermaid
flowchart TD
    Visitor[Patient / Public Visitor] --> NextApp[Next.js App Router + Edge Middleware]
    Doctor[Approved Dentist / Admin] --> NextApp

    subgraph AI_Layer [GenAI Assistant & Safety Pipeline]
        NextApp --> Triage[Deterministic Multilingual Urgent Triage]
        Triage --> RAG[pgvector Semantic Knowledge Retrieval]
        Triage --> Tools[Agentic Tool Calling & Booking Engine]
        RAG --> LLM[LLM Response Generator + Source Citations]
        Tools --> LLM
        LLM --> Obs[Observability & Token Cost Logger]
    end

    subgraph Data_Security [Supabase Backend & Strict RBAC]
        NextApp -->|RLS: Public / Session| Bookings[(bookings & reviews)]
        NextApp -->|RLS: is_approved_doctor| EHR[(patients, treatments & xrays)]
        NextApp -->|RLS: is_approved_doctor| Cases[(clinical_cases & comments)]
        NextApp -->|RLS: is_approved_doctor| Finance[(clinic_invoices & ledger)]
        NextApp -->|Short-Lived Signed URLs| Vault[(Private Storage: X-Ray & Case Vaults)]
        NextApp -->|RLS: is_admin| AdminDB[(admins, doctor_invites & analytics)]
    end
```

---

## Core Engineering Highlights

### 1. Production GenAI Pipeline, RAG & Automated Evals
* **Semantic Knowledge Retrieval (`pgvector`):** Grounded patient Q&A over clinic treatments, pricing, and post-op care protocols with inline source attribution.
* **Deterministic Multilingual Urgent Triage:** Zero-latency safety routing for dental emergencies across English, Hindi, and Gujarati before invoking generative models.
* **Agentic Appointment Booking:** Structured tool-calling workflow validating clinic schedules, branch availability, and patient contact inputs directly into Postgres.
* **Automated Evaluation Suite & CI/CD:** 330+ unit, integration, and adversarial safety/prompt-injection evaluation tests (`Vitest`) plus browser E2E tests (`Playwright`) enforced via GitHub Actions.
* **Admin Observability Dashboard (`/admin/analytics`):** Real-time telemetry tracking request latency, token usage, model costs, fallback rates, and triage distribution.

### 2. Enterprise Clinical Operations & EHR (`/doctor`)
* **Role-Based Access Control (RBAC):** Multi-tier authorization enforced at the database layer via Supabase Row-Level Security (`is_admin()` and `is_approved_doctor()`) with invite-code doctor onboarding (`/admin/doctors`).
* **Digital Patient EHR & Private X-Ray Vault (`/doctor/patients`):** Searchable multi-branch patient registry (`patient_code`, demographics, allergy alerts), FDI tooth-notated treatment logs, and a private diagnostic imaging vault (`RVG`, `OPG`, `CBCT`) served strictly via short-lived signed URLs.
* **Peer Clinical Case Discussions (`/doctor`):** Collaborative case review board with private clinical photo attachments and de-identification safeguards.
* **Clinic Operations & Inventory:** Equipment maintenance/vendor directory and real-time dental consumables restock tracking.

### 3. Billing, Invoicing & Financial Ledger (`/doctor/billing` & `/doctor/finance`)
* **Itemized Clinical Billing (`/doctor/billing`):** Multi-line dental invoicing linked to patient charts with per-item discounts, optional tax calculation, partial/full payment tracking (`UPI`, `Cash`, `Card`, `Bank Transfer`), and printable receipts.
* **Monthly Income & Expense P&L Ledger (`/doctor/finance`):** Multi-branch monthly cash-flow tracking across clinical revenue and operational expense categories (lab charges, consumables, equipment maintenance, salaries, utilities) with instant CSV export.

---

## Tech Stack

* **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
* **Backend & Database:** Supabase (PostgreSQL, `pgvector`, Row-Level Security, Private Storage Buckets)
* **AI & Orchestration:** Structured Tool Calling, Semantic RAG, Deterministic Safety Guardrails
* **Testing & Quality:** Vitest (Unit + GenAI Evals), Playwright (Browser E2E), GitHub Actions CI
* **Deployment:** Vercel

---

## Local Development & Testing

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Populate NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and AI provider keys

# 3. Apply database schema & RLS policies
# Run supabase/schema.sql inside the Supabase SQL Editor and create private storage buckets (`case-photos`,