# Smart Company Student Attendance Management System

A full-stack React + Node.js + PostgreSQL/Supabase attendance automation platform built for student interns working Monday–Friday (10:30 AM – 5:00 PM, 10:50 AM on-time cutoff).

## Core Features

1. **Company Working Schedule & Attendance Rules**
   - Working days: Monday–Friday (Saturday & Sunday weekly holidays).
   - On-time entry: `<= 10:50 AM` → `Present / On Time`.
   - Late entry: `> 10:50 AM` → `Present / Late` + automatic **₹200 penalty** record.
   - Late entries **never** send parent notification emails.
2. **Company Wi-Fi & Live Office Location Verification**
   - Backend-enforced authorized IP/CIDR + gateway validation (`ipaddr.js`) + optional Windows Wi-Fi SSID detection.
   - Displays `"Company Wi-Fi Not Connected. Please connect to the official company network to access attendance."` and blocks check-in/out when outside the company network.
   - **Live GPS Geofencing & Location Tracking**: Haversine distance verification against Company HQ coordinates & allowed radius, plus continuous location ping logging & live radar map.
3. **Leave Management & Scheduled 11:00 AM / 3:00 PM Parent Emails**
   - Students apply/cancel leaves; Admin approves/rejects.
   - `node-cron` dispatches parent emails at **11:00 AM** and a **3:00 PM** reminder ONLY for approved leaves or admin-marked absences.
   - Cancelling a leave stops future scheduled notifications; duplicate emails are prevented at the database level (`UNIQUE(student_id, attendance_date, email_slot)`).
4. **Role-Based Dashboards (Student, HR/Admin, Management)**
   - Student Dashboard: live clock, Check-In/Out buttons, animated check-in modal, QR pass, monthly calendar, penalties, leaves, and live location tracking.
   - Admin/HR Dashboard: KPI cards, live attendance table, student registration + QR generator, penalty ledger (Paid/Unpaid + daily/weekly/monthly reports), leave approvals, parent email delivery logs, Wi-Fi & geofence settings, and **Excel (.xlsx) & PDF exports**.
   - Management Dashboard: executive KPIs, charts, department breakdown, and audit access.

## Quick Start

```bash
npm install
npm --prefix client install
npm run build:client
npm start
```

Open `http://localhost:5000` in your browser.

### Demo Credentials (Password: `Password@123`)
- **Admin / HR**: `admin@technova.in`
- **Management**: `management@technova.in`
- **Student**: `aarav.patel@intern.technova.in` / `priya.sharma@intern.technova.in`
