# Guide for coding agents

IHL Wargame is a browser sandbox for **teaching** international humanitarian law with fictional scenarios. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it lists the folders and the checks to run.

- Never move the project towards real targeting, intelligence or command and control.
- Frame legal content around distinction, proportionality, precautions and protected status. Cite a source, and say when a question is disputed.
- Scenario files made with older versions must still open. The format is defined and migrated in `services/scenario/schema.ts`.
- Validate everything that comes from outside (files, network, MCP) with Zod.
- Dragging the map must not re-render React. `utils/overlayMotionTracker.ts` moves the drawn items directly, and the camera is committed when the movement ends.
- Map items that there can be many of must not use `filter`, `backdrop-blur` or `transform`: the browser sorts each of them into layers in every frame. Marker shadows are part of the picture (`utils/markerImage.ts`).
- `services/milsymbol/countryFlags.ts` and `services/guidedMilsymbolCatalog.ts` are large and load on demand. Don't import them from code that runs at startup.
- The app has no accounts and no database. Keep it that way: scenarios live in the browser and in files, and presentations in the memory of the server.
- Run `npm run lint`, `npm run typecheck`, `npm run test:run` and `npm run build` before you finish.
