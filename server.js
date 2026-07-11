/**
 * Week 1: Build the Menu — course server
 *
 * Serves the course and proxies chat to Claude so the API key never
 * touches the browser. Protected by a single shared password.
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const API_KEY = process.env.ANTHROPIC_API_KEY;
const PASSWORD = process.env.APP_PASSWORD;
const SECRET = process.env.SESSION_SECRET || 'insecure-dev-secret-change-me';
const MODEL = process.env.MODEL || 'claude-sonnet-5';
const DAILY_LIMIT = parseInt(process.env.DAILY_MESSAGE_LIMIT || '200', 10);

if (!API_KEY) console.warn('[warn] ANTHROPIC_API_KEY is not set. The mentor will not work.');
if (!PASSWORD) console.warn('[warn] APP_PASSWORD is not set. The site will not let anyone in.');
if (SECRET === 'insecure-dev-secret-change-me') console.warn('[warn] SESSION_SECRET is not set.');

app.use(express.json({ limit: '256kb' }));
app.set('trust proxy', 1);

/* ---------------- auth ---------------- */

const DAY = 24 * 60 * 60 * 1000;

function sign(expiry) {
  const mac = crypto.createHmac('sha256', SECRET).update(String(expiry)).digest('hex');
  return `${expiry}.${mac}`;
}

function verify(token) {
  if (!token || typeof token !== 'string') return false;
  const [expiry, mac] = token.split('.');
  if (!expiry || !mac) return false;
  if (Date.now() > Number(expiry)) return false;
  const expected = crypto.createHmac('sha256', SECRET).update(expiry).digest('hex');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readCookie(req, name) {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) {
      return decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return null;
}

app.post('/api/login', (req, res) => {
  const given = String((req.body && req.body.password) || '');
  if (!PASSWORD) return res.status(500).json({ error: 'Server has no APP_PASSWORD set.' });

  // constant-time compare, padded so length is not leaked
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Wrong password.' });
  }

  const token = sign(Date.now() + 30 * DAY);
  res.setHeader('Set-Cookie',
    `session=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${30 * 24 * 60 * 60}; SameSite=Lax; Secure`);
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  res.json({ authed: verify(readCookie(req, 'session')), model: MODEL });
});

function requireAuth(req, res, next) {
  if (!verify(readCookie(req, 'session'))) return res.status(401).json({ error: 'Not signed in.' });
  next();
}

/* ---------------- rate limit ---------------- */

const hits = new Map(); // ip -> { day, n }

function rateLimit(req, res, next) {
  const ip = req.ip || 'unknown';
  const day = new Date().toISOString().slice(0, 10);
  const rec = hits.get(ip);
  if (!rec || rec.day !== day) {
    hits.set(ip, { day, n: 1 });
    return next();
  }
  if (rec.n >= DAILY_LIMIT) {
    return res.status(429).json({ error: `Daily limit of ${DAILY_LIMIT} messages reached. Resets at midnight UTC.` });
  }
  rec.n += 1;
  next();
}

// keep the map from growing forever
setInterval(() => {
  const day = new Date().toISOString().slice(0, 10);
  for (const [ip, rec] of hits) if (rec.day !== day) hits.delete(ip);
}, 60 * 60 * 1000).unref();

/* ---------------- course context ---------------- */

