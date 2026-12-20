# December 19 controlled production remediation

Production deploy remains `6b0e1123e4f9b0d129c37cc5` on `https://caidenscourage.com`.
The reconstructed application was not deployed. Checkout, membership billing, and push remain disabled.

## Package A — stopped before publish

Unchanged static assets can be preserved: the current deploy lists 790 files, and a digest deploy required 0 file uploads.

Unchanged functions cannot be preserved:

- Current production functions were deployed without a source zip.
- Function bundle download endpoints return 404.
- A digest deploy that reused the listed function hashes required all 53 function uploads, including `verify-student-pin`.
- An incomplete unpublished draft `6b2707cfd0bab1eed4c865a4` was created during that preservation check, then cancelled. It was never published.

Because unchanged functions cannot be preserved, the emergency containment deploy was not published.

Previous deploy URLs and alternate domains currently expose the live PIN and push functions:

- `https://caidenscourage.com`
- `https://www.caidenscourage.com` redirects to the apex domain
- `https://caidenvale.com`
- `https://quiet-pothos-3ae8ce.netlify.app`
- Ready deploy permalinks, including `6b0e1123e4f9b0d129c37cc5`, `6b0e0f862984f9b5d5d85783`, and `6b0e0d3922e11347755c1517`

Empty POST requests to those URLs return 400 from the live functions and no PIN field.

### Proposed access restriction

Supported Netlify restriction covering all affected deployments:

1. Set project visibility to Password, with scope Production and previews.
2. Or set project visibility to Private / team login, with scope Production and previews.

Either option covers the production domains, aliases, `netlify.app` host, and deploy permalinks. Firewall traffic rules on this plan cannot block a function path. Password or private visibility would restrict public Academy access until a later complete deploy can replace the unverified functions.

### Rollback that does not reactivate unverified PIN functions

- Do not restore deploy `6b0e1123e4f9b0d129c37cc5` or any earlier permalink as a rollback target.
- Do not republish an incomplete application.
- If an access restriction is approved, keep PIN reveal, PIN reset, and push disabled after any later deploy.
- Do not restore permissive database grants.

## Package B — prepared, not executed

Published client `main.aabd3d9d.js` does not query `adventures`, `adventure_months`, or `commerce_products`. Its `select("*")` calls are on other tables.

Direct anonymous `select=*` currently succeeds on the three catalog tables and would fail after column restrictions. That is the intended browser-role change.

Related production-era functions use the service role and `select('*')`. The prepared migration keeps service-role table access.

Application-role migration:
`supabase/migrations/20261219_production_catalog_and_privilege_hardening.sql`

Managed-role migration:
`supabase/migrations/20261219_production_managed_role_default_privileges.sql`

Neither file was executed.

## Package C — inventory complete, bucket not created

Read-only inventory used catalog and storage metadata only. No files were downloaded, moved, or deleted. No database paths were rewritten.

- `adventure-assets` remains public. A non-kit public object returned HTTP 200.
- `digital-books` remains private. Public and anonymous object requests returned HTTP 400.
- `protected-curriculum` does not exist yet.
- Two facilitator kit PDFs are currently public in `adventure-assets` and require later copy and URL invalidation.
- Bucket creation is blocked until a production SQL editor or service-role session is available.

## Package D

Not approved. The reconstructed application was not deployed.
