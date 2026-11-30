# FIND IT

A community lost-and-found demo with SQLite-backed accounts, shared reports, and item photos.

## What's new

FIND IT includes a local account flow and a shared community board:

- Secure sign-up and sign-in with email validation and password checks
- SQLite-backed user accounts with a local demo auth flow
- XOR-based encoding for stored email and password values
- Local demo credential storage in SQLite; values are not stored as plain text, but XOR is intentionally not production-grade security
- Modularized
- User and admin roles with server-checked access control; admins can promote users to admin, but there is no super-admin role
- Demo accounts for quick local testing
- Login and registration UI with password visibility toggle and account-mode switching
- Shared community board with searchable lost-and-found posts and item-photo thumbnails
- Responsive forum-inspired dashboard layout with compact navigation, post filters, image-first cards, a recent-activity sidebar, and uncluttered post/profile dialogs, while retaining the original light background and green accent color scheme
- User-created posts are held for admin approval; users can track their submissions while admins review, hide, update status, edit, or delete posts
- Admin-created posts are published immediately
- Users and admins can upload their own profile pictures
- Admin-only **Manage members** navigation tab for promoting users to admin
- Updated responsive UI with clearer focus states and lightweight hover/entry transitions
- Supplied FIND IT logo used in the page headers and browser tab icon
- Account registration and sign-in with email and password-policy validation
- Admin and user roles with session-based access control
- Demo accounts for quick local testing
- Admin-only report creation, editing, and deletion
- Admin-only upload and replacement of one photo per report
- JPG, PNG, and WebP photo support, up to 5 MB per image
- Signed-in users can browse reports and view their photos
- Shared report and image storage in the local SQLite database
- Searchable report cards, responsive layouts, and the FIND IT logo

## Run locally

Install Node.js 22.5 or later, then run these commands from this folder:

```powershell
npm start
```

Open <http://localhost:3000>. On first start, FIND IT creates
`data/findit.sqlite`, adds the demo accounts below, and seeds the sample reports.
Registration is available from the "Create an account" link on the login page.

## Demo login

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@findit.test` | `FindIT-admin-2026` |
| User | `user@findit.test` | `FindIT-user-2026` |

New accounts need a valid email and a password with at least 8 characters, one
uppercase letter, one number, and one special character. The local demo stores
credentials in the SQLite database on this computer using a simple XOR-based
student encryption layer. This is intentionally not production-grade security,
but it keeps the demo data hidden from casual inspection.

The main code is split by job: `server.js` serves the pages and account API,
`src/database.js` creates and reads the SQLite database, `src/auth.js` handles
sign-up and sign-in, `src/passwords.js` manages the encrypted demo credential
flow, `src/community.js` stores posts and profile images, and
`shared/password-policy.js` shares the password rules between the browser and
server. `app.js` handles the login and registration form; `home.js` checks the
server session and displays the board, posting form, and admin review tools.
The dashboard follows the supplied forum-style format without adopting its
dark colors: it keeps FIND IT's original light background and green accents,
with a compact searchable top bar, filterable image-first post cards, a
community activity sidebar, and dialogs for creating posts and updating profile
pictures. Admins can switch between review submissions and the dedicated
**Manage members** taskbar view; users can switch to their own post history.
The layout adapts to mobile screens.

### Admin dashboard screenshot

The screenshot below shows the admin taskbar and the dedicated member-management
view, including the user-to-admin promotion control.

![FIND IT admin dashboard with Manage members selected](./assets/dashboard-manage-members.png)

Sign-in sessions are kept in server memory and end when the server restarts.
This setup is for local use, not production hosting. A public service needs
HTTPS, persistent sessions, and production access checks for admin actions.
Posts, post images, profile pictures, and accounts are stored in the local
SQLite database, so they are shared across browsers that connect to this same
running app. Uploaded images must be PNG, JPEG, or WebP and smaller than 3 MB.

## Post review and community policy

User submissions stay private to their author and admins until approved. Admins
can review pending posts, publish or hide them, mark an item open or resolved,
edit post details, and delete posts. Before approving, check that the post is a
relevant lost-and-found report, has a useful and accurate description, avoids
unnecessary personal or sensitive information, and does not contain spam or
content that violates applicable terms and policies. Hidden posts are not shown
on the public board. Admin-created posts are published immediately.

Every signed-in user and admin can change their own profile picture. Admins can
promote regular users to admin; the app intentionally has no super-admin role.
uppercase letter, one number, and one special character.

## Notes

This project is intended for local demonstration, not production hosting.
Demo credentials are stored using a simple, reversible XOR scheme; this is not
production-grade password security. Sign-in sessions are kept in server memory
and end when the server restarts. A public deployment needs HTTPS, secure
password hashing, persistent sessions, and production account management.

Reports and uploaded images are stored in `data/findit.sqlite` and shared by
users connected to this server.

## Test

```powershell
npm test
```

The current automated results and a cross-reference to the Team 8 project
proposal's TC-01–TC-18 matrix are documented in [TEST-CASES.md](./TEST-CASES.md).
That document distinguishes passing automated tests from manual checks and
features that remain unimplemented.
