/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { createContext, useState, useEffect, useContext } from 'react';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', flag: '🇬🇧' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिंदी', flag: '🇮🇳' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', flag: '🚩' }
];

export const UI_TIPS_DICTIONARY = {
  partyDsoTip: {
    en: "Regularly reviewing customer DSO turnaround and aging breakdown helps reduce bad debts and accelerate cash collections.",
    hi: "नियमित रूप से ग्राहक डीएसओ टर्नअराउंड और एजिंग की समीक्षा करने से बैड डेट्स कम होते हैं और नकदी वसूली तेज होती है।",
    mr: "ग्राहकांचे डीएसओ टर्नअराउंड आणि थकबाकी मुदत विश्लेषण नियमित तपासल्याने बुडीत बाकी टाळता येते आणि वसुली जलद होते."
  },
  partyCollectionTip: {
    en: "Collection Tip: For overdue accounts, sending a friendly WhatsApp statement with digital passbook link increases payment turnaround by 40%.",
    hi: "वसूली टिप: बकाया खातों के लिए डिजिटल पासबुक लिंक के साथ सौम्य व्हाट्सएप विवरण भेजने से भुगतान 40% तेजी से प्राप्त होता है।",
    mr: "वसुली सल्ला: थकबाकीदार खात्यांसाठी डिजिटल पासबुक लिंकसह सस्नेह व्हॉट्सअॅप उतारा पाठवल्यास वसुली ४०% वेगाने होते."
  },
  bdsWatcherTip: {
    en: "Real-Time File Watcher monitors Busy BDS data files and instantly syncs new transactions within 1-2 seconds.",
    hi: "रियल-टाइम फ़ाइल वॉचर बिज़ी बीडीएस डेटा फ़ाइलों की निगरानी करता है और नए लेनदेन को 1-2 सेकंड में सिंक करता है।",
    mr: "रिअल-टाईम फाईल वॉचर बिझी बीडीएस डेटा फाईल्सवर लक्ष ठेवतो आणि १-२ सेकंदात नवीन व्यवहार त्वरित सिंक करतो."
  },
  itemFieldMappingTip: {
    en: "Configure whether Brand/Manufacturer is stored in Busy Item Group Name or Optional Fields (OF1–OF5) to power accurate item analytics and marketing.",
    hi: "सेट करें कि ब्रांड/निर्माता बिज़ी आइटम ग्रुप नाम में है या वैकल्पिक फ़ील्ड्स (OF1–OF5) में, ताकि सटीक आइटम विश्लेषण और प्रचार हो सके।",
    mr: "ब्रँड/उत्पादक बिझी आयटम ग्रुप नावामध्ये आहे की पर्यायी फील्ड्स (OF1–OF5) मध्ये आहे ते सेट करा, ज्यामुळे अचूक विश्लेषण आणि प्रचार करणे सोपे होईल."
  },
  auditDoctorTip: {
    en: "Audit Doctor compares Busy ERP transaction logs with BusySync database to detect and auto-heal ledger balance discrepancies.",
    hi: "ऑडिट डॉक्टर बिज़ी ईआरपी लेनदेन लॉग की तुलना बिज़ीसिंक डेटाबेस से करता है ताकि शेष राशि के अंतर को ठीक किया जा सके।",
    mr: "ऑडिट डॉक्टर बिझी ईआरपी व्यवहार लॉगची बिझीसिंक डेटाबेसशी पडताळणी करतो आणि बाकी रकमेतील तफावत दुरुस्त करतो."
  },
  lanAccessTip: {
    en: "Connect your phone or tablet to your shop Wi-Fi router to access BusySync directly in your mobile browser without internet.",
    hi: "बिना इंटरनेट मोबाइल ब्राउज़र में बिज़ीसिंक चलाने के लिए अपने फ़ोन या टैबलेट को दुकान के वाई-फ़ाई से कनेक्ट करें।",
    mr: "इंटरनेटशिवाय मोबाईल ब्राउझरमध्ये बिझीसिंक चालवण्यासाठी आपला फोन किंवा टॅब्लेट दुकानाच्या वाय-फाय राउटरशी कनेक्ट करा."
  },
  whatsappMultiDeviceTip: {
    en: "Once linked via QR code, BusySync WhatsApp Gateway operates independently in the background even if your phone screen is turned off.",
    hi: "क्यूआर कोड से लिंक होने के बाद, बिज़ीसिंक व्हाट्सएप गेटवे बैकग्राउंड में स्वतंत्र रूप से चलता है, भले ही फोन स्क्रीन बंद हो।",
    mr: "क्यूआर कोडद्वारे लिंक केल्यावर, फोनची स्क्रीन बंद असली तरीही बिझीसिंक व्हॉट्सअॅप बॅकग्राउंडमध्ये स्वतंत्रपणे कार्यरत राहते."
  },
  smartBroadcastTip: {
    en: "Automatically delivers customized agronomy instructions, mixing dosages, or PDF brochures when farmers purchase specific products.",
    hi: "जब किसान विशिष्ट उत्पाद खरीदते हैं तो उन्हें स्वचालित कृषि सलाह, छिड़काव की खुराक और ब्रोशर तुरंत भेजें।",
    mr: "शेतकऱ्यांनी विशिष्ट उत्पादने खरेदी केल्यावर त्यांना स्वयंचलित पीक सल्ला, फवारणीचे प्रमाण व माहितीपत्रके थेट पाठवा."
  },
  smartReminderTip: {
    en: "Automated courtesy payment reminders sent 3 days before due date prevent 80% of payment delays without souring customer relationships.",
    hi: "देय तिथि से 3 दिन पहले भेजे गए स्वचालित सौजन्य रिमाइंडर ग्राहकों से संबंध खराब किए बिना 80% देरी को रोकते हैं।",
    mr: "देय तारखेच्या ३ दिवस आधी पाठवलेल्या सस्नेह आठवणीमुळे ग्राहकांशी संबंध जपत ८०% पेमेंट उशीर टाळता येतो."
  },
  creditBreachTip: {
    en: "Real-time WhatsApp alert is dispatched whenever a sale invoice breaches the allowed credit limit or overdue grace period.",
    hi: "जब कोई बिक्री बिल अनुमत क्रेडिट सीमा या अनुग्रह अवधि को पार करता है तो तत्काल व्हाट्सएप अलर्ट भेजा जाता है।",
    mr: "विक्री बिल अनुमत उधारी मर्यादा किंवा मुदत ओलांडल्यास त्वरित व्हॉट्सअॅप अलर्ट पाठवला जातो."
  },
  dailyClosingTip: {
    en: "Daily Closing Digest sends an automated evening summary of today's total sales, collections, and cash balances to the owner's WhatsApp.",
    hi: "दैनिक क्लोजिंग डाइजेस्ट दुकान मालिक के व्हाट्सएप पर आज की कुल बिक्री, वसूली और नकद शेष का स्वचालित शाम का सारांश भेजता है।",
    mr: "दैनिक क्लोजिंग डायजेस्ट दुकान मालकाच्या व्हॉट्सअॅपवर आजची एकूण विक्री, वसुली आणि रोकड शिलकीचा स्वयंचलित सायंकाळचा सारांश पाठवतो."
  },
  autoBackupTip: {
    en: "Automatic encrypted backups safeguard your entire accounting and sync database against hardware failure or accidental data loss.",
    hi: "स्वचालित एन्क्रिप्टेड बैकअप हार्डवेयर विफलता या डेटा हानि से आपके संपूर्ण लेखा और सिंक डेटाबेस की सुरक्षा करता है।",
    mr: "स्वयंचलित एनक्रिप्टेड बॅकअप हार्डवेअर बिघाड किंवा डेटा गमावण्यापासून आपल्या संपूर्ण खात्यांची आणि डेटाबेसची सुरक्षितता करतो."
  },
  stockAgingTip: {
    en: "Slow-moving stock older than 90 days ties up working capital. Create bundled discount campaigns to accelerate stock rotation.",
    hi: "90 दिनों से अधिक पुराना धीमा स्टॉक कार्यशील पूंजी को रोकता है। स्टॉक निकासी तेज करने के लिए बंडल डिस्काउंट अभियान बनाएं।",
    mr: "९० दिवसांपेक्षा जुना संथ स्टॉक खेळते भांडवल अडकवून ठेवतो. स्टॉकचा जलद खप होण्यासाठी कॉम्बो सवलत योजना राबवा."
  },
  cropAdvisoryTip: {
    en: "Send pre-scheduled seasonal pest warnings and crop nutrition advisories based on crop growth stages to build customer loyalty.",
    hi: "ग्राहकों का विश्वास जीतने के लिए फसल विकास चरणों के आधार पर मौसम के कीट चेतावनी और पोषण सलाह भेजें।",
    mr: "ग्राहकांचा विश्वास जिंकण्यासाठी पिकांच्या वाढीच्या टप्प्यांनुसार हंगामी कीड-रोग सतर्कता व पोषण सल्ला पाठवा."
  }
};

