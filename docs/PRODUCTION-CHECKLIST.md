# Production checklist

The 32 points, what this CRM does about each, and where to look.

- **Done:** in the code and tested here.
- **AWS:** AWS does it for us, so there is nothing to build.
- **After launch:** the code is ready, but it can only be proven on the live site.
- **Different way:** the usual tool doesn't fit this setup, so the same goal is met another way.

## Fast

| # | Step | Status | How |
|---|---|---|---|
| 1 | Redis caching | Different way | A Redis server on AWS costs money every hour. Finished days of calls are cached in the server's memory for 30 seconds instead, and an edit clears them at once on every server copy (`shared/cachedRepo.ts`). The browser also keeps the last periods you opened. |
| 2 | Paginate API results | Done | Leads and calls arrive 500 at a time. Tables show 50 rows, then "Show more". |
| 3 | Brotli compression | After launch | Amplify Hosting compresses files. `scripts/check-site.mjs` checks it on every deploy. |
| 4 | Lazy-load images | Done | All pictures load only when they come into view. The 3D code and the map load only where they are used. |
| 5 | Fix N+1 queries | Done | A phone sending 60 calls used to cause over 60 lookups. Now it is under 6, and a test keeps it that way. |
| 6 | Images to WebP | Done | Room pictures and the Android icons. |
| 7 | Debounce search | Done | Search waits until you stop typing for a moment. |

## Secure

| # | Step | Status | How |
|---|---|---|---|
| 8 | API keys on the server | Done | The website holds no keys. Every build is scanned for leaked secrets (`scripts/check-dist.mjs`). |
| 9 | Rate limiting | Done | 300 requests a minute per person, 120 per phone, and less for sensitive actions such as adding people. |
| 10 | Hash passwords with Argon2id | Different way | Amazon Cognito stores the passwords, so this CRM never sees one. Cognito doesn't offer a choice of Argon2id. Phone keys are long random values and only their hash is stored. |
| 11 | Secure cookies | Done, with a limit | Sign-in is kept in cookies marked Secure and SameSite=Strict. They can't be HttpOnly, because the page itself talks to AWS. A strict Content-Security-Policy (`customHttp.yml`) blocks foreign scripts, which is what HttpOnly protects against. |
| 12 | Prevent SQL injection | Done | DynamoDB has no SQL, and values are always sent apart from the query. A test sends attack text and gets nothing back. |
| 13 | Roles (RBAC) | Done | Admin, manager and sales executive, checked on the server for every request. |

## Reliable

| # | Step | Status | How |
|---|---|---|---|
| 14 | Automated rollbacks | After launch | After a deploy the live site is checked. If it is broken, the last good version is put back and deployed again (`scripts/deploy.mjs`). Tested here against a pretend Amplify. |
| 15 | Monitor p95 latency | After launch | A CloudWatch alarm goes off when 1 in 20 requests takes over 2 seconds. There is a dashboard with p95 per action. |
| 16 | API timeouts | Done | 20 seconds in the browser, 3 to 5 seconds for each call the server makes. |
| 17 | Automated backups | After launch | The database can go back to any second of the last 35 days. Deleted or replaced recordings can be restored for 30 days. |
| 18 | OpenTelemetry tracing | Done | Every request and database call is a span in the log. AWS X-Ray is on as well. |
| 19 | Integration tests | Done | The real server code runs against a local DynamoDB (`handler.test.ts`). |
| 20 | Structured logging | Done | One JSON line per request, without names or phone numbers. |

## Pretty

| # | Step | Status | How |
|---|---|---|---|
| 21 | Responsive layouts | Done | Checked on phone, tablet and desktop sizes. |
| 22 | Smooth page transitions | Done | Off for people who ask their device for less motion. |
| 23 | Skeleton loaders | Done | On every page that loads data. |
| 24 | Empty states | Done | A picture and one sentence on what to do. |
| 25 | Optimistic UI | Done | Stage and outcome changes show at once, and go back if saving fails. |
| 26 | No layout shifts | Done | Worst page measured 0.024 on a slow connection. Under 0.1 counts as good. |

## Scalable

| # | Step | Status | How |
|---|---|---|---|
| 27 | Job queue | Done | Lead imports run in the background through Amazon SQS, with three tries. |
| 28 | Horizontal scaling | AWS | Lambda starts more copies of the server when it gets busy. |
| 29 | Load balancing | AWS | AppSync and Lambda spread the requests. |
| 30 | Circuit breakers | Done | In the browser and on the server. While something is down, requests fail at once instead of hanging. |
| 31 | Idempotency keys | Done | Every change carries a key, so a retry can't save twice. Calls from phones are also stored once. |
| 32 | Stateless servers | Done | Nothing that matters is kept in the server's memory. |

## If something goes wrong

- **The site is broken after a deploy.** It should roll back by itself. The failed run is in GitHub under Actions. Run `git pull` before your next change, because the rollback is a new commit on `main`.
- **Data was deleted by mistake.** In DynamoDB, open the table, then **Backups → Restore to point in time**. That makes a new table, so ask a developer to copy the rows back.
- **It feels slow.** In CloudWatch, open **Dashboards** and choose the one whose name starts with `Health`.
