# Implementation Plan: Microservices Testing Suite

## Overview

Add a comprehensive Jest + Supertest test suite across all five microservices (auth, order, payment, product, analytics). Each service gets its own test dependencies, shared helpers, unit tests, and integration tests. A root-level E2E suite covers cross-service flows.

## Tasks

- [x] 1. Install test dependencies and configure Jest in every service
  - [x] 1.1 Add Jest, Supertest, and mongodb-memory-server to each service's devDependencies
    - Run `npm install --save-dev jest supertest mongodb-memory-server` in auth-service, order-service, payment-service, product-service, and analytics-service
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.2 Add Jest configuration and `test` script to each service's `package.json`
    - Set `"test": "node --experimental-vm-modules node_modules/.bin/jest --coverage"` in each service
    - Add Jest config block: `"jest": { "testEnvironment": "node", "transform": {}, "coverageThreshold": { "global": { "lines": 80, "branches": 75, "functions": 80 } }, "coverageReporters": ["lcov", "text"] }`
    - _Requirements: 1.7, 1.8, 13.1, 13.2, 13.3, 13.4, 13.5_
  - [x] 1.3 Create `.env.test` files for each service with test-safe environment variables
    - Include `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ORDER_SERVICE_BASE_URL` with dummy/test values
    - _Requirements: 1.9_

- [x] 2. Create shared test helpers per service
  - [x] 2.1 Create `auth-service/tests/helpers.js` with `createTestApp`, `generateToken`, `clearDatabase`, and seed utilities
    - `createTestApp()` returns the configured Express app without calling `app.listen()`
    - `generateToken(id, role)` signs a JWT using the test secret
    - `clearDatabase()` drops all collections via `mongoose.connection.db.dropDatabase()`
    - `seedUser(overrides)` inserts a User document and returns it
    - _Requirements: 14.1, 14.2, 14.3, 14.4_
  - [x] 2.2 Create `order-service/tests/helpers.js` with equivalent helpers plus `seedOrder`
    - _Requirements: 14.1, 14.2, 14.3, 14.4_
  - [x] 2.3 Create `payment-service/tests/helpers.js` with equivalent helpers plus `seedPayment` and a pre-configured mock for `../utils/orderService.js`
    - Export `mockNotifyOrderService` so tests can assert it was called
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
  - [x] 2.4 Create `product-service/tests/helpers.js` with equivalent helpers plus `seedProduct` and a pre-configured mock for `../utils/cloudinary.js`
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
  - [x] 2.5 Create `analytics-service/tests/helpers.js` with equivalent helpers plus `seedOrder` and `seedProduct`
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [x] 3. Create mongodb-memory-server setup/teardown module shared across each service
  - [x] 3.1 Create `auth-service/tests/setup.js` that starts MongoMemoryServer in `beforeAll`, connects Mongoose, clears collections in `beforeEach`, and disconnects in `afterAll`
    - Export `mongoServer` for use in test files
    - _Requirements: 1.3, 1.4, 1.5, 1.6_
  - [x] 3.2 Repeat the same setup module pattern for order-service, payment-service, product-service, and analytics-service
    - Each lives at `<service>/tests/setup.js`
    - _Requirements: 1.3, 1.4, 1.5, 1.6_

- [x] 4. Checkpoint — Verify test infrastructure
  - Ensure all five services can run `npm test` without errors (zero test files is acceptable at this stage). Ask the user if questions arise.

