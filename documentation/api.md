# DigiTiles Backend API

Base URL (local development): `http://localhost:5000`

All request and response bodies are JSON. Send `Content-Type: application/json` on requests with a body.

## Conventions

**Authentication.** Protected routes need this header:

```
Authorization: Bearer <token>
```

The token comes from `POST /api/auth/register` or `POST /api/auth/login` and expires after 7 days. It carries the user's **approved roles at the moment of login**. After an admin approves a role application, the user must **log in again** to get a token that includes the new role.

**Roles:** `CUSTOMER`, `PARTNER`, `PROFESSIONAL`, `LOGISTICS`, `ADMIN`. (Names are a draft until the team confirms them.)

**Errors** always look like this:

```json
{ "error": "Human readable message" }
```

| Status | Meaning |
|---|---|
| 400 | Missing or invalid input |
| 401 | Missing, invalid or expired token, or wrong email/password |
| 403 | Logged in, but the role is not allowed to do this |
| 404 | Record not found |
| 409 | Conflict (duplicate or already processed) |
| 500 | Server error (`"Something went wrong"`; details are in the server log) |

**CORS.** The backend only accepts browser requests from the origin set in `FRONTEND_URL` (default `http://localhost:3000`).

## Endpoint summary

| Method | Path | Who |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Logged in |
| POST | `/api/role-applications` | Logged in |
| GET | `/api/role-applications/mine` | Logged in |
| GET | `/api/admin/role-applications` | ADMIN |
| PATCH | `/api/admin/role-applications/:id` | ADMIN |
| POST | `/api/calculator/tiles` | Public |
| GET | `/api/categories` | Public |
| GET | `/api/products` | Public |
| GET | `/api/products/:id` | Public |
| GET | `/api/partner/listings` | PARTNER |
| POST | `/api/partner/listings` | PARTNER |
| PATCH | `/api/partner/listings/:id` | PARTNER |
| DELETE | `/api/partner/listings/:id` | PARTNER |
| POST | `/api/admin/categories` | ADMIN |
| PATCH | `/api/admin/categories/:id` | ADMIN |
| DELETE | `/api/admin/categories/:id` | ADMIN |
| POST | `/api/admin/products` | ADMIN |
| PATCH | `/api/admin/products/:id` | ADMIN |
| DELETE | `/api/admin/products/:id` | ADMIN |

---

## Health

### GET /api/health

Response `200`:

```json
{ "status": "ok", "message": "DigiTiles API is running" }
```

---

## Authentication

### POST /api/auth/register

Creates a user with the `CUSTOMER` role.

Request:

```json
{ "username": "testuser", "email": "test@example.com", "password": "password123" }
```

- `password` must be at least 8 characters.
- Email is stored in lowercase.

Response `201`:

```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": 1, "username": "testuser", "email": "test@example.com", "roles": ["CUSTOMER"] }
}
```

Errors: `400` (missing fields, short password), `409` (`Username or email already in use`).

### POST /api/auth/login

Request:

```json
{ "email": "test@example.com", "password": "password123" }
```

Response `200`: same shape as register. `roles` lists the user's **approved** roles.

Errors: `400` (missing fields), `401` (`Invalid email or password`; the same message is used for an unknown email and a wrong password).

### GET /api/auth/me

Needs a token. Response `200`:

```json
{ "id": 1, "username": "testuser", "email": "test@example.com", "roles": ["CUSTOMER", "PARTNER"] }
```

Errors: `401`, `404`.

---

## Role applications

A user can apply for `PARTNER`, `PROFESSIONAL` or `LOGISTICS`. An admin approves or rejects it.

### POST /api/role-applications

Needs a token.

Request:

```json
{ "role": "PARTNER", "note": "We run a showroom in Dhaka" }
```

`note` is optional.

Response `201`:

```json
{ "id": 1, "role": "PARTNER", "status": "PENDING" }
```

Errors: `400` (role not one of the three), `409` (`You already have this role` or `You already have a pending application for this role`).

### GET /api/role-applications/mine

Needs a token. Response `200`:

