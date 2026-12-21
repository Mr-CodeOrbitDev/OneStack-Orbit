# OneStack Orbit: সাইট লাইভ করা + GitHub Action দিয়ে APK বানানো

সার্ভার চলবে **Vercel**-এ, ডাটাবেস **Neon**-এ। APK হলো ছোট একটা অ্যাপের খোল, যেটা আপনার লাইভ সাইট খোলে। তাই সাইট আপডেট করলে APK নতুন করে বানাতে হয় না।

## ১. Neon ডাটাবেস
1. https://neon.tech এ ফ্রি প্রজেক্ট খুলুন।
2. Connection string কপি করুন (`postgresql://...?sslmode=require`)। এটাই `DATABASE_URL`।

## ২. Secret বানানো (একবার)
`SESSION_SECRET` ও `ONESTACK_KEYRING` লাগবে। যেকোনো জায়গায় (Termux-এও চলে) চালান:
```bash
node scripts/generate-keys.mjs
```
আউটপুট কপি করে রাখুন। `ONESTACK_KEYRING` হারালে আগে সেভ করা secret আর খোলা যাবে না।

## ৩. টেবিল তৈরি (GitHub Action দিয়ে, Termux-এ কিছু চালাতে হবে না)
1. GitHub repo → Settings → Secrets and variables → Actions → **New repository secret**
   - Name: `DATABASE_URL`, Value: Neon-এর connection string
2. repo → **Actions** ট্যাব → **Database setup** → **Run workflow**।

`src/db/schema.ts` বদলালে আবার এটা চালাবেন।

## ৪. GitHub OAuth অ্যাপ
https://github.com/settings/developers → New OAuth App
- Homepage URL: `APP_URL`
- Authorization callback URL: `APP_URL/api/auth/github/callback`

Client ID ও Client Secret রেখে দিন।

## ৫. Vercel-এ ডিপ্লয়
1. https://vercel.com → Add New → Project → repo বেছে নিন।
2. Environment Variables:

| নাম | মান |
| --- | --- |
| `APP_URL` | লাইভ URL, যেমন `https://your-app.vercel.app` (শেষে `/` না দিলেও চলবে) |
| `SESSION_SECRET` | ধাপ ২ থেকে |
| `ONESTACK_KEYRING` | ধাপ ২ থেকে |
| `DATABASE_URL` | Neon থেকে |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | ধাপ ৪ থেকে |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | ঐচ্ছিক |
| `GEMINI_API_KEY` | ঐচ্ছিক। AI Assistant-এর জন্য ফ্রি key (aistudio.google.com/apikey) |
| `GROQ_API_KEY` | ঐচ্ছিক। ফ্রি key (console.groq.com/keys) |
| `OPENROUTER_API_KEY` | ঐচ্ছিক। ফ্রি key (openrouter.ai/keys) |
| `GEMINI_MODELS`, `GROQ_MODELS`, `OPENROUTER_MODELS` | ঐচ্ছিক। মডেলের নাম বদলে গেলে কমা দিয়ে নতুন নাম, সেরাটা আগে |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | ঐচ্ছিক। নিজের OpenAI-compatible প্রোভাইডার। `https` লাগবে |

AI চালু করতে অন্তত একটা key যথেষ্ট। একাধিক দিলে একটা ব্যস্ত বা সীমায় আটকে গেলে পরেরটা নিজে থেকে ধরে।

3. Deploy চাপুন। প্রথমবার URL জানা না থাকলে ডিপ্লয়ের পর URL দেখে `APP_URL` বসিয়ে **Redeploy** করুন, তারপর GitHub OAuth অ্যাপের URL দুটোও ঠিক করুন।
4. সাইট খুলে GitHub দিয়ে লগইন করে দেখুন কাজ করছে কিনা। **এটা না হলে APK বানিয়ে লাভ নেই।**

## ৬. APK বানানো (GitHub Action)
1. repo → Settings → Secrets and variables → Actions → **Variables** ট্যাব → New repository variable
   - Name: `APP_URL`, Value: আপনার Vercel URL (`https://...`)
   (অথবা এটা না করে Action চালানোর সময় URL ঘরে সরাসরি লিখুন।)
2. repo → **Actions** → **Build Android APK** → **Run workflow**।
3. ৫–১০ মিনিট পর কাজ শেষ হলে APK পাবেন দুই জায়গায়:
   - repo-র **Releases** পেজে (`OneStack-Orbit.apk`, ফোন থেকে সরাসরি ডাউনলোড করা সহজ)
   - ওই Action run-এর **Artifacts** অংশে (zip আকারে)
4. ফোনে APK ডাউনলোড করে খুলুন। "Install unknown apps" অনুমতি চাইলে দিন।

এটা debug-সাইন করা APK, নিজের ব্যবহারের জন্য ঠিক আছে। Play Store-এর জন্য release keystore লাগবে, সেটা আলাদা কাজ।

## Termux থেকে পুশ করার সময়
`.github/workflows/` ফোল্ডারের ফাইল পুশ করতে আপনার GitHub Personal Access Token-এ **`workflow`** স্কোপ থাকতে হবে। না থাকলে পুশ reject হবে।

## সমস্যা হলে
- লগইনের পর `redirect_uri` এরর: `APP_URL` আর GitHub callback URL মেলেনি।
- `Invalid server environment: ...`: ওই নামের variable Vercel-এ নেই বা ভুল।
- ডাটাবেস এরর: ধাপ ৩-এর **Database setup** চালানো হয়নি।
- APK Action-এ `APP_URL is empty`: ধাপ ৬-এর variable বসাননি বা Run workflow-এ URL দেননি।
- APK-তে লগইন ঘুরে ঘুরে ফিরে আসে: Vercel-এর `APP_URL` আর APK-এর URL একই domain কিনা দেখুন।
