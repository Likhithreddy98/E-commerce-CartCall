![CartCall MERN e-commerce website with real-time chat and video calling](docs/CartCall-MERN.png)

# CartCall

## 1. Project name and description

**CartCall is an e-commerce website where customers can shop online and get real-time support through chat and video calls.** Customers can open a paid order, share a photo of a product and join a video call with a support agent who can see the same order details.

**[Watch the CartCall demo on Google Drive](https://drive.google.com/file/d/12-K_lFh7QpapI03mcWuVjKVtBGq8fkRL/view?usp=sharing)** | [GitHub repository](https://github.com/Likhithreddy98/E-commerce-CartCall)

## 2. Features and functionality

### Shopping and order management

- 🛒 **Full-stack e-commerce** - Browse 50 sample products across nine categories, filter by category and view product details.
- 🔐 **Clerk authentication** - Sign in as a customer, support agent or administrator with access based on your assigned role.
- 📦 **Cart and order management** - Adjust quantities, keep your cart across page reloads and review confirmed purchases under **Orders**.
- 💳 **Polar Sandbox checkout** - Test a purchase in USD using prices calculated on the server.
- 📊 **Admin dashboard** - Add, edit, hide or delete products and open customer orders for support.
- 📤 **ImageKit uploads** - Upload product photos and automatically size them for catalog cards, thumbnails and detail pages.

### Customer support

- 💬 **Real-time chat with Stream** - Open a paid order and select **Support chat** to start a conversation about that purchase.
- 📹 **Stream video calls** - An agent or admin selects **Send video call invite**. Both participants can then select **Join video call** in the same chat.
- ⌨️ **Typing indicators** - See when the other participant is writing a reply.
- 😀 **Message reactions** - Acknowledge a reply with an emoji.
- 🧵 **Threaded conversations** - Keep replies about one issue together.
- 📁 **File sharing** - Attach photos, screenshots or documents to a message.
- 🎞️ **GIF support** - Share GIFs when the GIF command is enabled in Stream.

## 3. Technologies used

- ⚛️ **Frontend** - React.js, Vite, React Router, TanStack Query, Zustand, Tailwind CSS and DaisyUI.
- 🚀 **Backend** - Node.js, Express.js and TypeScript, with Zod for input validation.
- 🗄️ **Database** - MongoDB and its native Node.js driver store products, users and orders.
- ⚡ **MERN architecture** - The React storefront and admin dashboard share one Express API.
- 🔔 **Signed webhooks** - Clerk synchronizes user profiles and Polar reports payment confirmations. See [Environment Variables](#environment-variables) for setup.
- 🚨 **Sentry** - Optional error tracking, performance monitoring and session replay.
- 📋 **Structured logs** - Each request records an ID, route, HTTP status and duration for debugging.

## 4. Setup and installation

Use **Node.js 22.13 or newer**, npm, Git and a running MongoDB instance. The storefront and API share one [package.json](package.json). After cloning, run all npm commands from the repository root.

### Install dependencies

```sh
git clone https://github.com/Likhithreddy98/E-commerce-CartCall.git
cd E-commerce-CartCall
npm ci --include=dev
```

### Create local configuration files

In PowerShell, copy the templates once. These commands preserve existing settings.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

On macOS or Linux, use the following commands.

```sh
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
```

Use the [environment variables](#environment-variables) at the end of this README to configure the app. With MongoDB running, you can browse the catalog and use the cart in guest mode.

## 5. Run the application

### Terminal 1 - Seed the catalog and start Express

```sh
npm run seed
npm run server
```

The [seed script](backend/src/seed.ts) inserts missing products by slug. Running it again preserves edits to products with existing slugs. Open [the health endpoint](http://localhost:3001/health) and look for `{"status":"ok"}`.

### Terminal 2 - Start React

```sh
npm run dev
```

Open [CartCall](http://localhost:5173). Restart both servers after changing environment variables.

### Run the tests and build the application

```sh
npm test
npm run build
```

The automated tests use a temporary MongoDB instance. The first run may download a MongoDB binary.

## 6. Screenshots and demonstration

[Watch the walkthrough on Google Drive](https://drive.google.com/file/d/12-K_lFh7QpapI03mcWuVjKVtBGq8fkRL/view?usp=sharing) or select any screenshot to open it at full size.

| Browse by category | Review the cart |
| --- | --- |
| [![Audio products filtered by category](docs/catalog.png)](docs/catalog.png) | [![Two units of the same product with the updated subtotal](docs/cart.png)](docs/cart.png) |

| Polar Sandbox checkout | Paid order details |
| --- | --- |
| [![Checkout showing the subtotal, taxes and payment options](docs/checkout.png)](docs/checkout.png) | [![Paid order showing the laptops purchased, quantities and Support chat tab](docs/order-details.png)](docs/order-details.png) |

| Support chat and video invitations | Admin dashboard |
| --- | --- |
| [![Order conversation with buttons to send a video invitation and join the call](docs/support-chat.png)](docs/support-chat.png) | [![Admin product list with prices, availability and controls to add, edit or delete products](docs/admin-products.png)](docs/admin-products.png) |

To try the support workflow, open the same paid order in two browser profiles. Sign in as the customer in one and as a support agent in the other. Send a message, invite the customer to a call and allow camera and microphone access.

## 7. AI development experience with Code0

I used the [Code0 extension in VS Code](https://marketplace.visualstudio.com/items?itemName=frigga.code0) to review how CartCall handles product data, account permissions and payments. I checked its explanations against API responses, MongoDB records and automated tests. OpenAI Codex also assisted with implementation, debugging and test automation.

## 8. Four development tasks reviewed with Code0

**1. MongoDB persistence** - Code0 helped me review how unique product slugs and `$setOnInsert` preserve catalog edits.<br>
I repeated the seed and restarted MongoDB. The catalog retained all 50 products and my edits.

**2. Account roles** - Code0 helped me compare Clerk's public metadata with the role stored in MongoDB.<br>
I tested promotions and revocations. Refreshing the profile now picks up role changes after a missed webhook.

**3. Checkout errors** - Code0 helped me compare the checkout currency with Polar's default currency.<br>
I verified the $2,797 sandbox subtotal through Polar's API and confirmed the reconciled order in MongoDB.

**4. API testing** - Code0 helped me review duplicate payment events and access to order support.<br>
I tested product edits, cart limits, webhook retries and chat permissions. All 20 automated tests passed.

## Environment Variables

Use the values below for local development. Replace each placeholder with the corresponding provider value. Leave unused integrations blank. Keep private keys and webhook secrets in the backend and exclude both `.env` files from Git.

### Backend (`/backend/.env`)

```dotenv
PORT=3001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/cartcall
FRONTEND_URL=http://localhost:5173

CLERK_PUBLISHABLE_KEY=<your_clerk_publishable_key>
CLERK_SECRET_KEY=<your_clerk_secret_key>
CLERK_WEBHOOK_SECRET=<your_clerk_webhook_secret>

SENTRY_DSN=<your_backend_sentry_dsn>

STREAM_API_KEY=<your_stream_api_key>
STREAM_API_SECRET=<your_stream_api_secret>

IMAGEKIT_PUBLIC_KEY=<your_imagekit_public_key>
IMAGEKIT_PRIVATE_KEY=<your_imagekit_private_key>
IMAGEKIT_URL_ENDPOINT=<your_imagekit_url_endpoint>

POLAR_ACCESS_TOKEN=<your_polar_sandbox_access_token>
POLAR_WEBHOOK_SECRET=<your_polar_webhook_secret>
POLAR_API_BASE=https://sandbox-api.polar.sh
POLAR_CHECKOUT_PRODUCT_ID=<your_polar_product_id>
```



### Frontend (`/frontend/.env`)


```dotenv
VITE_CLERK_PUBLISHABLE_KEY=<your_clerk_publishable_key>
VITE_SENTRY_DSN=<your_frontend_sentry_dsn>
VITE_API_URL=
VITE_IMAGEKIT_URL_ENDPOINT=
```
