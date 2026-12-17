export const PFA_FARMER_SERIES = [
  {
    key: 'sale',
    label: 'Sales Bills',
    color: '#10b981',
    series: [
      { code: 'SALEF', name: 'Fertilizer Sales', color: '#10b981' },
      { code: 'SALEP', name: 'Pesticide Sales', color: '#0ea5e9' }
    ]
  },
  {
    key: 'receipt',
    label: 'Farmer Receipts',
    color: '#8b5cf6',
    series: [
      { code: 'RCPTF', name: 'Cash Receipt', color: '#8b5cf6' },
      { code: 'RCPTB', name: 'Bank / UPI Receipt', color: '#6366f1' }
    ]
  },
  {
    key: 'sale_return',
    label: 'Sales Return',
    color: '#f59e0b',
    series: [
      { code: 'CNOTP', name: 'Credit Note / Return', color: '#f59e0b' }
    ]
  }
];

export const PFA_SUPPLIER_SERIES = [
  { key: 'purchase', series: 'PURCF', label: 'Purchase Bill (PURCF)', color: '#f59e0b' },
  { key: 'purchase_return', series: 'PURCR', label: 'Purchase Return (PURCR)', color: '#ef4444' },
  { key: 'payment', series: 'PYMT', label: 'Supplier Payment Advice', color: '#0284c7' }
];

export const PFA_DOC_TABS = [
  { key: 'sale', label: '🧾 Sales Bill', color: '#10b981', seriesList: ['SALEF', 'SALEP'] },
  { key: 'receipt', label: '💵 Receipt', color: '#8b5cf6', seriesList: ['RCPTF', 'RCPTB'] },
  { key: 'sale_return', label: '🔄 Return', color: '#f59e0b', seriesList: ['CNOTP'] },
  { key: 'purchase', label: '📥 Purchase', color: '#d97706', seriesList: ['PURCF'] },
  { key: 'payment', label: '💸 Payment', color: '#0284c7', seriesList: ['PYMT'] },
  { key: 'purchase_return', label: '📦 Pur. Ret', color: '#ef4444', seriesList: ['PURCR'] }
];

export const PFA_TOKEN_CHIPS = [
  { token: '{party_name}', label: 'Farmer Name' },
  { token: '{party_mobile}', label: 'Farmer Mobile' },
  { token: '{village}', label: 'Village' },
  { token: '{voucher_type}', label: 'Doc Label' },
  { token: '{voucher_no}', label: 'Bill No' },
  { token: '{voucher_series}', label: 'Series' },
  { token: '{amount}', label: 'Total ₹' },
  { token: '{paid_amount}', label: 'Paid ₹' },
  { token: '{credit_due}', label: 'Bill Due ₹' },
  { token: '{outstanding_balance}', label: 'Net Due ₹' },
  { token: '{items_list}', label: 'Items List' },
  { token: '{item_count}', label: 'Item Count' },
  { token: '{upi_section}', label: 'UPI Block' },
  { token: '{upi_pay_link}', label: 'UPI URL Only' },
  { token: '{outstanding_section}', label: 'Due Block' },
  { token: '{passbook_link}', label: 'Passbook Link' },
  { token: '{ledger_pdf_link}', label: 'Ledger PDF' },
  { token: '{date}', label: 'Date' },
  { token: '{shop_name}', label: 'Shop Name' },
  { token: '{shop_phone}', label: 'Shop Phone' }
];

export const PFA_UPI_CHIPS = [
  { token: '{upi_pay_link}', label: 'UPI Pay Link' },
  { token: '{amount}', label: 'UPI Amount ₹' },
  { token: '{upi_id}', label: 'VPA ID' },
  { token: '{shop_name}', label: 'Shop Name' }
];

export const PFA_DUE_CHIPS = [
  { token: '{outstanding_balance}', label: 'Net Due ₹' },
  { token: '{amount}', label: 'Bill Total ₹' },
  { token: '{party_name}', label: 'Farmer Name' }
];

