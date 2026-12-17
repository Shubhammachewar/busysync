/**
 * Spintax AI Engine for BusySync Anti-Ban Protection
 * Provides recursive spintax evaluation, zero-width fingerprint salting,
 * and automatic business greeting/closing phrase variation.
 */

const ZERO_WIDTH_CHARS = ['\u200B', '\u200C', '\u200D', '\uFEFF'];

// Pre-built AI Spintax Dictionaries for Indian Regional Retail & Wholesale
const SPINTAX_PATTERNS = {
  // Marathi Business Variations
  mr: {
    greetings: [
      { regex: /^नमस्कार\s*\*/i, replace: '{नमस्कार|सस्नेह नमस्कार|सादर प्रणाम|सप्रेम नमस्कार} *' },
      { regex: /^प्रति,\s*\*/i, replace: '{प्रति,|सस्नेह प्रति,|सादर प्रति,} *' }
    ],
    thanks: [
      { regex: /खरेदी केल्याबद्दल मनःपूर्वक धन्यवाद!/gi, replace: '{खरेदी केल्याबद्दल मनःपूर्वक धन्यवाद!|आमच्या दुकानाला भेट दिल्याबद्दल मनापासून आभार!|आपल्या सहकार्याबद्दल धन्यवाद!|आपला विश्वास हीच आमची ताकद!}' },
      { regex: /वेळेवर पेमेंट केल्याबद्दल आपले मनःपूर्वक आभार!/gi, replace: '{वेळेवर पेमेंट केल्याबद्दल आपले मनःपूर्वक आभार!|त्वरित पेमेंट जमा केल्याबद्दल सस्नेह धन्यवाद!|आपल्या तत्पर सहकार्याबद्दल आभार!}' }
    ],
    signoff: [
      { regex: /आपला स्नेही,/gi, replace: '{आपला स्नेही,|आपले नम्र,|आपला विश्वासू,}' }
    ]
  },
  // English Business Variations
  en: {
    greetings: [
      { regex: /^Dear\s*\*/i, replace: '{Dear|Hello|Respected|Warm greetings to} *' },
      { regex: /^Hello\s*\*/i, replace: '{Hello|Dear|Warm greetings to|Good day} *' }
    ],
    thanks: [
      { regex: /Thank you very much for your purchase/gi, replace: '{Thank you very much for your purchase|Thank you for shopping with us|We truly appreciate your valued business|Thank you for your continued patronage}' },
      { regex: /Thank you for your business!/gi, replace: '{Thank you for your business!|Thank you for shopping with us!|We appreciate your prompt association!|Have a wonderful day!}' }
    ],
    signoff: [
      { regex: /Best Regards,/gi, replace: '{Best Regards,|Warm Regards,|With appreciation,|Sincerely,}' },
      { regex: /Warm regards,/gi, replace: '{Warm regards,|Best regards,|With thanks,}' }
    ]
  }
};

/**
 * Resolves all nested and top-level {A|B|C} blocks in a text string.
 */
function parseSpintax(text) {
  if (!text || typeof text !== 'string') return text || '';

  let previous = text;
  let maxPasses = 10;
  // Handle nested or multiple Spintax blocks: {A|{B|C}|D}
  while (maxPasses-- > 0 && /\{[^{}]+\}/.test(previous)) {
    previous = previous.replace(/\{([^{}]+)\}/g, (_, choices) => {
      const parts = choices.split('|');
      const chosen = parts[Math.floor(Math.random() * parts.length)];
      return chosen !== undefined ? chosen.trim() : '';
    });
  }
  return previous;
}

/**
 * Injects invisible zero-width unicode characters to ensure unique message hash.
 */
function addZeroWidthSalt(text, count = 3) {
  if (!text || typeof text !== 'string') return text || '';
  const salt = Array.from({ length: count }, () => 
    ZERO_WIDTH_CHARS[Math.floor(Math.random() * ZERO_WIDTH_CHARS.length)]
  ).join('');
  return text + salt;
}

/**
 * Intelligently enhances text with Spintax variations if no custom Spintax is already present.
 */
function autoEnrichSpintax(text, options = {}) {
  if (!text || typeof text !== 'string') return text || '';
  if (options.spintaxAiEnabled === false) return text;

  let enriched = text;

  // Apply Marathi patterns
  for (const group of Object.values(SPINTAX_PATTERNS.mr)) {
    for (const rule of group) {
      if (rule.regex.test(enriched)) {
        enriched = enriched.replace(rule.regex, rule.replace);
      }
    }
  }

  // Apply English patterns
  for (const group of Object.values(SPINTAX_PATTERNS.en)) {
    for (const rule of group) {
      if (rule.regex.test(enriched)) {
        enriched = enriched.replace(rule.regex, rule.replace);
      }
    }
  }

  return enriched;
}

/**
 * Full Pipeline: Auto-Enrich -> Resolve Spintax -> Append Zero-width Salt.
 */
function processSpintax(text, options = {}) {
  if (!text || typeof text !== 'string') return text || '';
  if (options.spintaxEnabled === false) return text;

  let result = text;
  if (options.spintaxAiEnabled !== false) {
    result = autoEnrichSpintax(result, options);
  }
  result = parseSpintax(result);

  if (options.addSalt !== false) {
    result = addZeroWidthSalt(result, 3);
  }
  return result;
}

/**
 * Generates N preview samples to show variations in UI.
 */
function generateSpintaxSamples(text, count = 3, options = {}) {
  const samples = [];
  const base = autoEnrichSpintax(text, options);
  for (let i = 0; i < count; i++) {
    samples.push(parseSpintax(base));
  }
  return samples;
}

module.exports = {
  parseSpintax,
  addZeroWidthSalt,
  autoEnrichSpintax,
  processSpintax,
  generateSpintaxSamples,
  SPINTAX_PATTERNS
};

