# Campus ID

Module 1 covers student registration and payment. Module 2 adds the School Admin dashboard for student records, staff invitations, card design, and printing. Module 3 covers platform administration and card issuance. Module 4 adds Department Admin activation and card replacement. Module 5 adds Security Guard verification and Android NFC scanning. See [PROJECT_PLAN.md](PROJECT_PLAN.md) for all five modules.

## Try the student portal on localhost

Use the system-installed Node.js 22.12 or newer. Run `npm ci` if you need to install dependencies, then start the demo.

```powershell
npm run dev:demo
```

Open the **Campus ID demo** URL printed in the terminal. It uses local PostgreSQL, simulated email and checkout, and the same registration, card preview, and print workflow. The demo normally opens on port 3001 and prints another loopback URL if that port is busy. Demo data resets when the terminal stops.

1. Choose **Create student account**. Use a sample email such as `student@example.com` and a test password.
2. Choose **Open demo inbox** in the banner and open the verification link. Fill in the application, capture a photo, and upload a sample signature.
3. Review and confirm the application, then choose **Open demo checkout** and **Complete demo payment**. The status page shows the print job, and the demo inbox receives the payment message.

## Connect Supabase and Stripe test mode

Use a development Supabase project and Stripe test mode for integration testing.

1. Copy `.env.example` to `.env`. Fill in `DATABASE_URL` with the Supabase transaction pooler URL and `DIRECT_URL` with the session pooler URL. Add `schema=student_id` to the session URL’s query string. Use freshly rotated credentials and the provider-recommended TLS configuration. Leave the `student_id` schema off the Supabase Data API's exposed schema list.
2. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SECRET_KEY` from the Supabase dashboard. Configure Supabase Auth email delivery for verification and recovery messages.
3. In Supabase Auth URL Configuration, set the Site URL to `APP_URL` and add `http://localhost:3000/s/**` to the allowed redirects for local testing. Use the corresponding HTTPS URL in staging. Enable email confirmation and update the email templates below.
4. Set `STRIPE_SECRET_KEY` to a Stripe test key. Run the Stripe CLI in its own terminal and copy the listener's signing secret to `STRIPE_WEBHOOK_SECRET`. Fill in the app's SMTP settings for payment emails and password setup invitations for existing accounts. Supabase Auth uses its own SMTP configuration for account email.
5. Install dependencies, apply the migration, create the demo school and private bucket, and start the app.

```powershell
Copy-Item .env.example .env
# Fill in .env before running these commands.
npm ci
npm run db:migrate
npm run setup:demo
npm run dev
```