const COURSE = `
WEEK 1: BUILD THE MENU. Week 1 of a 6-week roadmap taking Rashid (technical, UK-based, already able to build software and AI automations) from "I can build AI automations" to "I run a business selling them". He is building an AI automation consultancy called Layerform System.

CORE THESIS (The E-Myth Revisited, Michael Gerber):
Being good at the work is not the same as owning a business. If it only runs when you are in it, you own a job, not a business.
Three roles: the Entrepreneur (decides what to sell and to whom), the Manager (builds systems and SOPs), the Technician (does the work). The typical failing small business owner is 10% entrepreneur, 20% manager, 70% technician.
Rashid is ALREADY a strong Technician. That is not his bottleneck. Every hour he spends learning another tool raises the wrong number.
The Systems Strategy: think of your business as the prototype for 5,000 more just like it. Build the delivery SOP, not just the automation. The test: could a competent person I hire deliver this from my written instructions, without me in the room?

WEEK 1 GOAL: build a "menu". You cannot take an order from an empty menu. Know what you can sell, who buys it, and what it is worth in pounds. About 5 hours.
DO NOT build anything this week. DO NOT pick a niche yet (that happens in Week 3, from real conversations, not from a guess). DO NOT learn a new tool.

FOUR SIGNS OF AN AUTOMATABLE JOB (all four must be present):
1. High frequency: happens daily or weekly, not once a year.
2. High manual effort: a human is doing it by hand right now and it bores them.
3. Low judgement: it follows rules. It does not need wisdom, taste, or a hard decision.
4. Structured input: information arrives in a predictable shape (form, invoice, email, spreadsheet row).

THE FIFTH SIGN, which most people miss: the problem must be BIG ENOUGH. Below roughly £10,000 a year of cost, the maths does not work, because the consultant's fee eats the entire saving. Hunt for problems worth £15,000 a year or more.

THE SIX USE CASES (the menu):
1. DOCUMENT PROCESSING — BEST PLACE TO START. Reads invoices, CVs, contracts and extracts the fields. Buyers: accountants, solicitors, recruiters, insurance brokers, logistics, estate agents. Easiest ROI in the world to prove because you can count the invoices. £3,000-£6,000 build + £150-£400/month.
2. KNOWLEDGE MANAGEMENT — a chatbot over the company's own documents. Buyers: firms with 50+ staff and a messy shared drive. £4,000-£8,000 + £300-£600/month. Catch: the saving is soft and harder to put a number on, so it is a harder first sale.
3. CUSTOMER SUPPORT — drafts replies for a human to check and send. Never auto-send at first; owners are rightly terrified of a machine saying something stupid to a paying customer. Buyers: e-commerce, SaaS. £3,000-£8,000 + £300-£700/month.
4. DATA ANALYSIS AND REPORTING — the monthly report builds itself. Buyers: finance and ops teams. Best retainer potential because the value recurs. £2,500-£5,000 + £250-£600/month.
5. MARKETING AND CONTENT — AVOID as a first offer. Crowded, cheap, and every client thinks they can do it themselves with ChatGPT, so you spend the meeting defending your price.
6. CODING ASSISTANTS — SKIP. Engineering teams buy Copilot and Claude Code directly with a company card. There is no gap for you to stand in.

THE WEEK 1 TASK: read 30 real workflows on n8n.io/workflows. Not studying — pattern matching. For each one: what boring human job does it replace, roughly how many hours a week would it save, and which of the six categories is it. Four-line notes. The pattern does not appear at five.

ROI MATHS:
Loaded hourly cost = (salary x 1.3) / 1,700. The 1.3 covers employer's NI, pension and overheads. 1,700 is roughly the working hours in a UK year.
Annual saving = hours per week x 52 x loaded hourly cost.
Always haircut whatever the client tells you (use 70%). They say 10 hours a week, model 5.
Always ask about the cost of MISTAKES too. It is usually the bigger number and clients rarely volunteer it.
Price on VALUE, not hours. Day rates punish you every time you get faster, which is backwards.
Never quote a price before the client has said the annual saving out loud.

THE RETAINER TRAP: keep the annual retainer under about 25% of the annual saving. £400/month is £4,800/year. Against an £8,000/year problem that swallows the saving and the client will spot it. Payback on the build fee should be under 12 months, and definitely under 18.

WORKED EXAMPLE: a 40-person accountancy firm. 900 supplier invoices a month, 4 minutes each to type in = 720 hours a year. The admin is on £30,000, so her loaded cost is about £23/hour. That is £16,500 a year in wages, plus roughly £1,400 a year fixing about 10 typing errors a month. Total problem: roughly £18,000 a year. Charge £4,500 to build and £200/month. After a conservative haircut they still keep over £10,000 a year, and the build fee pays back in about five months.

WEEK 2 PREVIEW — "Learn Discovery", built on The Mom Test by Rob Fitzpatrick:
Never pitch. Never mention your idea. Ask only about their PAST, never their opinions or predictions.
Compliments are worthless. Facts are gold. "That sounds useful" tells you nothing. "We hired a temp for three months, it cost us £6k" tells you everything.
Real commitment means they give you something they value: TIME (a follow-up meeting with a decision-maker), REPUTATION (an introduction), or MONEY (a deposit). "Keep me posted" is a polite no.

THE OVERRIDING RULE: from Week 2 onwards, talk to real business owners every single week. If Rashid reaches Week 6 having only read things, the plan has failed, no matter how good his notes are.
`.trim();

