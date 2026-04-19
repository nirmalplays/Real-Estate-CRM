# PRODUCT REQUIREMENTS DOCUMENT: Real Estate CRM
**Project Name:** Real Estate CRM  
**Version:** 1.0  
**Date:** April 2026  
**Status:** In Development  

---

## 1. Executive Summary
Real Estate CRM is a multi-tenant SaaS platform built specifically for Chennai-based property agencies and their agents. The platform focuses on **live deal closure**, enabling agents to instantly match client requirements with inventory during a meeting. Key features include voice-first inventory upload, real-time vector matching, and automated WhatsApp lead dispatch.

## 2. Technical Stack
| Layer | Service | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Expo (React Native) | iOS, Android, and Web support. |
| **Backend** | Node.js + Express | API server on Railway. |
| **Database** | Supabase (PostgreSQL) | Auth, Realtime, and RLS data isolation. |
| **AI / STT** | Gemini 2.0 + Groq Whisper | Field extraction, ad copy, and voice transcription. |
| **Vector Search**| pgvector (Supabase) | Client matching similarity (768 dim). |
| **Storage** | Google Drive API | 2TB storage for property photos. |
| **Messaging** | Meta Cloud API | WhatsApp lead digest dispatch. |

## 3. Database Schema (Supabase)
* **agencies:** Primary tenant table. Includes `whatsapp_number` and `lead_dispatch_time`.
* **agents:** User table linked to Supabase Auth. Includes `role` (admin/agent/telecaller) and `language`.
* **properties:** Core inventory. Uses `jsonb` for dynamic fields and `vector(768)` for AI embeddings.
* **leads:** Client enquiries deduplicated by `client_phone` and `agency_id`.
* **matching_sessions:** Saves client search requirements for later reference.

## 4. Feature Specifications

### 4.1 Voice Property Upload
* **Interface:** 4-screen flow (Select Type -> Record Voice -> Review AI Extraction -> Success).
* **Backend:** Audio processed via Groq Whisper; transcript parsed into structured JSON by Gemini.
* **Enrichment:** Auto-generates vector embeddings and caches nearby amenities via Google Places.

### 4.2 Real-Time Client Matching
* **Input:** Budget range, localities, BHK, and property type.
* **Logic:** Cosine similarity search using `pgvector` against the `properties` table.
* **Output:** Ranked list (0-100% score) with shareable shortlists for WhatsApp.

### 4.3 Lead Management & WhatsApp Pipeline
* **Scraping:** Gmail API monitors inbox for portal leads (99acres, MagicBricks, etc.).
* **Dispatch:** Daily BullMQ jobs send formatted lead digests to agents via WhatsApp.

## 5. Build Order
1.  **Phase 1:** Database schema migration
2.  **Phase 2:** Auth (OTP login and roles)
3.  **Phase 3:** Voice upload pipeline (UI + Groq/Gemini integration)
4.  **Phase 4:** Client matching screen and vector search API
5.  **Phase 5:** Lead pipeline, Gmail parser, and WhatsApp dispatch

## 6. Project Structure
* `database/realestate_crm_migration.sql`
* `backend/src/routes/property-routes.js`
* `frontend/app/(agent)/upload.tsx`
* `frontend/app/(agent)/match.tsx`
