# Library Management System (MERN)

A runnable MERN starter based on the supplied 17-page project specification.

## Features included
- JWT registration/login and role-based authorization (`admin`, `librarian`, `member`)
- Public book catalogue with title/author/ISBN/category search
- Librarian book/category management
- Issue, return, renew, overdue fine calculation
- Member reservations and reservation queue
- Member loan/reservation views
- Admin-configurable library rules
- Dashboard summary and reports
- React + Vite frontend with role-aware navigation

## Requirements
- Node.js 20+
- MongoDB local or MongoDB Atlas connection string

## Setup

### 1. Backend
```bash
cd backend
copy .env.example .env
# Set MONGO_URI and JWT_SECRET in .env
npm install
npm run dev
```
Backend runs at `http://localhost:5000`.

Create an initial admin account by registering a user normally, then changing that user's `role` to `admin` in MongoDB Compass. This avoids a public admin-registration route.

### 2. Frontend
Open another terminal:
```bash
cd frontend
npm install
npm run dev
```
Open the Vite URL shown in the terminal (normally `http://localhost:5173`).


