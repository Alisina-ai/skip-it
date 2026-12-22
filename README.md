# Skip It

A relaxing browser-based stone-skimming game with a painted river, collectible stones and a server-verified global leaderboard.

**[Play Skip It](https://skip-it-beige.vercel.app/)**

## Screenshots

![Skip It — the river](docs/screenshot-1.png)

![Skip It — stone collection](docs/screenshot-2.png)

Screenshot placeholders: add the two PNG files above to the `docs/` directory.

## Features

- Sixteen collectible stones with different flatness, weight, size and spin grip.
- Four rare stones unlocked at 5, 10, 15 and 20 verified skips.
- Deterministic stone-skimming physics with forgiving first bounces.
- A rotating 3D stone preview.
- A painted river with animated reflections and a changing day/night cycle.
- Animated wind-up, side-arm release, follow-through and character reactions.
- Growing splashes, motion trails, slow-motion finishes and personal-best celebrations.
- Procedural music and sound effects using Web Audio.
- Touch, mouse and keyboard controls.
- Responsive layouts with safe-area and reduced-motion support.
- A compact Top 5 and a full Top 50 leaderboard.
- One persistent player name and one best leaderboard entry per browser identity.
- Native sharing with a clipboard fallback.
- Local play without a backend.

## How to play

1. Choose a stone.
2. Drag vertically on the water or use the arrow controls to aim.
3. Aim between **15° and 25°**.
4. Hold **THROW** or **Space** to charge.
5. Release in the green zone for perfect spin.

The power meter reaches 100% in approximately 1.2 seconds. It stays full instead of cycling backwards. Holding too long slightly reduces spin.

A throw with at least 25% power and an angle between 10° and 30° gets at least one skip.

| Control | Action |
| --- | --- |
| Drag on water | Adjust angle |
| ↑ / ↓ | Adjust angle |
| Hold Space | Charge |
| Release Space | Throw |
| Hold and release THROW | Charge and throw |
| Esc | Close a card, cancel a charge or return to the previous screen |
| Drag the stone preview | Rotate the model |

## Tech stack

- Vanilla JavaScript ES modules
- Three.js r160, vendored in `vendor/three.module.js`
- Canvas 2D and WebGL
- Web Audio API
- Vercel Functions using Node.js
- Upstash Redis over REST
- Vercel Web Analytics

No frontend build step or npm runtime dependencies are required.

## How the anti-cheat works

Production gameplay uses a server-authoritative throw service.

### Device sessions

`GET /api/session` issues a random device identity in a signed `sid` cookie.

The cookie is:

- HttpOnly
- Secure
- SameSite=Lax
- Valid for one year
- Signed with HMAC-SHA256

The server validates the signature and embedded expiration on every protected request.

The browser never receives a signing key or exposes the cookie to game JavaScript.

### Player names

A player chooses a name before publishing their first positive score.

Names must contain 1–16 ASCII letters, numbers or underscores. The server rejects prohibited words and common link patterns.

Redis stores both ownership directions:

- Normalized nickname → device identity
- Device identity → display nickname

An atomic Redis operation prevents simultaneous claims from assigning multiple names to the same identity or assigning one name to multiple identities.

Names are case-insensitively unique. The original display capitalization is preserved.

### Server-authoritative throws

The browser submits only:

    {
      "stoneId": "slate",
      "power": 0.9,
      "angleDeg": 20
    }

The server:

1. Verifies the session.
2. Enforces device and IP rate limits.
3. Checks the selected stone against verified player progress.
4. Generates a random seed using Node.js cryptographic randomness.
5. Calculates spin and simulates the entire throw.
6. Stores a one-time throw record with a 10-minute expiration.
7. Updates the device's verified personal best.
8. Returns the flight path and a throw ID without returning the seed.

The browser animates the returned path rather than generating a production result locally.

Client-provided seeds, skip counts, spin values and timestamps are not accepted.

### Saving scores

`POST /api/score` accepts only a throw ID.

A Redis Lua operation verifies that:

- The record exists and has not expired.
- The record belongs to the current device.
- The device owns a nickname.
- The result contains at least one skip.

The operation consumes the throw record and updates the leaderboard only if the score improves the player's published best.

Each player occupies at most one leaderboard row. Higher scores rank first. Earlier throw timestamps win ties.

Verified personal progress is independent of whether a player publishes a score.

### Rate limits

| Endpoint | Per device | Per IP |
| --- | --- | --- |
| `/api/throw` | 30 per minute | 30 per minute |
| `/api/name` | 5 per hour | 5 per hour |

Throws also require at least 1.5 seconds between accepted attempts from the same device.

Rolling-window limits are enforced atomically in Redis. Rate-limit keys use SHA-256 hashes rather than raw IP addresses.

### Security boundaries

Device identity is browser-cookie based, not hardware identification.

Clearing cookies, using a different browser profile or changing devices creates a new identity. There is no account recovery system. Clearing the cookie does not release a previously claimed nickname.

Server-side simulation prevents direct score forgery and client-selected random seeds. Rate limiting restricts repeated submissions, but it cannot prove that an input was produced by a human or eliminate automation entirely.

Rotating the session signing token invalidates existing signed cookies.

## API reference

All endpoints except `/api/session` require a valid signed session cookie.

POST endpoints expect JSON and use same-origin requests.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/session` | Create or validate a session |
| GET | `/api/me` | Return the device's name, verified best and unlocked stones |
| POST | `/api/name` | Claim a permanent nickname |
| POST | `/api/throw` | Simulate and record a verified throw |
| POST | `/api/score` | Publish a recorded throw |
| GET | `/api/top?n=5` | Return the Top 5 and personal rank |
| GET | `/api/top?n=50` | Return the Top 50 and personal rank |

### Player profile

    {
      "name": "RiverPlayer",
      "best": 12,
      "unlocked": [
        "slate",
        "shale",
        "sandstone",
        "basalt",
        "jade",
        "obsidian",
        "marble",
        "quartz",
        "flint",
        "fossil",
        "heart",
        "lucky",
        "moon",
        "sun"
      ]
    }

### Claim a player name

    {
      "name": "RiverPlayer"
    }

### Save a throw

    {
      "throwId": "00000000-0000-4000-8000-000000000000"
    }

The example ID is a placeholder. Actual IDs are assigned by the throw service.

## Redis storage

Version 2 uses a new namespace:

    skipit:v2:

Previous version 1 test scores are not displayed or migrated.

| Key | Purpose |
| --- | --- |
| `skipit:v2:players` | Device-to-name hash |
| `skipit:v2:names` | Normalized name ownership |
| `skipit:v2:best` | Verified personal bests |
| `skipit:v2:board` | Ranked global leaderboard |

Additional temporary records within the namespace support:

- One-time verified throw records with a 10-minute expiration.
- Per-device rolling-window rate limits.
- Per-IP rolling-window rate limits.
- Minimum time intervals between accepted throws.
- Nickname claim rate limits.

Temporary records expire automatically. Consumed throw records cannot be reused to publish additional scores.

Player names, verified personal bests and published leaderboard entries persist independently of temporary throw records.

## Run locally

Clone the repository:

    git clone https://github.com/Alisina-ai/skip-it.git
    cd skip-it

Start a static HTTP server:

    python3 -m http.server 8000

Open [http://localhost:8000](http://localhost:8000).

Alternatively:

    npx serve .

Use the localhost URL printed by the server.

The game automatically enables local mode on localhost, `127.0.0.1` and `::1`. Local mode uses browser storage and local simulation. It does not submit throws to the global leaderboard.

Three.js is included in the repository. Do not change the import map or open the game through `file://`.

A browser with WebGL support is required.

### Diagnostics

Append `?test` to the URL:

    http://localhost:8000/?test

The diagnostic checks exercise all stones across multiple power settings, angles and seeds. They verify deterministic results, flight paths, the maximum skip count and the minimum first-bounce guarantee.

## Deploy on Vercel

### 1. Import the repository

1. Push the repository to GitHub.
2. Open the Vercel dashboard.
3. Choose **Add New → Project**.
4. Import the repository.
5. Select the **Other** framework preset.
6. Leave the build command empty and use the project root as the output directory.

Keep `api/`, `src/` and `vendor/` in their existing locations.

### 2. Connect Upstash Redis

Create an Upstash Redis database through the Vercel Marketplace or connect an existing database.

Set these environment variables in the Vercel project:

    KV_REST_API_URL
    KV_REST_API_TOKEN

The REST token must have permission to read, write and execute Redis Lua scripts.

`KV_REST_API_TOKEN` is also used to sign device sessions. Keep it private and never expose it in frontend JavaScript.

Configure the variables for every deployment environment that needs the online leaderboard.

Redeploy after adding or changing environment variables.

### 3. Enable analytics

Enable Web Analytics in the Vercel project dashboard. The analytics script is included in `index.html`.

### 4. Add social preview assets

Add these files at the project root:

| File | Purpose |
| --- | --- |
| `og.png` | 1200 × 630 social sharing image |
| `og-icon.png` | Apple touch icon |
| `favicon.svg` | Browser favicon, included |

Add screenshots to:

    docs/screenshot-1.png
    docs/screenshot-2.png

The canonical URL and sharing link are configured for:

    https://skip-it-beige.vercel.app/

Update them if deploying to another domain.

## Credits

Built with GPT-6.3 Astra on GMI Cloud

Made by [@Alisina_ai](https://x.com/Alisina_ai)

## License

This project is licensed under the MIT License.

Copyright (c) 2026 Alisina-ai.

See [LICENSE](LICENSE) for the full license text.
