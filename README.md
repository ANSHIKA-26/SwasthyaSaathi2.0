# SwasthyaSaathi (स्वास्थ्य साथी)

A voice-first website that helps older people in India use government hospitals.
They can simply **speak in their own language** to find a hospital, see OPD timings,
make a demo appointment, cancel it, and hear what to take with them.

## What it can do

- **Talk in your language** – choose from the 22 Indian languages in the Constitution, plus English.
  Speak, or type if the microphone does not work. Replies are shown and read aloud.
- **Move around by voice** – "go home", "go back", "open the first one", "OPD timings",
  "book appointment", "my appointments", "repeat", "stop", "change language", "help", "emergency".
- **Find government hospitals** – by city, area, PIN code, or "near me" (it asks first).
  Real hospitals come from OpenStreetMap; made-up sample hospitals are used only when real ones
  cannot be loaded, and are clearly marked. Map, directions, call button, and filters for
  hospital type and distance.
- **Search by problem** – everyday words like "sugar", "dil" or "aankh" find the right department.
- **OPD timings** – open now / opens later / closed today, next opening, last time to register,
  and a weekly table. If timings are not known, it says "please call".
- **Demo appointment** – department → date → time → name, age, phone → check → say "yes".
  You get a DEMO reference number. The app also shows how to book for real
  (ORS website, hospital phone, registration counter).
- **My appointments** – see them, and cancel by button or by voice. It always asks "yes or no?" first.
- **Doctor visit memory (fictional demo)** – record a fictional doctor's explanation,
  save a transcript in any of our 15 Whisper languages, listen later and ask with AI.
- **Before your visit** – what to carry, tips for each department, read aloud, helpline numbers.
- **Emergency** – call 108 with one tap, nearest emergency hospital, all helpline numbers.
  There is an SOS button on every page.
- **Easy to use** – make text bigger or smaller (A+ / A−), a dark high-contrast theme, and replies read aloud (can be turned off).

## How the voice works

1. You speak. **Whisper** (a free model that runs on this computer) writes down what you said.
   It knows 15 of our languages; for the others the browser's own microphone or typing is used.
2. Whisper also tells **which language you spoke**, and the reply comes in that language,
   even if the screen is in another language. If you have not picked a language yet,
   the screen changes to the language you spoke.
   - It is careful: it changes to English only when it is very sure, and to Hindi when Hindi is clearly most likely.
     Hindi with English words in it ("इमरजेंसी है") can sound like English to it.
   - Very short answers ("हाँ", "ok") never change the language.
   - A language you picked yourself, other than English or Hindi/Urdu, never changes by ear,
     because Whisper often mixes up the other Indian languages.
3. The app's own word rules understand common requests. **Gemini** helps with the rest,
   and writes the reply in your language.
4. The server does the real work (search, timings, booking) from its own data.
   The AI never makes up hospitals or timings.
5. The reply is spoken by **Sarvam Bulbul** (11 languages) or **Gemini's voice** (7 more).
   The browser's own voice is the last backup, only for when these services don't answer.

Buttons and labels are written in English and Hindi. Languages written in the same letters as Hindi
show Hindi buttons; the others show English buttons. Replies come in your own language.

## What you need

- **Node.js 20.12 or newer**.
- **About 2 GB of free disk space.** The Whisper model (about 1.1 GB) downloads once, the first time.
- **Chrome or Edge** to open the website.
- **Two keys for the voice helper**, in a file called `.env` in this folder (see `.env.example` for every setting):
  - `GEMINI_API_KEY` – understanding, and replies in every language.
  - `SARVAM_API_KEY` – natural Indian voices.
- **Optional:** `MONGODB_URI` in the same file – your own MongoDB (for example MongoDB Atlas).
  Without it, a local database is started for you.

If a key is missing, the voice helper does not use a backup: every voice answer is **"API key not set"**.
Searching, OPD timings and booking by touch still work without keys.
Never upload your `.env` file anywhere – it holds secret keys.