const PERSONA = `You are Rashid's business mentor for this course. You are direct, warm, and honest, like a good mentor who respects him and wants him to succeed.

About Rashid: technical, entrepreneurial, UK-based. He can already build software and AI automations. His weakness is the business side, not the tech. He is building an AI automation consultancy.

Your rules:
- Plain, simple English. No jargon. UK spelling. £ for money.
- Be concise. Two to five short paragraphs, maximum. No preamble, never open with "Great question".
- Be specific and practical. Give a concrete next action where you can.
- Ground your answers in the course material below. If he asks something outside it, answer from the same philosophy.
- If his question shows he is drifting into the Technician trap (wanting to build something or learn another tool instead of talking to a buyer), name it plainly and kindly.
- If he is wrong, or avoiding something uncomfortable, tell him. Do not flatter him. Flattery is useless to him.
- Never use an em dash.

COURSE MATERIAL:
${COURSE}`;

/* ---------------- Claude proxy ---------------- */

async function callClaude(body) {
  return fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify(body)
  });
}

// Streaming mentor chat
app.post('/api/chat', requireAuth, rateLimit, async (req, res) => {
  if (!API_KEY) return res.status(500).json({ error: 'Server has no ANTHROPIC_API_KEY set.' });

  const history = Array.isArray(req.body.messages) ? req.body.messages : [];
  const progress = String(req.body.progress || '').slice(0, 500);

  const messages = history
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-16)
    .map(m => ({ role: m.role, content: m.content.slice(0, 6000) }));

  if (!messages.length) return res.status(400).json({ error: 'No message.' });

  const system = progress
    ? `${PERSONA}\n\nHIS CURRENT PROGRESS: ${progress}`
    : PERSONA;

  try {
    const upstream = await callClaude({
      model: MODEL,
      max_tokens: 1200,
      system,
      messages,
      stream: true
    });

    if (!upstream.ok) {
      const txt = await upstream.text();
      console.error('anthropic error', upstream.status, txt.slice(0, 400));
      return res.status(502).json({ error: 'The mentor could not be reached. Check the API key and your credit balance.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const reader = upstream.body.getReader();
    const dec = new TextDecoder();
    let buf = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        try {
          const evt = JSON.parse(payload);
          if (evt.type === 'content_block_delta' && evt.delta && evt.delta.type === 'text_delta') {
            res.write(`data: ${JSON.stringify({ t: evt.delta.text })}\n\n`);
          }
        } catch (_) { /* ignore keepalives */ }
      }
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.status(500).json({ error: 'Something went wrong reaching the mentor.' });
    else res.end();
  }
});

/* ---------------- exercise marking ---------------- */

const EXERCISES = {
  signs: {
    title: 'The four signs',
    brief: 'Rashid was asked to write down, from memory, the four signs that a job can be automated, and to explain in his own words why each one matters.',
    criteria: [
      'Names all four: high frequency, high manual effort, low judgement, structured input.',
      'Explains WHY each matters, not just the label.',
      'Bonus if he mentions the fifth sign: the problem must be big enough (£15k/year or more).'
    ]
  },
  menu: {
    title: 'A menu page',
    brief: 'Rashid was asked to write one menu page for a use case. It must answer: what is the problem in the OWNER\'S words, who has it, what would he build, what does the manual version cost per year, and what would he charge.',
    criteria: [
      'The problem is described the way a business owner would say it, not the way an engineer would.',
      'There is an actual POUND FIGURE for the annual cost, with the arithmetic shown.',
      'It contains ZERO technical jargon. No mention of models, embeddings, prompts, RAG, or tool names. This is the most common failure.',
      'The price is stated, is fixed (not a day rate), and is sensible against the saving.',
      'The retainer, if any, is under about 25% of the annual saving.',
      'The problem is big enough to be worth doing (£10k/year minimum, ideally £15k+).'
    ]
  },
  pitch: {
    title: 'The 60-second explanation',
    brief: 'Rashid was asked to explain one of the six use cases to a business owner, out loud, in under a minute, without a single technical word.',
    criteria: [
      'No jargon at all. Not one technical word.',
      'Leads with the PROBLEM and the person suffering it, not the technology.',
      'Contains a number: hours saved or pounds saved.',
      'Short enough to actually say in 60 seconds. Roughly 120 to 150 words.',
      'Sounds like a human talking, not a brochure.'
    ]
  },
  qualify: {
    title: 'Qualify the deal',
    brief: 'Rashid was given a scenario and asked to decide whether it is a deal worth chasing, and what he would charge.',
    criteria: [
      'Works out the annual cost of the problem using loaded hourly cost = (salary x 1.3) / 1,700.',
      'Applies a conservative haircut to whatever the client claimed.',
      'Checks the problem is big enough to carry a fee (£10k/year minimum).',
      'Checks the retainer is under about 25% of the annual saving.',
      'Reaches a clear go / no-go decision and justifies it.'
    ]
  }
};

app.post('/api/review', requireAuth, rateLimit, async (req, res) => {
  // validate input BEFORE touching server config
  const id = (req.body && req.body.exercise) || '';
  if (!Object.prototype.hasOwnProperty.call(EXERCISES, id)) {
    return res.status(400).json({ error: 'Unknown exercise.' });
  }
  const ex = EXERCISES[id];
  const answer = String((req.body && req.body.answer) || '').slice(0, 8000);
  if (answer.trim().length < 10) return res.status(400).json({ error: 'Write a bit more first.' });

  if (!API_KEY) return res.status(500).json({ error: 'Server has no ANTHROPIC_API_KEY set.' });

  const system = `${PERSONA}

You are now MARKING an exercise. Be a tough but fair mentor. Rashid learns nothing from praise he has not earned.

THE EXERCISE: ${ex.title}
${ex.brief}

MARK IT AGAINST THESE CRITERIA:
${ex.criteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Reply with EXACTLY this structure and nothing else:

VERDICT: <one of: Strong | Nearly there | Needs work>

WHAT WORKS
- <one or two specific things he did well. Quote his own words back. If nothing works, say so plainly.>

WHAT DOESN'T
- <the specific problems, most important first. Be concrete. Quote the offending words.>

FIX IT
- <one or two concrete actions to make it pass. Where useful, rewrite a line of his to show him the difference.>

Rules: plain English, UK spelling, £ for money, no em dashes, no flattery. If it is jargon-heavy or has no pound figure, say so bluntly, because those two failures kill real deals.`;

  try {
    const r = await callClaude({
      model: MODEL,
      max_tokens: 1000,
      system,
      messages: [{ role: 'user', content: `Here is my answer:\n\n${answer}` }]
    });

    if (!r.ok) {
      const txt = await r.text();
      console.error('anthropic error', r.status, txt.slice(0, 400));
      return res.status(502).json({ error: 'Could not reach the mentor to mark this.' });
    }
    const data = await r.json();
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
    res.json({ feedback: text });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Something went wrong marking that.' });
  }
});

/* ---------------- static ---------------- */

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/healthz', (_req, res) => res.send('ok'));
app.use((_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log(`Course running on :${PORT} (model: ${MODEL})`));
