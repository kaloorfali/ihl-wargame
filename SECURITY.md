# Security

## Report a vulnerability

Please report it privately with **Report a vulnerability** under the repository's Security tab. Don't open a public issue. Include what you did, what happened and what an attacker could gain.

Only the latest version receives fixes.

## If you host the app yourself

- Serve it over HTTPS. The codes, keys and passwords of presentations travel in the requests.
- There is no database, and nothing about users is stored. Scenarios stay in the browser of the one who makes them.
- The app fetches roads and places for its visitors from public map services. Set `ALLOWED_ORIGINS` only for sites that may use this through your server.
- Don't put real operational information in the app. It is a training tool.

## What a presentation protects

- Viewers get in with the link, and with the password if there is one. A new password puts everybody out until they give it.
- Only the presenter can change the scenario that viewers see. The browser of the presenter holds a key for that, which is never shown or part of the link. Votes, and messages to the presenter alone, reach only the presenter, and the answer goes only to the one who asked. The right answers of a quiz are sent when it is closed.
- A presentation is kept in the memory of the server only, and is gone when it ends.
- Anyone who got in can take part in the chat and mark the map. With a changed program they could also remove what other viewers wrote, or use up the places. A new password shuts them out.
- Viewers have no accounts, so their names and teams are what they say they are. What is meant for one team is hidden in the app, but it is sent to everyone who got in. Don't use it for secrets.
