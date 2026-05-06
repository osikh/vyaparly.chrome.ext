# Vyaparly API v1

**Base URL:** `http://vyaparly.local/api/v1`

All protected endpoints require:
```
Authorization: Bearer <token>
Content-Type: application/json
Accept: application/json
```

---

## Authentication

### Get Token
```
POST /auth/token
```
**Body:**
| Field | Type | Required |
|-------|------|----------|
| `email` | string | yes |
| `password` | string | yes |
| `device_name` | string | yes (e.g. `"chrome-extension"`) |

**Response `200`:**
```json
{ "token": "1|abc123..." }
```

### Logout
```
POST /auth/logout
```
Deletes the current token. Response: `{ "message": "Logged out" }`

---

## Customers

All responses are paginated (50/page) for list endpoints.

### List Customers
```
GET /customers
```
Returns paginated list, newest first.

### Get Customer
```
GET /customers/{id}
```
Includes nested `orders[].product` and `complaints`.

### Create Customer
```
POST /customers
```
| Field | Type | Required |
|-------|------|----------|
| `mobile_number` | string (max 20) | **yes** |
| `name` | string (max 255) | no |
| `address1` | string (max 255) | no |
| `address2` | string (max 255) | no |
| `city` | string (max 100) | no |
| `state` | string (max 100) | no |
| `pincode` | string (max 20) | no |
| `note` | string | no |

**Response `201`:** customer object

### Find or Create Customer *(convenience)*
```
POST /customers/find-or-create
```
Looks up by `mobile_number` for the authenticated user; creates if not found.

| Field | Type | Required |
|-------|------|----------|
| `mobile_number` | string | **yes** |
| `name` | string | no |

Returns `200` if found, `201` if created.

### Update Customer
```
PUT /customers/{id}
```
Same fields as create, all optional (`sometimes`).

### Delete Customer
```
DELETE /customers/{id}
```
Response: `{ "message": "Deleted" }`

---

## Orders

### List Orders
```
GET /orders?status={value}
```
`status` filter maps to `delivery_partner` column (optional). Includes `customer` and `product`.

### Get Order
```
GET /orders/{id}
```
Includes `customer`, `product`, and `returns`.

### Create Order
```
POST /orders
```
| Field | Type | Required |
|-------|------|----------|
| `customer_id` | UUID | **yes** |
| `product_id` | UUID | **yes** |
| `quantity` | integer ≥ 1 | **yes** |
| `name` | string (max 255) | **yes** — delivery name |
| `address1` | string (max 255) | **yes** |
| `city` | string (max 100) | **yes** |
| `state` | string (max 100) | **yes** |
| `pincode` | string (max 20) | **yes** |
| `address2` | string (max 255) | no |
| `note` | string | no |
| `delivery_partner` | string (max 100) | no |
| `delivery_ref_no` | string (max 100) | no |

Both `customer_id` and `product_id` must belong to the authenticated user or you get `404`.

**Response `201`:** order with `customer` and `product`

### Update Order
```
PUT /orders/{id}
```
All fields optional. `customer_id` and `product_id` cannot be changed after creation.

### Delete Order
```
DELETE /orders/{id}
```

---

## Complaints

No `show` endpoint — use list.

### List Complaints
```
GET /complaints?status={pending|resolved}
```
Includes `customer`. Filter by `status` is optional.

### Create Complaint
```
POST /complaints
```
| Field | Type | Required |
|-------|------|----------|
| `customer_id` | UUID | **yes** |
| `description` | string | **yes** |
| `status` | `pending` \| `resolved` | no (defaults to `pending`) |

**Response `201`:** complaint with `customer`

### Update Complaint
```
PUT /complaints/{id}
```
| Field | Type |
|-------|------|
| `description` | string |
| `status` | `pending` \| `resolved` |

### Delete Complaint
```
DELETE /complaints/{id}
```

---

## Returns

No `show` endpoint — use list.

### List Returns
```
GET /returns
```
Includes `order.customer` and `order.product`.

### Create Return
```
POST /returns
```
| Field | Type | Required |
|-------|------|----------|
| `order_id` | UUID | **yes** |
| `note` | string | no |
| `status` | `requested` \| `approved` \| `rejected` | no (defaults to `requested`) |
| `refund_status` | `pending` \| `done` | no (defaults to `pending`) |

`order_id` must belong to the authenticated user.

**Response `201`:** return with `order.customer` and `order.product`

### Update Return
```
PUT /returns/{id}
```
| Field | Type |
|-------|------|
| `status` | `requested` \| `approved` \| `rejected` |
| `refund_status` | `pending` \| `done` |
| `note` | string |

### Delete Return
```
DELETE /returns/{id}
```

---

## Customer Tags

Tags let users label customers with free-form strings (e.g. `"VIP"`, `"New Orders"`). System tags (`sys_tag=1`) are managed by the platform and cannot be deleted via the API.

### List All Tags
```
GET /tags
```
Returns the distinct tag names that exist across all of the authenticated user's customers, sorted alphabetically.

**Response `200`:**
```json
["New Orders", "VIP", "Wholesale"]
```

### List Customers by Tag
```
GET /tags/{tag}/customers
```
Returns all customers (belonging to the authenticated user) that have the given tag applied.

**Response `200`:** array of customer objects (same shape as `GET /customers`, without pagination)

