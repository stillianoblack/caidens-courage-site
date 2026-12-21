# CRM Phase 4 review package

This package stays on `crm/phase-2-engagement`. Production is unchanged. Do not apply migrations, deploy, enable live sends, or email customers until a separate approval.

## Interrupted Phase 4 state recovered

Completed before the interruption and preserved:

- December 19 PIN/push containment fixtures restored under `containment/dec19/functions/`
- `netlify/functions/_lib/portalEngagementAuth.js`

Completed in this continuation:

- Browser welcome and Kit calls now go through `portal-engagement-dispatch`
- Direct `send-welcome-email` and `sync-kit-event` remain admin/internal only
- Kit subscriber activation requires marketing consent
- Campaigns tab, The Courage Chronicle, Academy notifications, autonomous scheduler, automation controls, and emergency stop

## Preview

Isolated preview: `http://127.0.0.1:8890/admin?tab=engagement`

Verified in the isolated admin session:

- Campaigns tab is present beside the original six Customer Engagement tabs
- Enable, pause, resume, and disable work per automation
- Emergency stop control is present
- Eligibility check queued `academy_inactive_3d` for `adult.academy@example.test` without an enroll click
- Quiet hours held that educational message until 08:00 America/Los_Angeles
- The Courage Chronicle draft, desktop preview, greeting, bookstore CTA, and unsubscribe footer rendered
- Unreviewed newsletter content stayed Draft

## Security verification

Isolated unauthenticated POSTs:

- `send-welcome-email` → 401
- `sync-kit-event` → 401
- `portal-engagement-dispatch` → 401
- `crm-engagement-scheduler` → 401

Family, facilitator, and admin journeys call the dispatch endpoint with existing session headers or journey proof. The internal secret stays on the server. Kit writes without `marketingConsent: true` are skipped.

## Academy data audit

Triggers use only verified sources. Missing data suppresses the notification and logs the reason.

| Notification | Source | Recipient rule |
| --- | --- | --- |
| 3-day / 7-day inactivity | `kid_play_sessions.last_activity_at` | Verified parent |
| Incomplete / completed adventures | `participant_week_progress` | Verified parent |
| Reading practice | `module_results.skill_area = reading` | Verified parent |
| Weekly parent report | verified activity in the last 7 days | Verified parent |
| Courage milestones | `player_reward_claims` | Verified parent |
| Facilitator weekly | program activity | Verified facilitator |
| Expiring Academy access | `academy_entitlements.ends_at` | Adult account holder |

Emails do not include scores, assessment records, or confidential student files. Related parent reminders consolidate into one digest when more than one educational reminder is eligible.

## Regression

Full suite after this phase: 195 suites passed, 1037 tests passed.

`pinContainmentStubs.test.ts` passes against the restored fixtures. The test was not skipped or weakened.

## Migration checksums

Do not apply these files in this pass.

| File | SHA-256 |
| --- | --- |
| `docs/activation/crm-phase2-proposed-migration.sql` | `cef7c9919e843f67e02b2e091ad5bf5eafa536b1cc679ef671bd130593850372` |
| `docs/activation/crm-phase3-proposed-migration.sql` | `270b10969aad837e1cc3653d9c7f6758760c88a9a1c3054e66e063d55493a503` |
| `docs/activation/crm-phase4-proposed-migration.sql` | `db07b392ee8d952d5a7bd1b782aaf9ad13ce14e856225bb8bcf9dce015ecba9c` |

Phase 4 adds campaign, automation-setting, scheduler-run, job-claim, and emergency-stop tables. Emergency stop defaults to on. RLS is enabled and anon/authenticated grants are revoked.

## Email delivery test plan

No live Resend send was made. No authorized test inbox was confirmed in this pass.

When an inbox is explicitly authorized:

1. Set `CRM_AUTHORIZED_TEST_INBOX` to that inbox only.
2. Keep `ENGAGEMENT_EMAILS_ENABLED`, `CRM_MARKETING_SENDS_ACTIVATED`, and `CRM_TRANSACTIONAL_SENDS_ACTIVATED` false until approval.
3. Run `node scripts/crmResendControlledTest.js <authorized-inbox>` only after `CRM_RESEND_TEST_APPROVED=true`.
4. Send one branded HTML and plain-text message to that inbox.
5. Verify greeting, subject, preheader, desktop and mobile rendering, CTA, unsubscribe, delivery log, retry, duplicate suppression, and bounce/complaint handling.
6. Do not send to customers, schools, students, or historical purchasers.

## Production deployment plan

Stop here until final approval.

1. Review this isolated preview and the migration checksums.
2. Apply Phase 2, Phase 3, then Phase 4 migrations first to a disposable database.
3. Keep marketing sends, Kit writes, push, digital checkout, and membership billing off.
4. Deploy only after confirming bookstore images, physical Payment Links, prices, discount codes, hidden Amazon links, portals, and both public domains.
5. Do not modify Stripe, Netlify visibility, Academy billing, or push notifications.

## Rollback

1. Leave production on deploy `6b280a4f361b867b3692fb5c` plus the current bookstore overlay if this candidate is not approved.
2. If a later approved deploy must be reversed, restore that published deploy and reapply the gallery and Amazon-link overlay.
3. If CRM migrations have been applied, turn on the emergency stop, disable every automation, and leave the new tables in place unless a reviewed down-migration is approved.
4. Keep marketing sends off throughout rollback.

## Individual automation activation checklist

Leave every item off until separately approved.

1. Confirm emergency stop is on.
2. Confirm `ENGAGEMENT_EMAILS_ENABLED=false`.
3. Confirm `CRM_MARKETING_SENDS_ACTIVATED=false`.
4. Confirm `CRM_TRANSACTIONAL_SENDS_ACTIVATED=false`.
5. Confirm `KIT_ENABLED=false`.
6. Enable Welcome to the Journey only after consent review.
7. Enable Beyond the Pages only after purchase verification review.
8. Enable Welcome to Focus Flame Academy only after transactional approval.
9. Enable Reignite Your Flame only after inactivity-source review.
10. Enable Bring Courage to Your Classroom only after educator-audience review.
11. Enable each Academy notification only after the matching data source is confirmed in production.
12. Enable The Courage Chronicle only after a reviewed edition exists.
13. Clear the emergency stop last, and only after the authorized test inbox check.
