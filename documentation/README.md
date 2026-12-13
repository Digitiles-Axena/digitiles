# Digitiles Documentation

Official project documentation.

This directory contains:

- Project Overview
- System Architecture
- Frontend Documentation
- Backend Documentation
- Database Design
- API Documentation
- Development Guidelines

## Running the backend locally

### Requirements

- Node.js 18 or newer
- PostgreSQL 14 or newer, running locally

### Setup

1. Create an empty PostgreSQL database named `digitiles`.

2. Install dependencies:

   ```powershell
   cd backend
   npm install
   ```

3. Create your environment file from the template, then edit it:

   ```powershell
   copy .env.example .env
   ```

   | Variable | Meaning |
   |---|---|
   | `DATABASE_URL` | PostgreSQL connection string. Put your own database password in it. |
   | `JWT_SECRET` | Any long random string. Used to sign login tokens. |
   | `PORT` | Backend port. Default `5000`. |
   | `FRONTEND_URL` | The exact address the frontend runs on, including the port. |
   | `ADMIN_EMAIL` | Email of the admin account that `createAdmin.js` creates |
   | `ADMIN_PASSWORD` | Password for that admin account (use a strong one) |

   `FRONTEND_URL` is the one that breaks things. The backend only accepts browser requests from this origin. If the frontend runs on Vite (`http://localhost:5173`), set it to that, and restart the backend after any change. A mismatch shows up as a CORS error in the browser console.

4. Create the tables and add starter data:

   ```powershell
   npx prisma migrate dev
   npx prisma db seed
   ```

   The seed adds the five roles (`CUSTOMER`, `PARTNER`, `PROFESSIONAL`, `LOGISTICS`, `ADMIN`) and the four categories (Floor Tiles, Wall Tiles, Sanitary Ware, Adhesive & Grout). It is safe to run again. It adds no products, so `GET /api/products` returns an empty list until products are created (see below). The `package.json#prisma` warning that Prisma prints is harmless.

5. Start the server:

   ```powershell
   node src/server.js
   ```

   You should see `Server running on http://localhost:5000`. Check it by opening `http://localhost:5000/api/health`.

### Creating test data

- **An admin:** set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, then run this from the `backend` folder:

  ```powershell
  node src/scripts/createAdmin.js
  ```

  Log in with that email and password at `POST /api/auth/login`. The admin can create categories and products at `/api/admin/products`.

- **A dealer:** register a user with `POST /api/auth/register`, apply with `POST /api/role-applications` using `{ "role": "PARTNER" }`, approve it as the admin with `PATCH /api/admin/role-applications/:id`, then log in again. The dealer can now create price listings at `/api/partner/listings`.

Roles in the login token only update after logging in again.

### API reference

See [api.md](./api.md) for every endpoint, request and response.

### Common problems

| Problem | Likely cause |
|---|---|
| Browser says "blocked by CORS policy" | `FRONTEND_URL` doesn't match the frontend address exactly |
| `Unable to connect to the remote server` | The backend isn't running |
| `Can't reach database server` | PostgreSQL is stopped, or `DATABASE_URL` is wrong |
| `Cannot find module ...` | Run `npm install` inside `backend` |
| `401` on a protected route | Missing or expired token, or the role was approved after the token was issued, so log in again |
