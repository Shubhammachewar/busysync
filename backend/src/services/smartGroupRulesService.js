const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const RULES_FILE = path.join(DATA_DIR, 'smart_group_rules.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) {}
}

const DEFAULT_AGRI_PRESETS = [
  {
    id: 'preset_grp_insecticide',
    type: 'GROUP',
    targetName: 'Insecticide',
    smartMessage: 'नमस्कार {{customerName}} जी, आपल्या खरेदीबद्दल धन्यवाद! 🙏\n\n🐛 *{{itemName}} (कीटकनाशक) फवारणी मार्गदर्शन:*\n• *प्रमाण:* २ ते २.५ मिली प्रति लिटर पाणी (३०-३५ मिली प्रति १५ लिटर पंप).\n• औषध चांगले विरघळण्यासाठी *स्टिकर (Gond/Spreader)* अवश्य वापरा.\n• फवारणी करताना तोंडाला मास्क व हातमोजे वापरा.\n\nअधिक माहितीसाठी संपर्क: {{storePhone}}\n{{storeName}} 🌾',
    mediaUrl: '',
    isEnabled: true,
    updatedAt: new Date().toISOString()
  },
  {
    id: 'preset_grp_weedicide',
    type: 'GROUP',
    targetName: 'Weedicide',
    smartMessage: 'नमस्कार {{customerName}} जी! 🙏\n\n🌾 *{{itemName}} (तणनाशक) वापरताना महत्त्वाची काळजी:*\n• जमिनीत पुरेसा ओलावा (वाफसा) असतानाच फवारणी करावी.\n• फवारणीसाठी *फ्लॅट फॅन (कट) नोझल* वापरा.\n• स्वच्छ पाणी वापरा, गढूळ पाण्याचा वापर टाळा.\n\nबिल क्र: {{billNo}} | {{storeName}} 📞 {{storePhone}}',
    mediaUrl: '',
    isEnabled: true,
    updatedAt: new Date().toISOString()
  },
  {
    id: 'preset_grp_fungicide',
    type: 'GROUP',
    targetName: 'Fungicide',
    smartMessage: 'नमस्कार {{customerName}} जी! 🙏\n\n🍄 *{{itemName}} (बुरशीनाशक) फवारणी सल्ला:*\n• *प्रमाण:* २ ग्रॅम/मिली प्रति लिटर पाणी (३० ग्रॅम/मिली प्रति पंप).\n• प्रादुर्भाव दिसताच त्वरित पहिली फवारणी घ्या, गरज भासल्यास ८-१० दिवसांनी दुसरी फवारणी करा.\n• कीटकनाशकासोबत मिश्रण करताना सुसंगतता तपासा.\n\nआपल्या सेवेत: {{storeName}} ({{storePhone}})',
    mediaUrl: '',
    isEnabled: true,
    updatedAt: new Date().toISOString()
  },
  {
    id: 'preset_grp_fertilizer',
    type: 'GROUP',
    targetName: 'Fertilizer',
    smartMessage: 'प्रिय {{customerName}} जी, {{storeName}} कडून सस्नेह नमस्कार! 🌱\n\n🌿 *{{itemName}} वापर मार्गदर्शन:*\n• रासायनिक खते पिकाच्या मुळांजवळ ओलावा असतानाच द्यावीत.\n• एकाच वेळी अतिरिक्त खत देण्याऐवजी विभागून दिल्यास पिकास उत्तम पोषण मिळते.\n• खत दिल्यानंतर हलके पाणी (सिंचन) द्यावे.\n\nखरेदी: {{qty}} नग | बिल क्र: {{billNo}}\nआपला डिजिटल पासबुक: {{passbookUrl}}',
    mediaUrl: '',
    isEnabled: true,
    updatedAt: new Date().toISOString()
  }
];

function readRules() {
  try {
    if (!fs.existsSync(RULES_FILE)) {
      fs.writeFileSync(RULES_FILE, JSON.stringify(DEFAULT_AGRI_PRESETS, null, 2), 'utf8');
      return DEFAULT_AGRI_PRESETS;
    }
    const raw = fs.readFileSync(RULES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_AGRI_PRESETS;
  } catch (err) {
    console.error('[SmartGroupRulesService] Error reading rules JSON:', err.message);
    return DEFAULT_AGRI_PRESETS;
  }
}

function writeRules(rules) {
  try {
    fs.writeFileSync(RULES_FILE, JSON.stringify(rules, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[SmartGroupRulesService] Error writing rules JSON:', err.message);
    return false;
  }
}

/**
 * Find cascade smart message rule for an item:
 * 1. Manufacturer match (case-insensitive)
 * 2. Group match (case-insensitive)
 */
function findRuleForItem(item) {
  if (!item) return null;
  const rules = readRules().filter(r => r.isEnabled);

  const mfg = (item.mfgData || '').trim().toLowerCase();
  const grp = (item.parentGrp || item.group || '').trim().toLowerCase();

  // 1. Manufacturer priority
  if (mfg) {
    const mfgRule = rules.find(r => r.type === 'MANUFACTURER' && (r.targetName || '').trim().toLowerCase() === mfg);
    if (mfgRule && mfgRule.smartMessage) return mfgRule;
  }

  // 2. Group priority
  if (grp) {
    const grpRule = rules.find(r => r.type === 'GROUP' && (r.targetName || '').trim().toLowerCase() === grp);
    if (grpRule && grpRule.smartMessage) return grpRule;
    
    // Fuzzy matching for common agri terms (e.g. "Weedicide / तणनाशक" matching "weedicide")
    const fuzzyRule = rules.find(r => {
      if (r.type !== 'GROUP') return false;
      const target = (r.targetName || '').trim().toLowerCase();
      return grp.includes(target) || target.includes(grp);
    });
    if (fuzzyRule && fuzzyRule.smartMessage) return fuzzyRule;
  }

  return null;
}

function getAllRules() {
  return readRules();
}

function saveRule(ruleData) {
  const rules = readRules();
  const id = ruleData.id || `rule_${Date.now()}`;
  const existingIdx = rules.findIndex(r => r.id === id);

  const updatedRule = {
    id,
    type: ruleData.type || 'GROUP', // 'MANUFACTURER' | 'GROUP'
    targetName: (ruleData.targetName || '').trim(),
    smartMessage: ruleData.smartMessage || '',
    mediaUrl: ruleData.mediaUrl || '',
    isEnabled: ruleData.isEnabled !== undefined ? !!ruleData.isEnabled : true,
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    rules[existingIdx] = { ...rules[existingIdx], ...updatedRule };
  } else {
    rules.push(updatedRule);
  }

  writeRules(rules);
  return updatedRule;
}

function deleteRule(id) {
  const rules = readRules();
  const filtered = rules.filter(r => r.id !== id);
  writeRules(filtered);
  return true;
}

module.exports = {
  getAllRules,
  saveRule,
  deleteRule,
  findRuleForItem
};
