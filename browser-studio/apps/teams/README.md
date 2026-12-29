# Private team service

This optional service stores copies of Cinema and Editing Room projects for one organization. A static studio works independently. The local runner must stay private. Use a separate team service, host and SQLite database for each organization. Never proxy the local runner on the public site.

## Set up the host

1. Serve the browser studio over HTTPS. Forward only `/team-api/` on the same origin, keeping the full path, to `127.0.0.1:5195` on the host. Disable caching and URL logging for the callback, limit request rates and allow project uploads of at most 128 MiB. Keep the SQLite file outside the site directory with access restricted to the service user.
2. In [Keycloak](https://www.keycloak.org/docs/latest/server_admin/), add the organization's SAML provider with signature validation and trusted metadata. Require verified work email and disallow unverified email linking. Create a confidential client with the standard flow and the exact redirect `https://your-host/team-api/callback`. Add a [User Session Note mapper](https://github.com/keycloak/keycloak/blob/main/docs/documentation/server_admin/topics/identity-broker/session-data.adoc) from `identity_provider` to a string claim of the same name on the ID token. Include `email` and `email_verified`. Use signed ID tokens and publish the realm's signing keys through discovery. The service [validates the signature](https://github.com/panva/openid-client/blob/main/docs/functions/enableNonRepudiationChecks.md) and rejects other broker aliases, unverified accounts and subsequent attempts to claim the same address with a different subject.
3. Configure the private process environment below. Keep all secrets on the server. Run `npm start -w @openhiggsfield/teams` from the installed browser studio root. Use one process per organization. The process listens on loopback. On first startup, including the first startup after upgrading, the database binds to the studio origin, client ID and SAML alias in addition to the issuer and owner. Check these settings before starting. Keep them stable across restarts and forward the `X-Team-View` header unchanged.
4. Add allowed email addresses and assign roles per workspace. With directory sync enabled, create users and groups in the identity provider instead. A viewer can download copies. An editor also shares and removes their own copies. The owner manages all workspaces and can remove any copy. A group and a direct grant combine to give the higher role. Removing a member or grant stops future access, including during uploads. Previously downloaded copies stay with the recipient.

| Environment variable | Value |
| --- | --- |
| TEAM_SITE | The full HTTPS URL of the studio, including its folder and trailing slash |
| TEAM_NAME | Organization display name |
| TEAM_DB | Absolute private SQLite file path on durable storage |
| TEAM_OWNER | Verified work email of the organization owner |
| TEAM_ISSUER | Keycloak realm issuer, typically https://your-identity-host/realms/your-realm |
| TEAM_CLIENT, TEAM_CLIENT_SECRET | Confidential client ID and secret |
| TEAM_SAML_ALIAS | Exact SAML broker alias |
| TEAM_STORAGE_BYTES | Positive integer included storage for all projects in the organization |
| TEAM_PORT | Optional loopback port, defaults to 5195 |
| TEAM_SCIM_TOKEN | Optional random bearer token of at least 32 characters for directory sync |

Open Profile → Team workspace, sign in as the owner and create a workspace. Sessions expire with the ID token or after one hour, whichever comes first. Use **Sign out of team** for this browser or **Account and billing → Sign out on all devices** for all current studio sessions. The identity provider has its own session. Imported copies stay in local browser storage. Use separate browser profiles on shared computers.

## Set access and review storage

In **Team workspace**, add verified work addresses under **Organization members** and use **Create a group** to manage several people together. Select a workspace and give each member or group a role. Removing direct access leaves any role inherited through a group in place. The member's row lists inherited roles.

The owner can make an individual a **Workspace admin**. That person can share and remove any copy in that workspace, see direct viewer and editor assignments and manage those roles for existing organization members by their work email. They cannot appoint other admins or change group permissions, limits, billing or the organization directory. An admin role applies only to its workspace.

Use **Suspend** to end a member’s access while retaining their existing roles for **Restore**. When sync is enabled, make the change in your directory. To close an entire workspace, open **Edit workspace settings → Archive workspace**. This blocks new uploads and hides the workspace from everyone except the owner. The owner can download or remove stored copies and review grants before restoring it. Archived projects still count toward the organization limit.

Open **Storage limits by member or group** for the selected workspace. Set a cap for an individual, give every member of a group a separate cap, or give the whole group one shared cap. Enter zero to pause uploads or choose **Remove limit** to remove that cap. Removing a cap never grants access. Shared limits count current members' stored copies. Each upload has to fit every applicable cap, the workspace limit, and the organization limit. Lowering a limit leaves existing copies available. A member who loses access cannot open those copies again through the service.

Use **Storage by member** to filter current storage by author, group or workspace and download the displayed report as JSON. The report keeps separate member IDs even if a work address was reused. **Activity in all workspaces** shows sign-ins, membership changes, permissions, limits, project actions and billing decisions. Search the full history by workspace, text and dates in your local time zone. New records preserve the workspace name at the time of the event. Earlier records use the current name. Load earlier entries in batches of 200 or choose **Download all matching activity** to save all matching pages through the newest displayed event. Only the owner can open either report.

## Sync a directory

Configure SCIM 2.0 with bearer authorization at `https://your-host/team-api/scim/v2`. The directory client can read `ServiceProviderConfig`, `ResourceTypes` and `Schemas` using the same token. Sync Users with the verified email as userName, active as a boolean, and optional externalId and displayName. Groups accept displayName and direct user members by SCIM ID. Both collections support GET with filters, sorting and pagination, POST, PUT, PATCH and DELETE.

Each user or group returns the same version in `ETag` and `meta.version`. Send it in `If-Match` when changing or removing that entry. On a 412 response, read the current entry and reapply the intended change. Use `If-None-Match` to check for changes without downloading the same entry again. Repeating an unchanged update preserves the version and active sign-ins.

Suspension invalidates active studio sessions and preserves grants for reactivation. Deleting a member removes their grants, group memberships and individual caps. Exclude the bootstrap owner from automatic deprovisioning. Deleting the owner suspends that identity until a directory PATCH reactivates it. To change an email address, delete the old member and provision a new member, then grant access again. Workspace assignments are managed by the owner. If sync is turned off, review the remaining grants and remove any unneeded ones.

## Public safety contact

Set `VITE_TEAM_REPORT_URL` to a public HTTPS reporting form in the web build environment to offer a direct contact link on Privacy and access. Leave this unset if there is no reporting form. The browser never forwards private drafts to the form. People can download a draft locally and submit it to their site operator.

## Optional subscription billing

Use a dedicated [Stripe](https://docs.stripe.com/customer-management) customer for this organization. Configure the customer portal to allow invoice history, payment details, cancellation and plan changes among the permitted products. Start in Stripe test mode.

* Set TEAM_STRIPE_KEY and TEAM_STRIPE_CUSTOMER in the server environment. Without these, the included quota is enforced and no subscription service is contacted.
* Set TEAM_STRIPE_PRICES to a comma-separated list of recurring, fixed, per-unit, single-seat price IDs. Set metadata `storage_bytes` on each price to the total allowed bytes. Optional metadata `offer` can describe a valid offer. Create the corresponding promotion code in Stripe. Checkout validates the code and shows the final amount before payment.
* Set TEAM_REFUND_REVIEWER to a separate verified, provisioned member who is authorized to review payments. The owner can request a full refund for a paid invoice. A reviewer signs in to Account and billing to approve or decline. Only a single matched payment can be refunded here. Review split payments, partial refunds or interrupted Stripe processing directly in Stripe.

Active and trialing plans raise the organization storage limit. Every upload reads the current subscription from Stripe. Failed checks block new uploads. Changing plans never deletes files. Workspace limits remain independent. This integration charges only for hosted storage. Provider keys and generation costs remain personal.

For focused checks use `node --test apps/teams/test/access.test.ts apps/teams/test/service.test.ts apps/teams/test/billing.test.ts`. The adapters use [openid-client](https://github.com/panva/openid-client), [SCIMMY](https://github.com/scimmyjs/scimmy) and [Stripe for Node](https://github.com/stripe/stripe-node), under MIT. See the studio's third-party notices for license text.
