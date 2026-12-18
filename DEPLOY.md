# OneStack Orbit: ওয়েবসাইট লাইভ করা + ফোনে অ্যাপ হিসেবে চালানো

সার্ভার এখন ফোনে চলে না। সার্ভার চলবে Vercel-এ, ডাটাবেস Neon-এ। ফোনে শুধু ওয়েবসাইটটা অ্যাপের মতো ইনস্টল হবে (PWA)।

## ১. Neon ডাটাবেস
1. https://neon.tech এ ফ্রি প্রজেক্ট খুলুন।
2. Connection string কপি করুন (`postgresql://...?sslmode=require`)। এটাই `DATABASE_URL`।

## ২. টেবিল তৈরি (একবারই, কম্পিউটার বা Termux থেকে)
```bash
npm install
cp .env.example .env.local
npm run gen:keys        # SESSION_SECRET ও ONESTACK_KEYRING বানাবে, .env.local এ বসান
# .env.local এ DATABASE_URL বসান
npm run db:generate
npm run db:migrate
```
`drizzle/` ফোল্ডারটা GitHub-এ commit করে রাখুন।

## ৩. GitHub এ পুশ করুন, Vercel এ ইমপোর্ট করুন
1. কোড GitHub repo-তে পুশ করুন।
2. https://vercel.com → Add New → Project → repo বেছে নিন (Framework: Next.js, নিজে থেকেই ধরবে)।
3. Environment Variables এ বসান:

| নাম | মান |
| --- | --- |
| `APP_URL` | লাইভ URL, যেমন `https://your-app.vercel.app` (শেষে `/` নেই) |
| `SESSION_SECRET` | gen:keys থেকে |
| `ONESTACK_KEYRING` | gen:keys থেকে (হারালে আগের সেভ করা secret আর খোলা যাবে না, সেভ রাখুন) |
| `DATABASE_URL` | Neon থেকে |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | ধাপ ৪ থেকে |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | ঐচ্ছিক |

4. Deploy চাপুন। প্রথমবার `APP_URL` জানা না থাকলে ডিপ্লয়ের পর URL দেখে `APP_URL` বসিয়ে Redeploy করুন।

## ৪. GitHub OAuth অ্যাপ
https://github.com/settings/developers → New OAuth App
- Homepage URL: `APP_URL`
- Authorization callback URL: `APP_URL/api/auth/github/callback`

Client ID ও Secret Vercel-এ বসিয়ে Redeploy করুন।

## ৫. ফোনে অ্যাপ হিসেবে ইনস্টল
- **Android (Chrome):** সাইট খুলুন → ⋮ মেনু → "Install app" / "Add to Home screen"।
- **iPhone (Safari):** Share → "Add to Home Screen"।

হোম স্ক্রিনে OneStack আইকন আসবে, ফুল-স্ক্রিনে খুলবে, ঠিক অ্যাপের মতো।

## ঐচ্ছিক: আসল APK
সাইট লাইভ হলে https://www.pwabuilder.com এ URL দিয়ে APK/AAB বানানো যায়। আলাদা সার্ভার লাগবে না।

## সমস্যা হলে
- লগইনের পর `redirect_uri` এরর: `APP_URL` আর GitHub callback URL হুবহু মেলেনি।
- `Invalid server environment: ...`: ওই নামের variable Vercel-এ নেই বা ভুল।
- ডাটাবেস এরর: ধাপ ২-এর migrate চালানো হয়নি।