- [x] 5. Auth Service — Unit Tests
  - [x] 5.1 Create `auth-service/tests/unit/auth.controller.test.js`
    - Mock `User.findOne`, `User.create`, `bcrypt.hash`, `bcrypt.compare`, and `jwt.sign`
    - Test `userRegister`: missing field → 400; duplicate email → 400 "User already exists"; valid input → 201 with `user` and `token`
    - Test `userLogin`: unknown email → 404 "User not found"; wrong password → 401 "Invalid credentials"; correct credentials → 200 with `user` and `token`
    - Test `getMe`: valid JWT user exists → 200 without password field; user deleted → 404
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_
  - [x] 5.2 Create `auth-service/tests/unit/auth.middleware.test.js`
    - Test: no Authorization header → 401 "Unauthorized"; malformed/expired token → 401 "Invalid token"; valid token → `req.user` populated and `next()` called
    - _Requirements: 2.9, 2.10, 2.11_

- [x] 6. Auth Service — Integration Tests
  - [x] 6.1 Create `auth-service/tests/integration/auth.routes.test.js`
    - Use `createTestApp()` and Supertest; use `setup.js` for in-memory DB lifecycle
    - `POST /api/v1/auth/register` valid body → 201, user persisted in DB
    - `POST /api/v1/auth/register` duplicate email → 400
    - `POST /api/v1/auth/login` valid credentials → 200 with JWT
    - `GET /api/v1/auth/me` with Bearer token → 200 with profile
    - `GET /api/v1/auth/me` without token → 401
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [x] 6.2 Write property test: password is always stored hashed
    - For any valid registration payload, assert `bcrypt.compare(plaintext, stored)` returns `true` and stored value !== plaintext
    - **Validates: Requirement 3.6**

- [x] 7. Order Service — Unit Tests
  - [x] 7.1 Create `order-service/tests/unit/order.controller.test.js`
    - Mock `Order.create`, `Order.find`, `Order.findById`
    - Test `createOrder`: empty `orderItems` → 400 "No order items provided"; valid items → 201 with order; `paymentInfo.status === "Paid"` → `paidAt` is a Date
    - Test `getOrderById`: non-existent ID → 404 "Order not found"; valid ID → 200 with order
    - Test `getMyOrders`: returns only orders matching `req.user.id`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
  - [x] 7.2 Create `order-service/tests/unit/order.admin.test.js`
    - Mock `authorizeRoles` middleware
    - Test `getAllOrders` with admin role → 200; with non-admin role → 403
    - _Requirements: 4.7, 4.8_

- [x] 8. Order Service — Integration Tests
  - [x] 8.1 Create `order-service/tests/integration/order.routes.test.js`
    - Use `createTestApp()`, Supertest, and `setup.js`
    - `POST /api/v1/orders` valid JWT + body → 201, order persisted
    - `GET /api/v1/orders/my` valid JWT → only that user's orders
    - `GET /api/v1/orders/:id` valid JWT + valid ID → 200; non-existent ID → 404
    - `GET /api/v1/orders` admin JWT → 200 all orders; non-admin JWT → 403
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_
  - [x] 8.2 Write property test: order invariants on creation
    - For any valid order creation payload, assert `totalAmount > 0` and `orderStatus === "Processing"`
    - **Validates: Requirement 5.7**

- [x] 9. Payment Service — Unit Tests
  - [x] 9.1 Create `payment-service/tests/unit/payment.controller.test.js`
    - Mock `Payment.findOne`, `Payment.findOneAndUpdate`, `Payment.create`, `rpCreateOrder`, `rpRefund`, `validateWebhookSignature`, `notifyOrderService`
    - Test `createRazorpayOrder`: missing fields → 400; duplicate idempotencyKey → 200 existing record; valid input → 201 with order and payment
    - Test `verifyPayment`: valid HMAC signature → 200 status "paid"; invalid signature → 400 "Invalid signature"; valid sig but no payment record → 404
    - Test `refundPayment`: missing `razorpayPaymentId` → 400; valid ID → 200 with refund entry appended
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.10, 6.11_
  - [x] 9.2 Create `payment-service/tests/unit/webhook.test.js`
    - Test `webhookHandler`: invalid webhook signature → 400 `{ success: false }`; `payment.captured` event → status "paid" + `notifyOrderService` called; `payment.failed` event → status "failed" + `notifyOrderService` called
    - _Requirements: 6.7, 6.8, 6.9_
  - [x] 9.3 Create `payment-service/tests/unit/orderService.test.js`
    - Mock `axios.patch` to throw a network error
    - Assert that `notifyOrderService` creates a `PendingTask` with `type: "ORDER_UPDATE"` and the correct payload
    - _Requirements: 6.12_
  - [x] 9.4 Create `payment-service/tests/unit/razorpay.util.test.js`
    - Test `validateWebhookSignature`: matching signature → `true`; non-matching signature → `false`
    - _Requirements: 6.13, 6.14_

