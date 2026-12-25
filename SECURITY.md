# Security

## Report a vulnerability

Please report it privately with **Report a vulnerability** under the repository's Security tab. Don't open a public issue. Include what you did, what happened and what an attacker could gain.

Only the latest version receives fixes.

## If you host the app yourself

- **Use your own keys.** Never run a self-hosted Supabase with the example JWT secret and keys from its documentation. They are public, and anyone can use them to become administrator.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses all access rules. Give it only to the MCP server, never to the web app's `NEXT_PUBLIC_*` variables.
- Run all migrations in `supabase/migrations`. They contain the row-level access rules.
- Run them while Realtime is running: one of them adds the rules for presentations to `realtime.messages`. If it warns that the table is missing, start Realtime and run that file again.
- Deploy the web app and its migrations together. Presentations that are open during the upgrade must be started again.
- Serve both the app and the MCP server over HTTPS.
- Don't put real operational information in the app. It is a training tool.

## What a presentation protects

- Viewers get in with the channel code, and with the password if there is one. The live topics have a secret, random name that the database gives only to those who got in. A new password gives them a new name.
- Only the host can change what viewers see. Votes, and messages to the presenter alone, reach only the host. The right answers of a quiz are sent when it is closed.
- Viewers need no account, so their names and teams are what they say they are. What is meant for one team is hidden in the app, but it is sent to everyone who got in. Don't use it for secrets.
