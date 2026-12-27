# Zippyra — Step-by-Step Developer Execution Guide

## Prerequisites
- **Go:** 1.22+
- **Node.js:** 18+ (PNPM 8+)
- **Flutter:** 3.19+ & Melos (`dart pub global activate melos`)
- **Docker & Docker Compose**

## 1. Setup & Installation
Run the one-shot bootstrap script:
```bash
./install.sh
```

## 2. Settings
Copy the examples, then fill in what you need. Local logins work without any real keys.
```bash
cp backend/.env.example backend/.env
cp web/.env.example web/apps/admin/.env.local
```

## 3. Running Local Infrastructure
Start Postgres, Redis, Kafka, ClickHouse, and Elasticsearch, then create the tables:
```bash
docker-compose up -d
make -C backend migrate
```

## 4. Running Services
Start all microservices and web dashboards:
```bash
./run_all.sh
```

- **Store dashboard:** http://localhost:3010
- **Admin console:** http://localhost:3011
- **Chain HQ:** http://localhost:3012
- **Kong Gateway:** http://localhost:8000

The service ports are in `backend/.env.example`.

## 5. Signing In
Each person must be registered before they can sign in, so start with the administrator.

1. **Admin console.** Set `BOOTSTRAP_ADMIN_EMAIL` in `backend/.env` to your email address and
   `ALLOWED_ADMIN_EMAIL_DOMAIN` to its domain, then restart the services. The first start creates this
   administrator. Locally, the login page also accepts the email address without Google. Add the key it
   shows to an authenticator app and enter the 6-digit code.
2. **Chain HQ.** In the admin console, open a chain and choose **Add HQ owner**. The owner signs in with
   their phone number and a texted code.
3. **Store dashboard.** In the admin console, open a store and choose **Add store manager**. The manager
   signs in the same way, and adds the other staff under **Staff Management**.

Locally no text message is sent unless `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_PHONE`
are set. The code is written to `backend/.logs/chain-hq-service.log` or
`backend/.logs/retailer-auth-service.log` instead.

For Google sign-in, set `GOOGLE_OAUTH_CLIENT_ID_WEB` for the backend and the same value as
`NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` for the admin app, and add the admin console's address to the
client's authorized JavaScript origins.

Before a deployment, read "Signing Keys" in [infra/README.md](infra/README.md).
