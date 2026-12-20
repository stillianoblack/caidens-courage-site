# December 20 historical PIN and push containment plan

This plan preserves evidence. It does not authorize deployment deletion, making the Netlify project public, or invoking PIN reveal against real student records.

Preserve:

- Netlify project `quiet-pothos-3ae8ce`
- published deploy `6b27cd3e4e59a216a41ee603`
- evidence export `docs/releases/dec20-historical-deploy-evidence.json`
- Private project protection for production, previews, and permalinks

Do not delete any deployment unless separately approved.

## Current inventory

Live Netlify inventory on December 20, 2026:

- 91 deployments currently listed
- 73 ready
- evidence export still contains 92 deployments, including `6a67de47dabda33b4a773354`, which is no longer in the live list
- published deploy remains `6b27cd3e4e59a216a41ee603`

The project remains Private. Unauthenticated permalink and function requests return 401.

## How unsafe implementations were identified

Ready deploys were grouped by Netlify function hashes for:

- `reveal-student-pin`
- `reset-student-pin`
- `verify-student-pin`
- `save-push-subscription`
- `send-push`
- `notify-parent-push`
- `notify-child-inactive-scheduled`

Representative permalinks were then probed with a dummy participant ID and no session. Responses were classified by status and error code only. No PIN values were requested or recorded.

## Classification

### Current gated implementations

These deploys match the current session, runtime, and push-disabled behavior:

| Deploy | Role | Probe result |
| --- | --- | --- |
| `6b27cd3e4e59a216a41ee603` | Published Private restore | PIN reveal returned runtime mismatch without a client runtime; push send and save returned `push_disabled` |
| `6b27cc63c81c629aaadaa771` | Staging artifact, still ready | Same gated PIN and push responses as the published deploy |

These two deploys still contain the PIN and push function names. They are not the December 19 hard stubs. They rely on the current authorization and release gates.

### Unsafe historical implementations

These sampled ready deploys accepted unauthenticated PIN or push requests and did not use the current gates:

| Deploy | Date | Probe result |
| --- | --- | --- |
| `6b0e1123e4f9b0d129c37cc5` | December 1 rollback target | PIN reveal looked up the dummy student and returned not found; push save required only a family user ID; push send attempted delivery |
| `6aff48b77904dc10207601ea` | November 19 | Same unauthenticated PIN lookup and push send behavior |
| `6af4bdc8cea2ab58a611b78c` | November 11 | Same unauthenticated PIN lookup and push send behavior |
| `6a5a67e88351f47140f27b4b` | July 17 | Push send attempted delivery; PIN reveal and push save returned function errors rather than the current gates |

The remaining ready deploys that still contain PIN or push functions share one of 15 historical hash sets, all different from the published hashes. Until a permalink is proven to use the current gates, treat every ready historical deploy with those function names as unsafe.

Ready deploys that do not contain PIN or push functions:

- `6b0e0af0426c9df7e9c66f6a` has no functions
- June and March ready deploys contain only `b4-chat`

## Containment plan

1. Keep the project Private. Do not make production, previews, or permalinks public while historical permalinks can still invoke unsafe functions.
2. Keep `docs/releases/dec20-historical-deploy-evidence.json` and this classification. Do not delete the missing July 27 deploy record from the evidence file.
3. Do not delete any deployment until separately approved.
4. After an approved replacement deploy is published, keep the project Private until historical permalinks cannot invoke unverified PIN or push functions.
5. If deletion is later approved, delete only after the evidence export is stored, and never delete the current published deploy until the replacement is verified.
6. Do not use historical permalinks for PIN reveal, PIN reset, or push sends.

## What this plan does not do

- It does not delete deployments.
- It does not change Netlify visibility.
- It does not restore PIN or push access.
- It does not treat function-name presence alone as proof of a safe implementation.
