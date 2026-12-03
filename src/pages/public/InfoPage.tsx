import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone, Send } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { submitContactMessage } from '../../services/firestoreService';
import { applyPageSeo } from '../../utils/seo';

export type InfoPageType =
  | 'about'
  | 'contact'
  | 'privacy'
  | 'disclaimer'
  | 'terms'
  | 'editorial';

const PAGE_COPY: Record<
  Exclude<InfoPageType, 'contact'>,
  { title: string; subtitle: string; paragraphs: string[] }
> = {
  about: {
    title: 'हमारे बारे में (About Us)',
    subtitle: 'MP SARKARI UPDATE – मध्य प्रदेश नागरिक सूचना पोर्टल',
    paragraphs: [
      'MP SARKARI UPDATE एक स्वतंत्र एवं समर्पित हिंदी सूचना पोर्टल है, जिसका उद्देश्य मध्य प्रदेश और भारत सरकार से जुड़ी सरकारी योजनाओं, भर्ती परीक्षाओं, प्रवेश पत्र, परीक्षा परिणाम, छात्रवृत्ति, समग्र आईडी, आधार अपडेट और महत्वपूर्ण विभागीय आदेशों की स्पष्ट, सरल और सत्यापित जानकारी नागरिकों तक पहुँचाना है।',
      'हमारा प्रयास है कि विद्यार्थियों, किसानों, महिलाओं और आम नागरिकों को अलग-अलग सरकारी पोर्टल्स के लिंक और आवेदन प्रक्रिया की सटीक जानकारी एक ही विश्वसनीय मंच पर प्राप्त हो।',
      'इस पोर्टल पर प्रकाशित प्रत्येक सूचना को संबंधित विभाग की आधिकारिक वेबसाइट, प्रेस विज्ञप्ति या सरकारी राजपत्र के संदर्भ के साथ प्रस्तुत किया जाता है।',
    ],
  },
  privacy: {
    title: 'गोपनीयता नीति (Privacy Policy)',
    subtitle: 'उपयोगकर्ता डेटा और गोपनीयता सुरक्षा मानक',
    paragraphs: [
      'MP SARKARI UPDATE अपने पाठकों की गोपनीयता का पूर्ण सम्मान करता है। पोर्टल पर सामान्य जानकारी पढ़ने के लिए किसी भी प्रकार के लॉगिन या व्यक्तिगत पंजीकरण की आवश्यकता नहीं है।',
      'यदि आप संपर्क फ़ॉर्म (Contact Us) के माध्यम से अपना नाम या ईमेल भेजते हैं, तो उसका उपयोग केवल आपकी जिज्ञासा का उत्तर देने के लिए किया जाता है। हम उपयोगकर्ताओं की व्यक्तिगत जानकारी किसी तीसरे पक्ष को साझा या विक्रय नहीं करते।',
      'ब्राउज़र पुश नोटिफिकेशन अलर्ट पूर्णतः स्वैच्छिक है, जिसे आप किसी भी समय अपने ब्राउज़र सेटिंग्स से बंद कर सकते हैं।',
    ],
  },
  disclaimer: {
    title: 'अस्वीकरण (Disclaimer)',
    subtitle: 'महत्वपूर्ण वैधानिक सूचना',
    paragraphs: [
      'MP SARKARI UPDATE कोई आधिकारिक सरकारी वेबसाइट नहीं है, और न ही इसका किसी केंद्र या राज्य सरकार के मंत्रालय या विभाग से कोई सीधा संबद्धता है। यह केवल जन-जागरूकता और सूचना मार्गदर्शन हेतु संचालित पोर्टल है।',
      'यद्यपि हमारी संपादकीय टीम प्रत्येक लेख को आधिकारिक स्रोतों से सत्यापित करने का पूरा प्रयास करती है, फिर भी किसी भी भर्ती फॉर्म भरने, शुल्क जमा करने या योजना में आवेदन करने से पूर्व संबंधित विभाग की आधिकारिक वेबसाइट एवं मूल अधिसूचना PDF की स्वयं पुष्टि अवश्य करें।',
    ],
  },
  terms: {
    title: 'नियम एवं शर्तें (Terms and Conditions)',
    subtitle: 'पोर्टल उपयोग की शर्तें',
    paragraphs: [
      'MP SARKARI UPDATE वेबसाइट का उपयोग करके आप इन नियमों एवं शर्तों से सहमत होते हैं। पोर्टल पर उपलब्ध समस्त सामग्री केवल सूचनात्मक उद्देश्य के लिए है।',
      'किसी भी बाहरी सरकारी या संस्थागत वेबसाइट लिंक पर क्लिक करने पर उस संबंधित वेबसाइट की शर्तें और गोपनीयता नीतियाँ लागू होंगी। पोर्टल सामग्री का बिना अनुमति वाणिज्यिक पुनर्प्रकाशन वर्जित है।',
    ],
  },
  editorial: {
    title: 'संपादकीय नीति (Editorial Policy)',
    subtitle: 'सत्यापन, स्रोत पारदर्शिता और तथ्य-जांच प्रक्रिया',
    paragraphs: [
      'MP SARKARI UPDATE पर अपुष्ट, भ्रामक या बिना आधिकारिक संदर्भ वाली किसी भी सरकारी घोषणा या भर्ती का प्रकाशन सख्त वर्जित है।',
      'प्रत्येक भर्ती, योजना, प्रवेश पत्र या सरकारी आदेश प्रकाशित करने से पहले आधिकारिक स्रोत URL (जैसे .gov.in या .nic.in पोर्टल, PIB विज्ञप्ति, या विभागीय आदेश) की जांच की जाती है और लेख के साथ आधिकारिक वेबसाइट लिंक अनिवार्य रूप से दिया जाता है।',
      'यदि किसी लेख में कोई अद्यतन या सुधार आवश्यक होता है, तो उसे तत्काल संशोधित किया जाता है।',
    ],
  },
};