- [x] 10. Payment Service — Integration Tests
  - [x] 10.1 Create `payment-service/tests/integration/payment.routes.test.js`
    - Mock `../utils/razorpay.js` and `../utils/orderService.js` at module level
    - `POST /api/v1/payments/create-order` valid JWT + body → 201, Payment document persisted
    - `POST /api/v1/payments/verify-payment` valid signature → 200, Payment status updated to "paid"
    - `POST /api/v1/payments/refund` valid `razorpayPaymentId` → 200, refund entry appended
    - `GET /api/v1/payments/history/user` valid JWT → only that user's payments
    - `GET /api/v1/payments/history/admin` admin JWT → all payments; non-admin JWT → 403
    - `POST /api/v1/payments/webhook/razorpay` valid signature + `payment.captured` event → 200 `{ success: true }`, status "paid"
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

- [ ] 11. Checkpoint — Auth, Order, Payment tests passing
  - Ensure all tests in auth-service, order-service, and payment-service pass and coverage thresholds are met. Ask the user if questions arise.

- [ ] 12. Product Service — Unit Tests
  - [ ] 12.1 Create `product-service/tests/unit/product.controller.test.js`
    - Use `jest.unstable_mockModule` (ESM) to mock `../../utils/cloudinary.js` — stub `cloudinary.uploader.destroy` and `cloudinary.uploader.upload`
    - Also mock `../../middleware/upload.middleware.js` so `req.file` can be injected without a real Cloudinary storage call (return a pass-through multer-like middleware that sets `req.file` from a test fixture)
    - Use `createTestApp()` and `setup.js` for in-memory DB lifecycle; use `seedProduct()` for pre-existing records
    - Test `createProduct`: missing `name` → 400 "Name and Price are required"; missing `price` → 400; valid `{ name, price }` body → 201 with product document
    - Test `getAllProducts`: seed 3 products with different categories; `?category=Electronics` → only matching products; `?keyword=test` → case-insensitive name match; `?page=1&limit=2` → at most 2 results; `?sort=asc` → prices ascending; `?sort=desc` → prices descending
    - Test `getProductById`: non-existent ObjectId → 404 "Product not found"; valid seeded ID → 200 with product
    - Test `updateProduct`: non-existent ID → 404; valid ID + body fields → 200, fields updated in DB; valid ID + `req.file` present and product has `imagePublicId` → `cloudinary.uploader.destroy` called with old `imagePublicId`
    - Test `deleteProduct`: non-existent ID → 404; valid ID with `imagePublicId` → `cloudinary.uploader.destroy` called + product removed from DB + 200
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_
  - [ ] 12.2 Create `product-service/tests/unit/product.middleware.test.js`
    - Import `authMiddleware` from `../../middleware/auth.middleware.js` and test directly with mock `req`/`res`/`next` objects
    - Test: no `Authorization` header → throws `ApiError(401, 'Unauthorized: no token provided')`; malformed/expired token → throws `ApiError(401, 'Unauthorized: Invalid token')`; valid token → `req.user` populated and `next()` called
    - Import `authorizeRole` from `../../middleware/authorizedRole.middleware.js`
    - Test: `req.user.role === 'user'` with `authorizeRole('admin')` → throws `ApiError(403, ...)`; `req.user.role === 'admin'` → `next()` called
    - _Requirements: 8.10, 8.11_