export const PFA_PRESETS_BY_LANG = {
  MR: {
    sale: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* कडून आपले {voucher_type} *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* नोंदवले गेले आहे.\n{items_list}\n{outstanding_section}\n\n{upi_section}\n\n👉 डिजिटल पासबुक व बिल PDF पहा:\n{passbook_link}\n\nधन्यवाद! 🌱',
    receipt: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* कडे आपल्या खात्यात जमा पावती *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* प्राप्त झाली आहे.\n{outstanding_section}\n\n👉 डिजिटल पासबुक पहा:\n{passbook_link}\n\nधन्यवाद! 🌱',
    sale_return: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* येथे आपली विक्री परत / क्रेडिट नोट *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* नोंदवली गेली आहे.\n{items_list}\n{outstanding_section}\n\n👉 पासबुक व नोंदी पहा:\n{passbook_link}',
    purchase: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* येथे खरेदी बिल *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* नोंदवले गेले आहे.\n{items_list}',
    purchase_return: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* कडून खरेदी परत *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* पाठवली आहे.\n{items_list}',
    payment: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* कडून देयक (Payment Advice) *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* अदा केली आहे.\n{outstanding_section}'
  },
  HI: {
    sale: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* से आपका {voucher_type} *#{voucher_no}* (दि. {date}) राशि *₹{amount}* दर्ज हो गया है।\n{items_list}\n{outstanding_section}\n\n{upi_section}\n\n👉 डिजिटल पासबुक व बिल PDF देखें:\n{passbook_link}\n\nधन्यवाद! 🌱',
    receipt: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* में आपकी जमा रसीद *#{voucher_no}* (दि. {date}) राशि *₹{amount}* प्राप्त हुई है।\n{outstanding_section}\n\n👉 डिजिटल पासबुक देखें:\n{passbook_link}',
    sale_return: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* में आपका क्रेडिट नोट / वापसी *#{voucher_no}* (दि. {date}) राशि *₹{amount}* दर्ज किया गया है।\n{items_list}\n{outstanding_section}',
    purchase: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* में खरीद बिल *#{voucher_no}* (दि. {date}) राशि *₹{amount}* दर्ज किया गया है।\n{items_list}',
    purchase_return: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* से खरीद वापसी *#{voucher_no}* (दि. {date}) राशि *₹{amount}* भेजी गई है।\n{items_list}',
    payment: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* से भुगतान विवरण *#{voucher_no}* (दि. {date}) राशि *₹{amount}* अदा की गई है।\n{outstanding_section}'
  },
  EN: {
    sale: 'Namaskar *{party_name}* ({village}),\n\nYour {voucher_type} *#{voucher_no}* dated {date} for *₹{amount}* at *{shop_name}* is recorded.\n{items_list}\n{outstanding_section}\n\n{upi_section}\n\nView Passbook & PDF Bill: {passbook_link}',
    receipt: 'Namaskar *{party_name}* ({village}),\n\nPayment Receipt *#{voucher_no}* dated {date} for *₹{amount}* received with thanks at *{shop_name}*.\n{outstanding_section}\n\nDigital Passbook: {passbook_link}',
    sale_return: 'Namaskar *{party_name}* ({village}),\n\nCredit Note / Sale Return *#{voucher_no}* dated {date} for *₹{amount}* at *{shop_name}* has been credited.\n{items_list}\n{outstanding_section}\n\nPassbook: {passbook_link}',
    purchase: 'Namaskar *{party_name}*,\n\nPurchase Bill *#{voucher_no}* dated {date} for *₹{amount}* recorded at *{shop_name}*.\n{items_list}',
    purchase_return: 'Namaskar *{party_name}*,\n\nPurchase Return *#{voucher_no}* dated {date} for *₹{amount}* issued from *{shop_name}*.\n{items_list}',
    payment: 'Namaskar *{party_name}*,\n\nSupplier Payment Advice *#{voucher_no}* dated {date} for *₹{amount}* processed by *{shop_name}*.\n{outstanding_section}'
  },
  BI: {
    sale: 'नमस्कार *{party_name}* ({village}) 🙏\n\nYour {voucher_type} *#{voucher_no}* (दि. {date}) — *₹{amount}* at *{shop_name}*.\n{items_list}\n{outstanding_section}\n\n{upi_section}\n\n👉 Passbook / Bill PDF:\n{passbook_link}',
    receipt: 'नमस्कार *{party_name}* ({village}) 🙏\n\nजमा पावती / Receipt *#{voucher_no}* ({date}) — *₹{amount}* received at *{shop_name}*.\n{outstanding_section}\n\n👉 Digital Passbook:\n{passbook_link}',
    sale_return: 'नमस्कार *{party_name}* ({village}) 🙏\n\nCredit Note / विक्री परत *#{voucher_no}* ({date}) — *₹{amount}* at *{shop_name}*.\n{items_list}\n{outstanding_section}\n\n👉 Passbook:\n{passbook_link}',
    purchase: 'Namaskar *{party_name}* 🙏\n\nPurchase Bill *#{voucher_no}* ({date}) — *₹{amount}* recorded at *{shop_name}*.\n{items_list}',
    purchase_return: 'Namaskar *{party_name}* 🙏\n\nPurchase Return *#{voucher_no}* ({date}) — *₹{amount}* issued from *{shop_name}*.\n{items_list}',
    payment: 'Namaskar *{party_name}* 🙏\n\nSupplier Payment *#{voucher_no}* ({date}) — *₹{amount}* paid by *{shop_name}*.\n{outstanding_section}'
  }
};

export const DEFAULT_PFA_EXTRA_UI = {
  send_mode: 'IMAGE_AND_PDF',
  preferred_language: 'MR',
  skip_cash_bills: false,
  hide_outstanding_if_paid_full: true,
  hide_upi_if_paid_full: true,
  burst_protection_enabled: true,
  min_delay_sec: 8,
  max_delay_sec: 16,
  burst_batch_limit: 5,
  burst_cooloff_sec: 45,
  flood_cap_limit: 15,
  max_bill_age_hours: 48,
  same_phone_cooldown_sec: 30,
  quiet_hours_enabled: false,
  quiet_start: '21:00',
  quiet_end: '08:00',
  series_prefs: { SALEF: true, SALEP: true, RCPTF: true, RCPTB: true, CNOTP: true },
  upi_id: '',
  include_upi: true,
  upi_mode: 'BILL_AMOUNT',
  upi_template: '',
  include_outstanding: true,
  outstanding_template: '',
  include_ledger_pdf: true,
  items_format: 'DETAILED',
  items_max_lines: 6,
  show_upi_qr: true,
  show_status_stamp: true,
  image_header_enabled: true,
  image_footer_enabled: true,
  image_footer_greeting: '',
  image_footer_note: '',
  promo_banner_mode: 'ADSENSE',
  promo_banner_url: ''
};
