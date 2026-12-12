# Entity relationship diagram

```mermaid
erDiagram
    User ||--o{ Loan : "borrows"
    Book ||--o{ Loan : "is lent in"

    User {
        int id PK
        string name
        string email UK
        string passwordHash
        Role role "MEMBER or LIBRARIAN"
        datetime createdAt
    }

    Book {
        int id PK
        string title
        string author
        string isbn UK "10 or 13 digits"
        Genre genre
        int publishedYear "optional"
        string description "optional"
        int totalCopies "0 to 100"
        datetime createdAt
    }

    Loan {
        int id PK
        int userId FK
        int bookId FK
        datetime borrowedAt
        datetime dueDate "borrowedAt + 14 days"
        datetime returnedAt "empty while the loan is active"
    }
```

## Relations

- **User 1 - N Loan.** A user can have many loans over time; each loan belongs to exactly one user.
- **Book 1 - N Loan.** A book can be lent many times (one loan per copy taken); each loan is for exactly one book.

Together, Loan is the link between User and Book: a user and a book are related many-to-many *through* their loans. Loan is its own entity, not a plain join table, because it carries its own data (borrowed, due and returned dates).

## Calculated, not stored

| Value | How it is calculated |
|---|---|
| Book available copies | `totalCopies` minus the loans of that book with `returnedAt` empty |
| Loan status | RETURNED if `returnedAt` is set; OVERDUE if not returned and `dueDate` has passed; otherwise ACTIVE |
| Loan days late | whole days between `dueDate` and today (or `returnedAt`), 0 if not late |

Storing them would mean keeping two copies of the same fact in step, and they would drift apart (for example, a loan becomes overdue at midnight without any write).

## Deleting

A book or a user that still has active loans cannot be deleted: the service checks this first and answers 400 (BR-9). When only returned loans are left, deleting is allowed and the foreign keys use `onDelete: Cascade`, so the database removes those old loans with the book or user instead of leaving loans that point to nothing.