## How to start

```
npm run setup
npm run dev
```

- `npm run setup` – first time only. Installs everything.
- `npm run dev` – starts the database, the server (port 5000) and the website (port 3000).

Then open **http://localhost:3000** and allow the microphone when asked.
To stop the app, press **Ctrl + C** in the same window.

## Start with Docker Compose

Install Docker Desktop (or Docker Engine with the Compose plugin), then run this from the project folder:

```
docker compose up --build
```

Open **http://localhost:3000**. The frontend is served on port 3000 by default and proxies API requests to the backend.
If port 3000 is already in use, set `APP_PORT` (for example, `APP_PORT=3001`) in the root `.env` file before starting.
Compose starts MongoDB and keeps its data in a named volume. It also persists the doctor-visit encryption
key across container recreations. Stop the services with **Ctrl + C**; run `docker compose down` to remove
the containers (the named data volumes are kept).

The Docker setup disables the server-side Whisper model download to avoid downloading about 1.1 GB on
startup; browser microphone and typing are still available. To enable server-side speech-to-text, set
`SPEECH_TO_TEXT_ENABLED=true` in the backend service environment in `docker-compose.yml`. Optional voice
API keys can be supplied as `GEMINI_API_KEY` and `SARVAM_API_KEY` in the shell or in a root `.env` file.

## Things to try saying

| Hindi | English |
| --- | --- |
| मुझे दिल की बीमारी है, अस्पताल ढूंढो | I have a heart problem, find a hospital |
| मेरे पास का अस्पताल दिखाओ | Show hospitals near me |
| पहला वाला खोलो | Open the first one |
| ओपीडी का समय बताओ | Tell me the OPD timings |
| अपॉइंटमेंट बुक करो | Book an appointment |
| मेरी अपॉइंटमेंट दिखाओ | Show my appointments |
| मेरी अपॉइंटमेंट रद्द करो | Cancel my appointment |
| अस्पताल में क्या ले जाना है? | What should I carry to the hospital? |
| इमरजेंसी | Emergency |

## Please note

- **Bookings are demo only.** They are saved in our database but **not sent to the hospital**.
  The app says this clearly and shows how to book for real.
- **Real hospital details come from OpenStreetMap**, a map made by volunteers.
  They can be old or incomplete, and OPD timings are usually not known, so please call the hospital.
- **Sample hospitals are made up** for the demo, and are labelled as samples.
- **This app does not give medical advice.** It only helps people find and use hospital services.

## Doctor visit memory

Open **Doctor visits** from the main menu or home page. Enter a visit name and choose one of the
15 Whisper input languages: English, Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati,
Kannada, Malayalam, Punjabi, Assamese, Nepali, Sindhi or Sanskrit.
Use a fictional explanation spoken by yourself or a willing participant, **not a real consultation
or personal health information**. There is no per-question AI permission prompt in this demo.
Stop and confirm whether the explanation is complete, then save. The recording is limited to
3 minutes; backgrounding the page or reaching the limit marks it incomplete. Interrupted visits
can be replayed but do not answer questions or accept checked medicine instructions.

The server stores encrypted audio first, then processes it locally with the existing Whisper model
in 25-second sections. This can take several minutes on CPU. Failed transcription keeps the audio
and offers a retry. Times refer to recording sections, **not exact word timestamps**.
All transcripts are marked unverified; medicine names/numbers and unclear words are not reliably
detected automatically. Topic groups are verbatim passages selected by keywords, not clinical summaries.