const defaultLanguageState = {
  language: 'en', // 'en' | 'hi' | 'mr'
  setLanguage: () => {},
  getTip: (key, fallback) => fallback || '',
  resolveContent: (item) => '',
  formatTemplate: (templateObj, params) => ''
};

const LanguageContext = createContext(defaultLanguageState);

export const LanguageProvider = ({ children }) => {
  const [language, setLanguageState] = useState(() => {
    return localStorage.getItem('busysync_message_language') || 'en';
  });

  useEffect(() => {
    localStorage.setItem('busysync_message_language', language);
  }, [language]);

  const setLanguage = (newLang) => {
    const valid = ['en', 'hi', 'mr'].includes(newLang) ? newLang : 'en';
    setLanguageState(valid);
  };

  /**
   * Resolves text for a given tip key in the active language.
   * UI stays in English; only tip texts and messages adopt Hindi / Marathi.
   */
  const getTip = (tipKey, fallback = '') => {
    const entry = UI_TIPS_DICTIONARY[tipKey];
    if (!entry) return fallback;
    return entry[language] || entry.en || fallback;
  };

  /**
   * Resolves content from an object that has language keys:
   * e.g. { en, hi, mr } or { textEn, textHi, textMr } or { nameEn, nameHi, nameMr }
   */
  const resolveContent = (item, defaultLang = 'en') => {
    if (!item) return '';
    if (typeof item === 'string') return item;

    // Direct language keys
    if (language === 'mr' && (item.mr || item.textMr || item.nameMr)) {
      return item.mr || item.textMr || item.nameMr;
    }
    if (language === 'hi' && (item.hi || item.textHi || item.nameHi)) {
      return item.hi || item.textHi || item.nameHi;
    }
    if (item.en || item.textEn || item.nameEn) {
      return item.en || item.textEn || item.nameEn;
    }

    return item.text || item.name || '';
  };

  /**
   * Formats a template string replacing {{key}} tokens
   */
  const formatTemplate = (templateString, params = {}) => {
    if (!templateString) return '';
    let result = templateString;
    for (const [key, val] of Object.entries(params)) {
      result = result.replace(new RegExp(`{{${key}}}`, 'g'), val !== undefined && val !== null ? val : '');
    }
    return result;
  };

  return (
    <LanguageContext.Provider value={{
      language,
      setLanguage,
      getTip,
      resolveContent,
      formatTemplate,
      supportedLanguages: SUPPORTED_LANGUAGES
    }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext) || defaultLanguageState;