### Add Tag to Customer
```
POST /customers/{customer_id}/tags
```
All new tags are created with `sys_tag=0`. If the tag already exists on the customer the existing record is returned with `200`.

| Field | Type | Required |
|-------|------|----------|
| `tag` | string (max 100) | **yes** |

**Response `201`** (new) or **`200`** (already exists): customer-tag object
```json
{ "id": 1, "customer_id": "uuid...", "tag": "VIP", "sys_tag": false, "created_at": "...", "updated_at": "..." }
```

### Remove Customer from Tag
```
DELETE /customers/{customer_id}/tags/{tag}
```
Removes the association between this customer and the tag. Does not delete the tag from other customers.

**Response `200`:** `{ "message": "Removed" }`

### Delete Entire Tag
```
DELETE /tags/{tag}
```
Deletes all customer-tag rows with the given tag name, across all of the authenticated user's customers.
Blocked if **any** of those rows has `sys_tag=1`.

**Response `200`:** `{ "message": "Tag deleted" }`
**Response `403`:** `{ "message": "System tags cannot be deleted" }`

---

## Extension Connect

Lets the extension obtain a Sanctum Bearer token without asking the user to log in again. Works in **Chrome, Brave, Edge, Firefox** — any browser that supports extension content scripts.

The dashboard communicates with the extension via `window.postMessage` (a plain web API). No browser-specific runtime IDs or special permissions needed.

> **Auth:** Laravel web session (`auth` middleware) — no Bearer token required.
> Any existing `chrome-extension` token for the user is revoked before a new one is issued.

### Connect Extension
```
POST /api/v1/extension/connect
```

No request body. The session cookie identifies the user.
Rate-limited: **5 requests / minute**.

**Response `200`:**
```json
{
  "token": "3|abc123plaintext...",
  "email": "user@example.com"
}
```

### Check Extension Token Status
```
GET /api/v1/extension/status
Authorization: Bearer <token>
```

Lightweight endpoint for the extension to poll. Returns `200` if the token is still valid, `401` if it has been revoked (e.g. user logged out of the portal).

**Response `200`:**
```json
{ "ok": true }
```

---

**How the connect flow works:**

```
User clicks "Connect Extension" on dashboard
  → Dashboard POSTs to /api/v1/extension/connect (session cookie auth)
  → Backend returns { token, email }
  → Dashboard sends window.postMessage({ type: 'wa-extension-login', token, email, requestId })
  → Extension content script receives it, stores token, replies with { type: 'wa-extension-login-ack', requestId, ok: true }
  → Dashboard shows success (5 s timeout → shows "not responding" error)
```

**How logout works (hybrid — instant + polling fallback):**

```
User clicks "Log out" on portal
  → Portal broadcasts window.postMessage({ type: 'wa-extension-logout' })    ← instant signal
  → Extension receives message, clears stored token immediately
  → Backend invalidates the chrome-extension Sanctum token on the same request

If the extension is closed/not listening when logout happens:
  → Extension polls GET /api/v1/extension/status every 30–60 s
  → Receives 401 → clears token and prompts user to reconnect
```

---

**Extension dev — what to implement:**

`content.js` (injected into vyaparly.com pages):
```js
window.addEventListener('message', async (event) => {
  if (event.source !== window) return;

  // --- Login ---
  if (event.data?.type === 'wa-extension-login') {
    const { token, email, requestId } = event.data;
    try {
      await chrome.storage.local.set({ token, email });
      window.postMessage({ type: 'wa-extension-login-ack', requestId, ok: true }, event.origin);
    } catch {
      window.postMessage({ type: 'wa-extension-login-ack', requestId, ok: false }, event.origin);
    }
  }

  // --- Logout (instant signal from portal) ---
  if (event.data?.type === 'wa-extension-logout') {
    await chrome.storage.local.remove(['token', 'email']);
    // update extension UI to show "disconnected" state
  }
});
```

`background.js` (service worker) — poll status every 60 s:
```js
chrome.alarms.create('check-token', { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'check-token') return;

  const { token } = await chrome.storage.local.get('token');
  if (!token) return;

  const res = await fetch('https://vyaparly.com/api/v1/extension/status', {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    await chrome.storage.local.remove(['token', 'email']);
    // notify user to reconnect
  }
});
```

`manifest.json`:
```json
"content_scripts": [{
  "matches": ["https://vyaparly.com/*", "https://vyaparly.local/*"],
  "js": ["content.js"]
}],
"background": {
  "service_worker": "background.js"
},
"permissions": ["storage", "alarms"]
```

No `externally_connectable` needed. No extension ID needed on the website.

---

## Error Responses

| Status | Meaning |
|--------|---------|
| `401` | Missing or invalid token |
| `403` | Record belongs to another user |
| `404` | Record not found |
| `422` | Validation failed — body has `errors` object |
| `429` | Rate limited (auth endpoints: 10 req/min) |

**`422` shape:**
```json
{
  "message": "The email field is required.",
  "errors": { "email": ["The email field is required."] }
}
```

---

## Notes

- All IDs are UUIDs
- All list endpoints return Laravel pagination shape: `data[]`, `current_page`, `last_page`, `total`, `per_page` (50)
- Everything is scoped to the authenticated user — no cross-user data leaks
- `find-or-create` is useful for quick customer lookup by phone before placing an order