export function InfoPage({ type }: { type: InfoPageType }) {
  const { websiteSettings } = usePublicData();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (type === 'contact') {
      applyPageSeo({
        title: `संपर्क करें (Contact Us) – ${websiteSettings?.siteName || 'MP SARKARI UPDATE'}`,
        description: 'MP SARKARI UPDATE टीम से संपर्क करें, सुझाव भेजें या किसी सरकारी अपडेट की जानकारी साझा करें।',
      });
    } else {
      const data = PAGE_COPY[type];
      applyPageSeo({
        title: `${data.title} – ${websiteSettings?.siteName || 'MP SARKARI UPDATE'}`,
        description: data.paragraphs[0].slice(0, 155),
      });
    }
  }, [type, websiteSettings?.siteName]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (name.trim().length < 2 || email.trim().length < 5 || message.trim().length < 10) {
      setErrorMsg('कृपया नाम, वैध ईमेल और कम से कम 10 अक्षरों का संदेश दर्ज करें।');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactMessage({ name, email, subject: subject || 'सामान्य संपर्क', message });
      setSubmitted(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch {
      setErrorMsg('संदेश भेजने में त्रुटि हुई। कृपया कुछ समय बाद पुनः प्रयास करें।');
    } finally {
      setSubmitting(false);
    }
  };

  if (type === 'contact') {
    const hasContactInfo = Boolean(
      websiteSettings?.contactEmail || websiteSettings?.contactPhone || websiteSettings?.contactAddress
    );
    return (
      <main className="bg-slate-50 min-h-screen py-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">संपर्क करें (Contact Us)</h1>
              <p className="text-sm text-slate-600 mt-1">
                किसी सरकारी अपडेट, सुधार या सुझाव के लिए हमें संदेश भेजें।
              </p>
            </div>

            {hasContactInfo && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                {websiteSettings?.contactEmail && (
                  <div className="flex items-start gap-2">
                    <Mail className="w-4 h-4 text-[#0b1f3b] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">ईमेल</p>
                      <p className="break-all">{websiteSettings.contactEmail}</p>
                    </div>
                  </div>
                )}
                {websiteSettings?.contactPhone && (
                  <div className="flex items-start gap-2">
                    <Phone className="w-4 h-4 text-[#0b1f3b] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">फ़ोन / हेल्पलाइन</p>
                      <p className="font-tabular">{websiteSettings.contactPhone}</p>
                    </div>
                  </div>
                )}
                {websiteSettings?.contactAddress && (
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#0b1f3b] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">कार्यालय पता</p>
                      <p>{websiteSettings.contactAddress}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {submitted && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>आपका संदेश सफलतापूर्वक प्राप्त हो गया है।</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">आपका नाम *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                    placeholder="पूरा नाम लिखें"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">ईमेल पता *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                    placeholder="example@email.com"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">विषय</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                  placeholder="जैसे: योजना जानकारी / त्रुटि सुधार"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">संदेश *</label>
                <textarea
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                  placeholder="अपना संदेश विस्तार से लिखें..."
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'भेजा जा रहा है...' : 'संदेश भेजें'}</span>
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const data = PAGE_COPY[type];

  return (
    <main className="bg-slate-50 min-h-screen py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-5">
          <div className="pb-4 border-b border-slate-200">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{data.title}</h1>
            <p className="text-sm text-slate-500 mt-1">{data.subtitle}</p>
          </div>
          <div className="space-y-4 text-slate-700 text-base leading-relaxed">
            {data.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </article>
      </div>
    </main>
  );
}
