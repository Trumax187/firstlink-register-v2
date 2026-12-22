# Setting up sign-in and cloud sync (Firebase)

With cloud sync on, the owner signs in with an email and password on any phone or computer and sees the same register on all of them. The register also works offline: changes are kept on the device and upload automatically when the connection returns.

Until the steps below are done, the app runs in **local-only mode** (data saved in that one browser), exactly as before.

## 1. Create the Firebase project
1. Go to <https://console.firebase.google.com> and sign in with the Google account that should own the data.
2. **Create a project**, for example `firstlink-register`. Google Analytics is not needed.
3. Stay on the free (Spark) plan. It is enough for a single-owner register.

## 2. Turn on email and password sign-in
1. **Build → Authentication → Get started**.
2. **Sign-in method → Email/Password → Enable → Save**.
3. **Users → Add user**: enter the owner's email and a strong password. This is the login used on every device. The app has no public sign-up screen.
4. **Settings → Authorized domains → Add domain**: `trumax187.github.io`.

## 3. Create the database
1. **Build → Firestore Database → Create database**.
2. Choose **production mode**.
3. Pick a location close to Zambia (for example `africa-south1` (Johannesburg) if it is listed). The location cannot be changed later.
4. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](../firestore.rules), and click **Publish**. These rules let the signed-in owner read and write only their own register, and nobody else.

## 4. Connect the app
1. **Project settings (gear icon) → General → Your apps → Web (`</>`)**. Register an app called `FirstLink Register` (Firebase Hosting is not needed).
2. Copy the `firebaseConfig` values into [`src/cloud/config.js`](../src/cloud/config.js), replacing `null`.
3. Commit to `main`. GitHub Actions rebuilds the site, and the sign-in screen appears.

The config values identify the project and are safe to keep in the repository. The data is protected by sign-in and the security rules, not by keeping these values secret.

## 5. First sign-in
- On the device that already holds the register, sign in. The app offers **Upload to my account**; accept it once. The local copy is left in place as a fallback.
- On every other device, just sign in. The register appears automatically.
- Keep exporting a JSON backup from **Settings & Data** now and then as an extra safeguard.

## How the data is stored
`registers/{ownerUid}/customers|collateral|loans|events/{recordId}`, one document per record, full-size collateral photos in `registers/{ownerUid}/photos/{photoId}`, plus `registers/{ownerUid}/meta/settings`. The same security rules cover all of them. Each record document carries a `_seq` field that keeps the original list order.

Signing out removes the offline copy from that device. If some changes have not uploaded yet, the app warns before signing out.
