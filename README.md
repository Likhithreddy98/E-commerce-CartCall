# CartCall

CartCall is a MERN store with support built into each paid order. A customer can open a purchase, explain an issue in chat and join a video call to show the product to a support agent.

![CartCall audio catalog](docs/catalog.png)

## What you can do

- Browse 18 sample products by category, open product details and keep a cart across reloads.
- Sign in with Clerk, pay through Polar and view purchase history after the signed payment event arrives.
- Open a Stream conversation for a paid order. The chat UI includes threads, typing indicators, reactions, file uploads and GIFs when enabled in Stream.
- Send a video invitation as support staff and join the same call from the order thread.
- Manage products as an administrator, upload images with ImageKit and hide listings from the store.

## Local setup

Use Node.js 22.13 or newer, npm and a running MongoDB server or Atlas database. Run commands from the repository root. The examples use PowerShell.

```powershell
git clone https://github.com/Likhithreddy98/E-commerce-CartCall.git
cd E-commerce-CartCall
npm ci
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Set `MONGODB_URI` in `backend/.env`. The default points to `mongodb://127.0.0.1:27017/cartcall`. Include a database name in an Atlas URI. Run the seed command to add missing products. Existing slugs keep their current data.

```powershell
npm run seed
npm run server
```

In a second terminal, run `npm run dev` and open [localhost:5173](http://localhost:5173). Vite forwards API requests to port 3001. Leave `VITE_API_URL` empty for this setup. Check MongoDB connectivity at [localhost:3001/health](http://localhost:3001/health).

With only MongoDB configured, you can browse, filter and edit the cart in guest mode. Restart the servers after changing the environment.

![CartCall shopping cart](docs/cart.png)

## Configure integrations

Use the names in [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example). Public Vite values are embedded during the build. Keep provider secrets on the server.

1. **Clerk** — Set both publishable keys to the same value and supply the secret and webhook signing keys. Set `FRONTEND_URL` to the browser origin. Register `/webhooks/clerk` for `user.created`, `user.updated` and `user.deleted`. Use a public HTTPS endpoint for webhook delivery. Replay creation or update events for existing users. The default role is customer. Set public metadata to `{"role":"admin"}` or `{"role":"support"}` in the Clerk dashboard for staff accounts.
2. **Polar** — Configure a sandbox access token, a one-time USD product ID and the webhook secret. Register `order.paid` at `/webhooks/polar`. The server reads the catalog prices, creates a pending order and sends the total to hosted checkout. The webhook verifies the signature, checkout ID, subtotal and currency before showing a paid order.
3. **ImageKit** — Supply the public key, private key and URL endpoint. For custom delivery domains, also set `VITE_IMAGEKIT_URL_ENDPOINT`. Admins can enter an HTTPS URL directly.
4. **Stream** — Enable Chat and Video in the same app. Configure the API key and secret. Use the messaging channel type with member-only read access, enable attachments and GIF commands as needed, and configure video permissions for the default call type. Use HTTPS or localhost for camera and microphone access.
5. **Sentry** — Set the server and browser DSNs to enable error reporting and performance tracing. Express logs request IDs, routes, response status and duration. The development-only demo is at `/demo-sentry`.

## Architecture

React Router handles pages, TanStack Query manages API data and Zustand persists cart lines locally. Tailwind CSS and DaisyUI style the store. Express 5 and TypeScript expose the API. Zod validates incoming data. The MongoDB driver manages three collections.

| Collection | Data and behavior |
| --- | --- |
| users | Clerk identity, name, email and role. Clerk IDs are unique. |
| products | Catalog entries with unique slugs, integer USD cents and an active flag. |
| orders | Pending checkout and paid order states share one document. Embedded line items preserve names and prices. Unique provider IDs and a conditional update handle duplicate events. Pending documents expire after 30 days. |

Customer reads are scoped to the signed-in account. Support and admin roles can open paid orders across accounts. The server checks access before creating a chat session or sending an invitation.

## Verification and deployment

- `npm test` starts temporary MongoDB and exercises the Express routes, cart store, catalog, role checks, admin CRUD, checkout pricing, signed webhook retries and order access. The first run downloads a MongoDB binary. Tests use injected identities and a local payment server.
- `npm run build` compiles the API and bundles the storefront. Set `NODE_ENV=production` and `FRONTEND_URL` to the public origin before running `npm start`. Express serves the frontend and API on the same port.
- The Dockerfile builds the same application. Pass the public Vite keys as build arguments and supply backend settings at runtime. Run the seed command separately against the target MongoDB database.

### Known limitations

Checkout supports USD. Live Clerk authentication, Polar payments, ImageKit uploads, Stream calls and Sentry delivery require provider credentials and a configured environment. These external workflows still need a live test. Product availability uses an active flag. Physical stock counts and shipping fulfillment are outside the current implementation.

## Development tools

OpenAI Codex assisted with the MongoDB migration, API integration tests and browser checks. Code0 requires a Frigga sign-in. The assessment’s Code0 activity log is pending.
