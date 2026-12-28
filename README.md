# NEXUS

[Download NEXUS](https://alim-ansari.github.io/nexus/#downloads) · [Explore the demo](https://alim-ansari.github.io/nexus/app/#demo) · [Release files](https://github.com/alim-ansari/nexus/releases/latest) · [Installation guide](docs/releases.md)

The standalone editions use a local profile name and passphrase. No email or account server is required. Encrypted .nexus backups move data between devices. Windows, macOS, Linux and Android have native packages. On iPhone and iPad, install the web app from Safari.

**Android 11+** · [Install the APK, enable biometric unlock and transfer encrypted backups](docs/android.md).

**Linux desktop** · [Install, run the demo, restore a vault and update offline](docs/desktop.md). Build with `pnpm desktop:build`. The standalone executable needs no API, MongoDB or account server. The web edition below is a separate deployment.

An offline-capable, self-hosted personal workspace for notes, tasks, planning, habits, study, reflection, custom databases, finance, health, life tracking and on-device automation. This is an early development build. Use test data until security review. See [progress](PROGRESS.md), [architecture](ARCHITECTURE.md), [security](SECURITY.md) and [roadmap](ROADMAP.md).

## Local presentation demo

After installing dependencies, run `pnpm demo` and open [the demo](http://127.0.0.1:5180/). The first run may download MongoDB. This starts a separate, disposable database and loads 400 fictional records dated relative to launch. The normal app remains on localhost:5173. The standalone editions include the fictional demo. The separate self-hosted web deployment leaves it out.

The demo supplies its own temporary login and vault credentials to anyone who can open the local server. Use fictional data only. Reload to return after locking. Edits persist across reloads until you stop the server with Ctrl+C. Run `pnpm demo` again for a fresh workspace. Close old demo tabs before restarting. A private browser window keeps the local cache separate. Browser preferences can persist in a regular profile. The demo needs its local server running and skips service worker registration. For a remote audience use screen sharing.

**Suggested three-minute tour**

1. On Home, open **Review large-print maps** and follow the workshop theme into Plan → Projects. Search for `#workshop` with Ctrl or Cmd + K.
2. Open **Workshop supplies** in the sidebar to see project materials, calculated values and chart or gallery views.
3. In **Career → Job applications**, show the six-stage board. Open **Body** for sleep, training and nutrition history, then **Wealth** for INR balances, budgets and transfers.
4. In **Insights**, switch to Month to compare activity. In **Assistant**, preview `Task: Send workshop photos tomorrow` and `Note: The map exercise worked well` on separate lines. Apply and undo the changes. Three example automations start paused.

## Private production deployment

Use the [production runbook](docs/production.md) and `scripts/production`. The separate production stack uses authenticated MongoDB, owner enrollment, HTTPS and encrypted host backups.

## Local Docker Compose development

Install Docker with Compose v2. From this folder run

```sh
cp .env.example .env
docker compose up --build -d
docker compose ps
```

Open http://localhost:8080 and choose **Create account**. Use different credentials for your account and vault. Keep the recovery key offline. Registration is open to anyone who can reach the server. Keep deployment private. No external accounts, API keys or subscriptions are needed.

The development stack binds to loopback. It has open registration and a network-isolated development database. Use the production runbook for remote access.

## Local development

Use Node 24, pnpm 10.25.0 and MongoDB Community 8 on loopback. Run the following in the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

On Linux or macOS without a running MongoDB, substitute `pnpm dev:local` for `pnpm dev`. This launches a real loopback-only MongoDB with persistent storage under `.local/mongodb`. The first launch may download the binary. Use only for development on a trusted machine.

Open http://localhost:5173 exactly. Vite proxies API and WebSocket requests to port 3000. Default MONGO_URI is mongodb://127.0.0.1:27017/nexus. Override it in the shell if needed. The Compose .env is for Docker only. For a service worker use the built app with `pnpm build`, then `pnpm api` and `pnpm --filter @nexus/web preview` in separate terminals. Install from a supporting browser's app menu. Use HTTPS or localhost with Web Crypto, IndexedDB, WebAssembly, Web Locks and service workers enabled.

## Daily use

Sign in online once per browser and unlock the vault. Save edits explicitly before locking or leaving. Saved changes remain on this browser while offline and resume syncing on unlock. Check the sync indicator before switching devices. Resolve a conflict by reviewing both versions. Signing out requires connectivity and clears the remembered account. It retains encrypted IndexedDB data. Sign back into the same account to resume uploads. Clearing site data destroys pending edits.

In Settings download an encrypted snapshot of current local items, including archived items. First sync and resolve conflicts. Restore with its original passphrase or recovery key into an unlocked vault. Preview the count before adding copies. The archive excludes deleted items, sync history, credentials and preferences. The combined payload limit is 24 MB. A restored copy receives a new ID.

### Productivity

- Home shows open tasks, this week’s schedule, reminders, inbox items and recent notes. Pick a day to preview its events and select the schedule heading to open that day in Plan. Use **Customize dashboard** (sliders) to choose widgets and their order. If you already customized Home, turn on **Schedule** there.
- Press Ctrl/Cmd + Enter for quick capture. Check suggested English dates, destination and local reminder time before saving. Open an inbox item and use Save as to file it without copying it.
- Press Ctrl/Cmd + K to search across the unlocked workspace, including archived items. Combine words, #tags and exact due dates in YYYY-MM-DD format. Use **Search in** to filter by record type and **Modified on** to narrow by date. Press Enter for the first result or Tab through results. Escape closes the dialog.
- Set a task priority and calendar due date. Expand **Project, estimate & repeat** to link work or set a schedule. Completing a repeating task advances one occurrence on the same record. Daily, weekly and monthly schedules follow local calendar time on the completing device. Short months clamp the date to their last day. Past occurrences remain due until completed or rescheduled.
- In the task editor, expand **Reminders & tags** to add up to eight additional reminder times. Unlock to review missed reminders, snooze by ten minutes or dismiss. Optional browser alerts require permission in Settings and an active unlocked app. Background throttling can delay alerts. Closed or locked apps cannot schedule reliable notifications. Completed and archived items are excluded.
- Undo the most recent edit, completion or deletion before navigating away. Review conflicts from the workspace banner. Inactivity locking discards unsaved edits.

### Planning

Open **Plan** in the sidebar or the phone menu. Swipe horizontally across the section tabs on narrow screens.

- In Planner, choose a day and expand **Planning hours** to set availability or reuse a time block. A task's Block action proposes the first open interval that fits its estimate. Save the proposal to reserve time. Reuse a block to copy its duration and details onto another day. Longer horizons group open tasks, project deadlines and goals. Lifetime includes undated plans.
- Calendar has month, week, day, year and agenda views. Select a range to create an event. Enter a calendar name and a time zone for timed events. Drag a single event to move it. Daily, weekly and monthly series require an end date. Editing a series changes all occurrences. Event reminders are single alerts in device time.
- Calendar import accepts up to 500 individual VEVENT entries in a file under 2 MB. Each import creates copies. Expand recurring series before importing. Export requires the vault passphrase and produces **unencrypted** ICS for events in the visible range and selected calendar. It expands repeats. Transfer does not include reminders or task relationships.
- In Goals, set a target and update your progress. Link projects or habits to that goal. Add project tasks and check off milestones. Use the template action to copy a project outline. Archiving a parent leaves linked records intact.
- In Habits, choose weekdays, a unit and a target. Log the total for each day or skip with a reason. The 28-day view excludes rest days and skips. Click a cell to review that day. Group existing habits under Routines. Logging there updates the same habit.
- In Focus, choose a timer and optionally link a task and project. Elapsed time survives reload and automatic locking. Finish to record a session. A finished Pomodoro suggests a five-minute break. Start the break manually. Alerts still require an open, unlocked app.

### Mind and private notes

- Open **Mind** for journals, articles, courses, books, flashcards, ideas and principles. **Private notes** stays in the main navigation. Search covers all of these records locally.
- Write documents in Markdown, use Rich text for formatting, or open Outline to collapse heading sections. Raw HTML is treated as text. Rich editing supports a subset of Markdown and can normalize formatting. Use Markdown mode to preserve unsupported syntax. Use the page links panel to nest or connect pages. A folder name can include a path. Mark a document as a template to create copies.
- Titled notes, articles, ideas and principles save locally after a 2.2-second pause. Wait for confirmation or press Save before leaving. Version history keeps up to ten previous titles and bodies within a 60 KB budget. Export Markdown requires the vault passphrase and creates a plaintext file.
- Journals require explicit saving. Select a calendar date and a prompt or write freely. Search across dates, moods and prompts. When creating an entry you can set a separate passphrase. **Losing the entry passphrase makes that entry unreadable even with your recovery key.** Keep it separately. An extra lock cannot retroactively protect earlier revisions.
- In Learning, put one lesson per line and use Chapter / Lesson to group them. Add study sessions, set the next revision date and create linked flashcards. Reveal an answer and rate it to schedule the next review. Again keeps the card due today.
- In Books, set page count, status and rating, record sessions and keep highlights and lessons. Log the latest page reached to update reading progress.

### Databases and navigation

- Open **Databases** and choose a blank database, Inventory or Tracker. Templates define fields without adding records. Pick an icon, expand a field to edit its options, add fields and optionally pin the database to the sidebar. An existing field keeps its type. Retire and restore fields in **Edit database**. Retired values and archived databases remain in the encrypted workspace.
- Use **New record** to enter values. Enable **Save as record template** to reuse the values under a new title. Relationship fields link to one record each. Open a record to see incoming links. An unavailable target may be archived, deleted, in conflict or awaiting sync.
- Choose Table, List, Gallery, Kanban, Calendar, Timeline or Chart. In **View settings**, choose filters, sort order, date, visible fields, measure and calculation. Change the name before **Save as new view**, or use **Update view**. **Make default** puts the view first. Temporary choices can be lost when leaving. For editable Kanban lanes group by Status or Single select. Chart bars show absolute magnitude and labels retain the sign.
- Formulas accept decimal literals, numeric inputs in square brackets, parentheses and the four arithmetic operators. Try `[Quantity] * [Price]`. The input names must match exactly. No functions or references to other formulas. Missing values and division by zero display `#ERROR`. Numeric summaries skip errors and blanks. Count counts records. Durations use whole minutes, ratings range from 0 to 5 and progress from 0 to 100. Currency fields accept two fractional digits. Arithmetic uses 40 significant digits without currency conversion.
- Limits per database are 48 fields including retired fields and 30 saved views. Attachments share a 96 KiB allowance per record. The complete serialized record including encoded files must fit in approximately 299 KB. Download requires your vault passphrase and creates a plaintext copy.
- In **Settings → Navigation and modules**, rename, reorder or hide built-in sections, choose a landing page, and configure four mobile shortcuts around quick capture. More opens the full menu. Settings remains reachable. Save the layout on each device. Database pins and saved views sync across devices.

### Wealth

- Open **Wealth** and choose a default currency for this browser. INR is the initial choice. Each currency has separate totals. Create a named account and enter a signed opening balance, negative for debt. Closing an account retains its history and remaining balance. Use a signed adjustment to correct an opening balance.
- Record income, expenses, refunds, adjustments or transfers. A transfer moves one amount between different accounts in the same currency. Split an expense or refund among categories with amounts that add up to the total. Attach a receipt up to 96 KiB. An existing receipt stays with the record. Confirm postings before saving.
- Select a transaction to correct, void or reinstate it. Expand **Correction history** to inspect earlier values. Voiding excludes the transaction from calculations. Future transactions appear under upcoming payments and count toward balances from their transaction date. Resolve sync conflicts before reading totals.
- **Budgets** start on the chosen date. Daily, weekly, monthly and yearly limits can apply to all spending or to a category with an exact matching name. A rollover includes both unspent amounts and overspending from earlier periods. In-app alerts appear at 80% and when the limit is reached or exceeded.
- **Plans** tracks savings, emergency funds, investments, assets, liabilities, loans, purchases, wishlists and recurring transactions. Update savings progress and asset valuations manually. Enter only investments, assets and debts outside the account balances to avoid double counting. A loan plan tracks the outstanding principal separately. Record the original cash movement separately if needed. **Record repayment** posts cash received for money lent as income and cash paid on debt as an expense. The outstanding balance changes by the same amount.
- For bills, instalments, subscriptions, renewals and recurring transactions choose a first due date and frequency. **Review payment** prepares the next occurrence. Select accounts and confirm the amount to post it. Voiding a payment leaves its date consumed. Reinstate it from Transactions if needed. No bank connection or payment is made.
- **Reports** shows the selected month and 11 earlier months. Cash flow is income less expenses after refunds. Adjustments affect balances separately. Transfers never count as income or spending. Savings rate divides cash flow by positive income. Percentage displays truncate to two decimal places.

#### Transaction CSV

Use **Wealth → CSV**. The first row must match this header exactly.

```csv
date,type,account,destination,amount,currency,category,title,description,splits,reference
```

Use YYYY-MM-DD, one of Expense, Income, Refund, Transfer or Adjustment, an exact open account name, and the selected currency. Only transfers need a destination name. Amounts take at most 16 whole digits and two decimal places. Only adjustments accept negative amounts. For splits use a CSV-quoted JSON array with category and amount strings. Leave unused cells empty. Use a stable, unique reference per source account. With a blank reference only identical rows are recognised as repeats. Review all rows before confirming. A rejected row prevents the entire batch from being added. Files are limited to 1 MB and 500 entries.

CSV downloads require your vault passphrase and create plaintext. Spreadsheet-sensitive text is prefixed with an apostrophe. CSV includes current non-void transactions in one currency. Use encrypted snapshots to preserve accounts, schedules, linked repayments, corrections and attachments. Restoring a snapshot creates copies, including copies of accounts, so restoring into an existing ledger can double totals.

### Health, work and personal collections

Open **Body**, **Career**, **Deen** or **Life** and choose a tracker. Save its database definition before adding rows. The same data is editable in Databases. Meals and groceries can reuse existing food and recipe records. Review serving sizes before using nutrition totals. Workouts track sets, reps and load. Sleep belongs to the wake date. These summaries reflect your entries and provide no diagnosis. Prayer schedules use manual times. You can hide sections in Settings.

### Assistant and automation

Open **Assistant** with Ctrl or Cmd + Shift + A. Select **Start dictation** or type an English request. Dictation shows an editable transcript and previews the result. For typed text, select **Preview or search** or press Ctrl or Cmd + Enter. You can add commands on separate lines. Dictating with text already in the box adds another line.

| Intent | Example |
| --- | --- |
| Create a task | Add a task to buy milk tomorrow |
| Check the list | What tasks do I have tomorrow? |
| Move it | Move buy milk to Friday at five PM |
| Finish it | Mark buy milk as done |
| Delete it | Delete the task buy milk |
| Create a note | Take a note called Packing saying Bring shoes |
| Read it | Read my note Packing |
| Edit it | Update my note Packing to say Bring boots |
| Append text | Add socks to my note Packing |
| Rename it | Rename note Packing to Travel |
| Delete it | Delete my note Travel |

Use the full title each time. Existing items need one active match. Resolve conflicts or choose among duplicates in the editor. Check the names, dates, reminder times and amounts before selecting **Apply changes** and confirming. A blocked preview saves nothing. Undo is available immediately after a nonfinancial change. Use Wealth for corrections to postings. **Command examples** includes search, journaling, habit logs, expenses and workouts. Commands cover specific English patterns. Unrecognized wording can yield a search or a request to rephrase.

No generative model or paid API is required. Speech depends on an on-device English recognizer. **Enable dictation** lets a compatible browser download its own offline speech pack. Android builds from this source use the system’s on-device recognizer on supported Android 12+ devices. When unavailable, type or use an offline keyboard. The app never switches to cloud recognition. Existing model storage from older versions can be removed under **Settings → Device, storage and data export**. This removes the shared model on this device for all accounts.

Preview a rule and explicitly enable it on the device that should run it. Keep the workspace unlocked and close editors. Rules run locally, with a limit of ten actions per minute. Check the activity history after execution. Restored rules start paused. **Insights** compares date ranges and links to relevant records. Home shows a daily briefing. Totals depend on saved records and sync status.

### Device and account controls

- Search with Ctrl or Cmd + K. Use date filters or save recurring queries. Recent and saved searches stay encrypted on this device.
- In **Settings → Device, storage and data export**, choose the accent, text size, density and lock timeout. Use the theme button in the header to cycle between system, dark and light modes. Keep title previews off for generic alerts. Quiet hours use device time. Equal start and end disable quiet hours. Browser permissions and the operating system control delivery. Review missed reminders inside the app.
- Under **Sessions and account security**, list or revoke devices, change email, change the vault passphrase or set up six-digit authenticator codes. Save an independent authenticator backup before enabling codes. Wait for a fresh code after each successful use. Vault recovery cannot bypass sign-in.
- Download a fresh encrypted snapshot after changing the vault passphrase. Older snapshots still need their original credentials. After syncing, sign in again on other devices to refresh cached vault details. Plaintext JSON is for inspection and portability. Use the encrypted snapshot for restore.

### Upgrading from earlier phases

Sync and export before upgrading. Update every browser together. New clients read old notes and encrypted backups. Old clients cannot interpret newer payloads. Never downgrade a client against a vault already edited by a newer client.

## Verification

Stop development servers to free ports 3000 and 5173. Tests launch temporary real MongoDB 8.0.40 processes. Allow a first-run binary download or set MONGOMS_SYSTEM_BINARY to a local mongod path. Install Chromium via `pnpm exec playwright install chromium` if /usr/bin/chromium is unavailable.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm e2e
pnpm audit
```

## Local Compose backup and upgrades

Run `pnpm test:restore` or `DRILL_GPG=1 pnpm test:restore` for the additional disposable GPG key test, with MongoDB Database Tools on PATH to rehearse recovery on two disposable local MongoDB instances. The drill generates its own account, restores the archive without sessions, checks that the old cookie fails, signs in and decrypts the saved record. It does not access your running server.

Sync devices first. Stop writes and take an encrypted-at-rest host backup. Protect this dump like a credential. It contains account identifiers, password hashes, session digests and encrypted records.

```sh
docker compose stop api
docker compose exec -T mongo mongodump --db nexus --archive --gzip > nexus.archive.gz
docker compose start api
```

Store the archive outside the project and Docker build context. For restore use a fresh Compose project with empty volumes, with the API stopped. Start MongoDB, wait for health, then run

```sh
docker compose exec -T mongo mongorestore --stopOnError --archive --gzip --nsInclude='nexus.*' --nsExclude='nexus.sessions' < nexus.archive.gz
docker compose up --build -d
```

Use a clean browser profile for a restored server so old cursors do not mask missing records. Verify sign-in, unlock and note contents before switching devices. For upgrades back up first, review migrations, keep the previous source and lockfile, then rebuild with Compose and verify health. Restore to fresh volumes if rollback is needed. Never discard the only copy of unsynced data.


### Deployment checks

Validate the configuration with `docker compose config --quiet`. After starting the stack, check service health with `docker compose ps`, then request `/api/health` on the configured origin. Expect HTTP 200 and a true connected field. Verify a test account from two isolated browser profiles, sync a change in each direction, lock and reload offline, then restore a snapshot to a clean profile. Verify the WebSocket connection on the same origin. Keep the proxy and API private. Allow for hosting, storage, backup media and any domain fees.

Before relying on a phone, install the built PWA over HTTPS, grant alert permissions and test due reminders with the app unlocked. Confirm generic text, title opt-in and quiet hours. Verify recovery materials from a separate browser before retiring a device. See [the development checkpoint](PROGRESS.md) for coverage and outstanding release checks.
