# FirstLink Register V2: developer guide

Everything needed to take over this project. For how the app is used, see the [user guide](USER_GUIDE.md). For why things changed, see the [change history](../CHANGELOG.md).

## The system at a glance

```
Browser / installed app (React)
   |-- app files ------> GitHub Pages (built from main by GitHub Actions)
   |-- sign-in --------> Firebase Authentication (email and password)
   `-- records, photos-> Cloud Firestore, with an offline copy on the device
```

There is no server of our own. All business rules run in the browser. Firestore's security rules control who can read and write; they do not check amounts or loan rules.

| Thing | Where |
|---|---|
| Live app | <https://trumax187.github.io/firstlink-register-v2/> |
| Code | `Trumax187/firstlink-register-v2` on GitHub |
| Firebase project | `firstlink-register`, free (Spark) plan |
| Old app (V1) | `Trumax187/firstlink-register`; leave it and its data untouched |

## Run it

```sh
npm install
npm test
npm run build      # output in dist/
npm run dev        # rebuild on change; serve dist/ with any static server
```

**`src/cloud/config.js` points at the live Firebase project.** Signing in from a development copy with the owner's login changes real records. For development, create a separate Firebase project (see [CLOUD_SETUP.md](CLOUD_SETUP.md)) and use its config locally, or set `firebaseConfig = null` for local-only mode. Don't commit either change.

## Where things are

| Path | What it does |
|---|---|
| `src/App.jsx` | All screens and forms, and the functions that change records |
| `src/domain/loans.js` | Money rules: interest, balances, repayments, reversals, renewals, cashbook |
| `src/domain/reports.js`, `reconciliation.js` | Reports, CSV exports, consistency checks |
| `src/domain/reminders.js` | Due lists, WhatsApp messages, payment methods |
| `src/domain/migration.js` | Reads a V1 backup |
| `src/photos/` | Collateral photos: shrinking, rules, and the photo components |
| `src/cloud/sync.js` | Works out which records changed (no Firebase code, fully tested) |
| `src/cloud/firebase.js` | The only file that talks to Firebase |
| `src/cloud/CloudRoot.jsx` | Sign-in screen, live subscription, sync status |
| `src/navigation.js` | Phone Back button |
| `src/security/` | PIN lock |
| `sw.js`, `manifest.webmanifest`, `src/install.js` | Installable app and offline start-up |
| `firestore.rules` | Security rules. **Published by hand** in the Firebase console |

## Data

Everything is under `registers/{ownerUid}/`:

| Path | Contents |
|---|---|
| `customers/{id}` | `name, phone, nrc, area, createdAt` |
| `collateral/{id}` | `customerId, description, condition, estimatedValue, location, status, createdAt, photos[]` |
| `loans/{id}` | `customerId, collateralId, principal, interest{mode,value,periodDays}, issuedOn, dueOn, status, renewals, charges[], repayments[], remindedOn` |
| `events/{id}` | History: `type, text, loanId, at`, plus amounts for repayments, reversals and expenses |
| `photos/{id}` | `collateralId, addedAt, data` (the full JPEG as a data URL) |
| `meta/settings` | `value.forfeitGraceDays` |

- Collateral status: `AVAILABLE → PLEDGED → RELEASED` or `FORFEITED`.
- Loan status is mostly calculated, not stored. Use `loanStatus()`; don't read `loan.status` directly. Only `FORFEITED` is stored as a final state.
- Dates such as `issuedOn` are local `YYYY-MM-DD`. Timestamps such as `at` are ISO.
- `_seq` on synced documents keeps list order. `sync.js` adds and removes it.

### How saving works

`save(fn)` in `App.jsx` builds a new copy of the register. `diffRegister` compares it with the previous one, and only the changed records are written. The screen updates immediately; Firestore queues the write if the device is offline. If two devices edit the same record, the last one to reach the server wins.

### How photos work

- Firebase's file storage needs a paid plan, so photos are kept in Firestore. A Firestore document can hold at most 1 MiB, so pictures are shrunk to 1280 pixels and 400,000 characters at most.
- The collateral record holds only a small preview (`photos[] = {id, addedAt, thumb}`). The full picture is a separate document, fetched only when opened, printed or backed up.
- The photo is written before the collateral record, so that a synced record has its photo.
- Shrinking redraws the picture, which removes GPS and other camera data.
- `addedAt` is when the photo was added to the register, not when it was taken.
- Restoring a backup or importing V1 replaces records but doesn't delete old photo documents. They are unused and only take up space.
- **Space:** the free plan allowed 1 GiB of storage when this was written, which is at least 2,500 photos at the largest size. Check usage under Firestore → Usage. If it fills up, move photos to Cloud Storage by changing `savePhoto`, `loadPhoto` and `deletePhoto` in `firebase.js`, and add matching storage rules.

## Rules that must not be broken

1. Never delete financial history. Payments are reversed with a reason, not removed.
2. Customers and collateral linked to a loan cannot be deleted, and neither can the photos of an item that has secured a loan.
3. Payments cover interest first, then principal.
4. A payment cannot exceed the balance, and a forfeited loan accepts no payments.
5. Old records must keep loading. New fields must be optional (`photosOf()` is an example).
6. No customer data, passwords or backups in this repository. **It is public.**

These hold in the app only. Someone with the owner's login, or access to the Firebase project, could change records directly.

## Releasing

1. Create a branch, make the change, add tests, and add a line to `CHANGELOG.md`.
2. Open a pull request. GitHub Actions runs the tests and the build.
3. Merge to `main`. It deploys in a few minutes.
4. Check the live app on a phone: sign in, open a loan, open a photo, go offline and reopen.

**To undo a release:** use **Revert** on the merged pull request and merge the revert. This restores the code, not the data.

If `firestore.rules` changes, also paste it into Firebase console → Firestore → Rules → Publish. Merging does not publish it.

## Fixing problems

| Symptom | Likely cause |
|---|---|
| Deploy fails, tests pass | GitHub Pages is off. Settings → Pages → Source: GitHub Actions |
| "This account is not allowed to open the register" | Rules not published, or they differ from `firestore.rules` |
| Sign-in blocked on a new web address | Add the domain in Authentication → Settings → Authorized domains |
| Old version keeps showing | The service worker serves saved files when offline; reopen online |
| "Free cloud allowance for today is used up" | Daily Firestore limit reached. Check Usage; it resets daily |

## Handing over

- **Records:** whoever owns the Firebase project can read all customer data. The business owner should be an Owner of the project (gear icon → Users and permissions), and should decide who else has access.
- **Code:** GitHub access doesn't give access to records. A new developer needs to be added as a collaborator on the repository.
- **Login:** one account, the business owner's. Data belongs to that account's user ID. Deleting the user in Authentication and creating it again gives a new ID, which opens an empty register. Use password reset instead.
- **Changing the web address:** installed apps keep pointing at the old address. Everyone must install again from the new one.

## Known limits

- One login only; no separate staff accounts or permissions.
- The PIN is a screen lock. It does not encrypt data on the device.
- Renewal interest is calculated on the original principal, even after part has been repaid. Confirm with the owner before changing it.
- Forfeiture records no sale price, profit or loss.
- The cashbook has no opening balance, owner deposits or withdrawals, so it is not a verified cash balance.
- CSV exports don't include photos; JSON backups do.
- The photo screens were tested in a desktop browser with a stand-in for Firebase, not yet on a range of real phones.
