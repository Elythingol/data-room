# FUNCTION-001: Authentication and Account Recovery

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

The home route is an authentication entry point, not a marketing page. A visitor can create an account, sign in with email and password, sign in with Google, or request a password-reset email. An unauthenticated visitor must not be able to browse Data Room content.

## Components

### Route and shell

- `/` checks the existing Supabase session. It redirects an unauthenticated visitor to `/login` and an authenticated user to `/data-rooms`.
- `/login` is a focused, single-column authentication page with the product name and no landing-page content, navigation, or Data Room information.
- The login and registration forms are two modes of the same page. A visible text control switches between **Log in** and **Create account** without losing a deliberately entered email address.
- `/forgot-password` contains only a return-to-login control, page explanation, and email form.
- `/auth/confirm` is a temporary account-confirmation callback route. It exchanges the Supabase confirmation link for a session and then redirects to `/data-rooms`.
- `/auth/recovery` is a temporary callback route. It exchanges the recovery link with Supabase, then presents the new-password form. It is not a page a user normally navigates to directly.

### Login mode

- Inputs: email address and password, each with a label, inline validation message, and an accessible error association.
- Primary action: **Log in**.
- Secondary actions: **Continue with Google**, **Create account**, and **Forgot password?**.
- Password input supports show/hide password. The browser may use its password manager and autocomplete attributes.

### Registration mode

- Inputs: email address, password, and confirm password.
- Primary action: **Create account**.
- Secondary actions: **Continue with Google** and **Log in**.
- The password must meet the configured Supabase policy; the initial application policy is a minimum of eight characters. Confirm password must match before submission.

### Forgot-password and reset-password modes

- **Forgot password** accepts one email address and has a **Send reset link** action.
- After a valid submission, the form is replaced with a neutral confirmation: “If an account exists for this email, we have sent a reset link.” It offers a return to login and a resend action after the rate-limit cooldown.
- **Reset password** contains new password and confirm password inputs, then a **Save new password** action. It follows the same password-policy and confirmation rules as registration.

## Behavior

### Session-aware entry and route protection

1. On application start, the SPA restores the Supabase session before deciding the initial route.
2. While restoration is in progress, the app displays a small page-level loading indicator and does not flash protected content or the wrong form.
3. A signed-in user visiting `/login` or `/forgot-password` is redirected to `/data-rooms`.
4. A protected route with no valid session redirects to `/login`. A requested in-app route may be retained as an internal `next` path; external URLs and malformed values are ignored to prevent open redirects.

### Email and password sign-in

1. The user enters a syntactically valid email and a non-empty password, then selects **Log in**.
2. The frontend calls Supabase `signInWithPassword` using its publishable key.
3. The primary action is disabled and shows progress until the request resolves.
4. On success, the session is stored by Supabase and the user is sent to the safe `next` path or `/data-rooms`.
5. On failure, the page keeps the entered email, clears the password, and shows a neutral credentials error. It does not disclose whether the email is registered.

### Account registration

1. The user enters a valid email, a policy-compliant password, and the matching confirmation, then selects **Create account**.
2. The frontend calls Supabase `signUp` with the configured confirmation redirect at `/auth/confirm`.
3. The page displays a generic “Check your email to confirm your account” message. The account is not treated as signed in until Supabase returns a valid session.
4. The confirmation callback exchanges the Supabase confirmation token for a session and redirects to `/data-rooms`.
5. If the address is already registered, the page shows the same generic confirmation result and does not reveal whether an account exists.

### Google sign-in

1. The user selects **Continue with Google** from either authentication mode.
2. The frontend starts Supabase Google OAuth and sends the user to Google’s consent screen.
3. After Supabase completes the provider callback, the SPA restores the resulting session and redirects to the safe `next` path or `/data-rooms`.
4. Cancellation, a denied consent request, or a provider failure returns the user to `/login` with a recoverable, non-sensitive error and leaves the email/password form available.

### Password recovery and magic-link tracking