```json
[
  {
    "id": 1,
    "role": "PARTNER",
    "status": "APPROVED",
    "note": "We run a showroom in Dhaka",
    "appliedAt": "2026-12-06T17:00:00.000Z",
    "reviewedAt": "2026-12-06T17:10:00.000Z"
  }
]
```

### GET /api/admin/role-applications

ADMIN only. Optional query: `?status=PENDING` (default), `APPROVED` or `REJECTED`.

Response `200`:

```json
[
  {
    "id": 1,
    "user": { "id": 1, "username": "testuser", "email": "test@example.com" },
    "role": "PARTNER",
    "status": "PENDING",
    "note": "We run a showroom in Dhaka",
    "appliedAt": "2026-12-06T17:00:00.000Z"
  }
]
```

Errors: `401`, `403`.

### PATCH /api/admin/role-applications/:id

ADMIN only. Request:

```json
{ "decision": "APPROVED" }
```

`decision` is `APPROVED` or `REJECTED`. Approving gives the user the role.

Response `200`:

```json
{ "id": 1, "status": "APPROVED" }
```

Errors: `400`, `404` (`Application not found`), `409` (`Application was already reviewed`).

---

## Tile calculator

### POST /api/calculator/tiles

Public. Works out how many boxes of tile are needed.

Request (give either `areaSqft`, or `lengthFt` and `widthFt`):

```json
{
  "lengthFt": 12,
  "widthFt": 10,
  "sqftPerBox": 15.5,
  "wastagePercent": 10,
  "tilesPerBox": 4
}
```

- `sqftPerBox` is required and must be greater than 0.
- `wastagePercent` is optional, default `10`, allowed range 0 to 50.
- `tilesPerBox` is optional. If given, the response includes `tilesNeeded`.

Response `200`:

```json
{
  "areaSqft": 120,
  "wastagePercent": 10,
  "totalSqftNeeded": 132,
  "boxesNeeded": 9,
  "totalSqftPurchased": 139.5,
  "tilesNeeded": 36
}
```

Errors: `400` with a message such as `sqftPerBox must be a positive number`.

---

## Catalog (public)

No token needed.

### GET /api/categories

Returns all categories, sorted by name. Each category has `id`, `name` and `description`.

```json
[
  { "id": 1, "name": "Floor Tiles", "description": "Tiles for floors, indoor and outdoor" }
]
```

Seeded categories: Floor Tiles, Wall Tiles, Sanitary Ware, Adhesive & Grout.

### GET /api/products

Paged list of products with their dealer listings. All query parameters are optional.

| Param | Description |
|---|---|
| `q` | Searches name, description, brand and SKU (case-insensitive) |
| `category` | Category **name**, for example `Floor Tiles` (not an id) |
| `brand` | Exact brand, case-insensitive |
| `minPrice`, `maxPrice` | Products with at least one dealer listing whose `pricePerBox` is in this range |
| `page` | Default `1` |
| `limit` | Default `20`, maximum `100` |

Example: `/api/products?category=Floor Tiles&minPrice=1000&limit=10`

Response `200`:

```json
{
  "items": [
    {
      "id": 1,
      "categoryId": 1,
      "name": "Urban Cemento Matt Floor Tile",
      "description": null,
      "sku": null,
      "brand": "Akij",
      "size": "600x600mm",
      "finish": "Matt",
      "sqftPerBox": null,
      "imageUrl": null,
      "createdAt": "2026-12-09T02:07:47.124Z",
      "updatedAt": "2026-12-09T02:04:20.769Z",
      "category": {
        "id": 1,
        "name": "Floor Tiles",
        "description": "Tiles for floors, indoor and outdoor"
      },
      "listings": [
        {
          "id": 1,
          "pricePerBox": 1302.5,
          "availability": "IN_STOCK",
          "partner": { "id": 1, "username": "testuser" }
        }
      ],
      "lowestPrice": 1302.5
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 2,
  "totalPages": 1
}
```

Notes:

- `listings` are sorted cheapest first. Each has the dealer's `id` and `username`.
- `lowestPrice` is `null` and `listings` is empty when no dealer has listed the product. Show something like "No price yet" in the UI.
- `sqftPerBox`, `size`, `finish`, `brand`, `sku`, `description` and `imageUrl` can be `null`.
- `availability` is `IN_STOCK` or `OUT_OF_STOCK`.

