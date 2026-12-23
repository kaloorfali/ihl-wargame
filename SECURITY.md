# Security

## Report a vulnerability

Please report it privately with **Report a vulnerability** under the repository's Security tab. Don't open a public issue. Include what you did, what happened and what an attacker could gain.

Only the latest version receives fixes.

## If you host the app yourself

- **Use your own keys.** Never run a self-hosted Supabase with the example JWT secret and keys from its documentation. They are public, and anyone can use them to become administrator.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses all access rules. Give it only to the MCP server, never to the web app's `NEXT_PUBLIC_*` variables.
- Run all migrations in `supabase/migrations`. They contain the row-level access rules.
- Serve both the app and the MCP server over HTTPS.
- Don't put real operational information in the app. It is a training tool.