1. The user selects **Forgot password?**, enters a valid email, and selects **Send reset link**.
2. The frontend calls the unauthenticated NestJS recovery-request endpoint. It does not call Supabase’s client-side reset-email endpoint directly.
3. NestJS rate-limits the request, asks Supabase’s server-only Admin API to generate a `recovery` link, records the returned token hash and request status in `auth_recovery_requests`, then sends the link using Resend.
4. The endpoint always returns the same accepted response for a valid email, including for unknown accounts or delivery failures, so it cannot be used to discover registered email addresses.
5. The email contains a single-use, time-limited Supabase recovery link. Its destination is `/auth/recovery`; the visible page never displays the raw token or action link.
6. The callback exchanges the link with Supabase and shows the reset-password form only when Supabase has established a valid recovery session. An expired, already-used, malformed, or manually opened callback shows a “This reset link is invalid or expired” message with a new-reset-link action.
7. The user enters and confirms a new password. The frontend updates it through Supabase `updateUser` while the recovery session is valid.
8. On success, the frontend tells NestJS to mark the matching recovery-request record `COMPLETED`. The opaque request ID comes from the server-configured callback URL, and NestJS verifies it belongs to the recovered Supabase user. The frontend then signs the user out of the recovery flow and sends them to `/login` with “Password updated. Please log in.”

The database record is audit and support metadata only. It contains the Supabase-provided token hash and lifecycle timestamps, never a raw link, raw token, plaintext email, or password. Supabase determines whether a recovery token is valid or used.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Session check pending | Page-level loader; no protected-content flash. |
| Invalid email | Submission blocked with an inline message. |
| Passwords do not match | Registration/reset submission blocked; focus moves to the confirmation error. |
| Registration confirmation pending | Generic confirmation state; user can return to login or resend through the provider-configured path later. |
| Invalid login credentials | Neutral error; password cleared; account existence remains undisclosed. |
| Duplicate registration | Same neutral confirmation response as other registrations. |
| Google cancellation/error | Return to login with an actionable, non-sensitive message. |
| Recovery request throttled | Same generic response as an accepted request; resend remains unavailable until cooldown expires. |
| Unknown email or email delivery failure | Same generic recovery confirmation; no account enumeration. The backend logs delivery failure without the raw link. |
| Recovery link invalid, expired, or used | No password form; show a request-new-link action. |
| Reset password rejected by policy | Keep the user on the reset form and show the policy error. |
| Network failure | Keep safe form inputs, restore the action, and offer retry. Password fields are never persisted beyond the current browser form. |

## User flows

### Log in or register

```mermaid
flowchart TD
    A[Visit /] --> B{Valid Supabase session?}
    B -- Yes --> C[/data-rooms]
    B -- No --> D[/login]
    D --> E{Choose method}
    E --> F[Email and password login]
    E --> G[Create account]
    E --> H[Google OAuth]
    F --> I[Supabase session]
    G --> J[Email confirmation]
    H --> I
    J --> I
    I --> C
```

### Reset a password

```mermaid
flowchart TD
    A[Forgot password] --> B[Enter email]
    B --> C[Nest recovery-request endpoint]
    C --> D[Supabase generates recovery link]
    D --> E[PostgreSQL records token-hash audit row]
    E --> F[Resend delivers email]
    F --> G[User opens Supabase recovery link]
    G --> H[/auth/recovery exchanges link for recovery session]
    H --> I[Enter new password]
    I --> J[Supabase updates password]
    J --> K[Mark audit row COMPLETED]
    K --> L[/login]
```

## Acceptance criteria

- Visiting `/` never renders a landing page: an unauthenticated visitor reaches `/login`, while a valid session reaches `/data-rooms`.
- The login page supports email/password sign-in, account registration, Google OAuth, and a visible password-recovery path.
- Registration and reset forms reject invalid email, a non-compliant password, and non-matching password confirmation before making a request.
- Login and recovery request outcomes do not reveal whether an email address has an account.
- The recovery endpoint is the only application path that creates recovery links; it writes an `auth_recovery_requests` record for generated links without persisting a raw token, action link, email, or password.
- A valid recovery link permits one password change; invalid, expired, or used links do not expose the reset form.
- Successful login, confirmation, and Google OAuth enter `/data-rooms`; successful password reset returns the user to `/login`.
- All pending submissions show progress and cannot be submitted twice.

## Related decisions

- [ADR-002: Frontend Stack Decision](../Technical_decisions/ADR-002-frontend-stack.md)
- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [ADR-005: GitHub, Railway, Docker, and Environment Configuration](../Technical_decisions/ADR-005-github-railway-docker-deployment.md)

## References

- [Supabase password authentication and reset email](https://supabase.com/docs/guides/auth/passwords)
- [Supabase Admin `generateLink`](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)
- [Supabase OTP verification](https://supabase.com/docs/reference/javascript/auth-verifyotp)
