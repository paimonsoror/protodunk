# Deployment

Vercel builds the site from GitHub. There is no server code, no database and no secret to configure.

## First time

1. Sign in at vercel.com with GitHub.
2. Add New, Project, then import `paimonsoror/protodunk`.
3. Leave every setting as it is and press Deploy. `vercel.json` sets the build.

## After that

- A push to `main` updates the live site.
- A push to any other branch gets its own preview address.
- The tests run before each build. If one fails, the site does not change.
- To undo a release, open Deployments in Vercel, pick the last good one and choose Instant Rollback.

## Good to know

- Vercel's free Hobby plan is for non-commercial use. Move to Pro before the game earns money.
- The page asks search engines not to list it (`noindex` in `index.html`). Remove that line at launch.
- `vercel.json` only allows scripts and connections from the site itself. A new outside service must be added there.