- [ ] 13. Product Service — Integration Tests
  - [ ] 13.1 Create `product-service/tests/integration/product.routes.test.js`
    - Use `jest.unstable_mockModule` to mock `../../utils/cloudinary.js` (stub `uploader.destroy`) and `../../middleware/upload.middleware.js` (inject `req.file = { path: 'https://mock.cloudinary.com/img.jpg', filename: 'mock_id' }` without real storage)
    - Use `createTestApp()`, Supertest, and `setup.js`; use `seedProduct()` for pre-existing records
    - `POST /api/v1/products/create` admin JWT + `{ name: 'Widget', price: 49.99 }` → 201, product persisted in DB
    - `POST /api/v1/products/create` non-admin JWT → 403; no JWT → 401
    - `GET /api/v1/products` no auth → 200 with `{ products, total }` shape
    - `GET /api/v1/products/:id` valid seeded ID → 200 with product; non-existent ObjectId → 404
    - `PUT /api/v1/products/:id` admin JWT + `{ price: 199 }` → 200, price updated in DB; non-admin JWT → 403
    - `DELETE /api/v1/products/:id` admin JWT → 200, product no longer in DB; non-admin JWT → 403
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  - [ ]* 13.2 Write property test: sort order metamorphic property
    - Seed 5 products with distinct prices; fetch `GET /api/v1/products?sort=asc` and `GET /api/v1/products?sort=desc`
    - Assert the price arrays from both responses are exact reverses of each other
    - **Property 1: Sort metamorphic property**
    - **Validates: Requirement 9.6**

- [ ] 14. Checkpoint — Product Service tests passing
  - Ensure all tests in product-service pass and coverage thresholds are met. Ask the user if questions arise.

- [ ] 15. Analytics Service — Unit Tests
  - [ ] 15.1 Create `analytics-service/tests/unit/analytics.controller.test.js`
    - Use `createTestApp()` and `setup.js` for in-memory DB; seed data via `seedOrder()` and `seedProduct()` from helpers
    - Test `dailyOrders`: seed 3 orders on today's date; `GET /api/v1/analytics/orders/daily?days=7` with admin JWT → response has exactly 7 entries; today's entry has `orders: 3`; all other entries have `orders: 0`
    - Test `dailyOrders`: `days` param omitted → defaults to 30 entries in response
    - Test `dailyOrders`: `days=0` or `days=-1` → clamped to 1 by `Math.max(1, ...)`, returns single-entry series
    - Test `monthlyRevenue`: seed 2 orders in current month with `totalAmount: 100` each; `GET /api/v1/analytics/revenue/monthly?months=3` with admin JWT → current month entry has `revenue: 200`; other months have `revenue: 0`
    - Test `topProducts`: seed orders referencing 3 distinct products with different quantities; `GET /api/v1/analytics/top-products?limit=2` with admin JWT → returns at most 2 entries sorted by `totalSales` descending (note: requires products seeded in the same in-memory DB for the `$lookup` to resolve)
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_
  - [ ] 15.2 Create `analytics-service/tests/unit/analytics.middleware.test.js`
    - Import `authMiddleware` from `../../middlewares/auth.middleware.js` and test with mock `req`/`res`/`next`
    - Test: no `Authorization` header → throws `ApiError(401, 'Unauthorized: no token provided')`; invalid/expired token → throws `ApiError(401, 'Unauthorized: Invalid token')`; valid token → `req.user` set and `next()` called
    - Import `authorizeRole` from `../../middlewares/authorizedRole.middleware.js`
    - Test: `req.user.role === 'user'` with `authorizeRole('admin')` → throws `ApiError(403, ...)`; `req.user.role === 'admin'` → `next()` called
    - _Requirements: 10.7, 10.8_

