# Shipora (ZipParcel) ER Diagram

This diagram was derived from the JPA entity classes. The project now uses Hibernate/JPA schema management (`spring.jpa.hibernate.ddl-auto=update`); Flyway migrations have been removed. It represents the persistence model present in the project, not a proposed parcel-management schema.

## Mermaid ER diagram

```mermaid
erDiagram
    users {
        BIGINT id PK "NOT NULL AUTO_INCREMENT"
        VARCHAR_100 name "NOT NULL"
        VARCHAR_190 email UK "NOT NULL"
        VARCHAR_255 password_hash "NOT NULL"
        VARCHAR_30 role "NOT NULL; UserRole enum as text"
        TIMESTAMP_6 created_at "NOT NULL"
    }

    parcels {
        BIGINT id PK "NOT NULL AUTO_INCREMENT"
        VARCHAR_40 tracking_number UK "NOT NULL; updatable=false in JPA"
        VARCHAR_120 sender_name "NOT NULL"
        VARCHAR_30 sender_phone "NOT NULL"
        VARCHAR_500 sender_address "NOT NULL"
        VARCHAR_120 recipient_name "NOT NULL"
        VARCHAR_30 recipient_phone "NOT NULL"
        VARCHAR_500 recipient_address "NOT NULL"
        DECIMAL_8_3 weight_kg "NOT NULL"
        VARCHAR_30 status "NOT NULL; ParcelStatus enum as text"
        TIMESTAMP_6 created_at "NOT NULL"
        TIMESTAMP_6 updated_at "NOT NULL"
        BIGINT created_by_user_id FK "NULL"
    }

    users o|--o{ parcels : "creates (optional creator FK)"
```

`VARCHAR_100`, `DECIMAL_8_3`, and `TIMESTAMP_6` are Mermaid-safe labels describing SQL `VARCHAR(100)`, `DECIMAL(8,3)`, and `TIMESTAMP(6)` respectively.

## Tables and entity mapping

### `users` — `AppUser`

| Column | SQL type | Nullability | Keys / notes |
|---|---|---|---|
| `id` | `BIGINT` | NOT NULL | Primary key; auto-increment / JPA `IDENTITY` |
| `name` | `VARCHAR(100)` | NOT NULL | |
| `email` | `VARCHAR(190)` | NOT NULL | Unique constraint `uk_users_email` |
| `password_hash` | `VARCHAR(255)` | NOT NULL | Stores the password hash |
| `role` | `VARCHAR(30)` | NOT NULL | `UserRole` persisted with `EnumType.STRING` |
| `created_at` | `TIMESTAMP(6)` | NOT NULL | Set by JPA `@PrePersist` |

### `parcels` — `Parcel`

| Column | SQL type | Nullability | Keys / notes |
|---|---|---|---|
| `id` | `BIGINT` | NOT NULL | Primary key; auto-increment / JPA `IDENTITY` |
| `tracking_number` | `VARCHAR(40)` | NOT NULL | Unique constraint `uk_parcels_tracking_number`; immutable after insert in JPA |
| `sender_name` | `VARCHAR(120)` | NOT NULL | |
| `sender_phone` | `VARCHAR(30)` | NOT NULL | |
| `sender_address` | `VARCHAR(500)` | NOT NULL | |
| `recipient_name` | `VARCHAR(120)` | NOT NULL | |
| `recipient_phone` | `VARCHAR(30)` | NOT NULL | |
| `recipient_address` | `VARCHAR(500)` | NOT NULL | |
| `weight_kg` | `DECIMAL(8,3)` | NOT NULL | JPA precision 8, scale 3 |
| `status` | `VARCHAR(30)` | NOT NULL | `ParcelStatus` persisted with `EnumType.STRING` |
| `created_at` | `TIMESTAMP(6)` | NOT NULL | Set by JPA `@PrePersist` |
| `updated_at` | `TIMESTAMP(6)` | NOT NULL | Set on insert and updated by JPA `@PreUpdate` |
| `created_by_user_id` | `BIGINT` | NULL | FK `fk_parcels_created_by_user` → `users.id` |

