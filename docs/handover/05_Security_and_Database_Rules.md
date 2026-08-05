# Security & Database Rules

Data security is paramount in SurveyVault. The system relies heavily on Firebase's rule-based security model.

## User Roles
The application strictly defines two primary roles:
1. **Admin (`role: 'admin'`):** Full master access to the system. Can view all requests, forms, users, and manage global settings.
2. **Subadmin (`role: 'subadmin'`):** Staff/Employee access. Has a dedicated dashboard to manage specific assigned service requests or perform operational tasks without full administrative privileges.
3. **Client (`role: 'client'`):** Restricted access. Can only view and interact with data specifically assigned to their `userId`.

## Firestore Security Rules (`firestore.rules`)
These rules are deployed to Firebase and govern every read/write request to the database.

**Key Concepts:**
- `isAdmin()`: Custom function checking if the requesting user's document has `role == 'admin'`.
- `isOwner(userId)`: Custom function checking if the requesting user's UID matches the document's assigned `userId`.

**Security Highlights:**
- **Users Collection:** Users can read/write their own profile. Admins can read/write all profiles.
- **Requests Collection:** Clients can only read/update requests where `request.userId == request.auth.uid`. Admins have global access.
- **Invoices:** Clients can view their invoices; only Admins can create or modify them.

## Storage Security Rules (`storage.rules`)
Similar to Firestore, Cloud Storage is protected by rules.

- Users can upload files (e.g., profile pictures, request attachments).
- Files are typically stored in paths containing the `userId` or `requestId` to ensure proper scoping.
- **Client Visibility:** Specific internal files uploaded by admins have metadata flags preventing client access.

## Data Validation
In addition to access control, Firestore rules enforce data integrity:
- Validating required fields upon creation.
- Preventing unauthorized modification of critical fields (like `paymentStatus`).

> [!TIP]
> Whenever updating `firestore.rules` or `storage.rules`, always test thoroughly using the Firebase Emulator Suite to ensure clients are not accidentally locked out or granted unauthorized access.