- [ ] 16. Analytics Service — Integration Tests
  - [ ] 16.1 Create `analytics-service/tests/integration/analytics.routes.test.js`
    - Use `createTestApp()`, Supertest, and `setup.js`; seed data via `seedOrder()` and `seedProduct()` helpers
    - `GET /api/v1/analytics/orders/daily` no JWT → 401; non-admin JWT → 403
    - `GET /api/v1/analytics/orders/daily` admin JWT + 2 seeded orders today → `?days=7` response contains today's entry with `orders: 2`
    - `GET /api/v1/analytics/revenue/monthly` admin JWT + 2 seeded orders (`totalAmount: 150` each) in current month → current month entry has `revenue: 300`
    - `GET /api/v1/analytics/top-products` admin JWT + seeded orders referencing seeded products → results sorted by `totalSales` descending; product names match seeded product names (the `$lookup` joins to the `products` collection in the same in-memory DB)
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [ ] 17. Checkpoint — Analytics Service tests passing
  - Ensure all tests in analytics-service pass and coverage thresholds are met. Ask the user if questions arise.

- [ ] 18. Cross-Service End-to-End Tests
  - [ ] 18.1 Create root-level `e2e/` directory with `package.json` and Jest config
    - `package.json`: `"type": "module"`, `"test": "node --experimental-vm-modules node_modules/jest-cli/bin/jest.js"`, devDependencies: `jest`, `supertest`, `mongodb-memory-server`, `jsonwebtoken`
    - Jest config block: `"testEnvironment": "node"`, `"transform": {}`, `"setupFilesAfterFramework": ["./tests/setup.js"]`
    - _Requirements: 12.1_
  - [ ] 18.2 Create `e2e/tests/setup.js` that starts a shared MongoMemoryServer and sets `process.env` for all five services
    - Start `MongoMemoryServer` in `beforeAll`, set `process.env.MONGO_URI`, `process.env.JWT_SECRET`, `process.env.RAZORPAY_KEY_SECRET`, and other required env vars
    - Connect Mongoose in `beforeAll`; clear all collections in `beforeEach`; disconnect and stop server in `afterAll`
    - _Requirements: 12.1_
  - [ ] 18.3 Create `e2e/tests/user-journey.test.js` covering the full happy path
    - Import and instantiate all five service apps in-process (each using the shared MongoMemoryServer URI via `process.env.MONGO_URI`)
    - Mock `razorpay.js` and `cloudinary.js` at the e2e level so no real external calls are made
    - Step 1: `POST /api/v1/auth/register` → 201, capture `token` and `userId`
    - Step 2: `POST /api/v1/auth/login` with same credentials → 200, capture fresh `token`
    - Step 3: `POST /api/v1/products/create` with admin token → 201, capture `productId`
    - Step 4: `POST /api/v1/orders` with user token + `productId` → 201, capture `orderId`
    - Step 5: `POST /api/v1/payments/create-order` with user token + `orderId` → 201
    - Assert each step returns the expected HTTP status and IDs are consistent across responses
    - _Requirements: 12.1_
  - [ ] 18.4 Create `e2e/tests/payment-order-sync.test.js`
    - Mock `razorpay.js` and `orderService.js` in payment-service
    - Seed a Payment record with `status: "created"` and a known `razorpayOrderId`; call `POST /api/v1/payments/verify-payment` with valid HMAC; assert Payment status updated to `"paid"` and `mockNotifyOrderService` was called with the correct `orderId`
    - Seed a Payment record with `status: "paid"`; call `POST /api/v1/payments/refund`; assert refund entry appended and `mockNotifyOrderService` called
    - _Requirements: 12.2, 12.3_
  - [ ] 18.5 Create `e2e/tests/pending-task.test.js`
    - Mock `axios.patch` in `payment-service/utils/orderService.js` to throw a network error (`ECONNREFUSED`)
    - Call `notifyOrderService` directly with a sample payload
    - Assert a `PendingTask` document is created in the DB with `type: "ORDER_UPDATE"` and the correct payload fields
    - _Requirements: 12.4_

