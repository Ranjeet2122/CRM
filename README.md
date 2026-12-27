# Urbanline CRM

[Open the demo](https://ranjeet2122.github.io/CRM/). It runs on made-up data and saves nothing.

A sales CRM and an Android app that together show how many calls each sales executive makes, who they reached, how long they talked, and where they are during working hours.

| Folder | What it is |
|---|---|
| `src/` | CRM website: React, Redux Toolkit, React Router, Tailwind CSS, Three.js |
| `mobile/` | Android app: React Native, with Kotlin for calls, recordings and location |
| `amplify/` | AWS backend: Cognito sign-in, DynamoDB, S3, a job queue and one Node.js function |
| `shared/` | CRM rules, types and statistics used by all three |
| `.github/workflows/` | Tests everything, deploys the CRM and builds the APK |

## Try it on your computer

You need Node.js 22.

```bash
npm install
```

```bash
npm run dev
```

Without an AWS connection the CRM opens in demo mode with made-up data.

To put it online, follow [docs/SETUP.md](docs/SETUP.md).

## Checks

```bash
npm run typecheck && npm test && npm run build && npm run check:dist && npm run check:backend
```

What was done to make it ready for daily use is in [docs/PRODUCTION-CHECKLIST.md](docs/PRODUCTION-CHECKLIST.md).

## How access works

Browsers and phones can't read the database or recordings directly. Every request goes through one function, and `shared/service.ts` decides what the person may do.

| | Admin | Manager | Sales executive |
|---|---|---|---|
| Leads and calls | All | All | Their own |
| Recordings | All | All | Their own |
| Live map | All | All | No |
| Import leads | Yes | Yes | No |
| Add people, delete leads | Yes | No | No |

## What the phone app collects

- **Calls:** only calls with leads assigned to that executive. Other numbers never leave the phone.
- **Recordings:** the app can't record calls itself, because Android blocks that. It uploads files made by the phone's own recorder, and only when a file matches a CRM call. If it isn't sure, it skips the file.
- **Location:** only between Start day and End day, with a notification showing.
- **Microphone:** only while the executive records a voice note.

## Rename or change country

Edit `shared/config.ts`. The website title is in `index.html` and the app name is in `mobile/android/app/src/main/res/values/strings.xml`.
