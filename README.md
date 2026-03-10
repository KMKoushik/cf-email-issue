# cf-email-issue

Minimal Cloudflare Worker repro for `EMAIL.send(...)` failing when a `headers` object is included.

## Goal

Show that the same outbound message:

1. succeeds when sent without `headers`
2. fails when sent with `headers: { "X-Clankr-Test": "1" }`

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Generate worker types:

   ```bash
   npm run cf-typegen
   ```

3. Deploy:

   ```bash
   npm run deploy
   ```

## Repro Endpoints

### Control vs repro in one request

```bash
curl "https://<your-worker-domain>/repro?from=hello@clankr.email&to=<recipient@example.com>"
```

This endpoint sends two emails back-to-back:

- `control_without_headers`: no `headers` field
- `repro_with_headers`: includes `headers: { "X-Clankr-Test": "1" }`

### Single mode endpoint

Control:

```bash
curl "https://<your-worker-domain>/send?from=hello@clankr.email&to=<recipient@example.com>&mode=none"
```

Repro:

```bash
curl "https://<your-worker-domain>/send?from=hello@clankr.email&to=<recipient@example.com>&mode=headers"
```

## Expected Result

- `mode=none` succeeds and returns `ok: true` with `messageId`
- `mode=headers` fails and returns `ok: false` with Cloudflare error details

This isolates the issue to the presence of the `headers` field, independent of sender identity and independent of specific header values.
