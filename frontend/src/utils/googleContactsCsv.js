/**
 * Google Contacts CSV Generator & Exporter
 * Formats customer directory records into the official Google Contacts CSV specification
 * for direct, error-free import on https://contacts.google.com
 */

export const GOOGLE_CONTACTS_HEADERS = [
  'Name',
  'Given Name',
  'Additional Name',
  'Family Name',
  'Yomi Name',
  'Given Name Yomi',
  'Additional Name Yomi',
  'Family Name Yomi',
  'Name Prefix',
  'Name Suffix',
  'Initials',
  'Nickname',
  'Short Name',
  'Maiden Name',
  'Birthday',
  'Gender',
  'Location',
  'Billing Information',
  'Directory Server',
  'Mileage',
  'Occupation',
  'Hobby',
  'Sensitivity',
  'Priority',
  'Subject',
  'Notes',
  'Language',
  'Photo',
  'Group Membership',
  'E-mail 1 - Type',
  'E-mail 1 - Value',
  'Phone 1 - Type',
  'Phone 1 - Value',
  'Phone 2 - Type',
  'Phone 2 - Value',
  'Address 1 - Type',
  'Address 1 - Formatted',
  'Address 1 - Street',
  'Address 1 - City',
  'Address 1 - PO Box',
  'Address 1 - Region',
  'Address 1 - Postal Code',
  'Address 1 - Country',
  'Address 1 - Extended Address',
  'Organization 1 - Type',
  'Organization 1 - Name',
  'Organization 1 - Title',
  'Organization 1 - Department',
  'Organization 1 - Symbol',
  'Organization 1 - Location',
  'Organization 1 - Job Description',
  'Custom Field 1 - Type',
  'Custom Field 1 - Value'
];

/**
 * Escapes CSV values conforming to RFC 4180
 */
