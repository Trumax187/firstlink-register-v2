# FirstLink Register V2

A clean, independent rebuild of FirstLink's collateral-backed lending register.

**Live app:** <https://trumax187.github.io/firstlink-register-v2/>

| Document | For |
|---|---|
| [User guide](docs/USER_GUIDE.md) | Running the business with the app |
| [Developer guide](docs/DEVELOPER_GUIDE.md) | Maintaining, changing or taking over the code |
| [Cloud setup](docs/CLOUD_SETUP.md) | Creating the Firebase project |
| [Reports and reconciliation](docs/FINANCIAL_REPORTS_AND_RECONCILIATION.md) | What the figures mean |
| [Change history](CHANGELOG.md) | What changed and when |

## Principles

- The original `firstlink-register` repository and its live data remain untouched.
- Preserve the customer → collateral → loan workflow.
- Use Zambian Kwacha (ZMW), local dates, and clear accessible contrast.
- Financial history is retained; repayments are reversed, not erased.
- Use synthetic records during development.
- V2 uses its own browser storage key: `firstlink.register.v2`.
- V1 data is never imported automatically. Migration requires a separate, tested reconciliation.

## Stack

React 18, JavaScript modules, Firebase (Authentication + Cloud Firestore), esbuild, Node's built-in test runner, and GitHub Pages.

## Local development

```sh
npm install
npm run dev
```

Build and test:

```sh
npm test
npm run build
```

## Data, sign-in and backups

When Firebase is configured (see [docs/CLOUD_SETUP.md](docs/CLOUD_SETUP.md)), the owner signs in with email and password and the register syncs across all their devices, with offline support. Without that configuration, the app runs in local-only mode and stores data in this browser on this device. Use Settings & Data to export a JSON backup and restore a V2 backup. Keep backup files secure because they may contain customer personal and financial information.

## Financial controls in the current foundation

- Principal and interest are recorded separately.
- Initial and renewal charges are explicit ledger entries.
- Operating expenses can be recorded with a category, description and payment method; they appear as cash outflows in the cashbook and period reports.
- Cash movement reports deduct recorded expenses and loan disbursements from net receipts; they are not a verified till or bank balance.
- Repayments cannot exceed the outstanding balance.
- Repayment reversals retain the original repayment record and add an audit event.
- Customers and collateral linked to loan history cannot be deleted.
- Collateral is released when the balance is cleared.
- Forfeiture is a separate recorded status, not a deletion.

## Deployment

The GitHub Actions workflow runs tests and builds the site, then deploys to GitHub Pages. In repository Settings → Pages, set the build and deployment source to **GitHub Actions** if it is not already selected.

## Current limits

The app is live, but it is not a full accounting system. See [Known limits](docs/DEVELOPER_GUIDE.md#known-limits). Don't use real customer data in development.