Questions go **first to Gemini**, using the existing server-side `GEMINI_API_KEY`, with the fictional
question, that selected transcript, and checked medicine names. AI interprets Hindi/English/Hinglish
and selects source IDs; it does not supply the displayed medical answer. The server validates those
IDs and quotes original passages. Medication/treatment safety rules still apply even if AI disagrees.
Word matching is the backup when AI is unconfigured, unavailable or produces invalid/no matching
sources. The screen labels whether AI or the backup was used. `DOCTOR_VISIT_AI_ENABLED=false`
disables cloud interpretation and translation. Input language and output language are separate:
the spoken question uses the selected Whisper language; answers can use any of Bulbul's 11
languages (English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil,
Telugu). Odia is output-only because our Whisper setup does not support Odia input.
Gemini translates the grounded reply where needed; original transcript passages stay unchanged.
Translations are labelled and rejected if numbers or checked medicine names change. If translation
fails, the original text and recording remain available instead of pretending to speak the requested language.
Bulbul reads answers through the existing voice service, with the app's usual Gemini/browser fallback.
This needs the existing server API keys. Transcript read-aloud uses its original language.

Choose a saved visit, then **ask a question or replay the original recording directly**. After the
answer, the screen also offers replay. It does not automatically play the recording over the answer.
Source buttons play from a recording section. This is recall, not a live chat with the doctor or a diagnosis.

Conversational reports such as "I took my vitamin today" also go through Gemini. It can resolve
paraphrases and misspellings to a checked medicine, then the server acknowledges the report and
repeats the complete checked schedule, including weekly restrictions. It does not approve the
action, infer a dose from strength, calculate today's adherence or save a medication-taking log.

Medicine dose/timing questions are blocked until the user copies and confirms instructions against
the doctor or a checked prescription. This is user-attested checking, **not clinician authentication
or independent prescription verification**. The app does not derive dose from tablet strength,
infer missing instructions or choose between multiple medicines. Name the medicine in questions.
Saving an empty checked list removes previous instructions. New symptoms/treatment changes require
a clinician; this feature cannot decide them.

### Private-device access and retention

- Each browser generates a random private access token. The server checks its hash for every
  visit operation; existing unauthenticated profile IDs are not used as authorization.
- Anyone with access to that browser can access its visits. This is **not a patient login system**,
  and there is no cross-device recovery or caregiver sharing. Clearing browser storage loses access.
- Audio, doctor names, transcripts and checked notes are AES-256-GCM encrypted in MongoDB.
  `DOCTOR_VISIT_ENCRYPTION_KEY` can provide a stable 64-character hexadecimal key.
  Otherwise the key is generated in `backend/.private/doctor-visits.key` (excluded from Git).
  Persist/protect this file across restarts and Docker recreations; keep key backups separate from DB backups.
  Windows deployments also need appropriate folder ACLs; Unix file-mode settings alone do not secure Windows.
- Visits expire after 30 days. Access is denied immediately at expiry; MongoDB's TTL cleanup
  physically removes expired documents asynchronously. Delete removes the active database record;
  operators must separately manage any database backup retention.
- Use localhost with fictional recordings for testing. Real deployments need HTTPS, patient authentication,
  consent/retention/legal review and protection of server keys and database access before clinical use.
  Cloud processing of real health information requires an appropriate paid-provider setup and consent;
  the fictional demo does not establish those requirements or production compliance.

## Privacy

- Ordinary voice-command recordings are turned into text then discarded. Doctor visit recordings
  in this feature are fictional demo recordings saved as described above. Do not upload real health data.
- Server logs never keep what someone said or where they are.
- Secret keys stay on the server. They are never sent to the website.

## Checks

```
npm test
npm run lint
npm run build
```

- `npm test` – runs the server's automatic tests.
- `npm run lint` – checks the website code for mistakes.
- `npm run build` – makes the final website files.

## Folders

- `frontend/` – the website (React, Vite, Tailwind CSS).
- `backend/` – the server (Node.js, Express, MongoDB).
  - `services/` – hospitals, OPD timings, appointments, visit tips and the voice conversation.
  - `services/voice/` – speech to text, understanding, translation and voices.
  - `data/` – sample hospitals, places, departments and languages.
  - `tests/` – the automatic tests.

## Not done yet

- Real booking with hospital systems: there is no open government booking service to connect to
  without official approval, so bookings stay demo only.