export function escapeCsvValue(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Normalizes Indian and international phone numbers for Google Contacts (+91 format)
 */
export function formatPhoneForGoogle(phoneStr) {
  if (!phoneStr) return '';
  const clean = String(phoneStr).trim();
  const digits = clean.replace(/[^0-9]/g, '');

  if (!digits) return '';

  // Standard 10-digit Indian mobile (starts with 6-9)
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  // 12-digit starting with 91 (India)
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  // 11-digit starting with 0
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  // Already has international prefix
  if (clean.startsWith('+')) {
    const cleanPlus = clean.replace(/[^0-9+]/g, '');
    if (cleanPlus.length >= 10) return cleanPlus;
  }
  return '';
}

/**
 * Converts a customer record into a Google Contacts CSV compatible row object
 */
export function mapContactToGoogleRow(contact, options = {}) {
  const shopName = options.shopName || 'BusySync';
  const groupLabel = options.groupLabel || 'BusySync Customers';
  const includeTownInName = options.includeTownInName !== false;

  const rawName = (contact.partyName || contact.name || 'Customer').trim();
  const town = (
    contact.town ||
    (contact.address ? contact.address.split(',')[0].trim() : '') ||
    ''
  ).trim();

  // 1. Build Formatted Name (Format: NAME, VILLAGE)
  let formattedName = contact.formattedNameVillage || rawName;
  if (!contact.formattedNameVillage && includeTownInName && town && town.toLowerCase() !== 'local / other' && town.toLowerCase() !== 'unassigned') {
    const lowerName = rawName.toLowerCase();
    const lowerTown = town.toLowerCase();
    // Only append town if it's not already in the name
    if (!lowerName.includes(lowerTown)) {
      formattedName = `${rawName}, ${town}`;
    }
  }

  // 2. Parse Given and Family Names (Keep Given Name as formattedName for clean Indian phone address books)
  const givenName = formattedName;
  const familyName = '';
  const additionalName = '';

  // 3. Phone Number
  const phoneValue = formatPhoneForGoogle(contact.mobileNo);

  // 4. Notes Section (Caller ID, Account Code, Dues, Spend)
  const notesArr = [];
  const accCode = contact.accountCode || contact.masterCode;
  if (accCode) notesArr.push(`Account Code: ${accCode}`);
  if (town && town.toLowerCase() !== 'local / other' && town.toLowerCase() !== 'unassigned') {
    notesArr.push(`Station/Village: ${town}`);
  }
  const spend = contact.totalSpent ?? contact.totalSales;
  if (spend !== undefined && spend !== null && spend > 0) {
    notesArr.push(`Lifetime Spend: ₹${Number(spend).toLocaleString('en-IN')}`);
  }
  if (contact.outstanding !== undefined && contact.outstanding !== null && contact.outstanding > 0) {
    notesArr.push(`Outstanding Dues: ₹${Number(contact.outstanding).toLocaleString('en-IN')}`);
  }
  if (contact.rfmTier) {
    notesArr.push(`Customer Tier: ${contact.rfmTier}`);
  }
  if (contact.lastPurchaseDate) {
    notesArr.push(`Last Order: ${new Date(contact.lastPurchaseDate).toLocaleDateString('en-IN')}`);
  }
  const notes = notesArr.join(' | ');

  // 5. Birthday formatting (if available in record)
  let birthday = '';
  if (contact.dob) {
    const dobStr = String(contact.dob).trim();
    if (dobStr) birthday = dobStr;
  }

  // 6. Address & Location
  const streetAddr = contact.address || '';
  const formattedAddress = streetAddr || town || '';

  // 7. Group Membership: places into default contacts AND specified label
  const groupMembership = `* myContacts ::: ${groupLabel}`;

  const row = {
    'Name': formattedName,
    'Given Name': givenName,
    'Additional Name': additionalName,
    'Family Name': familyName,
    'Birthday': birthday,
    'Notes': notes,
    'Group Membership': groupMembership,
    'Phone 1 - Type': phoneValue ? 'Mobile' : '',
    'Phone 1 - Value': phoneValue,
    'Address 1 - Type': formattedAddress ? 'Home' : '',
    'Address 1 - Formatted': formattedAddress,
    'Address 1 - Street': streetAddr,
    'Address 1 - City': town || '',
    'Organization 1 - Type': 'Work',
    'Organization 1 - Name': shopName,
    'Organization 1 - Title': 'Customer',
    'Custom Field 1 - Type': accCode ? 'Account Code' : '',
    'Custom Field 1 - Value': accCode || ''
  };

  return row;
}

/**
 * Builds full CSV string from array of contact objects
 */
export function buildGoogleContactsCsvString(contacts, options = {}) {
  const onlyWithMobile = Boolean(options.onlyWithMobile);
  
  let targetContacts = contacts || [];
  if (onlyWithMobile) {
    targetContacts = targetContacts.filter(c => c.mobileNo && String(c.mobileNo).trim().length >= 8);
  }

  const csvRows = [GOOGLE_CONTACTS_HEADERS.join(',')];

  for (const c of targetContacts) {
    const rowObj = mapContactToGoogleRow(c, options);
    const line = GOOGLE_CONTACTS_HEADERS.map(header => escapeCsvValue(rowObj[header] || '')).join(',');
    csvRows.push(line);
  }

  // Prepend UTF-8 BOM (\uFEFF) for complete Unicode, Marathi & Special Character support
  return '\uFEFF' + csvRows.join('\r\n');
}

/**
 * Triggers instant browser download of Google Contacts CSV file
 */
export function downloadGoogleContactsCsv(contacts, filenamePrefix = 'google_contacts_import', options = {}) {
  if (!contacts || contacts.length === 0) {
    throw new Error('No contacts available to export.');
  }

  const csvContent = buildGoogleContactsCsvString(contacts, options);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().split('T')[0];

  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${dateStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);

  const exportedCount = options.onlyWithMobile 
    ? contacts.filter(c => c.mobileNo && String(c.mobileNo).trim().length >= 8).length 
    : contacts.length;

  return {
    total: contacts.length,
    exported: exportedCount
  };
}
