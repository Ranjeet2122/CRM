# Put the CRM online

About cost: Amplify, DynamoDB, S3, Cognito and Lambda have free allowances, but AWS is not free without limits. Call recordings take the most space. Do step 1 first so you hear about charges early.

## Before you start: two AWS choices

- **Account plan.** AWS's free account plan can't charge you, but it ends after six months or when the credits run out. The account then closes, and its data is deleted after 90 more days unless you upgrade. Use it to test. Upgrade to the paid plan before the team relies on the CRM.
- **Amplify version.** AWS relaunched Amplify on 30 November 2026 with a different, PostgreSQL backend. This CRM uses an Amplify Gen 2 backend, which **Amplify Hosting** (the earlier product) deploys by itself. The new Amplify can host the website but doesn't deploy this backend. Follow the [Amplify Hosting guide](https://docs.aws.amazon.com/amplify/hosting/userguide/getting-started.html) if the console offers both.

## 1. Set a spending alert

In the AWS console, open **Billing and Cost Management → Budgets → Create budget**, choose the monthly cost template and enter an amount and your email.

## 2. Create the Amplify app

1. Choose the region **Asia Pacific (Mumbai)** at the top right of the AWS console.
2. Open **AWS Amplify** and create a new **Amplify Hosting** app from **GitHub**.
3. Sign in to GitHub as the account that owns this repository, and allow access to it.
4. Pick the repository and the `main` branch.
5. Amplify finds `amplify.yml` by itself. If it asks for a service role, let it create one.
   To get an email when the CRM is slow or failing, open **Advanced settings** and add the environment variable `ALERT_EMAIL` with your address. AWS then sends you a message to confirm.
6. Choose **Save and deploy**. The first deploy takes a while because it creates the database and sign-in.

## 3. Create the first admin

1. In Amplify, open the app, then the `main` branch, then **Authentication → User management**.
2. Choose **Create user** and enter your email and a temporary password.
3. Add that user to the **ADMIN** group. If the page doesn't offer groups, open the user pool in **Amazon Cognito → Groups → ADMIN → Add user to group**.
4. Open the CRM at the `amplifyapp.com` address, choose **Admin**, sign in and choose your own password.
5. Add managers and sales executives from the CRM's **Team** page. Each gets a temporary password by email, chooses their role on the sign-in page and then picks their own password. An account only works on the sign-in of its own role.

## 4. Let GitHub Actions deploy

This makes Amplify deploy only after the tests pass.

1. In Amplify, open **Hosting → Build settings → Incoming webhooks**, and create one for `main`. Copy its URL.
2. In GitHub, open the repository's **Settings → Secrets and variables → Actions**.
3. On the **Secrets** tab, add `AMPLIFY_WEBHOOK_URL` with that URL.
4. On the **Variables** tab, add `CRM_URL` with your CRM address, for example `https://main.abc123.amplifyapp.com`. The Android build reads its connection details from there, and each deploy is checked at that address.
5. In Amplify, open **App settings → Branch settings**, select `main`, and turn off auto-build. Otherwise each change deploys twice.

From then on, GitHub waits for each new version, checks that it works, and puts the last good version back if it doesn't. The rollback is a new commit on `main`, so run `git pull` before your next change. If `main` is a protected branch, allow GitHub Actions to push to it.

## 5. Make a signing key for the Android app

Android only accepts updates signed with the same key. Make it once, on a computer with Java, and keep a backup of the file and password.

```bash
keytool -genkeypair -v -keystore release.keystore -alias crm -keyalg RSA -keysize 2048 -validity 10000
```

Turn the file into text. On Windows, use PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.keystore")) | Set-Clipboard
```

Add three GitHub Actions secrets: `ANDROID_KEYSTORE_BASE64` (the copied text), `ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_ALIAS` (`crm`). Never put the key file in the repository.

## 6. Install the app on each phone

1. In GitHub, open **Actions**, choose the latest successful run, and download **sales-crm-android**. Unzip it to get the APK.
2. Send the APK to the phone, open it and allow the install.
3. The executive signs in, reads what is shared and agrees.
4. Allow all the permissions. If Android says the call history permission is restricted, open the phone's **Settings → Apps → Urbanline CRM → ⋮ → Allow restricted settings**, then try again.
5. In the phone's own **Phone app settings**, turn on automatic call recording. Not every phone has it. Phones that use Google's Phone app keep recordings private, so those can't be uploaded.
6. In the CRM app's **Settings**, choose the folder where the phone saves recordings.
7. In Android's battery settings for the app, choose **Unrestricted**. Xiaomi, Vivo, Oppo and Realme phones otherwise stop background apps. On those phones, also allow **Autostart**.

Make a test call to a lead on each phone model before giving it to the whole team.

The app can't be published on Google Play as it is, because Play limits apps that read call history. Share the APK directly or through a company device manager.

## Optional: publish the demo on Cloudflare

GitHub Actions can put the demo at https://urbanline-crm.pages.dev each time `main` changes and the tests pass. It has made-up data and needs no AWS account.

1. In Cloudflare, create an API token with the permissions **Account / Cloudflare Pages / Edit** and **Account / Account Settings / Read**.
2. In GitHub, open **Settings > Secrets and variables > Actions > New repository secret**. Name it `CLOUDFLARE_API_TOKEN` and paste the token.
3. Open **Actions > CI/CD > Run workflow** and choose `main`.

Until the secret is set, this step is skipped.

## Before the team uses it

- Give each executive the same information in writing that the app shows, and keep their agreement. India's data protection law requires clear notice.
- Tell customers that calls may be recorded, for example at the start of the call.
- Ask a lawyer to check your notice and how long you keep recordings. The CRM keeps recordings until you delete them, and location for 90 days.
