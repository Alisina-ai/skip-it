# Skip It

A stone-skimming browser game. Built with GPT-6.3 Astra on GMI Cloud.

## Deploy on GitHub + Vercel (recommended)

1. Create a new GitHub repository (for example `skip-it`) and upload every file in this folder (keep the folders `src`, `api`, `vendor`, `worker`).
2. On vercel.com: Add New > Project > import the repository. Framework preset: Other. No build command, output directory: root. Deploy.
3. Shared leaderboard: in the Vercel project open Storage > Create Database > Upstash for Redis (free plan) > connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
4. Redeploy once (Deployments > ... > Redeploy). The game now uses `/api/top` and `/api/score`, and every player shares the same Top 5.

Locally (`python3 -m http.server`) the game uses a per-device leaderboard, so it works without any database.
The `worker/` folder is an optional Cloudflare alternative and is not needed on Vercel.


A browser-based stone-skipping game built with Three.js, Canvas and Web Audio.

No front-end build step is required. The public leaderboard is optional.

## Run locally

From the project root, start a static HTTP server:

```sh
python3 -m http.server 8000
```

Alternatively, with Node.js:

```sh
npx serve .
```

Open http://localhost:8000 when using Python, or the URL printed by `serve`.

Use a modern browser with WebGL enabled and an internet connection to load Three.js from unpkg. Do not open `index.html` directly through `file://`.

## Controls

- Select a stone and head to the river.
- Drag vertically or use the arrow keys to adjust the angle.
- Hold **Space** or **THROW** to charge.
- Release in the green zone for maximum spin.
- Aim near 20° for a reliable throw.

Personal bests, unlocked stones and sound preferences are saved on the device.

## Leaderboard modes

By default, `index.html` contains:

```html
<script>
  window.SKIP_API_URL = "";
</script>
```

An empty URL enables the local leaderboard using browser storage. No Cloudflare account is needed for this mode.

The existing import map loads Three.js from:

```text
https://unpkg.com/three@0.160.0/build/three.module.js
```

## Deploy the Cloudflare Worker

Install a current Node.js LTS release and create a Cloudflare account.

Run these commands from the project root:

```sh
cd worker
npx wrangler login
npx wrangler kv namespace create LB
```

Copy the namespace ID printed by Wrangler into `worker/wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "LB"
id = "YOUR_ACTUAL_NAMESPACE_ID"
```

Keep the binding name `LB`.

Deploy:

```sh
npx wrangler deploy
```

Wrangler will print a URL similar to:

```text
https://skip-it-leaderboard.YOUR_SUBDOMAIN.workers.dev
```

The Worker imports the shared simulation and nickname validator from `src/`. Keep the existing directory structure when deploying.

## Connect the game

Replace the empty API URL in `index.html` with the deployed Worker URL, without a trailing slash:

```html
<script>
  window.SKIP_API_URL = "https://skip-it-leaderboard.YOUR_SUBDOMAIN.workers.dev";
</script>
```

Keep this script before the `src/main.js` module.

To restrict browser requests to your published website, update `worker/wrangler.toml`:

```toml
[vars]
ALLOWED_ORIGIN = "https://your-game.pages.dev"
```

Use the origin only, without a path or trailing slash. Redeploy the Worker after changing its configuration.

The default `*` allows requests from any origin.

## Test the Worker locally

From the `worker` directory:

```sh
npx wrangler dev
```

Wrangler uses local KV storage by default. Temporarily set the front-end API URL to:

```js
window.SKIP_API_URL = "http://localhost:8787";
```

Run the static server separately from the project root.

## API

### GET /top?n=50

Returns up to 50 scores by default. The accepted range for `n` is 1–100.

```sh
curl "http://localhost:8787/top?n=50"
```

Response format:

```json
{
  "rows": []
}
```

### POST /score

Submits throw inputs for server-side verification.

```sh
curl -X POST "http://localhost:8787/score" \
  -H "Content-Type: application/json" \
  -d '{"name":"RiverTest","stoneId":"slate","power":0.9,"angleDeg":20,"spin":0.99,"seed":42}'
```

A successful response contains the verified score in `row`.

The Worker:

- Validates nicknames using the shared 1–16 character alphanumeric and underscore rules.
- Rejects prohibited words and link patterns.
- Validates throw inputs and re-simulates throws using `src/physics.js`.
- Ignores client-provided scores and timestamps.
- Orders scores by descending skips, with earlier submissions winning ties.
- Retains the top 100 scores through background and scheduled cleanup.
- Applies a KV-backed limit of 10 submission attempts per IP per minute.

Cloudflare KV is eventually consistent. New scores and cleanup may take time to propagate, and rate limiting is best-effort across simultaneous requests and multiple Cloudflare locations. Strict global rate enforcement requires a strongly consistent coordinator such as a Durable Object.

Server-side simulation verifies the supplied throw inputs, not whether they came from genuine gameplay.

## Deploy the front end free

Only `index.html` and the `src` directory are required for the static website.

### Cloudflare Pages

Create a deployment directory from the project root:

```sh
mkdir -p dist
cp index.html dist/
cp -R src dist/
```

Deploy it using Wrangler:

```sh
npx wrangler pages deploy dist --project-name=skip-it
```

Follow the prompts to create the Pages project if necessary.

Alternatively, create a Cloudflare Pages project in the dashboard and upload the contents of `dist`.

### GitHub Pages

1. Push the project to a GitHub repository.
2. Open **Settings → Pages**.
3. Select **Deploy from a branch**.
4. Choose your main branch and `/(root)`.
5. Save and wait for deployment.

Your game will be available at:

```text
https://YOUR_USERNAME.github.io/YOUR_REPOSITORY/
```

The game uses relative asset paths, so repository-based Pages URLs work without additional configuration.

For GitHub Pages, the optional Worker origin restriction should be:

```toml
ALLOWED_ORIGIN = "https://YOUR_USERNAME.github.io"
```

Cloudflare Pages, Workers and KV offer free tiers subject to their current usage limits.

## Diagnostics

Append `?test` to the game URL:

```text
http://localhost:8000/?test
```

Open the browser developer console to inspect deterministic simulation checks and the local leaderboard round-trip test.
