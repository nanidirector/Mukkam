# Mukkam | Hotel booking platform

Mukkam lets travellers compare hotels across India, book a room and pay at the property. Hotel owners manage availability and checkout. Administrators review applications and approve listings before guests see them.

[Open Mukkam](https://mukkam.vercel.app/) · [Architecture](#architecture) · [Booking logic](#how-booking-works) · [Local setup](#run-locally) · [Tests](#testing) · [Deployment](#deployment)

**React 19 · Vite · Node.js 24 · Express 5 · Sequelize 6 · MySQL**

**The key engineering problem** is keeping a booking correct when requests overlap. The [MySQL integration suite](backend/tests/bookingFlow.test.js) checks two distinct cases.

- **Competing customers.** If 100 customers request the last room, only one reservation should succeed.
- **Repeated requests.** If a customer submits the same booking 100 times with one request key, all successful responses should refer to one booking ID.

## Explore the app

Select a destination, check-in and check-out dates, guests and rooms. Use **View stay** to see room availability and guest reviews. You can explore listings before signing in.

| Role | What you can do |
| --- | --- |
| Guest | Filter by price, rating and amenities, save stays, book rooms, cancel eligible reservations and review completed stays. |
| Hotel owner | Submit a property, manage photos and room categories, view property bookings and record cash at checkout. |
| Administrator | Review owner applications and hotel listings, inspect platform activity and oversee bookings. |

**Pay at hotel.** Staff can record cash at checkout. The API includes a Razorpay test path. Live online payments are not enabled.

## How booking works

**What happens when two guests try to book the last room?** Both may see it in search. Mukkam checks availability again inside a MySQL transaction before confirming either booking.

```mermaid
sequenceDiagram
    participant G as Guest
    participant A as Express API
    participant D as MySQL
    G->>A: Submit stay details and a unique request key
    A->>D: Begin transaction and lock the customer row
    A->>D: Look up the key for this customer
    alt Same key and same stay
        D-->>A: Return the original booking
        A->>D: Commit the transaction
        A-->>G: 200 OK with the original booking ID
    else Same key with different details
        A->>D: Roll back
        A-->>G: 409 Conflict
    else New key
        A->>D: Lock the room category and read overlapping stays
        alt Enough rooms remain
            A->>D: Save the booking and server price, then commit
            A-->>G: 201 Created
        else Insufficient inventory
            A->>D: Roll back
            A-->>G: 409 Conflict
        end
    end
```

The [booking form](frontend/src/components/Bookings.jsx) keeps the key in session storage until it receives a booking ID. The room lock makes competing reservations for the same category wait their turn. A retry with the same request key can recover a successful booking even if the original response never reached the guest. Reusing that key with different stay details returns `409`.

### Counting rooms across multiple nights

Suppose a hotel has three Deluxe rooms. One booking reserves two rooms for Friday night and another reserves one for Saturday night.

| Night | Already reserved | Still available |
| --- | ---: | ---: |
| Friday | 2 | 1 |
| Saturday | 1 | 2 |

A guest arriving Friday and leaving Sunday can book **one room for both nights**. Adding the two reservations together would incorrectly show the hotel as sold out. The [availability service](backend/services/availabilityService.js) tracks changes at check-in and check-out, then subtracts peak occupancy from total inventory. A room becomes available on its check-out date.

The server calculates the price in integer paise. At ₹2,500 per night, one room for two nights costs ₹5,000 (`500000` paise). A guest can cancel a confirmed booking until the check-in date begins in India.

### Example booking request

An authenticated customer sends `POST /api/bookings` with a JSON body. The browser sends the session cookie and the configured origin. Use an available room ID, future dates and a new UUID v4 for each reservation. Keep the same UUID when retrying that reservation.

```json
{
  "roomId": 7,
  "checkIn": "2027-03-12",
  "checkOut": "2027-03-14",
  "roomsBooked": 1,
  "guests": 2,
  "idempotencyKey": "572f37cc-c3ab-477d-845e-64f913c01951"
}
```

The API takes the customer ID from the session and the nightly rate from MySQL. See the [booking route](backend/routes/bookingRoutes.js) and [transaction logic](backend/services/bookingService.js).

<details>
<summary>Selected API endpoints</summary>

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/hotels` | Public | Browse approved listings. |
| `GET /api/hotels/:hotelId/rooms` | Public | List a hotel's room categories. |
| `GET /api/rooms/:roomId/availability` | Public | Check availability for a stay. |
| `POST /api/bookings` | Customer | Create a reservation or replay an identical request. |
| `PATCH /api/bookings/:id/cancel` | Customer | Cancel an eligible booking belonging to the signed-in guest. |
| `POST /api/bookings/:id/review` | Customer | Rate a completed stay. |
| `POST /api/owner-applications` | Customer | Apply to manage properties. |
| `POST /api/hotels/:hotelId/rooms` | Owner | Add a room category to an owned hotel. |
| `PATCH /api/admin/owner-applications/:id` | Admin | Approve or reject an owner application. |
| `PATCH /api/hotels/:id/status` | Admin | Review a property listing. |

</details>

## Architecture

The [React app](frontend/src/App.jsx) calls `/api` through Axios. [Vercel](frontend/vercel.json) forwards those requests to the Express server on Render. The server uses Sequelize and the `mysql2` driver to access MySQL.

| Layer | Entry points | Responsibility |
| --- | --- | --- |
| React frontend | [App](frontend/src/App.jsx) · [Dashboard](frontend/src/components/Dashboard.jsx) · [API client](frontend/src/services/api.js) | Search, room selection, booking history and role-specific dashboards. |
| Express API | [App](backend/app.js) · [Routes](backend/routes) · [Controllers](backend/controllers) | HTTP endpoints, authentication, permissions and error responses. |
| Business logic | [Services](backend/services) · [API policy](backend/config/apiPolicy.js) | Availability, reservations, session checks and request validation. |
| MySQL | [Models](backend/models) · [Migrations](backend/database/migrations) | Users, hotels, room categories, reservations and related records. |

### Design decisions

- **Authentication.** [Login](backend/controllers/authController.js) puts a 15-minute JWT in an HTTP-only cookie. The [auth service](backend/services/authService.js) checks bcrypt password hashes and compares the session version with the current user record. Logout and owner approval invalidate older sessions.
- **Inventory.** A room row represents a category with a capacity and total number of units. The [room service](backend/services/roomService.js) rejects inventory cuts that would break confirmed stays.
- **Discovery.** The UI fetches hotel pages and joins room data and extras in the browser. Saved hotel IDs stay in local storage. For a larger catalogue, a paginated summary endpoint would reduce requests per hotel.
- **Checkout.** A booking can have one payment record and one review. A customer can review a completed stay. A payment record alone does not mean the hotel received payment.

## Run locally

Use Node.js 24, npm, Git and MySQL 8. Start in the folder where you want to clone the project. The examples use PowerShell.

### 1. Install dependencies

```powershell
git clone https://github.com/nanidirector/Mukkam.git
Set-Location Mukkam
npm ci --prefix backend --include=dev
npm ci --prefix frontend
```

### 2. Configure MySQL and the API

Run this in a local MySQL client such as DBeaver. Give your local application user permission to create tables and indexes and read and write data in this database.

```sql
CREATE DATABASE IF NOT EXISTS mukkam_dev CHARACTER SET utf8mb4;
```

Generate a 64-character hexadecimal JWT secret locally.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Create `backend/.env`. Replace the database credentials and paste the generated secret into `JWT_SECRET`. Keep this file out of Git.

```dotenv
NODE_ENV=development
PORT=5001
CLIENT_URL=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=mukkam_dev
DB_USER=your_local_mysql_user
DB_PASSWORD=your_local_mysql_password
JWT_SECRET=paste_your_generated_secret_here
```

Create `frontend/.env.local` with the public API address.

```dotenv
VITE_API_URL=http://localhost:5001/api
```

### 3. Prepare the database and start the API

In the first terminal, run the migrations and both table setup scripts. The scripts create the extra tables for owner applications, payments, reviews, property details, photos and password resets.

```powershell
Set-Location backend
npm run migrate
node routes/bookingRoutes.js
node routes/recoveryRoutes.js
npm run dev
```

Keep this terminal running. Open [API readiness](http://localhost:5001/api/ready) and look for `"success": true`.

### 4. Start the frontend

Open a second terminal at the repository root.

```powershell
Set-Location frontend
npm run dev
```

Open [localhost:5173](http://localhost:5173). A new database starts without hotel listings.

### 5. Add a first property

New registrations require a password of at least 15 characters and at most 72 UTF-8 bytes. All new accounts start as customers. Use separate local accounts for the administrator, owner and guest.

1. Register a dedicated administrator account through **Sign in → Create account**. Use the **Local setup for the first administrator** instructions below to assign its role.
2. Register a second account with no bookings. Sign in and choose **My bookings → Apply to list a hotel**.
3. As the administrator, open **Dashboard → Owners**, verify the applicant and select **Approve**.
4. Sign back in as the owner. Open **Dashboard → New hotel** and submit the listing.
5. Approve the hotel under **Dashboard → Approvals**. Add a room category as the owner, then search for the property as a guest.

<details>
<summary>Local setup for the first administrator</summary>

Use only your development database. Replace the example address with the one you registered and run the SELECT first.

```sql
SELECT id, email, role
FROM mukkam_dev.users
WHERE email = 'admin@example.com';
```

After confirming the account is yours, replace both the example ID and email below. Expect one changed row. Sign in again to start a new session.

```sql
UPDATE mukkam_dev.users
SET role = 'admin',
    session_version = session_version + 1,
    updated_at = NOW()
WHERE id = 123
  AND email = 'admin@example.com'
  AND role = 'customer'
  AND is_active = 1;
```

</details>

<details>
<summary>Optional sample rooms for an approved local hotel</summary>

From `backend`, run the following command with your approved hotel's numeric ID in place of `42`. In development, the script adds any missing Standard, Deluxe, Premium and Suite categories.

```powershell
node routes/bookingRoutes.js 42
```

</details>

## Testing

Open a third terminal at the repository root while the local API is listening on port 5001. Run the HTTP tests against your local MySQL instance.

```powershell
npm run test:phase9 --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

The [API tests](backend/tests/phase9.test.cjs) cover health and readiness, browser origins, protected routes, malformed and oversized JSON, login rate limits and booking indexes.

The [booking integration suite](backend/tests/bookingFlow.test.js) exercises the transaction logic against MySQL. These are its expected outcomes.

| Scenario | Expected result |
| --- | --- |
| 100 customers request the last room | One reservation succeeds and 99 requests receive a conflict. |
| One customer submits 100 identical requests | One booking ID is stored and 99 responses are replays. |
| A guest cancels an eligible reservation | Another guest can reserve the released room. |
| An error occurs after the insert | The transaction rolls back without leaving a reservation. |

<details>
<summary>Run the booking integration suite in an isolated database</summary>

Create an empty local MySQL database named `staytrail_test` and grant the local application account access. The test guard still requires this name from before the project was renamed Mukkam. The suite writes and deletes test records.

Open a fresh PowerShell terminal in the repository root. Confirm that `backend/.env` points to local MySQL before continuing.

```powershell
Set-Location backend
$env:NODE_ENV = "test"
$env:DB_NAME = "staytrail_test"
npm run migrate
node --env-file=.env --test tests/bookingFlow.test.js
```

Close this terminal after the run so its test settings stay separate from your development server.

</details>

## Deployment

| Service | Project root | Build command | Start command or output |
| --- | --- | --- | --- |
| Render web service | `backend` | `npm ci --include=dev` | `npm run migrate:production && npm start` |
| Vercel | `frontend` | `npm run build` | `dist` |

- On Render, set `NODE_VERSION=24`, `NODE_ENV=production`, the hosted MySQL credentials and a fresh `JWT_SECRET`. Let Render supply `PORT`. The migration command uses Sequelize CLI from the development dependencies.
- Set `CLIENT_URL` to the exact HTTPS frontend origin, without a trailing slash. For this deployment the value is `https://mukkam.vercel.app`.
- On Vercel, leave `VITE_API_URL` unset or use `/api`. The [rewrite configuration](frontend/vercel.json) forwards requests to Render. For a fork, change the destination to your own backend before deploying.
- Password reset emails require `RESEND_API_KEY` and `MAIL_FROM` on the server. Keep database, email and payment secrets out of the frontend.

### Try the deployed API

Open [API health](https://mukkam-7ovc.onrender.com/api/health) to check the server, [database readiness](https://mukkam.vercel.app/api/ready) to check the connection through Vercel, or [public hotels](https://mukkam.vercel.app/api/hotels?page=1) to inspect a catalogue response.

### Troubleshooting

| Symptom | First check |
| --- | --- |
| The homepage loads but requests to `/api` return 404 | Compare [Vercel readiness](https://mukkam.vercel.app/api/ready) with [Render readiness](https://mukkam-7ovc.onrender.com/api/ready). If only Vercel fails, check the project root and `frontend/vercel.json`. |
| Local tests report `ECONNREFUSED` | Start the API on port 5001 before running the HTTP tests. |
| MySQL denies access to the database | Match `DB_NAME` to the schema assigned by the provider. It can differ from the project name. |
| The API rejects `CLIENT_URL` | Use only the origin, with no path, query string or trailing slash. |

---

Designed and developed by **[Nikhilesh Ande](https://github.com/nanidirector)**.