Open [Demo Academy](http://localhost:3000/s/demo-academy). The seed includes four departments and a **USD 5.00** test fee. Register with an email address that can receive the verification link. Camera access on a separate mobile device requires an HTTPS host.

In separate terminals, keep the webhook listener and worker running. Restart the app after setting the webhook secret. The return page also checks the saved Checkout session with Stripe, and **Refresh status** repeats that check for a pending payment.

```powershell
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to http://localhost:3000/api/stripe/webhook
npm run worker
```

`npm run worker -- --once` processes ready jobs and exits. Deploy the worker as a persistent Node process alongside the app. Stripe retries failed webhook deliveries. Rendering and email jobs retry independently. Inspect the worker log and the private `Job` table if a job exhausts its retries.

### Supabase email links

Use this link in the **Confirm signup** template.

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&redirect_to={{ .RedirectTo }}">Verify email</a>
```

The **Reset password** template can use the standard Supabase confirmation link or the token hash link below. If the standard link returns a one-time code, open it in the same browser that requested the reset.

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&redirect_to={{ .RedirectTo }}">Reset password</a>
```

The app validates the Supabase token and redirects to the student portal. Student assets are served through an authenticated same-origin endpoint from private Storage.

## Module 1 acceptance checklist

- Create and verify a test student account, sign out, sign back in, and try password recovery.
- Save a draft and reload it. Open the camera, take a photo, retake it, and upload a JPEG or PNG signature.
- Review the generated card, then return to edit and review again. Confirm that another student account cannot fetch your draft or images.
- Confirm the application and check that its details lock. Start Stripe Checkout, cancel, and return to it.
- Complete checkout using Stripe test-card details. Verify that progress changes from pending to **Payment confirmed** and then **Print-ready card generated**. Check the confirmation email.
- Resend the same payment webhook in your test environment. Verify there is one card issue and one job for each follow-up action.

## Module 2 School Admin

### Local demo

Start `npm run dev:demo` and open the URL printed in the terminal. Choose **Open demo inbox** and open the invitation for `school-admin@example.com` to set the Demo Academy admin password. The inbox also has an invitation for `west-admin@example.com` at West Academy. Use separate browser profiles or private windows to test both schools.

From the demo application's header, choose **School Admin** to return to staff sign-in. Department Admins can accept an invitation, set a password, and use Card activation. Security Guards can accept an invitation, set a password, and use the school’s verification portal.

### Existing Supabase development setup

Apply the Module 2 migration before restarting the app and card worker. It adds staff memberships, school audit records, and a render version to card issues. Existing card PNGs start at version 0.

Before sending the first invite, add `http://localhost:3000/admin/**` or the equivalent HTTPS staging URL to the allowed Supabase Auth redirects. Configure Supabase SMTP for invite delivery and use this link in the **Invite user** email template. The recovery template above also works for staff resets. [Supabase Auth email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&redirect_to={{ .RedirectTo }}">Accept staff invitation</a>
```

```powershell
npm run db:migrate
npm run setup:school-admin -- demo-academy admin@example.com
```

Use the development school's slug and the admin's work email. A new user receives a Supabase invitation. Someone with an existing account receives an invitation through the app’s SMTP relay. Its one-time password setup link opens the staff acceptance page and updates the password on that Campus ID account after they submit the form. To send a new email for the same school and account, run the setup command again. Set `APP_URL` to a reachable HTTPS address when recipients need to open links from another device.

### Module 2 acceptance checklist

- Create a student application in each demo school. Sign in as each School Admin and check that student searches, private photos, and CSV exports stay within that school. Search by name, registration number, and any assigned UID.
- Invite a Department Admin for a specific department and a Security Guard for the school. Accept both invitations and verify that neither account can enter the School Admin dashboard.
- Upload card artwork and position the photo, name, registration number, and signature. Render a sample, publish, and check a new student application's preview.
- Complete a test payment and download the 300 DPI PNG and print CSV. Correct the paid student's details before printing, then verify the new PNG and CSV reflect the correction.
- Sign out and check that the private download URLs are unavailable.

## Module 3 Super Admin

### Local demo

Run `npm run dev:demo`, open the printed URL, then select **Open demo inbox**. Accept the invitation for `super-admin@example.com` and set a demo password. Return through **Super Admin** in the demo banner. Demo Academy and West Academy are available for testing.

### Existing Supabase development setup

Apply the additive Module 3 migration before restarting the web app and card worker. Add `http://localhost:3000/platform/**` or the equivalent HTTPS staging URL to the allowed Supabase Auth redirects. The **Invite user** and **Reset password** templates above also support the Super Admin portal.

```powershell
npm run db:migrate
npm run setup:super-admin -- admin@example.com
```

Use an authorized operator's email. Accept the invitation and sign in at `/platform/signin`. New schools need departments and a card design. A Super Admin creates departments and invites the School Admin, who publishes the design in their own dashboard. Fees use the currency the Stripe account can charge. [Stripe supported currencies](https://docs.stripe.com/currencies)

### Module 3 acceptance checklist

- Create a school, add and rename a department, change the fee, and invite a School Admin. Disable and re-enable the school to check access.
- Complete payments at two schools. Verify that **Overview** shows gross confirmed amounts grouped by school and payment currency. Fees already recorded on an application keep their original amount.
- In **Cards and printing**, use the ready-to-print filter and download a batch ZIP. Each batch contains up to 20 print PNGs, matching portraits, and a manifest. Check that downloading preserves the print status.
- Open a card and mark it physically printed. Assign its 10-digit factory UID, try the same UID on a second card, then correct the first UID. Export the card manifest and check the audit history. To retain leading zeros in a spreadsheet, import the UID column as text.
- Set an optional expiry date, mark a card awaiting pickup after handoff, and revoke a printed card with a reason. The expiry date is inclusive in UTC. Revocation reserves the assigned UID. Student status should reflect the issuance changes.
- Sign in as a School Admin and check that the Super Admin pages and download URLs require Super Admin access.

## Module 4 Department activation and replacement

### Local demo

Start `npm run dev:demo` and open the URL printed in the terminal. Choose **Open demo inbox** and set a password for the account you want to test. Use separate browser profiles or private windows for each role.

| Account | Access |
| --- | --- |
| `department-admin@example.com` | Demo Academy, Engineering |
| `science-admin@example.com` | Demo Academy, Science |
| `west-department@example.com` | West Academy, Engineering |
| `super-admin@example.com` | Super Admin, printing and replacements |

Department Admins sign in through the school staff page, for example `/admin/demo-academy/signin`. Successful sign-in or password setup opens `/department/demo-academy`. Students open **Card replacement** from their card status page. Super Admins open **Replacements** from the platform navigation.

### Existing Supabase development setup

Apply the Module 4 migration to your configured development database before testing. Restart the Next.js app and the card worker after it finishes.

```powershell
npm run db:migrate
```

In the School Admin dashboard, open **Staff** and send a **Department Admin** invitation with the desired department. Use the existing staff sign-in and Supabase Auth redirect configuration. Run `npm run worker` in a second terminal so it renders the replacement card when approved.

### Module 4 acceptance checklist

1. Register and pay for a Demo Academy Engineering student. As Super Admin, mark the card physically printed, assign a 10-digit UID with leading zeros, and mark it awaiting pickup.
2. Sign in as the Engineering Department Admin. Look up the UID, verify the photo and details, confirm the identity check, and activate the card. Look up the same UID again and confirm it shows **Activated**. Review the recorded activation on the Super Admin card page.
3. Try the same UID from the Science department and West Academy portals. Both should show no matching card. Try a card with a past expiry date. It should show **Expired** and offer no activation. The expiry date is inclusive in UTC.
4. As the student, request a replacement. The old card stays in its current state while the request is pending. A declined request includes the reviewer's reason and leaves that card's status intact.
5. Approve a pending request as Super Admin. The old issue becomes **Revoked**, its UID stays reserved, and the replacement enters the existing print queue with the original payment. The student can see the decision and the new issue number.
6. Mark the replacement printed, verify that the original UID is rejected, assign a different UID, and mark it awaiting pickup. Activate the new card as the Department Admin for the student's current department.

## Module 5 guard verification and Android NFC

### Local demo and Supabase development

Use `npm run dev:demo` for an isolated run with sample data. The demo inbox includes `guard@example.com` for Demo Academy and `west-guard@example.com` for West Academy. Guard invitations and regular staff sign-in open `/guard/<school-slug>`.

To run Modules 4 and 5 against your configured Supabase development database, apply the migrations and then restart the app and worker.

```powershell
npm run db:migrate
```

A School Admin invites guards from **Staff** and reviews checks in **Verification log**. Each check records UTC time, school, guard, method, and outcome. Previously issued cards can be verified manually as soon as the migration is applied.

### Bind a physical card for NFC

1. On compatible Android Chrome over HTTPS, open the card in **Super Admin → Cards and printing**. Enter the 10-digit factory UID with its leading zeros.
2. Tap **Read NFC serial** and hold the physical card near the phone. Save the serial that Chrome reports for that specific card. You can also paste a serial already read from the card. The app does not write to the card or convert a hex serial into a decimal UID.
3. Mark the card awaiting pickup and have the Department Admin activate it. If identifiers are corrected on an activated card, verify the cardholder and activate it again before gate entry. A UID correction clears the previous serial unless a different serial is supplied with the correction. To rebind the same serial after a UID correction, save the UID first and then save the serial.
4. On the guard page, tap **Scan NFC**, allow the prompt, and present the card. Manual UID verification remains available if the phone or card cannot expose a stable Web NFC serial. [Chrome Web NFC requirements](https://developer.chrome.com/docs/capabilities/nfc)

### Modules 4 and 5 acceptance checklist

- Look up the new UID from the correct guard portal before activation and check **Awaiting Pickup**. Activate it using the [Module 4 checklist](#module-4-acceptance-checklist). Verify it again and check **Active**, the portrait, and the printed student details.
- Check a past expiry, a revoked original UID after replacement, a malformed or unknown UID, and the same card from the other school. Expect **Expired**, **Revoked**, and **Invalid UID** for the last two. Only **Active** is eligible for entry, subject to the portrait comparison.
- Confirm that the School Admin’s log shows manual and NFC attempts and excludes the other school’s results. Check that results display properly on desktop and mobile.
- On HTTPS staging, use production card samples on Android Chrome. Test a successful scan, denied permission, an incompatible card, and manual entry. For a replacement card, bind its own serial and confirm the original serial still reports **Revoked**.

## School inquiries

The homepage contact form saves the school name, contact name, work email, and optional note. Requests from the same email and school name are kept as one inquiry.

Apply the latest migration with `npm run db:migrate`. Sign in as a Super Admin, open **School inquiries**, and choose **Send invitation** on a request. Campus ID sets up the school from the submitted name, assigns a unique registration slug, and sends the School Admin invitation. The school starts with a USD 5.00 card fee, a General department, and a published starter card design. The created school is linked on the inquiry so you can change those settings or retry email delivery if needed.

## Checks

```powershell
npm run lint
npm run typecheck
npm run build
npm test
```

PostgreSQL integration tests run when `TEST_DATABASE_URL` points to an isolated, migrated test database. They use synthetic student records and contact no payment provider. See the [Stripe test card documentation](https://docs.stripe.com/testing) for the separate provider test.