- [ ] 19. Final Checkpoint — Full suite green
  - Run `npm test` in all five services and the `e2e/` directory. Ensure all tests pass and all coverage thresholds (80% lines, 75% branches, 80% functions) are met. Ask the user if questions arise.

- [ ] 20. Set up k6 performance testing infrastructure
  - [ ] 20.1 Create `performance/` directory with k6 configuration and shared utilities
    - Create `performance/package.json` with a `test` script: `"k6 run"` and document k6 installation instructions in a comment
    - Create `performance/helpers/auth.js` — exports `getAuthToken(baseUrl)` that calls `POST /api/v1/auth/login` and returns the JWT; exports `getAdminToken(baseUrl)` for admin credentials
    - Create `performance/helpers/thresholds.js` — exports a shared `defaultThresholds` object: `http_req_duration: ['p(95)<500', 'p(99)<1000']`, `http_req_failed: ['rate<0.01']`
    - _Requirements: 1.1, 1.2_
  - [ ] 20.2 Create `performance/config.js` with base URLs and default options
    - Export `BASE_URLS` object with keys for each service: `auth`, `order`, `payment`, `product`, `analytics` (default to `http://localhost:<port>`)
    - Export `DEFAULT_OPTIONS`: `vus: 10`, `duration: '30s'`, `thresholds` from `helpers/thresholds.js`
    - _Requirements: 1.1_

- [ ] 21. Auth Service — Performance Tests
  - [ ] 21.1 Create `performance/auth/register-load.js`
    - Import `DEFAULT_OPTIONS` and `BASE_URLS`; export `options` with `vus: 20`, `duration: '30s'`, and default thresholds
    - Default function: generate a unique email per VU iteration using `__VU` and `__ITER`; `POST /api/v1/auth/register` with `{ name, email, password }`; assert `res.status === 201` using `check()`; add `sleep(1)`
    - _Requirements: 2.1_
  - [ ] 21.2 Create `performance/auth/login-load.js`
    - Setup function: register a single shared test user once before the load phase
    - Default function: `POST /api/v1/auth/login` with the shared credentials; assert `res.status === 200` and response body contains `token`; add `sleep(1)`
    - Export `options`: `vus: 50`, `duration: '30s'`, thresholds `p(95)<300`
    - _Requirements: 2.2_
  - [ ]* 21.3 Create `performance/auth/spike-test.js`
    - Use k6 `stages` to simulate a spike: ramp from 0 → 100 VUs in 10s, hold for 20s, ramp down in 10s
    - Test `POST /api/v1/auth/login`; assert `http_req_failed rate < 0.05` during spike
    - _Requirements: 2.2_

- [ ] 22. Product Service — Performance Tests
  - [ ] 22.1 Create `performance/product/list-load.js`
    - Setup: seed 50 products via direct DB insert or admin API calls using `getAdminToken()`
    - Default function: `GET /api/v1/products` with random `?page` and `?limit=10` query params; assert `res.status === 200` and `res.json().products` is an array; add `sleep(0.5)`
    - Export `options`: `vus: 30`, `duration: '30s'`, thresholds `p(95)<400`
    - _Requirements: 8.3_
  - [ ] 22.2 Create `performance/product/search-load.js`
    - Default function: `GET /api/v1/products?keyword=<random_word>&sort=asc`; assert `res.status === 200`; add `sleep(0.5)`
    - Export `options`: `vus: 20`, `duration: '30s'`, default thresholds
    - _Requirements: 8.4_

