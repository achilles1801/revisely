---
title: Privacy Policy
permalink: /privacy/
---

# Privacy Policy for Revisely

**Effective date: 2026-05-11**
**Last updated: 2026-12-16**

Revisely is run by **Revisely LLC**, a Texas limited liability company, which is responsible for your personal data (the "controller" under the EU and UK GDPR). This policy covers the Revisely app and our website, revisely.app. Questions or requests: `support@revisely.app`.

In short: we collect what the app needs to work, we don't sell your data or show ads, and nothing you give us trains an AI model.

## 1. What we collect and why

| What | When | Why |
|---|---|---|
| **Account:** email, name, and password (stored hashed by Firebase), or the name, email and photo link Apple or Google share | You create an account | Your account, and syncing between devices |
| **Revision data:** pages you mark memorized, ratings, sessions, Daily log notes, timed reading, time in the app | As you use the app | Your schedule, Activity and Insights |
| **Recordings** (optional) | You record yourself | Backed up to your account, unless you turn it off in Settings → Activity, so you keep them on a new phone |
| **Location** (optional) | You turn on "Start day at fajr" | Saved to your account to work out fajr |
| **Recitation results** (optional) | You recite with Recite | Your mistakes stay marked; Insights and Revo show your progress |
| **Revo** (optional) | You turn Revo on | See [Revo](#revo) |
| **Open Door application** (optional) | You apply for free Premium | Deciding it |
| **Feedback and problem reports** | You send one | Fixing what you report |
| **Crash reports and app sessions** | Automatically | Fixing bugs, measuring each version's stability |
| **Device data:** model, system and app version, time zone, a notification token registered with Expo, and App Check tokens | Automatically | Running the app, and confirming requests come from a genuine copy |
| **Donations:** name, email, amount, payment status, card brand and last four digits | You donate on revisely.app | Your receipt and our financial records |

Some details:
- **Recordings** can be opened only by your account. We never listen to them. Deleting one in the app deletes it from the backup too.
- **Recite** follows your recitation and finds your mistakes on your phone. As it marks a mistake, a short clip of that word, usually a few seconds, is sent encrypted to our checker on Google Cloud for a second check; offline, the phone's check stands. On phones that can't run it, Recite sends your recitation's audio to the checker instead. Either way the checker works in memory and never stores the audio (held at most 2 minutes if the connection drops). No one listens to it, and it trains nothing. Only the results are saved, as text: where you recited, your score and each mistake. The first time, Recite downloads its recitation model to your phone through your signed-in account.
- **On your phone only:** the Qibla compass, prayer times and their notifications use your location on your phone and send nothing to us. Searching by voice recognises your words on your phone; that audio isn't kept or sent. So do Recite's following along and its first check, on phones that run it.
- **Open Door:** only the Revisely team reads an application. Once it's decided, the answers are deleted and only the outcome stays.
- **Premium:** we keep a record of where your Premium came from and until when. Nothing is sold, so it holds no payment details.
- **Crash reports** (and problem reports, which add what you write, an optional screenshot and the app's recent screens and actions) carry your account's internal ID, never your name, email or IP address.
- **Usage counts:** we count how the app is used across all accounts, for example how many accounts revised this week. Only Revisely's developer sees these counts, and they never show what one person did.
- **Signing in on revisely.app** keeps the sign-in in your browser until you sign out.
- **Donations** go through Stripe's checkout. We never see your full card number, and donation records aren't linked to an account.

<a id="revo"></a>
## 2. Revo, the AI assistant

Revo is off until you turn it on in Settings → Revo AI. Its answers are written by Claude, from Anthropic.

**What is sent.** When you ask something, our server sends Anthropic:
- your question and the conversation's last 10 messages;
- what the app shows about your revision (plan, progress, streak, pages; ratings if Smart Tracking is on; a summary of your Recite results);
- the facts Revo remembers about you;
- anything you attach, such as a day with its Daily log notes, or a take's mistakes as text.

Each evening Revo may write a Day in review from the same kind of information. We never send Anthropic your name, email, account ID, location or any audio. What you type is sent as written.

**What Anthropic does with it.** Anthropic is our processor. It uses what we send only to answer, doesn't train on it, and deletes it within 30 days. A request its safety systems flag may be kept up to 2 years, or longer if the law requires.

**What we keep.** We keep your conversations, up to 30 facts Revo remembers (see or delete them in Settings → Revo AI → Memory), the day's first answers so a repeated question isn't sent again, and a daily question count. Revisely's developer may read conversations to improve Revo and keep it safe. Our logs keep counts and costs with your account ID for 30 days, never your words.

**Deleting it.** "Delete conversations" deletes them, and turning Revo off deletes your conversations and memory.

## 3. Who processes your data

We share data only with the companies that run Revisely for us, under their data protection terms:

| Company | For |
|---|---|
| Google (Firebase, Google Cloud) | Sign-in, database, file storage, the recitation checker, Sign in with Google, Play Integrity |
| Apple | Sign in with Apple, App Attest |
| Anthropic | Revo's answers, if you turn Revo on |
| Sentry | Crash, error and problem reports |
| Expo | App updates and notification set-up |
| Cloudflare | Our website and translation server |
| Stripe | Donations |

**Qur'an content.** The app fetches verse text, translations and recitation audio from AlQuran Cloud, QuranEnc.com and EveryAyah. Those requests carry only a verse or page number, and the service sees your IP address, as any website does.

**The Clear Quran®** comes through our server, so its publisher sees only verse numbers. Our server doesn't log your IP address or what you read. It keeps the fetched text for up to 60 days, and so does the app on your phone.

We disclose data if the law requires it. If Revisely is ever sold or merged, your data stays under this policy.

## 4. Legal bases (EU and UK)

- **Contract:** your account, sync, recordings backup, Recite, Open Door and donations.
- **Consent:** location for fajr, and Revo. You can withdraw either in Settings at any time.
- **Legitimate interests:** crash reports, preventing abuse, usage counts, improving Revo, and thanking donors.
- **Legal obligation:** financial records and lawful requests.

Our providers process data in the United States. These transfers rely on the EU Standard Contractual Clauses (with the UK and Swiss addenda) in their data terms, and on the EU-US Data Privacy Framework where a provider is certified.

## 5. How long we keep it

Your data stays until you delete it or your account. **Settings → Delete account** deletes your account and everything in it, including recordings and Revo, within 30 days.

What we keep for a set time:
- crash reports: 90 days;
- logs: 30 days;
- support emails: 2 years;
- donation records: 7 years, as financial records;
- counts that identify no one: for as long as they're useful.

## 6. Your rights

You can ask to access, correct, delete or export your data, object to how we use it, or withdraw consent. Email `support@revisely.app` and we'll answer within 30 days. You can also complain to your data protection authority.

US state privacy laws give you similar rights. We don't sell or "share" personal information, and we use sensitive information, such as precise location, only for the feature you turned on. Using your rights never changes how we treat you.

## 7. Children

Revisely is for people 13 and older (16 where local law requires) and isn't directed to children. If we learn we've collected data from a child under 13, we delete it. Tell us at `support@revisely.app`.

## 8. Security

Data is encrypted in transit and at rest, and our security rules let each account reach only its own data. Passwords are handled by Firebase Authentication. No system is perfectly secure; if a breach affects your data, we'll tell you and the authorities as the law requires.

## 9. Cookies and tracking

We don't use ads, trackers or cookies. Signing in on revisely.app keeps your sign-in and language in your browser's storage, and Stripe's checkout uses its own cookies. We don't track you across sites, so Do-Not-Track signals change nothing here.

## 10. Changes

When this policy changes, the date above changes. For important changes, we'll also tell you in the app or by email.
