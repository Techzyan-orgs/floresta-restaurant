import type { Dict } from "./dict";

/** Sign-in and two-step verification. */
export const en = {
  "login.notConfigured": "The admin portal isn't configured yet. Add the Supabase keys, NEXT_PUBLIC_CAFE_ID and ADMIN_SESSION_SECRET to .env.local.",
  "login.mfaTitle": "Two-step verification",
  "login.mfaBody": "Enter the 6-digit code from your authenticator app.",
  "login.codeLabel": "Authentication code",
  "login.verify": "Verify",
  "login.differentAccount": "Use a different account",
  "login.title": "Staff sign in",
  "login.body": "Use the email and password the owner set up for you.",
  "login.email": "Email",
  "login.password": "Password",
  "login.signIn": "Sign in",
  "login.forgot": "Accounts are created by the owner. Forgot your password? Ask the owner to reset it.",
  "login.backToSite": "← Back to the website",
} as const;

export const bn: Dict<typeof en> = {
  "login.notConfigured": "অ্যাডমিন পোর্টাল এখনও সেট করা হয়নি। .env.local-এ Supabase কী, NEXT_PUBLIC_CAFE_ID আর ADMIN_SESSION_SECRET যোগ করুন।",
  "login.mfaTitle": "টু-স্টেপ ভেরিফিকেশন",
  "login.mfaBody": "অথেনটিকেটর অ্যাপের 6 অঙ্কের কোডটা দিন।",
  "login.codeLabel": "ভেরিফিকেশন কোড",
  "login.verify": "যাচাই করুন",
  "login.differentAccount": "অন্য অ্যাকাউন্ট দিয়ে ঢুকুন",
  "login.title": "স্টাফ সাইন ইন",
  "login.body": "মালিক আপনার জন্য যে ইমেল আর পাসওয়ার্ড বানিয়েছেন, সেটা দিন।",
  "login.email": "ইমেল",
  "login.password": "পাসওয়ার্ড",
  "login.signIn": "সাইন ইন",
  "login.forgot": "অ্যাকাউন্ট বানান মালিক। পাসওয়ার্ড ভুলে গেছেন? মালিককে রিসেট করতে বলুন।",
  "login.backToSite": "← ওয়েবসাইটে ফিরে যান",
};

export const hi: Dict<typeof en> = {
  "login.notConfigured": "एडमिन पोर्टल अभी सेट नहीं हुआ है। .env.local में Supabase की-ज़, NEXT_PUBLIC_CAFE_ID और ADMIN_SESSION_SECRET जोड़ें।",
  "login.mfaTitle": "टू-स्टेप वेरिफ़िकेशन",
  "login.mfaBody": "ऑथेंटिकेटर ऐप का 6 अंकों का कोड डालें।",
  "login.codeLabel": "वेरिफ़िकेशन कोड",
  "login.verify": "वेरिफ़ाई करें",
  "login.differentAccount": "दूसरे अकाउंट से लॉग इन करें",
  "login.title": "स्टाफ़ साइन इन",
  "login.body": "मालिक ने आपके लिए जो ईमेल और पासवर्ड बनाया है, वही डालें।",
  "login.email": "ईमेल",
  "login.password": "पासवर्ड",
  "login.signIn": "साइन इन",
  "login.forgot": "अकाउंट मालिक बनाते हैं। पासवर्ड भूल गए? मालिक से रीसेट करवाएँ।",
  "login.backToSite": "← वेबसाइट पर वापस जाएँ",
};
