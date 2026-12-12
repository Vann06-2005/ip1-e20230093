# API contract

Base URL: `http://localhost:3000`. All bodies are JSON. Dates are ISO 8601 strings.

Who can call: **anyone** = no token needed; **logged in** = any valid token; **member** / **librarian** = that role only; **owner** = the member the loan belongs to.

Without a valid token every endpoint except register and login returns 401. A wrong role returns 403. A loan or user that belongs to someone else returns 404, as if it did not exist (SPEC SEC-3).

## Auth

| Method | Path | Who can call | Request body | Success | Errors |
|---|---|---|---|---|---|
| POST | /auth/register | anyone | { name, email, password } | 201 User | 400 |
| POST | /auth/login | anyone | { email, password } | 200 { accessToken, user: User } | 400, 401 |
| GET | /auth/me | logged in | - | 200 User | 401 |

## Users

| Method | Path | Who can call | Request body | Success | Errors |
|---|---|---|---|---|---|
| GET | /users?q=&page=1&pageSize=10 | librarian | - | 200 Page&lt;User&gt; | 400, 401, 403 |
| GET | /users/:id | owner, librarian | - | 200 User | 401, 404 |
| PATCH | /users/:id | owner, librarian | { name? } | 200 User | 400, 401, 404 |
| DELETE | /users/:id | librarian | - | 204 | 400, 401, 403, 404 |

## Books

| Method | Path | Who can call | Request body | Success | Errors |
|---|---|---|---|---|---|
| GET | /books?q=&genre=&available=true&page=1&pageSize=10 | logged in | - | 200 Page&lt;Book&gt; | 400, 401 |
| GET | /books/:id | logged in | - | 200 Book | 400, 401, 404 |
| POST | /books | librarian | { title, author, isbn, genre, totalCopies, publishedYear?, description? } | 201 Book | 400, 401, 403 |
| PATCH | /books/:id | librarian | any field of POST, all optional | 200 Book | 400, 401, 403, 404 |
| DELETE | /books/:id | librarian | - | 204 | 400, 401, 403, 404 |

## Loans

| Method | Path | Who can call | Request body | Success | Errors |
|---|---|---|---|---|---|
| GET | /loans?status=&q=&page=1&pageSize=10 | member (own loans), librarian (all) | - | 200 Page&lt;Loan&gt; | 400, 401 |
| GET | /loans/:id | owner, librarian | - | 200 Loan | 400, 401, 404 |
| POST | /loans | member | { bookId } | 201 Loan | 400, 401, 403, 404 |
| PATCH | /loans/:id/return | owner, librarian | - | 200 Loan | 400, 401, 404 |

Loans are never deleted: they are the library's history. Returning a loan is the update.

## Query parameters

| Name | Used on | Rule |
|---|---|---|
| page | every list | integer, 1 or more, default 1; a page after the last one returns an empty `items` |
| pageSize | every list | integer from 1 to 50, default 10 |
| q | /books | contains, ignoring case, in title or author |
| q | /users, /loans | contains, ignoring case, in member name or email (/loans: librarian only) |
| genre | /books | one of FICTION, SCIENCE, TECHNOLOGY, HISTORY, LANGUAGE, OTHER |
| available | /books | `true` keeps only books with at least one available copy |
| status | /loans | ACTIVE, OVERDUE or RETURNED |

Sort order: books by title; loans newest first, except `status=OVERDUE`, which is sorted by due date, oldest first.

## Response shapes

```ts
User = { id, name, email, role: 'MEMBER' | 'LIBRARIAN', createdAt }   // never passwordHash

Book = { id, title, author, isbn, genre, publishedYear, description,
         totalCopies, availableCopies }   // availableCopies = totalCopies - active loans

Loan = { id, userId, bookId, borrowedAt, dueDate, returnedAt,
         status: 'ACTIVE' | 'OVERDUE' | 'RETURNED', daysLate,
         book: { id, title, author },
         user: { id, name, email } }

Page<T> = { items: T[], page, pageSize, total, totalPages }
```

`status` and `daysLate` are calculated when the loan is read, not stored.

## Business rules and their errors

| Endpoint | Rule | Status | Message |
|---|---|---|---|
| POST /auth/register | email already used | 400 | This email is already registered. |
| POST /auth/register | a `role` field in the body | - | ignored: every new account is a MEMBER |
| POST /auth/login | wrong email or wrong password | 401 | Invalid email or password. |
| POST /loans | BR-1 already borrowed this book | 400 | You already borrowed this book. |
| POST /loans | BR-2 has an overdue loan | 400 | Return your overdue books before borrowing a new one. |
| POST /loans | BR-3 already 3 active loans | 400 | You can borrow at most 3 books at a time. |
| POST /loans | BR-4 no copy available | 400 | No copies of this book are available. |
| POST /loans | book does not exist | 404 | Book not found. |
| PATCH /loans/:id/return | BR-6 already returned | 400 | This loan is already returned. |
| POST, PATCH /books | BR-7 ISBN already used | 400 | A book with this ISBN already exists. |
| PATCH /books/:id | BR-8 totalCopies below copies on loan | 400 | Total copies cannot be less than the copies on loan. |
| DELETE /books/:id | BR-9 book has active loans | 400 | This book has active loans and cannot be deleted. |
| DELETE /users/:id | member has active loans | 400 | This member has active loans and cannot be deleted. |
| any `:id` | not a positive integer | 400 | Validation failed (numeric string is expected) |
| any `:id` | not found, or not yours | 404 | Book not found. / Loan not found. / User not found. |

POST /loans checks BR-1 to BR-4 in that order and saves the loan in the same database transaction (SPEC LOAN-3), so two members cannot take the last copy at the same time.

## Validation (400)

| Field | Rule |
|---|---|
| name | string, 2 to 60 characters |
| email | valid email |
| password | string, 8 characters or more |
| title, author | string, 1 to 200 characters |
| isbn | 10 or 13 digits |
| genre | one of the six genres |
| totalCopies | integer from 0 to 100 |
| publishedYear | integer from 1450 to the current year (optional) |
| description | string, at most 2,000 characters (optional) |
| bookId | positive integer |

Unknown fields are removed before the request reaches the service (global ValidationPipe with `whitelist`).

## Error format (all endpoints)

```json
{ "statusCode": 400, "message": ["totalCopies must not be greater than 100"], "error": "Bad Request" }
```

`message` is an array for validation errors and a string for business rules:

```json
{ "statusCode": 400, "message": "You can borrow at most 3 books at a time.", "error": "Bad Request" }
```

## M2 note: before login exists

Login and the guards come in M3. Until then no endpoint asks for a token, and the endpoints that need "the logged-in user" take it from a temporary header, `X-User-Id: <user id>`. In M3 that header is replaced by the user inside the JWT; the paths, bodies and responses stay the same.
