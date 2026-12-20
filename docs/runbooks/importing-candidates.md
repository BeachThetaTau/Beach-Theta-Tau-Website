# Importing deliberation candidates

## Option A: Admin panel (recommended)

1. Export the recruitment response sheet as CSV. The first row must be a header row with at least an **Email** column. Name, Major, Grad Year, Photo (Google Drive link), and Event columns are detected automatically; use the **Download CSV template** link in the panel for an example.
2. Sign in with an admin account and open the **Admin panel**.
3. In the Deliberations section, drag the CSV onto the drop box (or click it to browse).
4. Review the preview: unique candidate count, how many are new vs. already exist, and any warnings (skipped rows, missing names, undetected columns).
5. Click **Create N profiles**.

Re-importing is safe. Profiles are keyed by lowercased email; blank cells never overwrite existing values, events are added to a candidate's existing events, and `bidReceived` is never changed on existing profiles. Rows for the same email are grouped into one profile.

Writes happen in the browser using the admin's own Firestore permissions (`delibs` is admin-write in `firestore.rules`), so no deployment or command line is needed.
