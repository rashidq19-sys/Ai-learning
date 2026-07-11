# Week 1 — Build the Menu

An interactive course with a Claude-powered mentor. Runs on Railway, works on your phone.

- 7 sections of Week 1 content
- 4 exercises, marked honestly by your mentor (no pass for effort)
- A streaming mentor chat that knows the whole course
- ROI calculator that warns you when a deal does not stack up
- A 30-workflow tracker
- Progress saved on your device

Your API key lives on the server. It is never sent to the browser. The whole site sits behind one password.

---

## Deploy to Railway (about 5 minutes)

### 1. Push it to GitHub

From inside this folder:

```bash
git init
git add .
git commit -m "Week 1 course"
```

Make a new **private** repo on github.com, then:

```bash
git remote add origin https://github.com/YOUR-USERNAME/layerform-course.git
git branch -M main
git push -u origin main
```

### 2. Create the Railway project

1. Go to **railway.app** and sign in with GitHub.
2. **New Project** → **Deploy from GitHub repo** → pick `layerform-course`.
3. Railway detects Node and starts building. It will fail to work properly until you add the variables below. That is expected.

### 3. Add your variables

In Railway: your service → **Variables** → **New Variable**. Add these four.

| Variable | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Your key from console.anthropic.com |
| `APP_PASSWORD` | Any password you like. This is what you type to get in. |
| `SESSION_SECRET` | A long random string. See below. |
| `MODEL` | `claude-sonnet-5` |

Generate the session secret on your machine:

```bash
openssl rand -hex 32
```

Paste the output as `SESSION_SECRET`. It just signs your login cookie, so it does not need to be memorable.

### 4. Turn on the public URL

Service → **Settings** → **Networking** → **Generate Domain**.

You will get something like `layerform-course-production.up.railway.app`. That is your link. Open it on your phone, type your password, and you are in.

### 5. Add it to your phone home screen

**iPhone:** open the URL in Safari → Share → Add to Home Screen.
**Android:** open in Chrome → menu → Add to Home screen.

It then behaves like an app.

---

## Cost

Railway has a small free tier and this app is tiny. It sleeps when nobody is using it.

The Anthropic API is pay as you go. A long mentor conversation and marking all four exercises costs a few pence. Realistically you will spend well under £1 working through Week 1.

To spend even less, set `MODEL=claude-haiku-4-5-20251001`. It is cheaper and faster, but the mentoring is noticeably less sharp. Sonnet is worth the pennies.

---

## Run it on your own machine first (optional)

```bash
npm install
ANTHROPIC_API_KEY=sk-ant-... APP_PASSWORD=test SESSION_SECRET=abc123 npm start
```

Then open http://localhost:3000

Note: the login cookie is marked `Secure`, so on plain `http://localhost` the session will not stick. Test the login properly once it is on Railway (which is HTTPS). Everything else works locally.

---

## Environment variables

| Variable | Required | Default | What it does |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | none | Your Claude API key. Server-side only. |
| `APP_PASSWORD` | Yes | none | The password to get into the site. |
| `SESSION_SECRET` | Yes | insecure default | Signs the login cookie. Use a long random string. |
| `MODEL` | No | `claude-sonnet-5` | Which model the mentor uses. |
| `DAILY_MESSAGE_LIMIT` | No | `200` | Messages per visitor per day. Stops a runaway bill. |
| `PORT` | No | `3000` | Railway sets this for you. |

---

## Security notes

- The API key never reaches the browser. All Claude calls go through the server.
- Every `/api/chat` and `/api/review` call requires a valid signed session cookie.
- The cookie is HttpOnly, Secure, SameSite=Lax, and expires after 30 days.
- Password comparison is constant-time, so it does not leak information through timing.
- There is a per-IP daily message cap as a backstop against a surprise bill.

If you ever think the password has leaked, change `APP_PASSWORD` **and** `SESSION_SECRET` in Railway. Changing the secret invalidates every existing login.
