# MP SARKARI UPDATE – Firebase CLI, Storage Rules & App Check Setup Guide

## 1. Firebase CLI से Storage Rules और Firestore Rules डिप्लॉय करें

प्रोजेक्ट में `.firebaserc` (`mp-sarkari-update-b627c`), `firebase.json`, `storage.rules` और `firestore.rules` पहले से तैयार हैं।

```bash
# 1. Firebase CLI इंस्टॉल करें (यदि पहले से नहीं है)
npm install -g firebase-tools

# 2. अपने Google खाते (nareshkumar782828@gmail.com) से लॉगिन करें
firebase login

# 3. प्रोजेक्ट चुनें (या .firebaserc स्वतः default उपयोग करेगा)
firebase use mp-sarkari-update-b627c

# 4. Firebase Storage Security Rules डिप्लॉय करें
firebase deploy --only storage

# 5. (वैकल्पिक) Firestore Security Rules भी CLI से डिप्लॉय करें
firebase deploy --only firestore:rules
```

यदि ब्राउज़र से Image Upload करते समय CORS error आए, तो Cloud Storage CORS लागू करें:
```bash
gcloud storage buckets update gs://mp-sarkari-update-b627c.firebasestorage.app --cors-file=storage.cors.json
```

---

## 2. Firebase App Check (reCAPTCHA v3) – पहले Debug/Test Mode में जांचें

**महत्वपूर्ण चेतावनी:** बिना Debug/Test Mode में जांच किए Firebase Console में App Check **Enforcement चालू न करें**।

### Step A: reCAPTCHA v3 Site Key प्राप्त करें
1. [Google reCAPTCHA Admin Console](https://www.google.com/recaptcha/admin) खोलें।
2. `+` (Create) पर क्लिक करें → **reCAPTCHA v3** चुनें।
3. Domains में वर्तमान विकास/प्रिव्यू डोमेन (जैसे `ais-dev-*.asia-southeast1.run.app`, `ais-pre-*.asia-southeast1.run.app`, `localhost`) जोड़ें।
4. प्राप्त **Site Key** और **Secret Key** सुरक्षित रखें।
5. [Firebase Console](https://console.firebase.google.com/project/mp-sarkari-update-b627c/appcheck) → **App Check** → **Apps** → Web App (`MP SARKARI UPDATE`) में **reCAPTCHA v3** चुनकर **Secret Key** सेव करें।

### Step B: .env में कुंजी व Debug Mode सेट करें
```env
VITE_FIREBASE_APP_CHECK_SITE_KEY="आपकी-असली-reCAPTCHA-v3-Site-Key"
VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN="true"
```

### Step C: Debug Token सत्यापन (Enforcement से पहले अनिवार्य)
1. ऐप रीस्टार्ट करें और ब्राउज़र Developer Console खोलें।
2. Console में दिखने वाला `App Check debug token: <UUID>` कॉपी करें।
3. Firebase Console → **App Check** → **Apps** → `⋮` (Menu) → **Manage debug tokens** में जाकर वह UUID जोड़ें।
4. अब Admin Dashboard से एक टेस्ट पोस्ट व थंबनेल अपलोड करके **App Check → Metrics** में Verified requests दिखने की पुष्टि करें।
5. सभी अनुरोध Verified दिखने के बाद ही (और भविष्य में जब कस्टम डोमेन जोड़ें, तब) Firebase Console में **Enforce** चालू करें।