- [ ] 23. Order Service — Performance Tests
  - [ ] 23.1 Create `performance/order/create-order-load.js`
    - Setup: register a user and seed a product; capture `token` and `productId`
    - Default function: `POST /api/v1/orders` with a valid order body referencing `productId`; assert `res.status === 201`; add `sleep(1)`
    - Export `options`: `vus: 15`, `duration: '30s'`, thresholds `p(95)<600`, `http_req_failed rate < 0.01`
    - _Requirements: 4.1_
  - [ ] 23.2 Create `performance/order/get-orders-load.js`
    - Setup: register a user, create 10 orders; capture `token`
    - Default function: `GET /api/v1/orders/my` with Bearer token; assert `res.status === 200`; add `sleep(0.5)`
    - Export `options`: `vus: 25`, `duration: '30s'`, default thresholds
    - _Requirements: 4.5_

- [ ] 24. Payment Service — Performance Tests
  - [ ] 24.1 Create `performance/payment/create-payment-load.js`
    - Setup: register a user, create an order; capture `token` and `orderId`; mock Razorpay by pointing `ORDER_SERVICE_BASE_URL` to a local stub or using a pre-seeded `razorpayOrderId`
    - Default function: `POST /api/v1/payments/create-order` with `{ orderId, amount, currency: 'INR' }` and a unique `idempotencyKey` per iteration; assert `res.status === 201`; add `sleep(1)`
    - Export `options`: `vus: 10`, `duration: '30s'`, thresholds `p(95)<700`
    - _Requirements: 6.1_
  - [ ] 24.2 Create `performance/payment/payment-history-load.js`
    - Setup: register a user, seed 20 Payment documents directly in DB; capture `token`
    - Default function: `GET /api/v1/payments/history/user` with Bearer token; assert `res.status === 200`; add `sleep(0.5)`
    - Export `options`: `vus: 20`, `duration: '30s'`, default thresholds
    - _Requirements: 7.4_

- [ ] 25. Analytics Service — Performance Tests
  - [ ] 25.1 Create `performance/analytics/daily-orders-load.js`
    - Setup: obtain admin token via `getAdminToken()`; seed 100 Order documents spread across the last 30 days
    - Default function: `GET /api/v1/analytics/orders/daily?days=30` with admin Bearer token; assert `res.status === 200` and response body has 30 entries; add `sleep(1)`
    - Export `options`: `vus: 10`, `duration: '30s'`, thresholds `p(95)<800`
    - _Requirements: 10.1_
  - [ ] 25.2 Create `performance/analytics/top-products-load.js`
    - Setup: seed 50 products and 200 orders referencing them; obtain admin token
    - Default function: `GET /api/v1/analytics/top-products?limit=10` with admin token; assert `res.status === 200`; add `sleep(1)`
    - Export `options`: `vus: 10`, `duration: '30s'`, thresholds `p(95)<1000`
    - _Requirements: 10.5_

- [ ] 26. Checkpoint — Performance baselines established
  - Run each k6 script individually against locally running services (`k6 run performance/auth/login-load.js`, etc.). Confirm all threshold assertions pass. Document any p95 values that exceed thresholds and investigate slow endpoints. Ask the user if questions arise.

- [ ] 27. Final Checkpoint — Full suite green
  - Run `npm test` in all five services and the `e2e/` directory. Ensure all unit/integration tests pass and coverage thresholds are met. Run all k6 performance scripts and confirm thresholds pass. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each service uses `"type": "module"` (ESM), so Jest must be invoked with `--experimental-vm-modules`
- Razorpay and Cloudinary calls must always be mocked — never make real API calls in tests
- The `notifyOrderService` utility in payment-service must be mocked in all payment integration tests
- E2E tests in task 18 run all services in-process against a shared MongoMemoryServer instance
- Coverage reports are written to `<service>/coverage/` after each run
- k6 performance tests require services to be running locally; install k6 via `brew install k6` (macOS), `choco install k6` (Windows), or from https://k6.io/docs/get-started/installation/
- Performance thresholds: p(95) < 500ms for most endpoints, p(95) < 1000ms for analytics aggregations, error rate < 1%