### GET /api/products/:id

Returns one product in the same shape as an item above, including `category`, `listings` and `lowestPrice`.

Errors: `400` (`Invalid product id`) for a non-numeric id, `404` (`Product not found`).

---

## Dealer listings (PARTNER only)

A dealer lists a product from the catalog with their own price. A dealer can only see and change **their own** listings; another dealer's listing returns `404`.

`availability` is `IN_STOCK` or `OUT_OF_STOCK`.

### GET /api/partner/listings

Response `200`:

```json
[
  {
    "id": 1,
    "productId": 1,
    "pricePerBox": 1302.5,
    "availability": "IN_STOCK",
    "updatedAt": "2026-12-09T03:00:00.000Z",
    "product": {
      "id": 1,
      "name": "Urban Cemento Matt Floor Tile",
      "brand": "Akij",
      "size": "600x600 mm",
      "finish": "Matt",
      "sqftPerBox": 15.5
    }
  }
]
```

### POST /api/partner/listings

Request:

```json
{ "productId": 1, "pricePerBox": 1302.5, "availability": "IN_STOCK" }
```

`availability` is optional (default `IN_STOCK`). `pricePerBox` must be greater than 0.

Response `201`: one listing, same shape as above.

Errors: `400`, `404` (`Product not found`), `409` (`You already listed this product. Update it instead.`).

### PATCH /api/partner/listings/:id

Send `pricePerBox` and/or `availability`:

```json
{ "pricePerBox": 1250, "availability": "OUT_OF_STOCK" }
```

Response `200`: the updated listing. Errors: `400` (nothing to update or bad value), `404`.

### DELETE /api/partner/listings/:id

Response `200`:

```json
{ "id": 1, "deleted": true }
```

---

## Admin: categories and products (ADMIN only)

### POST /api/admin/categories

Request:

```json
{ "name": "Bathroom Accessories", "description": "Racks, holders and fittings" }
```

Response `201`:

```json
{ "id": 5, "name": "Bathroom Accessories", "description": "Racks, holders and fittings" }
```

Errors: `400` (`name is required`), `409` (`A category with this name already exists`).

### PATCH /api/admin/categories/:id

Send `name` and/or `description`. Response `200`: the updated category. Errors: `400`, `404`, `409`.

### DELETE /api/admin/categories/:id

Response `200`: `{ "id": 5, "deleted": true }`.

Errors: `404`, `409` (`Category still has products. Move or delete them first.`).

### POST /api/admin/products

Request:

```json
{
  "name": "Glossy White Wall Tile",
  "categoryId": 2,
  "brand": "RAK",
  "size": "300x600 mm",
  "finish": "Glossy",
  "sqftPerBox": 11.63
}
```

`name` and `categoryId` are required. Optional: `description`, `sku` (must be unique), `brand`, `size`, `finish`, `imageUrl`, `sqftPerBox`.

Response `201`:

```json
{
  "id": 2,
  "categoryId": 2,
  "name": "Glossy White Wall Tile",
  "description": null,
  "sku": null,
  "brand": "RAK",
  "size": "300x600 mm",
  "finish": "Glossy",
  "sqftPerBox": 11.63,
  "imageUrl": null
}
```

Errors: `400`, `404` (`Category not found`), `409` (`A product with this sku already exists`).

### PATCH /api/admin/products/:id

Send any of the product fields. Send `null` for a text field or `sqftPerBox` to clear it. Response `200`: the updated product. Errors: `400`, `404`, `409`.

### DELETE /api/admin/products/:id

Response `200`: `{ "id": 2, "deleted": true }`. Deleting a product also deletes its dealer listings.

Errors: `404`.

---

## Notes for the frontend

- Store the token after login or register, and send it as a Bearer header.
- Show the user's roles from `user.roles` to decide which dashboard to display, but remember the backend enforces permissions. Hiding a button is not security.
- After an admin approves a role application, ask the user to log in again to get the new role in their token.
- All money values (`pricePerBox`, `lowestPrice`) and `sqftPerBox` are returned as JSON numbers, with up to two decimals.
- A product with no dealer listing has `lowestPrice: null`. Handle it in the UI.