## Relationships and cardinality

- `users` to `parcels`: one user may be associated with zero or many parcels; a parcel may reference zero or one creator. This is a unidirectional JPA `@ManyToOne` from `Parcel.createdBy` to `AppUser`, using `created_by_user_id` and lazy fetching. There is no inverse collection on `AppUser`.
- The database enforces the relationship with the foreign key added in `V3__link_parcels_to_creator.sql`. The column is nullable in both the migration and JPA mapping (no `nullable=false` is declared on `@JoinColumn`).
- No one-to-one or many-to-many relationships, join tables, embedded/embeddable objects, or separate role table are present.

## Enum and workflow values

- `users.role` stores `UserRole` values as text. The enum values in source are `CUSTOMER`, `DELIVERY_AGENT`, and `ADMIN`.
- `parcels.status` stores `Parcel.ParcelStatus` values as text. The source enum defines `BOOKED`, `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, and `CANCELLED`.
- These are scalar columns, not foreign keys to lookup tables. The SQL migrations do not add database `CHECK` constraints for allowed values.

## Design and booking / delivery workflow

1. Registration persists an `AppUser` row in `users`, including its role and password hash. Login and JWT data do not create separate persistence entities.
2. A customer books a parcel. The service creates a `Parcel` with a generated tracking number and initial `BOOKED` status, associates it with the authenticated user, and inserts it into `parcels`.
3. The creator association is stored in `parcels.created_by_user_id`. The current schema does not store the delivery agent who later updates the parcel.
4. Delivery status changes update the existing parcel row. The implemented progression is `BOOKED` → `PICKED_UP` → `IN_TRANSIT` → `OUT_FOR_DELIVERY` → `DELIVERED`, with cancellation allowed at supported earlier states. There is no tracking-event/history table: only the current status and `updated_at` are persisted.
5. Booking/status email notifications use the creator user’s email address. Email itself is an external side effect and has no table in this schema.

## Validation notes and design issues

- The entity inventory contains exactly two JPA entities: `AppUser` and `Parcel`. DTOs, repository interfaces, enums, and service classes are not database entities. The repository has no `Address`, `Booking`, `Payment`, `DeliveryAgent`, assignment, or tracking-history entity/table.
- The entity mappings define `users`, `parcels`, their two unique constraints, and the creator foreign key. No additional FK is mapped.
- `AppUser.passwordHash` has no explicit `@Column(length=...)`, so JPA uses its default column length (normally 255); Flyway explicitly defines `VARCHAR(255)`. These match under the usual Hibernate defaults, but the mapping would be clearer with an explicit length.
- Flyway defines `password_hash VARCHAR(255)`, while JPA omits a length. This is a documentation/mapping clarity issue rather than an observed schema mismatch.
- `created_by_user_id` is nullable, so rows without a user are allowed by the schema even though parcel booking through the service always sets the authenticated creator. If every parcel must have an owner, this constraint is not enforced at the database level.
- Enum values are not constrained by the SQL schema; invalid text inserted outside the application could fail when Hibernate reads it.
- The diagram reflects current entity mappings. With `ddl-auto=update`, Hibernate may update a live database schema, but it does not remove obsolete columns/tables; a live database can therefore differ if it was manually altered or previously managed by Flyway. Compare against the target MySQL schema when exact deployment-state certainty is needed.

## Source files checked

- `src/main/java/com/ansaritech/zipparcel/zip_parcel_spring_boot_backend/entity/AppUser.java`
- `src/main/java/com/ansaritech/zipparcel/zip_parcel_spring_boot_backend/entity/Parcel.java`
- `src/main/java/com/ansaritech/zipparcel/zip_parcel_spring_boot_backend/entity/UserRole.java`
- `src/main/resources/application.properties` (`spring.jpa.hibernate.ddl-auto=update`)
