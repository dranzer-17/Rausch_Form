# Vercel -> new domain redirect (CUTOVER ONLY)

`vercel.redirect.json` sends every request on rausch-form.vercel.app to https://performapractice.aibolt.ai (same path + query).
Vercel only reads `vercel.json`, so this file does nothing until renamed. Do not deploy it before the AWS dashboard is live and signed off.

At cutover (after https://performapractice.aibolt.ai/ form, /auth/login and /crm-dashboard work):
1. In this repo: `git mv vercel.redirect.json vercel.json`, commit, push to the fork `main` (Vercel deploys it). Mirror to `Rausch_Form` per `frontend/PROD.md`.
2. Check: `curl -sI https://rausch-form.vercel.app/auth/login` -> 307 with `location: https://performapractice.aibolt.ai/auth/login`.
3. Redirects are temporary (307) so rollback is instant (revert the commit). After sign-off, set `"permanent": true` (308) if wanted.
4. Rollback: `git revert` that commit and push.

Important: this code (Postgres + own login) must NOT reach the fork `main` before cutover. Vercel deploys `main`, has no DATABASE_URL/AUTH_SECRET, and the live site would break. Push it to `main` in the same commit/push that adds `vercel.json`, so Vercel only serves redirects (they run before any page).
