# Learn 2 Trades Copilot Instructions

## Project

Build "Learn 2 Trades", a website selling eBooks and pre-recorded videos on trading
and share markets. Work on one prompt part at a time, in order, and test that part
before moving to the next.

## Stack

- Monorepo: `apps/web` (Next.js and TypeScript member/admin UI), `apps/api` (NestJS
  REST API), and `packages/shared` (shared types and validation).
- MariaDB 12.3 with Prisma (use Prisma's `mysql` provider). phpMyAdmin is for viewing
  the database only.
- Background work uses a MariaDB jobs table processed through a cron-triggered
  endpoint.
  Do not use Redis or long-running workers.
- For Part 6 wallet funding, admins manage the company UPI QR and payee details in
  payment settings; manually verify bank statements before crediting top-ups. Do not
  use Razorpay unless a later task explicitly requests it.
- Members may activate any member by User ID. Part 9 refund fees are package
  configuration, snapshotted on activation: Starter Rs. 99, Intern Rs. 199, Explorer
  Rs. 499, and Mastery Rs. 999. Only the activated member may request a refund for
  their latest package within 24 hours of activation and before any eBook download or
  video start from that package. `LT0000001` has no refund right. A request remains
  pending for an admin decision; the member stays active, but package downloads/playback,
  upgrades, related bonus releases, and matrix placement are held. One open request is
  allowed per member. Pending sponsor bonuses qualified by that package do not block a
  request, but an AVAILABLE qualifying sponsor bonus does, including funds withdrawn,
  reserved, or transferred. Washed-out and cancelled bonuses never block.
- An admin may accept or decline with a required reason. Acceptance is one idempotent
  retryable transaction: credit package price minus the configured fee to the activated
  member's Withdraw wallet (not cash or the payer's wallet), return the member to the
  previous level (Starter becomes inactive but can still log in and request withdrawal),
  remove access, cancel related pending
  sponsor/member bonuses and their release jobs, issue a GST credit note in the member's
  name with net amount and fee separately recorded, audit, and queue payer notification.
  Wallet top-ups are never refundable. A decline keeps the member active and restores
  access; the member may request again after two hours. If the refund deadline would
  expire before that wait ends, extend it by two hours after the wait. Allow no more
  than three declines per activation; a fourth request can only be accepted. Serialize
  request/accept/decline with content access, upgrades, and bonus release so only one
  outcome commits. Notify the payer outside the retried transaction. Do not invoke
  gateway refunds or chargebacks.
- Use Hostinger SMTP for email.
- Host on Hostinger Business web hosting. Node.js apps may stop when idle.
- Use private S3-compatible storage and a video streaming service for protected files
  and pre-recorded videos.
- Keep test credentials for the payment, email, storage, and video services in `.env`
  files. Keep `.env.example` current with placeholders; never put secrets in prompts
  or commit them.

## Rules

- Store money as integer paise. Store timestamps in UTC and display them in IST.
- Validate input on the server and check permissions on every endpoint.
- Never commit secrets. Keep `.env.example` current.
- Payment, bonus, and placement operations must be transactional and idempotent.
- Use the shared transaction helper for payment, bonus, refund, withdrawal, and
  placement transactions. Its callback may be retried, so keep external calls such as
  payments and email outside the callback. Keep MariaDB 12.3's
  `innodb_snapshot_isolation` enabled.
- Release pending bonuses once, when their package's refund right ends: on confirmed
  first eBook/video access, 24 hours after activation via cron, or activation of the
  next package, whichever happens first. Access and upgrade releases must share the
  transaction that closes the refund right and must affect only that activation's
  bonuses. Cancelling an access warning changes nothing; washed-out and cancelled
  bonuses are never released. A pending package refund or its post-decline retry window
  holds related bonuses until the refund right finally ends.
- Write tests for business rules.
- Do not invent business rules; ask for clarification.
- Do not build matrix bonus amounts, triggers, depth limits, or re-entry.
- Do not build payout cycles, charges, or withdrawal processing beyond the Rs. 500
  minimum request.
- Matrix placement and tree views are in scope.

## Workflow

- During Part 0, create this instruction file and initialize an empty root `memory.txt`.
  Do not write application code as part of Part 0.
- Read `memory.txt` before every task.
- After each task, append a dated entry to `memory.txt` with these labeled fields:
  prompt provided, what was built/changed, files changed, tests carried out and
  results, decisions, and pending items.
- Keep changes within the active prompt, preserve existing behavior, and use existing
  project patterns and tooling.
