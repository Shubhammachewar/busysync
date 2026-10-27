const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const browserPool = require('./browserPool');

function getChromeExecutablePath() {
  try {
    const pPath = puppeteer.executablePath();
    if (pPath && fs.existsSync(pPath)) return pPath;
  } catch { }

  try {
    const userHome = process.env.USERPROFILE || process.env.HOME || '';
    const puppeteerCacheDir = path.join(userHome, '.cache', 'puppeteer', 'chrome');
    if (fs.existsSync(puppeteerCacheDir)) {
      const findChrome = (dir) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            const res = findChrome(full);
            if (res) return res;
          } else if (entry.name.toLowerCase() === 'chrome.exe') {
            return full;
          }
        }
        return null;
      };
      const found = findChrome(puppeteerCacheDir);
      if (found) return found;
    }
  } catch { }

  const possiblePaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe') : null,
    process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'Google\\Chrome\\Application\\chrome.exe') : null,
    process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'Google\\Chrome\\Application\\chrome.exe') : null,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function getPuppeteerLaunchOptions() {
  const opts = { args: ['--no-sandbox', '--disable-setuid-sandbox'] };
  const chromePath = getChromeExecutablePath();
  if (chromePath) {
    opts.executablePath = chromePath;
  }
  return opts;
}

function buildUnifiedHeaderHtml(shopInfo, options = {}) {
  const {
    compact = false,
    docTitle = '',
    docSub = ''
  } = options;

  const accent = shopInfo.reportHeaderAccentColor || '#3b82f6';
  const layout = shopInfo.reportHeaderLayout || 'centered';

  const showLogo = shopInfo.reportHeaderShowLogo !== false;
  const showAddr = shopInfo.reportHeaderShowAddress !== false;
  const showPhone = shopInfo.reportHeaderShowPhone !== false;
  const showGstin = shopInfo.reportHeaderShowGstin !== false;
  const showEmail = shopInfo.reportHeaderShowEmail !== false;
  const showLicences = shopInfo.reportHeaderShowLicences !== false;

  const name = shopInfo.reportHeaderTitle || shopInfo.shopName || 'SHUBHAM KRUSHI KENDRA';
  const tagline = shopInfo.reportHeaderTagline || '';
  const customNote = shopInfo.reportHeaderCustomNote || '';

  const phoneText = shopInfo.shopPhone ? (shopInfo.shopPhone.length === 10 ? `+91 ${shopInfo.shopPhone}` : shopInfo.shopPhone) : '';

  let licenceBlock = '';
  if (showLicences) {
    const lics = [];
    if (shopInfo.reportHeaderShowInsecticide !== false && shopInfo.insecticideLicence) lics.push(`Insecticide Lic: ${shopInfo.insecticideLicence}`);
    if (shopInfo.reportHeaderShowSeed !== false && shopInfo.seedLicence) lics.push(`Seed Lic: ${shopInfo.seedLicence}`);
    if (shopInfo.reportHeaderShowFertilizer !== false && shopInfo.fertilizerLicence) lics.push(`Fertilizer Lic: ${shopInfo.fertilizerLicence}`);
    if (shopInfo.reportHeaderShowWholesaleFert !== false && shopInfo.wholesaleFertilizerLicence) lics.push(`WS Fert Lic: ${shopInfo.wholesaleFertilizerLicence}`);
    if (shopInfo.reportHeaderShowMfmsRetail !== false && shopInfo.mfmsIdRetail) lics.push(`mFMS Retail: ${shopInfo.mfmsIdRetail}`);
    if (shopInfo.reportHeaderShowMfmsWholesale !== false && shopInfo.mfmsIdWholesale) lics.push(`mFMS WS: ${shopInfo.mfmsIdWholesale}`);

    if (lics.length > 0) {
      licenceBlock = `<div style="margin-top: 5px; padding-top: 4px; border-top: 1px dashed #ccc; display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: ${layout === 'centered' || layout === 'boxed' ? 'center' : 'flex-start'}; font-size: 10px; color: #475569; font-family: monospace;">
        ${lics.map(l => `<span>${l}</span>`).join('')}
      </div>`;
    }
  }

  let customFieldBlock = '';
  const cfs = shopInfo.reportHeaderCustomFields || [];
  const activeCfs = cfs.filter(f => f.value);
  if (activeCfs.length > 0) {
    customFieldBlock = `<div style="margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: ${layout === 'centered' || layout === 'boxed' ? 'center' : 'flex-start'}; font-size: 10px; color: #475569;">
      ${activeCfs.map(f => `<span><strong>${f.label}:</strong> ${f.value}</span>`).join('')}
    </div>`;
  }

  const docTitleHtml = docTitle ? `
    <div style="margin-top: 6px; padding-top: 5px; border-top: 1px solid ${accent}40; text-align: ${layout === 'left-logo' || layout === 'banner' ? 'left' : 'center'};">
      <span style="font-weight: 800; font-size: 12px; color: ${accent}; text-transform: uppercase;">${docTitle}</span>
      ${docSub ? `<span style="font-size: 10px; color: #64748b; margin-left: 8px;">${docSub}</span>` : ''}
    </div>
  ` : '';

  const noteHtml = customNote ? `<div style="font-size: 10px; color: #64748b; margin-top: 4px; font-style: italic; text-align: ${layout === 'left-logo' || layout === 'banner' ? 'left' : 'center'};">${customNote}</div>` : '';

  const stripe = `<div style="position: absolute; top: 0; left: 0; right: 0; height: 5px; background: linear-gradient(90deg, ${accent} 0%, ${accent}88 100%);"></div>`;
  let containerStyle = `position: relative; margin-bottom: 15px; background: #fff; padding: 15px 20px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; overflow: hidden; border: 1px solid #e2e8f0;`;

  if (compact) {
    containerStyle = `position: relative; margin-bottom: 8px; background: #fff; padding: 10px 14px; border-radius: 6px; box-shadow: 0 1px 2px rgba(0,0,0,0.1); font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; overflow: hidden; border: 1px solid #e2e8f0;`;
  }

  let innerHtml = '';

  if (layout === 'centered') {
    innerHtml = `
      <div style="${containerStyle} text-align: center;">
        ${stripe}
        ${showLogo && shopInfo.shopLogoUrl ? `<img src="${shopInfo.shopLogoUrl}" style="height: ${compact ? '40px' : '60px'}; object-fit: contain; display: block; margin: 0 auto 6px;" />` : ''}
        <h1 style="margin: 0 0 2px 0; font-size: ${compact ? '16px' : '22px'}; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.02em; border-bottom: 2px solid ${accent}; padding-bottom: 4px; display: inline-block;">${name}</h1>
        ${tagline ? `<div style="font-size: 12px; color: ${accent}; font-weight: 700; margin-bottom: 4px; margin-top: 3px;">${tagline}</div>` : ''}
        <div style="display: flex; justify-content: center; align-items: center; gap: 14px; font-size: 11px; font-weight: 600; color: #475569; flex-wrap: wrap; margin-top: 4px;">
          ${showAddr && shopInfo.shopAddress ? `<span>&#128205; ${shopInfo.shopAddress}</span>` : ''}
          ${showPhone && phoneText ? `<span>&#128222; <strong style="color: #0f172a;">${phoneText}</strong></span>` : ''}
          ${showGstin && shopInfo.shopGstin ? `<span>GSTIN: <strong style="color: #0f172a;">${shopInfo.shopGstin}</strong></span>` : ''}
          ${showEmail && shopInfo.shopEmail ? `<span>&#9993; <strong style="color: #0f172a;">${shopInfo.shopEmail}</strong></span>` : ''}
        </div>
        ${licenceBlock}${customFieldBlock}${docTitleHtml}${noteHtml}
      </div>
    `;
  } else if (layout === 'left-logo') {
    innerHtml = `
      <div style="${containerStyle}">
        ${stripe}
        <div style="display: flex; gap: 16px; align-items: flex-start;">
          ${showLogo && shopInfo.shopLogoUrl ? `
            <div style="width: ${compact ? '55px' : '75px'}; height: ${compact ? '55px' : '75px'}; border-radius: 8px; flex-shrink: 0; margin-top: 2px; background: ${accent}18; border: 1px solid ${accent}40; display: flex; align-items: center; justify-content: center; overflow: hidden;">
              <img src="${shopInfo.shopLogoUrl}" style="width: 100%; height: 100%; object-fit: contain;" />
            </div>
          ` : ''}
          <div style="flex: 1; border-left: 4px solid ${accent}; padding-left: 14px;">
            <h1 style="margin: 0 0 2px 0; font-size: ${compact ? '16px' : '20px'}; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.02em;">${name}</h1>
            ${tagline ? `<div style="font-size: 12px; color: ${accent}; font-weight: 700; margin-bottom: 4px;">${tagline}</div>` : ''}
            <div style="display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; color: #475569; font-weight: 600;">
              ${showAddr && shopInfo.shopAddress ? `<span>&#128205; ${shopInfo.shopAddress}</span>` : ''}
              ${showPhone && phoneText ? `<span>&#128222; <strong style="color: #0f172a;">${phoneText}</strong></span>` : ''}
              ${showGstin && shopInfo.shopGstin ? `<span>GSTIN: <strong style="color: #0f172a;">${shopInfo.shopGstin}</strong></span>` : ''}
              ${showEmail && shopInfo.shopEmail ? `<span>&#9993; ${shopInfo.shopEmail}</span>` : ''}
            </div>
            ${licenceBlock}${customFieldBlock}${docTitleHtml}${noteHtml}
          </div>
        </div>
      </div>
    `;
  } else if (layout === 'compact') {
    innerHtml = `
      <div style="${containerStyle}">
        ${stripe}
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; border-bottom: 2px solid ${accent}40; padding-bottom: 8px; margin-bottom: 8px;">
          <div>
            <h1 style="margin: 0; font-size: 18px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.02em;">${name}</h1>
            ${tagline ? `<div style="font-size: 11px; color: ${accent}; font-weight: 700;">${tagline}</div>` : ''}
          </div>
          <div style="font-size: 11px; color: #475569; font-weight: 600; text-align: right;">
            ${showPhone && phoneText ? `<div style="display: flex; align-items: center; gap: 4px; justify-content: flex-end;">&#128222; ${phoneText}</div>` : ''}
            ${showGstin && shopInfo.shopGstin ? `<div>GSTIN: <strong style="color: #0f172a;">${shopInfo.shopGstin}</strong></div>` : ''}
            ${docTitle ? `<div style="font-size: 11px; color: ${accent}; font-weight: 800; margin-top: 2px; text-transform: uppercase;">${docTitle}</div>` : ''}
          </div>
        </div>
        ${showAddr && shopInfo.shopAddress ? `<div style="font-size: 11px; color: #475569; margin-bottom: 4px;">&#128205; ${shopInfo.shopAddress}</div>` : ''}
        ${licenceBlock}${customFieldBlock}${noteHtml}
      </div>
    `;
  } else if (layout === 'boxed') {
    innerHtml = `
      <div style="${containerStyle.replace('border: 1px solid #e2e8f0;', `border: 2px solid ${accent};`)} text-align: center;">
        ${stripe}
        ${showLogo && shopInfo.shopLogoUrl ? `<img src="${shopInfo.shopLogoUrl}" style="height: ${compact ? '40px' : '56px'}; object-fit: contain; display: block; margin: 0 auto 8px;" />` : ''}
        <h1 style="margin: 0 0 2px 0; font-size: ${compact ? '17px' : '21px'}; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.03em;">${name}</h1>
        ${tagline ? `<div style="font-size: 12px; color: ${accent}; font-weight: 700; margin-bottom: 6px;">${tagline}</div>` : ''}
        <div style="height: 2px; background: ${accent}; margin: 8px 0; opacity: 0.5;"></div>
        <div style="display: flex; justify-content: center; gap: 16px; font-size: 11px; font-weight: 600; color: #475569; flex-wrap: wrap;">
          ${showAddr && shopInfo.shopAddress ? `<span>&#128205; ${shopInfo.shopAddress}</span>` : ''}
          ${showPhone && phoneText ? `<span>&#128222; <strong style="color: #0f172a;">${phoneText}</strong></span>` : ''}
          ${showGstin && shopInfo.shopGstin ? `<span>GSTIN: <strong style="color: #0f172a;">${shopInfo.shopGstin}</strong></span>` : ''}
          ${showEmail && shopInfo.shopEmail ? `<span>&#9993; ${shopInfo.shopEmail}</span>` : ''}
        </div>
        ${licenceBlock}${customFieldBlock}${docTitleHtml}${noteHtml}
      </div>
    `;
  } else if (layout === 'banner') {
    innerHtml = `
      <div style="${containerStyle.replace('background: #fff;', `background: linear-gradient(135deg, ${accent}20 0%, ${accent}08 100%);`)}">
        ${stripe}
        <div style="display: flex; gap: 14px; align-items: center; margin-bottom: 8px;">
          ${showLogo && shopInfo.shopLogoUrl ? `
            <div style="width: ${compact ? '48px' : '64px'}; height: ${compact ? '48px' : '64px'}; border-radius: 50%; background: ${accent}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; box-shadow: 0 4px 12px ${accent}50;">
              <img src="${shopInfo.shopLogoUrl}" style="width: 100%; height: 100%; object-fit: cover;" />
            </div>
          ` : ''}
          <div>
            <h1 style="margin: 0 0 1px 0; font-size: ${compact ? '17px' : '21px'}; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.02em;">${name}</h1>
            ${tagline ? `<div style="font-size: 12px; color: ${accent}; font-weight: 700;">${tagline}</div>` : ''}
          </div>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 11px; font-weight: 600; color: #475569;">
          ${showAddr && shopInfo.shopAddress ? `<span>&#128205; ${shopInfo.shopAddress}</span>` : ''}
          ${showPhone && phoneText ? `<span>&#128222; <strong style="color: #0f172a;">${phoneText}</strong></span>` : ''}
          ${showGstin && shopInfo.shopGstin ? `<span>GSTIN: <strong style="color: #0f172a;">${shopInfo.shopGstin}</strong></span>` : ''}
          ${showEmail && shopInfo.shopEmail ? `<span>&#9993; ${shopInfo.shopEmail}</span>` : ''}
        </div>
        ${licenceBlock}${customFieldBlock}${docTitleHtml}${noteHtml}
      </div>
    `;
  } else if (layout === 'minimal-logo' || layout === 'minimal') {
    innerHtml = `
      <div style="${containerStyle}">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${accent}; padding-bottom: 8px; margin-bottom: 8px; flex-wrap: wrap; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            ${showLogo && shopInfo.shopLogoUrl ? `
              <img src="${shopInfo.shopLogoUrl}" style="height: ${compact ? '36px' : '48px'}; width: ${compact ? '36px' : '48px'}; object-fit: contain; border-radius: 4px;" />
            ` : ''}
            <div>
              <h1 style="margin: 0; font-size: ${compact ? '16px' : '20px'}; font-weight: 800; color: #0f172a; letter-spacing: -0.01em;">${name}</h1>
              ${tagline ? `<div style="font-size: 11px; color: ${accent}; font-weight: 600; margin-top: 2px;">${tagline}</div>` : ''}
            </div>
          </div>
          <div style="text-align: right; font-size: 11px; color: #475569;">
            ${showGstin && shopInfo.shopGstin ? `<div style="font-weight: 700; color: #0f172a;">GSTIN: <span style="font-family: monospace;">${shopInfo.shopGstin}</span></div>` : ''}
            ${showPhone && phoneText ? `<div style="font-weight: 600;">&#128222; ${phoneText}</div>` : ''}
            ${docTitle ? `<div style="font-size: 11px; color: ${accent}; font-weight: 800; margin-top: 2px; text-transform: uppercase;">${docTitle}</div>` : ''}
          </div>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; color: #64748b;">
          ${showAddr && shopInfo.shopAddress ? `<span>&#128205; ${shopInfo.shopAddress}</span>` : ''}
          ${showEmail && shopInfo.shopEmail ? `<span>&#9993; ${shopInfo.shopEmail}</span>` : ''}
        </div>
        ${licenceBlock}${customFieldBlock}${noteHtml}
      </div>
    `;
  } else if (layout === 'minimal-text') {
    innerHtml = `
      <div style="${containerStyle}">
        <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${accent}; padding-bottom: 8px; margin-bottom: 8px; flex-wrap: wrap; gap: 10px;">
          <div>
            <h1 style="margin: 0; font-size: ${compact ? '17px' : '21px'}; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.02em;">${name}</h1>
            ${tagline ? `<div style="font-size: 11px; color: ${accent}; font-weight: 600; margin-top: 2px;">${tagline}</div>` : ''}
          </div>
          <div style="text-align: right; font-size: 11px; color: #475569;">
            ${showGstin && shopInfo.shopGstin ? `<div style="font-weight: 700; color: #0f172a;">GSTIN: <span style="font-family: monospace;">${shopInfo.shopGstin}</span></div>` : ''}
            ${showPhone && phoneText ? `<div style="font-weight: 600;">&#128222; ${phoneText}</div>` : ''}
            ${docTitle ? `<div style="font-size: 11px; color: ${accent}; font-weight: 800; margin-top: 2px; text-transform: uppercase;">${docTitle}</div>` : ''}
          </div>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; color: #64748b;">
          ${showAddr && shopInfo.shopAddress ? `<span>&#128205; ${shopInfo.shopAddress}</span>` : ''}
          ${showEmail && shopInfo.shopEmail ? `<span>&#9993; ${shopInfo.shopEmail}</span>` : ''}
        </div>
        ${licenceBlock}${customFieldBlock}${noteHtml}
      </div>
    `;
  } else {
    // TWO COLUMN (default/fallback)
    innerHtml = `
      <div style="${containerStyle}">
        ${stripe}
        <div style="display: grid; grid-template-columns: 1fr auto; gap: 16px; align-items: start; border-bottom: 2px solid ${accent}40; padding-bottom: 10px; margin-bottom: 8px;">
          <div>
            ${showLogo && shopInfo.shopLogoUrl ? `<img src="${shopInfo.shopLogoUrl}" style="height: 45px; object-fit: contain; margin-bottom: 6px;" />` : ''}
            <h1 style="margin: 0 0 1px 0; font-size: ${compact ? '16px' : '19px'}; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.02em;">${name}</h1>
            ${tagline ? `<div style="font-size: 12px; color: ${accent}; font-weight: 700; margin-bottom: 4px;">${tagline}</div>` : ''}
            ${showAddr && shopInfo.shopAddress ? `<div style="font-size: 11px; color: #475569;">&#128205; ${shopInfo.shopAddress}</div>` : ''}
          </div>
          <div style="text-align: right; font-size: 11px; color: #475569; font-weight: 600;">
            ${showPhone && phoneText ? `<div style="font-weight: 700; color: #0f172a;">&#128222; ${phoneText}</div>` : ''}
            ${showGstin && shopInfo.shopGstin ? `<div>GSTIN: <strong style="color: #0f172a;">${shopInfo.shopGstin}</strong></div>` : ''}
            ${showEmail && shopInfo.shopEmail ? `<div>&#9993; ${shopInfo.shopEmail}</div>` : ''}
            ${docTitle ? `<div style="font-size: 12px; color: ${accent}; font-weight: 800; margin-top: 4px;">${docTitle}</div>` : ''}
          </div>
        </div>
        ${licenceBlock}${customFieldBlock}${noteHtml}
      </div>
    `;
  }

  return innerHtml;
}

async function getShopHeaderInfo() {
  let settings = {};
  try {
    settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
  } catch (err) {
    console.error('Error fetching shop settings for PDF:', err);
  }

  const shopName = settings.shopName || 'SHUBHAM KRUSHI KENDRA';
  const shopAddress = settings.shopAddress || '1721, Behind Sahakari Bhat Girni, Soundad, Tah-Sadak Arjuni, Dist-Gondia';
  const shopPhone = settings.shopPhone || '7020954451';
  const shopGstin = settings.shopGstin || '27BETPM1437B1ZI';
  const shopEmail = settings.shopEmail || 'shubhamkksoundad@gmail.com';
  const shopLogoUrl = settings.shopLogoUrl || '';
  const insecticideLicence = settings.insecticideLicence || 'LCID1120221510GON';
  const seedLicence = settings.seedLicence || 'LCSD0620221352GON';
  const fertilizerLicence = settings.fertilizerLicence || 'LCFRD1120221551GON';
  const wholesaleFertilizerLicence = settings.wholesaleFertilizerLicence || 'LCFWD0320240090GON';
  const mfmsIdRetail = settings.mfmsIdRetail || '478353';
  const mfmsIdWholesale = settings.mfmsIdWholesale || '1589505';
  const universalPdfFooterText = settings.universalPdfFooterText || 'Generated by BusySync by Krushak AI | Agricultural Software Suite & WhatsApp Automation';

  const baseInfo = {
    shopName,
    shopAddress,
    shopPhone,
    shopGstin,
    shopEmail,
    shopLogoUrl,
    insecticideLicence,
    seedLicence,
    fertilizerLicence,
    wholesaleFertilizerLicence,
    mfmsIdRetail,
    mfmsIdWholesale,
    universalPdfFooterText,
    reportHeaderLayout: settings.reportHeaderLayout || 'centered',
    reportHeaderTitle: settings.reportHeaderTitle || '',
    reportHeaderTagline: settings.reportHeaderTagline || '',
    reportHeaderAccentColor: settings.reportHeaderAccentColor || '#3b82f6',
    reportHeaderShowLogo: settings.reportHeaderShowLogo !== false,
    reportHeaderShowAddress: settings.reportHeaderShowAddress !== false,
    reportHeaderShowPhone: settings.reportHeaderShowPhone !== false,
    reportHeaderShowGstin: settings.reportHeaderShowGstin !== false,
    reportHeaderShowEmail: settings.reportHeaderShowEmail !== false,
    reportHeaderShowLicences: settings.reportHeaderShowLicences !== false,
    reportHeaderShowInsecticide: settings.reportHeaderShowInsecticide !== false,
    reportHeaderShowSeed: settings.reportHeaderShowSeed !== false,
    reportHeaderShowFertilizer: settings.reportHeaderShowFertilizer !== false,
    reportHeaderShowWholesaleFert: settings.reportHeaderShowWholesaleFert !== false,
    reportHeaderShowMfmsRetail: settings.reportHeaderShowMfmsRetail !== false,
    reportHeaderShowMfmsWholesale: settings.reportHeaderShowMfmsWholesale !== false,
    reportHeaderCustomFields: settings.reportHeaderCustomFields ? (typeof settings.reportHeaderCustomFields === 'string' ? JSON.parse(settings.reportHeaderCustomFields) : settings.reportHeaderCustomFields) : [],
    reportHeaderCustomNote: settings.reportHeaderCustomNote || ''
  };

  const headerHtml = buildUnifiedHeaderHtml(baseInfo);

  return {
    ...baseInfo,
    headerHtml
  };
}

async function generateItemLedgerPdf(itemParam, vouchersData, dateFilter, arg3, arg4) {
  // Gracefully handle both 3-arg (itemParam, vouchersData, dateFilter) and 5-arg (itemName, group, unit, history, meta) signatures
  if (Array.isArray(arg3) || (typeof vouchersData === 'string' && arg3 !== undefined)) {
    const passedItem = typeof itemParam === 'object' && itemParam !== null ? itemParam : { name: String(itemParam || '') };
    itemParam = {
      ...passedItem,
      name: passedItem.name || String(itemParam || ''),
      group: typeof vouchersData === 'string' ? vouchersData : (passedItem.group || ''),
      unit: typeof dateFilter === 'string' ? dateFilter : (passedItem.unit || ''),
      caseSize: passedItem.caseSize !== undefined ? passedItem.caseSize : (arg4?.caseSize),
      optField2: passedItem.optField2 || arg4?.optField2 || '',
      mfgData: passedItem.mfgData || arg4?.mfgData || '',
      parentGrp: passedItem.parentGrp || (typeof vouchersData === 'string' ? vouchersData : passedItem.group || '')
    };
    vouchersData = arg3;
    dateFilter = arg4 || {};
  }

  const shopInfo = await getShopHeaderInfo();

  // Normalize itemParam
  const isItemObj = typeof itemParam === 'object' && itemParam !== null;
  let itemCode = isItemObj ? (itemParam.itemCode || '') : '';
  let itemName = isItemObj ? (itemParam.name || 'Unknown Item') : String(itemParam || 'Unknown Item');
  let itemUnit = isItemObj ? (itemParam.unit || '') : '';
  let openingStock = isItemObj ? (itemParam.openingStock !== undefined ? Number(itemParam.openingStock) : null) : null;
  let caseSize = isItemObj ? (itemParam.caseSize !== undefined && itemParam.caseSize !== null ? Number(itemParam.caseSize) : null) : null;
  let optField2 = isItemObj ? (itemParam.optField2 || '') : '';
  let parentGrp = isItemObj ? (itemParam.parentGrp || itemParam.group || '') : '';
  let mfgData = isItemObj ? (itemParam.mfgData || '') : '';

  if (dateFilter) {
    if (caseSize === null && dateFilter.caseSize !== undefined && dateFilter.caseSize !== null) {
      caseSize = Number(dateFilter.caseSize);
    }
    if (!optField2 && dateFilter.optField2) optField2 = String(dateFilter.optField2);
    if (!parentGrp && (dateFilter.parentGrp || dateFilter.group)) parentGrp = String(dateFilter.parentGrp || dateFilter.group);
    if (!mfgData && dateFilter.mfgData) mfgData = String(dateFilter.mfgData);
  }

  if (itemCode || (itemName && itemName !== 'Unknown Item')) {
    const dbItem = await prisma.item.findFirst({
      where: {
        OR: [
          ...(itemCode ? [{ itemCode: itemCode }] : []),
          ...(itemName && itemName !== 'Unknown Item' ? [{ name: itemName }] : [])
        ]
      }
    });
    if (dbItem) {
      if (!itemCode) itemCode = dbItem.itemCode || '';
      if (!itemName || itemName === 'Unknown Item') itemName = dbItem.name || 'Unknown Item';
      if (!itemUnit) itemUnit = dbItem.unit || '';
      if (openingStock === null) openingStock = Number(dbItem.openingStock) || 0;
      if (caseSize === null && dbItem.caseSize !== null && dbItem.caseSize !== undefined) {
        caseSize = Number(dbItem.caseSize);
      }
      if (!optField2 && dbItem.optField2) {
        optField2 = dbItem.optField2;
      }
      if (!parentGrp && dbItem.parentGrp) {
        parentGrp = dbItem.parentGrp;
      }
      if (!mfgData && dbItem.mfgData) {
        mfgData = dbItem.mfgData;
      }
    }
  }

  if ((caseSize === null || isNaN(caseSize)) && optField2) {
    const parsed = parseFloat(optField2);
    if (!isNaN(parsed) && parsed > 0) caseSize = parsed;
  }
  if (!optField2 && caseSize) {
    optField2 = String(caseSize);
  }

  openingStock = openingStock !== null ? openingStock : 0;

  // Extract and format From Date and To Date
  const formatDateToDisplay = (val) => {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  let rawFromDate = null;
  let rawToDate = null;

  if (dateFilter) {
    rawFromDate = dateFilter.gte || dateFilter.startDate || dateFilter.fromDate || dateFilter.from || null;
    rawToDate = dateFilter.lte || dateFilter.endDate || dateFilter.toDate || dateFilter.to || null;
  }

  // If fromDate or toDate is not provided in filter, derive from transactions
  if (!rawFromDate || !rawToDate) {
    const dates = [];
    if (Array.isArray(vouchersData)) {
      vouchersData.forEach(itemRow => {
        if (!itemRow) return;
        const dVal = itemRow.voucher?.date || itemRow.date;
        if (dVal) {
          const parsed = new Date(dVal);
          if (!isNaN(parsed.getTime())) dates.push(parsed);
        }
      });
    }
    if (dates.length > 0) {
      dates.sort((a, b) => a - b);
      if (!rawFromDate) rawFromDate = dates[0];
      if (!rawToDate) rawToDate = dates[dates.length - 1];
    }
  }

  if (!rawFromDate) {
    const now = new Date();
    const curYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    rawFromDate = new Date(curYear, 3, 1);
  }
  if (!rawToDate) {
    rawToDate = new Date();
  }

  const formattedFromDate = formatDateToDisplay(rawFromDate) || '01-Apr-2025';
  const formattedToDate = formatDateToDisplay(rawToDate) || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const statementDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  const allAccounts = await prisma.account.findMany();
  const accountMap = new Map();
  allAccounts.forEach(a => {
    if (a.masterCode) accountMap.set(String(a.masterCode).trim(), a);
    if (a.id) accountMap.set(String(a.id).trim(), a);
  });

  const item = { name: itemName, itemCode, unit: itemUnit, openingStock, caseSize, optField2, parentGrp, mfgData };
  const initialOpeningStock = Number(openingStock || 0);

  const formatCasePill = (qty, cs, color = '#64748b') => {
    if (!cs || cs <= 0 || !qty) return '';
    const num = Number(qty) || 0;
    if (num === 0) return '';
    const abs = Math.abs(num);
    const cases = Math.floor(abs / cs);
    const loose = Math.round((abs % cs) * 100) / 100;
    const sign = num < 0 ? '-' : '';
    let text = '';
    if (cases === 0 && loose === 0) return '';
    if (loose === 0) text = `${sign}${cases} ${cases === 1 ? 'Case' : 'Cases'}`;
    else if (cases === 0) text = `${sign}${loose} Loose`;
    else text = `${sign}${cases} ${cases === 1 ? 'Cs' : 'Cs'} + ${loose} L`;
    return `<div style="font-size: 8px; font-weight: 600; color: ${color}; line-height: 1.1; margin-top: 1px;">(${text})</div>`;
  };

  let rowsHtmlArray = [];
  let openingBalanceForPeriod = (dateFilter && dateFilter.openingBalance !== undefined)
    ? Number(dateFilter.openingBalance)
    : (dateFilter && dateFilter.openingStock !== undefined ? Number(dateFilter.openingStock) : initialOpeningStock);
  let globalRunningBalance = openingBalanceForPeriod;

  let totalPeriodIn = 0;
  let totalPeriodOut = 0;

  const formatTownName = (addr) => {
    if (!addr || addr === 'N/A' || addr === '-' || addr === 'null' || addr === 'undefined') return 'Soundad';
    const clean = String(addr).trim();
    if (!clean) return 'Soundad';
    if (clean.includes(',')) {
      const parts = clean.split(',').map(s => s.trim()).filter(Boolean);
      const townSegment = parts.find(p => /soundad|gondia|sadak|arjuni|malkandpur|kodamedi|goti|kohali|bonde|pawnora|temni/i.test(p));
      if (townSegment) return townSegment;
      if (parts.length >= 2) return parts[parts.length - 2] || parts[0];
    }
    return clean;
  };

  const formatMobileNo = (mob) => {
    if (!mob || mob === 'N/A' || mob === '-' || mob === 'null' || mob === 'undefined') return '—';
    const clean = String(mob).replace(/\D/g, '');
    if (clean.length >= 10) return clean.slice(-10);
    return mob || '—';
  };

  const resolveParty = (vch, accountMap) => {
    const isInvalidParty = (acc) => {
      if (!acc) return true;
      const n = (acc.name || '').toLowerCase().trim();
      const g = (acc.group || '').toLowerCase().trim();
      const p = (acc.parentGrp || '').toString().trim();
      if (p === '2303' || g.includes('duties & taxes') || g.includes('duties and taxes') || g.includes('sales account') || g.includes('purchase account')) return true;
      return (
        n.includes('sgst') ||
        n.includes('cgst') ||
        n.includes('igst') ||
        n.includes('gst output') ||
        n.includes('gst input') ||
        n.includes('sales tax') ||
        n.includes('rounded off') ||
        n.startsWith('sales ') ||
        n === 'sales' ||
        n.startsWith('purchase ') ||
        n === 'purchase'
      );
    };

    const isPurchase = vch.type === 'PURCHASE' || vch.type === 'PURCHASE_RETURN';
    const primaryCode = isPurchase ? vch.accountCode2 : vch.accountCode;
    const secondaryCode = isPurchase ? vch.accountCode : vch.accountCode2;

    let partyAcc = null;
    if (primaryCode && accountMap.has(primaryCode) && !isInvalidParty(accountMap.get(primaryCode))) {
      partyAcc = accountMap.get(primaryCode);
    } else if (secondaryCode && accountMap.has(secondaryCode) && !isInvalidParty(accountMap.get(secondaryCode))) {
      partyAcc = accountMap.get(secondaryCode);
    } else if (primaryCode && accountMap.has(primaryCode)) {
      partyAcc = accountMap.get(primaryCode);
    } else if (secondaryCode && accountMap.has(secondaryCode)) {
      partyAcc = accountMap.get(secondaryCode);
    }

    let rawName = (vch.partyName && vch.partyName.trim()) || '';
    if (rawName) {
      const rLower = rawName.toLowerCase();
      if (rLower.includes('sgst') || rLower.includes('cgst') || rLower.includes('igst') || rLower.includes('gst output') || rLower.includes('sales tax') || rLower.includes('sales account') || rLower.includes('purchase account')) {
        rawName = '';
      }
    }

    let name = '';
    if (rawName && rawName.toLowerCase() !== 'cash' && rawName.toLowerCase() !== 'cash sales' && rawName.toLowerCase() !== 'cash purchase') {
      name = rawName;
    } else if (partyAcc && !isInvalidParty(partyAcc) && partyAcc.name && partyAcc.name.toLowerCase() !== 'cash' && partyAcc.name.toLowerCase() !== 'cash sales' && partyAcc.name.toLowerCase() !== 'cash purchase') {
      name = partyAcc.name;
    } else {
      const defaultFallback = isPurchase ? 'Cash Purchase' : 'Cash Sales';
      name = rawName || (partyAcc && !isInvalidParty(partyAcc) ? partyAcc.name : '') || defaultFallback;
    }

    const mobile = (vch.mobileNo && vch.mobileNo.trim()) || (partyAcc?.mobileNo && partyAcc.mobileNo.trim()) || '';
    const address = (vch.address && vch.address.trim()) || (partyAcc?.address && partyAcc.address.trim()) || '';
    return { name, mobileNo: mobile, address };
  };

  const isRawLedgerArray = Array.isArray(vouchersData) && vouchersData.length > 0 && vouchersData[0].date && !vouchersData[0].voucher;

  if (isRawLedgerArray) {
    let hasRawOpeningRow = false;
    const rawList = [...vouchersData];
    rawList.sort((a, b) => {
      const partyA = (a.partyName || a.accountName || '').toLowerCase();
      const isOpA = a.type === 'OPENING_BALANCE' || a.vchNo === 'Opening Stock' || partyA.includes('opening balance');
      const partyB = (b.partyName || b.accountName || '').toLowerCase();
      const isOpB = b.type === 'OPENING_BALANCE' || b.vchNo === 'Opening Stock' || partyB.includes('opening balance');

      if (isOpA && !isOpB) return -1;
      if (!isOpA && isOpB) return 1;

      const dA = a.date ? new Date(a.date).getTime() : 0;
      const dB = b.date ? new Date(b.date).getTime() : 0;
      if (dA !== dB) return dA - dB;
      return (a.id || 0) - (b.id || 0);
    });

    rawList.forEach((row, idx) => {
      const party = (row.partyName || row.accountName || '').toLowerCase();
      const isOpeningRow = row.type === 'OPENING_BALANCE' || row.vchNo === 'Opening Stock' || party.includes('opening balance');

      const dateStr = row.date ? new Date(row.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
      const accName = row.partyName || row.accountName || 'Opening Balance (Initial)';
      const mobile = formatMobileNo(row.mobileNo || row.mobile);
      const townName = formatTownName(row.address || row.station || row.townName || row.town);

      const inQty = Number(row.inward || row.inQty || row.qtyIn || 0);
      const outQty = Number(row.outward || row.outQty || row.qtyOut || 0);

      if (isOpeningRow) {
        hasRawOpeningRow = true;
        openingBalanceForPeriod = row.balance !== undefined ? Number(row.balance) : (inQty || initialOpeningStock);
        globalRunningBalance = openingBalanceForPeriod;

        rowsHtmlArray.push(`
          <tr class="opening-row">
            <td style="text-align: center;">${dateStr}</td>
            <td><strong>${accName}</strong></td>
            <td>Soundad</td>
            <td>${mobile}</td>
            <td style="text-align: right; color: #64748b;">—</td>
            <td style="text-align: right; color: #64748b;">—</td>
            <td style="text-align: right; font-weight: 800; color: #3b82f6;">
              ${openingBalanceForPeriod}
              ${item.caseSize ? formatCasePill(openingBalanceForPeriod, item.caseSize, '#2563eb') : ''}
            </td>
          </tr>
        `);
      } else {
        if (row.balance !== undefined) {
          globalRunningBalance = Number(row.balance);
        } else {
          globalRunningBalance += (inQty - outQty);
        }

        totalPeriodIn += inQty;
        totalPeriodOut += outQty;

        rowsHtmlArray.push(`
          <tr class="${idx % 2 === 0 ? '' : 'even'}">
            <td style="text-align: center;">${dateStr}</td>
            <td style="font-weight: 600; color: #0f172a;">${accName}</td>
            <td style="color: #475569;">${townName}</td>
            <td style="color: #475569; font-family: monospace;">${mobile}</td>
            <td style="text-align: right; font-weight: 700; color: ${inQty > 0 ? '#10b981' : '#cbd5e1'};">
              ${inQty > 0 ? '+' + inQty : '—'}
              ${inQty > 0 && item.caseSize ? formatCasePill(inQty, item.caseSize, '#059669') : ''}
            </td>
            <td style="text-align: right; font-weight: 700; color: ${outQty > 0 ? '#ef4444' : '#cbd5e1'};">
              ${outQty > 0 ? '-' + outQty : '—'}
              ${outQty > 0 && item.caseSize ? formatCasePill(outQty, item.caseSize, '#dc2626') : ''}
            </td>
            <td style="text-align: right; font-weight: 800; color: #0f172a;">
              ${globalRunningBalance}
              ${item.caseSize ? formatCasePill(globalRunningBalance, item.caseSize, '#2563eb') : ''}
            </td>
          </tr>
        `);
      }
    });

    if (!hasRawOpeningRow) {
      rowsHtmlArray.unshift(`
        <tr class="opening-row">
          <td style="text-align: center;">—</td>
          <td><strong>Opening Balance (Initial)</strong></td>
          <td>Soundad</td>
          <td>—</td>
          <td style="text-align: right; color: #64748b;">—</td>
          <td style="text-align: right; color: #64748b;">—</td>
          <td style="text-align: right; font-weight: 800; color: #3b82f6;">
            ${openingBalanceForPeriod}
            ${item.caseSize ? formatCasePill(openingBalanceForPeriod, item.caseSize, '#2563eb') : ''}
          </td>
        </tr>
      `);
    }
  } else {
    const vItems = [...(vouchersData || [])];
    vItems.sort((a, b) => {
      const dA = a.voucher?.date ? new Date(a.voucher.date).getTime() : 0;
      const dB = b.voucher?.date ? new Date(b.voucher.date).getTime() : 0;
      if (dA !== dB) return dA - dB;
      return (a.id || 0) - (b.id || 0);
    });

    const hasDateFilter = dateFilter && (dateFilter.gte || dateFilter.lte || dateFilter.startDate || dateFilter.endDate);
    const filterGte = dateFilter?.gte ? new Date(dateFilter.gte) : (dateFilter?.startDate ? new Date(dateFilter.startDate) : null);
    const filterLte = dateFilter?.lte ? new Date(dateFilter.lte) : (dateFilter?.endDate ? new Date(dateFilter.endDate) : null);

    vItems.forEach((vi, idx) => {
      if (!vi || !vi.voucher) return;
      const v = vi.voucher;
      const vDate = new Date(v.date);

      let qtyIn = 0, qtyOut = 0;
      if (v.type === 'PURCHASE' || v.type === 'SALES_RETURN' || v.type === 'STOCK_JOURNAL_IN') {
        qtyIn = vi.qty;
      } else if (v.type === 'SALES' || v.type === 'PURCHASE_RETURN' || v.type === 'STOCK_JOURNAL_OUT' || v.type === 'MATERIAL_ISSUE') {
        qtyOut = vi.qty;
      }

      if (hasDateFilter && filterGte && vDate < filterGte) return;
      if (hasDateFilter && filterLte && vDate > filterLte) return;

      totalPeriodIn += qtyIn;
      totalPeriodOut += qtyOut;
      globalRunningBalance += (qtyIn - qtyOut);

      const partyInfo = resolveParty(v, accountMap);
      const accountName = partyInfo.name || 'Cash Sales';
      const mobileNo = formatMobileNo(partyInfo.mobileNo || v.mobileNo);
      const townName = formatTownName(partyInfo.address || v.address);
      const dateStr = vDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

      rowsHtmlArray.push(`
        <tr class="${idx % 2 === 0 ? '' : 'even'}">
          <td style="text-align: center;">${dateStr}</td>
          <td style="font-weight: 600; color: #0f172a;">${accountName}</td>
          <td style="color: #475569;">${townName}</td>
          <td style="color: #475569; font-family: monospace;">${mobileNo}</td>
          <td style="text-align: right; font-weight: 700; color: ${qtyIn > 0 ? '#10b981' : '#cbd5e1'};">
            ${qtyIn > 0 ? '+' + qtyIn : '—'}
            ${qtyIn > 0 && item.caseSize ? formatCasePill(qtyIn, item.caseSize, '#059669') : ''}
          </td>
          <td style="text-align: right; font-weight: 700; color: ${qtyOut > 0 ? '#ef4444' : '#cbd5e1'};">
            ${qtyOut > 0 ? '-' + qtyOut : '—'}
            ${qtyOut > 0 && item.caseSize ? formatCasePill(qtyOut, item.caseSize, '#dc2626') : ''}
          </td>
          <td style="text-align: right; font-weight: 800; color: #0f172a;">
            ${globalRunningBalance}
            ${item.caseSize ? formatCasePill(globalRunningBalance, item.caseSize, '#2563eb') : ''}
          </td>
        </tr>
      `);
    });

    const opDateStr = formattedFromDate || '—';

    rowsHtmlArray.unshift(`
      <tr class="opening-row">
        <td style="text-align: center;">${opDateStr}</td>
        <td><strong>Opening Balance (Initial)</strong></td>
        <td>Soundad</td>
        <td>—</td>
        <td style="text-align: right; color: #64748b;">—</td>
        <td style="text-align: right; color: #64748b;">—</td>
        <td style="text-align: right; font-weight: 800; color: #3b82f6;">
          ${openingBalanceForPeriod}
          ${item.caseSize ? formatCasePill(openingBalanceForPeriod, item.caseSize, '#2563eb') : ''}
        </td>
      </tr>
    `);
  }

  const rowsHtml = rowsHtmlArray.join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {
          font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
          font-size: 11px;
          color: #1e293b;
          margin: 0;
          padding: 15px;
          background: #ffffff;
        }
        .report-card {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 12px 16px;
          margin-top: 15px;
          margin-bottom: 18px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .report-title {
          font-size: 16px;
          font-weight: 800;
          color: #0f172a;
          margin: 0;
        }
        .report-sub {
          font-size: 11px;
          color: #475569;
          margin-top: 4px;
        }
        .summary-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          margin-bottom: 20px;
        }
        .summary-card {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 10px 14px;
          text-align: center;
        }
        .summary-card span {
          display: block;
          font-size: 9px;
          font-weight: 800;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .summary-card strong {
          display: block;
          font-size: 15px;
          font-weight: 800;
          margin-top: 4px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 20px;
        }
        th {
          background: #0f172a;
          color: #ffffff;
          padding: 8px 10px;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          border: 1px solid #0f172a;
          text-align: left;
        }
        td {
          padding: 7px 10px;
          border: 1px solid #e2e8f0;
          font-size: 10.5px;
        }
        tr.even {
          background: #f8fafc;
        }
        tr.opening-row {
          background: #eff6ff;
          font-weight: 600;
        }
      </style>
    </head>
    <body>
      ${shopInfo.headerHtml}
      
      <div class="report-card">
        <div>
          <span style="font-size: 9px; font-weight: 800; color: #10b981; text-transform: uppercase; letter-spacing: 0.08em; display: block; margin-bottom: 2px;">Item Stock Movement & Ledger Statement</span>
          <h2 class="report-title">${item.name}</h2>
          <div class="report-sub" style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 4px;">
            <span>From: <strong>${formattedFromDate}</strong> &nbsp; To: <strong>${formattedToDate}</strong>${item.unit ? ` &nbsp;|&nbsp; Unit: <strong>${item.unit}</strong>` : ''}</span>
            ${item.parentGrp ? `<span style="background: #f1f5f9; padding: 2px 7px; border-radius: 4px; font-size: 9.5px; color: #475569; border: 1px solid #cbd5e1;">📁 ${item.parentGrp}</span>` : ''}
            ${item.mfgData ? `<span style="background: #eff6ff; padding: 2px 7px; border-radius: 4px; font-size: 9.5px; color: #2563eb; border: 1px solid #bfdbfe;">🏢 ${item.mfgData}</span>` : ''}
            ${(item.caseSize || item.optField2) ? `<span style="background: #ecfdf5; padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 9.5px; color: #059669; border: 1px solid #a7f3d0;">📦 Case Size: ${item.caseSize || item.optField2}</span>` : ''}
          </div>
        </div>
        <div style="font-size: 10px; color: #64748b; text-align: right; line-height: 1.5;">
          <div>Period: <strong>${formattedFromDate}</strong> to <strong>${formattedToDate}</strong></div>
          <div>Statement Date: <strong>${statementDate}</strong></div>
        </div>
      </div>

      <div class="summary-grid">
        <div class="summary-card" style="border-left: 4px solid #8b5cf6;">
          <span>Opening Stock</span>
          <strong style="color: #8b5cf6">${openingBalanceForPeriod} ${item.unit || ''}</strong>
          ${item.caseSize ? `<div style="font-size: 9px; color: #64748b; margin-top: 3px; font-weight: 600;">${formatCasePill(openingBalanceForPeriod, item.caseSize, '#64748b')}</div>` : ''}
        </div>
        <div class="summary-card" style="border-left: 4px solid #10b981;">
          <span>Total Inward (+)</span>
          <strong style="color: #10b981">+${totalPeriodIn} ${item.unit || ''}</strong>
          ${item.caseSize ? `<div style="font-size: 9px; color: #10b981; margin-top: 3px; font-weight: 600;">${formatCasePill(totalPeriodIn, item.caseSize, '#10b981')}</div>` : ''}
        </div>
        <div class="summary-card" style="border-left: 4px solid #ef4444;">
          <span>Total Outward (-)</span>
          <strong style="color: #ef4444">-${totalPeriodOut} ${item.unit || ''}</strong>
          ${item.caseSize ? `<div style="font-size: 9px; color: #ef4444; margin-top: 3px; font-weight: 600;">${formatCasePill(totalPeriodOut, item.caseSize, '#ef4444')}</div>` : ''}
        </div>
        <div class="summary-card" style="border-left: 4px solid #3b82f6;">
          <span>Net Closing Stock</span>
          <strong style="color: #3b82f6">${globalRunningBalance} ${item.unit || ''}</strong>
          ${item.caseSize ? `<div style="font-size: 9px; color: #3b82f6; margin-top: 3px; font-weight: 700;">${formatCasePill(globalRunningBalance, item.caseSize, '#3b82f6')}</div>` : ''}
        </div>
      </div>
      
      <table>
        <thead>
          <tr>
            <th style="width: 80px; text-align: center;">Date</th>
            <th>Account / Particulars</th>
            <th style="width: 100px;">Station / Town</th>
            <th style="width: 95px;">Mobile No</th>
            <th style="text-align: right; width: 75px;">Inward (+)</th>
            <th style="text-align: right; width: 75px;">Outward (-)</th>
            <th style="text-align: right; width: 85px;">Closing Stock</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colSpan="7" style="text-align: center; padding: 20px; color: #64748b;">No transactions found for this item.</td></tr>'}
        </tbody>
      </table>

      <!-- Universal PDF Footer -->
      <div style="margin-top: 25px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 8.5px; color: #475569; text-align: center; font-family: Helvetica, Arial, sans-serif; font-weight: 600;">
        ${shopInfo.universalPdfFooterText}
      </div>
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A4',
    margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
    displayHeaderFooter: true,
    headerTemplate: `<div></div>`,
    footerTemplate: `<div style="font-size: 8px; font-weight: 600; width: 100%; font-family: Helvetica, Arial, sans-serif; color: #475569; padding-left: 20px; padding-right: 20px; display: flex; justify-content: space-between;"><span>${shopInfo.universalPdfFooterText}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    printBackground: true
  }, { waitUntil: 'networkidle0', timeout: 30000 });

  const tempDir = require('os').tmpdir();
  const cleanItemName = String(item.name || item.itemCode || 'item').replace(/[^a-zA-Z0-9]/g, '_');
  const tmpPath = path.join(tempDir, `item_ledger_${cleanItemName}_${Date.now()}.pdf`);
  try {
    fs.writeFileSync(tmpPath, pdfBuffer);
  } catch (wErr) {
    console.warn('[Item Ledger PDF] Notice writing tmpPath:', wErr.message);
  }

  return {
    pdfBuffer,
    pdfPath: tmpPath,
    tmpPath,
    balanceQuantity: globalRunningBalance
  };
}


function calculateBalance(item, vouchersData, dateFilter) {
  let itemObj = item;
  let vList = vouchersData;
  let dFilter = dateFilter;
  let filterStart = null;
  let filterEnd = null;
  if (dFilter) {
    if (dFilter.startDate) filterStart = new Date(dFilter.startDate);
    if (dFilter.endDate) filterEnd = new Date(dFilter.endDate);
  }
  const isItemObj = typeof itemObj === 'object' && itemObj !== null;
  let initialOpeningStock = isItemObj ? (itemObj.openingStock !== undefined ? Number(itemObj.openingStock) : 0) : 0;
  let openingBalanceForPeriod = initialOpeningStock;
  let totalPeriodIn = 0;
  let totalPeriodOut = 0;
  let globalRunningBalance = initialOpeningStock;

  if (Array.isArray(vList)) {
    vList.forEach(vi => {
      const vDate = vi.voucher?.date ? new Date(vi.voucher.date) : null;
      const type = vi.voucher?.type;
      const qty = Number(vi.qty || 0);

      const isIn = ['PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN'].includes(type);
      const isOut = ['SALES', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE'].includes(type);

      if (isIn) globalRunningBalance += qty;
      else if (isOut) globalRunningBalance -= qty;

      if (filterStart && vDate && vDate < filterStart) {
        if (isIn) openingBalanceForPeriod += qty;
        else if (isOut) openingBalanceForPeriod -= qty;
      } else if ((!filterStart || (vDate && vDate >= filterStart)) && (!filterEnd || (vDate && vDate <= filterEnd))) {
        if (isIn) totalPeriodIn += qty;
        else if (isOut) totalPeriodOut += qty;
      }
    });
  }

  return { openingBalanceForPeriod, totalPeriodIn, totalPeriodOut, globalRunningBalance };
}

async function generateConsolidatedStockAlertPdf(rule, itemsData, dateFilter) {
  const shopInfo = await getShopHeaderInfo();

  const formatDateStr = (d) => {
    if (!d) return '—';
    const dateObj = d instanceof Date ? d : new Date(d);
    if (isNaN(dateObj.getTime())) return '—';
    return dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const fromDateStr = dateFilter?.gte ? formatDateStr(dateFilter.gte) : (dateFilter?.startDate ? formatDateStr(dateFilter.startDate) : '01-Apr-2025');
  const toDateStr = dateFilter?.lte ? formatDateStr(dateFilter.lte) : (dateFilter?.endDate ? formatDateStr(dateFilter.endDate) : formatDateStr(new Date()));
  const statementDate = formatDateStr(new Date());

  const items = Array.isArray(itemsData) ? itemsData : [];
  const totalItems = items.length;
  let totalValuation = 0;
  let healthyCount = 0;
  let lowCount = 0;
  let outCount = 0;

  items.forEach(it => {
    const bal = Number(it.closingBalance !== undefined ? it.closingBalance : it.balance || 0);
    const price = Number(it.avgPrice || it.rate || it.lastPurchasePrice || 0);
    if (bal > 0 && price > 0) totalValuation += (bal * price);
    if (bal <= 0) outCount++;
    else if (bal <= (rule?.stockThreshold || 10)) lowCount++;
    else healthyCount++;
  });

  const rowsHtml = items.map((it, idx) => {
    const bal = Number(it.closingBalance !== undefined ? it.closingBalance : it.balance || 0);
    const inQty = Number(it.totalInward || it.inward || 0);
    const outQty = Number(it.totalOutward || it.outward || 0);
    const opStock = Number(it.openingStock || 0);
    const unit = it.unit || 'PCS';
    const mfg = it.mfg || it.manufacturer || it.parentGrp || 'General';

    let statusBadge = '<span style="color: #10b981; font-weight: 700;">✅ HEALTHY</span>';
    if (bal <= 0) {
      statusBadge = '<span style="color: #ef4444; font-weight: 700;">🚨 OUT OF STOCK</span>';
    } else if (bal <= (rule?.stockThreshold || 10)) {
      statusBadge = '<span style="color: #f59e0b; font-weight: 700;">⚠️ LOW STOCK</span>';
    }

    return `
      <tr class="${idx % 2 === 0 ? '' : 'even'}">
        <td style="text-align: center; font-weight: 600; color: #64748b;">${idx + 1}</td>
        <td style="font-weight: 700; color: #0f172a;">${it.name || it.itemName || '—'}</td>
        <td style="color: #475569;">${mfg}</td>
        <td style="text-align: center; color: #64748b; font-size: 10px;">${unit}</td>
        <td style="text-align: right; color: #64748b;">${opStock}</td>
        <td style="text-align: right; font-weight: 700; color: ${inQty > 0 ? '#10b981' : '#cbd5e1'};">${inQty > 0 ? '+' + inQty : '—'}</td>
        <td style="text-align: right; font-weight: 700; color: ${outQty > 0 ? '#ef4444' : '#cbd5e1'};">${outQty > 0 ? '-' + outQty : '—'}</td>
        <td style="text-align: right; font-weight: 800; color: ${bal <= 0 ? '#ef4444' : (bal <= (rule?.stockThreshold || 10) ? '#f59e0b' : '#3b82f6')};">${bal}</td>
        <td style="text-align: center; font-size: 9.5px;">${statusBadge}</td>
      </tr>
    `;
  }).join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {
          font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
          font-size: 11px;
          color: #1e293b;
          margin: 0;
          padding: 15px;
          background: #ffffff;
        }
        .report-card {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 12px 16px;
          margin-top: 15px;
          margin-bottom: 18px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .report-title {
          font-size: 15px;
          font-weight: 800;
          color: #0f172a;
          margin: 0;
        }
        .report-sub {
          font-size: 10.5px;
          color: #475569;
          margin-top: 4px;
        }
        .summary-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          margin-bottom: 20px;
        }
        .summary-card {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 10px 14px;
          text-align: center;
        }
        .summary-card span {
          display: block;
          font-size: 9px;
          font-weight: 800;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .summary-card strong {
          display: block;
          font-size: 15px;
          font-weight: 800;
          margin-top: 4px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 20px;
        }
        th {
          background: #0f172a;
          color: #ffffff;
          padding: 7px 8px;
          font-size: 9.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          border: 1px solid #0f172a;
          text-align: left;
        }
        td {
          padding: 6px 8px;
          border: 1px solid #e2e8f0;
          font-size: 10px;
        }
        tr.even {
          background: #f8fafc;
        }
      </style>
    </head>
    <body>
      ${shopInfo.headerHtml}

      <div class="report-card">
        <div>
          <span style="font-size: 9px; font-weight: 800; color: #10b981; text-transform: uppercase; letter-spacing: 0.08em; display: block; margin-bottom: 2px;">Automated Stock Info Digest & Inventory Audit</span>
          <h2 class="report-title">${rule?.name || 'Automated Stock Alert Digest'}</h2>
          <div class="report-sub">
            From Date: <strong>${fromDateStr}</strong> &nbsp; To Date: <strong>${toDateStr}</strong> &nbsp;|&nbsp; Alert Level: <strong>≤ ${rule?.stockThreshold || 10}</strong>
          </div>
        </div>
        <div style="font-size: 10px; color: #64748b; text-align: right; line-height: 1.5;">
          <div>Period: <strong>${fromDateStr}</strong> to <strong>${toDateStr}</strong></div>
          <div>Statement Date: <strong>${statementDate}</strong></div>
        </div>
      </div>

      ${rule?.includeHealthSummary !== false ? `
      <div class="summary-grid">
        <div class="summary-card" style="border-left: 4px solid #3b82f6;">
          <span>Monitored Items</span>
          <strong style="color: #3b82f6">${totalItems}</strong>
        </div>
        <div class="summary-card" style="border-left: 4px solid #10b981;">
          <span>Healthy In-Stock</span>
          <strong style="color: #10b981">${healthyCount}</strong>
        </div>
        <div class="summary-card" style="border-left: 4px solid #f59e0b;">
          <span>Low Stock Alert</span>
          <strong style="color: #f59e0b">${lowCount}</strong>
        </div>
        <div class="summary-card" style="border-left: 4px solid #ef4444;">
          <span>Out of Stock</span>
          <strong style="color: #ef4444">${outCount}</strong>
        </div>
      </div>
      ` : ''}

      <table>
        <thead>
          <tr>
            <th style="width: 35px; text-align: center;">Sr</th>
            <th>Item Name / Description</th>
            <th style="width: 110px;">Brand / Group</th>
            <th style="width: 45px; text-align: center;">Unit</th>
            <th style="text-align: right; width: 65px;">Opening</th>
            <th style="text-align: right; width: 65px;">Inward (+)</th>
            <th style="text-align: right; width: 65px;">Outward (-)</th>
            <th style="text-align: right; width: 75px;">Balance</th>
            <th style="text-align: center; width: 95px;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colSpan="9" style="text-align: center; padding: 20px; color: #64748b;">No matching inventory items found for this rule.</td></tr>'}
        </tbody>
      </table>

      <!-- Universal PDF Footer -->
      <div style="margin-top: 25px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 8.5px; color: #475569; text-align: center; font-family: Helvetica, Arial, sans-serif; font-weight: 600;">
        ${shopInfo.universalPdfFooterText}
      </div>
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A4',
    margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `<div style="font-size: 8px; font-weight: 600; width: 100%; font-family: Helvetica, Arial, sans-serif; color: #475569; padding-left: 20px; padding-right: 20px; display: flex; justify-content: space-between;"><span>${shopInfo.universalPdfFooterText}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    printBackground: true
  }, { waitUntil: 'networkidle0', timeout: 30000 });

  const tempDir = require('os').tmpdir();
  const cleanRuleName = String(rule?.name || 'Stock_Alert').replace(/[^a-zA-Z0-9]/g, '_');
  const tmpPath = path.join(tempDir, `stock_digest_${cleanRuleName}_${Date.now()}.pdf`);
  try {
    fs.writeFileSync(tmpPath, pdfBuffer);
  } catch (wErr) {
    console.warn('[Consolidated Stock PDF] Notice writing tmpPath:', wErr.message);
  }

  return {
    pdfBuffer,
    pdfPath: tmpPath,
    tmpPath,
    totalItems,
    lowCount,
    outCount,
    healthyCount
  };
}

async function generatePartyLedgerPdf(partyName, mobileNo, address, ledgerData, totals, aadharNo = '') {
  const shopInfo = await getShopHeaderInfo();
  const fmtCurrency = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(v || 0);
  const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const formatMobileNo = (mob) => {
    if (!mob) return '—';
    const clean = mob.toString().replace(/[^0-9]/g, '');
    if (clean.length === 10) return `${clean.slice(0, 5)} ${clean.slice(5)}`;
    return mob;
  };

  const formatAadharNo = (num) => {
    if (!num) return '';
    const clean = num.toString().replace(/[^0-9]/g, '');
    if (clean.length === 12) return `${clean.slice(0, 4)} ${clean.slice(4, 8)} ${clean.slice(8, 12)}`;
    return num;
  };

  const displayAadhar = formatAadharNo(aadharNo);

  const rawLedger = (ledgerData || []).filter(r => r.type !== 'OPENING_BALANCE');
  const opEntry = (ledgerData || []).find(r => r.type === 'OPENING_BALANCE');
  let openingBal = totals?.openingBalance !== undefined && totals?.openingBalance !== null && !isNaN(Number(totals.openingBalance))
    ? Number(totals.openingBalance)
    : (opEntry && !isNaN(Number(opEntry.balance ?? opEntry.runningBalance)) ? Number(opEntry.balance ?? opEntry.runningBalance) : 0);
  const openingBalDate = opEntry?.date || (rawLedger.length > 0 ? rawLedger[0].date : new Date());

  // Compute running balance for each row.
  // Checks runningBalance, balance, or falls back to accumulating from opening balance.
  let runningBal = openingBal;
  const rowsWithBalance = rawLedger.map(row => {
    let rowRunBal = null;
    if (row.runningBalance !== undefined && row.runningBalance !== null && !isNaN(Number(row.runningBalance))) {
      rowRunBal = Number(row.runningBalance);
    } else if (row.balance !== undefined && row.balance !== null && !isNaN(Number(row.balance))) {
      rowRunBal = Number(row.balance);
    }

    if (rowRunBal !== null) {
      runningBal = rowRunBal;
    } else {
      runningBal += (Number(row.debit) || 0) - (Number(row.credit) || 0);
    }

    return { ...row, _runningBal: Math.round(runningBal * 100) / 100 };
  });

  const fmtBalance = (bal) => {
    const num = Number(bal) || 0;
    const abs = Math.abs(num);
    const label = num > 0 ? 'Dr' : (num < 0 ? 'Cr' : '');
    const formatted = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(abs);
    return `₹${formatted}${label ? ' <span style="font-size:8px;font-weight:800;padding:1px 3px;border-radius:3px;background:' + (num > 0 ? 'rgba(239,68,68,0.12);color:#dc2626' : 'rgba(16,185,129,0.12);color:#059669') + ';">' + label + '</span>' : ''}`;
  };

  const openingRowHtml = (opEntry || openingBal !== 0) ? `
    <tr style="background: #f1f5f9; font-weight: 600;">
      <td style="text-align: center; white-space: nowrap;">${fmtDate(openingBalDate)}</td>
      <td style="font-weight: 600; color: #475569;">—</td>
      <td style="color: #2563eb; font-weight: 700;">OPENING BALANCE</td>
      <td style="text-align: right; color: #ef4444; font-weight: 600; white-space: nowrap;">${openingBal > 0 ? fmtCurrency(openingBal) : '—'}</td>
      <td style="text-align: right; color: #10b981; font-weight: 600; white-space: nowrap;">${openingBal < 0 ? fmtCurrency(Math.abs(openingBal)) : '—'}</td>
      <td style="text-align: right; color: ${openingBal > 0 ? '#ef4444' : (openingBal < 0 ? '#059669' : '#0f172a')}; font-weight: 700; white-space: nowrap;">${fmtBalance(openingBal)}</td>
    </tr>
  ` : '';

  let rowsHtml = '';
  if (rowsWithBalance.length > 0) {
    rowsHtml = openingRowHtml + rowsWithBalance.map((row, idx) => {
      const runBal = row._runningBal;
      const balColor = runBal > 0 ? '#ef4444' : (runBal < 0 ? '#059669' : '#0f172a');
      return `
      <tr class="${idx % 2 === 0 ? '' : 'even'}">
        <td style="text-align: center; white-space: nowrap;">${fmtDate(row.date)}</td>
        <td style="font-weight: 600; color: #0f172a;">${row.vchNo || '—'}</td>
        <td style="color: #475569; font-weight: 600;">${row.type}</td>
        <td style="text-align: right; color: #ef4444; font-weight: 600; white-space: nowrap;">${Number(row.debit) > 0 ? fmtCurrency(row.debit) : '—'}</td>
        <td style="text-align: right; color: #10b981; font-weight: 600; white-space: nowrap;">${Number(row.credit) > 0 ? fmtCurrency(row.credit) : '—'}</td>
        <td style="text-align: right; color: ${balColor}; font-weight: 700; white-space: nowrap;">${fmtBalance(runBal)}</td>
      </tr>
    `;
    }).join('');
  } else if (openingRowHtml) {
    rowsHtml = openingRowHtml;
  } else {
    rowsHtml = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 25px 15px; color: #64748b; font-style: italic;">
          No ledger transactions recorded for this account in the selected period.
        </td>
      </tr>
    `;
  }

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; color: #1e293b; margin: 0; padding: 15px; }
        .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #e2e8f0; padding-bottom: 15px; }
        .party-info { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
        .party-name { font-size: 16px; font-weight: 800; color: #0f172a; margin: 0; }
        .party-sub { font-size: 11px; color: #64748b; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th { background: #0f172a; color: #ffffff; padding: 8px 10px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #0f172a; }
        td { padding: 7px 10px; border: 1px solid #e2e8f0; font-size: 10.5px; }
        tr.even { background: #f8fafc; }
        .summary { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; text-align: center; }
        .summary div span { display: block; font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.05em; }
        .summary div strong { display: block; font-size: 15px; font-weight: 800; margin-top: 4px; }
      </style>
    </head>
    <body>
      ${shopInfo.headerHtml}
      
      <div class="party-info">
        <div>
          <span style="font-size: 9px; font-weight: 800; color: #3b82f6; text-transform: uppercase; letter-spacing: 0.08em; display: block; margin-bottom: 2px;">Party Statement & Account Ledger</span>
          <h2 class="party-name">${partyName}</h2>
          <div class="party-sub">
            Mobile: <strong>${formatMobileNo(mobileNo)}</strong> | Address: <strong>${address || '—'}</strong>
            ${displayAadhar ? ` | Aadhaar: <strong style="color: #0f172a; font-family: monospace;">${displayAadhar}</strong>` : ''}
          </div>
        </div>
        <div style="font-size: 10px; color: #64748b; text-align: right;">
          Statement Date: <strong>${fmtDate(new Date())}</strong>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width: 82px; text-align: center;">Date</th>
            <th style="width: 90px;">Voucher No</th>
            <th style="width: 80px;">Type</th>
            <th style="text-align: right; width: 110px;">Debit (₹)</th>
            <th style="text-align: right; width: 110px;">Credit (₹)</th>
            <th style="text-align: right; width: 120px;">Running Balance (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      
      <div class="summary">
        <div style="border-left: 4px solid #8b5cf6; padding: 4px 8px;">
          <span>Opening Balance</span>
          <strong style="color: #8b5cf6">
            ${fmtCurrency(Math.abs(openingBal))} ${openingBal > 0 ? 'Dr' : (openingBal < 0 ? 'Cr' : '')}
          </strong>
        </div>
        <div style="border-left: 4px solid #ef4444; padding: 4px 8px;">
          <span>Total Debit (Dr)</span>
          <strong style="color: #ef4444">${fmtCurrency(totals.totalDebit)}</strong>
        </div>
        <div style="border-left: 4px solid #10b981; padding: 4px 8px;">
          <span>Total Credit (Cr)</span>
          <strong style="color: #10b981">${fmtCurrency(totals.totalCredit)}</strong>
        </div>
        <div style="border-left: 4px solid #3b82f6; padding: 4px 8px;">
          <span>Closing Balance</span>
          <strong style="color: ${totals.closingBalance > 0 ? '#ef4444' : (totals.closingBalance < 0 ? '#10b981' : '#0f172a')}">
            ${fmtCurrency(Math.abs(totals.closingBalance))} ${totals.closingBalance > 0 ? 'Dr' : (totals.closingBalance < 0 ? 'Cr' : '')}
          </strong>
        </div>
      </div>

      <!-- Universal PDF Footer -->
      <div style="margin-top: 25px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 8.5px; color: #475569; text-align: center; font-family: Helvetica, Arial, sans-serif; font-weight: 600;">
        ${shopInfo.universalPdfFooterText}
      </div>
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A4',
    margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
    displayHeaderFooter: true,
    headerTemplate: `<div></div>`,
    footerTemplate: `<div style="font-size: 8px; font-weight: 600; width: 100%; font-family: Helvetica, Arial, sans-serif; color: #475569; padding-left: 20px; padding-right: 20px; display: flex; justify-content: space-between;"><span>${shopInfo.universalPdfFooterText}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    printBackground: true
  }, { waitUntil: ['domcontentloaded', 'networkidle0'], timeout: 15000 });

  if (!pdfBuffer || pdfBuffer.length === 0) {
    throw new Error('Generated PDF buffer is empty or missing.');
  }

  return { pdfBuffer };
}

async function generateGovernmentReportPdf(rows, totals, filters = {}) {
  const shopInfo = await getShopHeaderInfo();
  const fmt = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);

  const ITEMS_PER_PAGE_FIRST = 15;
  const ITEMS_PER_PAGE_SUBSEQUENT = 18;

  const pages = [];
  let remaining = [...(rows || [])];
  let pageNum = 1;

  let runningOpening = 0;
  let runningPurchase = 0;
  let runningSale = 0;
  let runningClosing = 0;

  while (remaining.length > 0) {
    const limit = pageNum === 1 ? ITEMS_PER_PAGE_FIRST : ITEMS_PER_PAGE_SUBSEQUENT;
    const chunk = remaining.slice(0, limit);
    remaining = remaining.slice(limit);

    const isFirstPage = pageNum === 1;
    const isLastPage = remaining.length === 0;

    const broughtForward = {
      opening: runningOpening,
      purchase: runningPurchase,
      sale: runningSale,
      closing: runningClosing
    };

    chunk.forEach(r => {
      runningOpening += Number(r.openingBalance || 0);
      runningPurchase += Number(r.purchaseQty || 0);
      runningSale += Number(r.saleQty || 0);
      runningClosing += Number(r.closingBal || 0);
    });

    const carriedForward = {
      opening: runningOpening,
      purchase: runningPurchase,
      sale: runningSale,
      closing: runningClosing
    };

    pages.push({
      pageNum,
      chunk,
      isFirstPage,
      isLastPage,
      broughtForward,
      carriedForward
    });

    pageNum++;
  }

  const totalPagesCount = pages.length || 1;

  const pagesHtml = pages.map(p => `
    <div class="pdf-page" style="${p.isLastPage ? '' : 'page-break-after: always;'}">
      <!-- SHOP DETAILS & DATE -->
      ${buildUnifiedHeaderHtml(shopInfo, { compact: false, docTitle: 'GOVERNMENT STOCK REGISTER', docSub: `PAGE ${p.pageNum} OF ${totalPagesCount}` })}
      <div style="display: flex; justify-content: space-between; align-items: center; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; padding: 4px 8px; margin-bottom: 6px; font-size: 9.5px; font-weight: 700; color: #0f172a;">
        <span>PERIOD: <strong>${filters.startDate ? filters.startDate : '01-04-2025'} TO ${filters.endDate ? filters.endDate : new Date().toLocaleDateString('en-IN')}</strong></span>
        <span>REGISTER TYPE: <strong>COMPREHENSIVE STOCK MOVEMENT</strong></span>
      </div>

      <!-- DATA TABLE WITH CARRY FORWARD -->
      <table>
        <thead>
          <tr>
            <th style="width: 50px; text-align: center;">SR NO</th>
            <th style="text-align: left;">ITEM NAME</th>
            <th style="text-align: left; width: 140px;">MANUFACTURER</th>
            <th style="text-align: right; width: 110px;">OPENING BALANCE</th>
            <th style="text-align: right; width: 110px;">PURCHASE</th>
            <th style="text-align: right; width: 110px;">SALE</th>
            <th style="text-align: right; width: 120px;">CLOSING</th>
          </tr>
        </thead>
        <tbody>
          ${!p.isFirstPage ? `
            <tr style="background: #e2e8f0; font-weight: 800;">
              <td colSpan="3" style="border: 1.5px solid #000; text-align: left; text-transform: uppercase;">BROUGHT FORWARD FROM PAGE ${p.pageNum - 1}</td>
              <td style="border: 1.5px solid #000; text-align: right; color: #4c1d95;">${fmt(p.broughtForward.opening)}</td>
              <td style="border: 1.5px solid #000; text-align: right; color: #15803d;">+${fmt(p.broughtForward.purchase)}</td>
              <td style="border: 1.5px solid #000; text-align: right; color: #b91c1c;">-${fmt(p.broughtForward.sale)}</td>
              <td style="border: 1.5px solid #000; text-align: right; color: #1e40af;">${fmt(p.broughtForward.closing)}</td>
            </tr>
          ` : ''}

          ${p.chunk.map(r => `
            <tr>
              <td style="text-align: center; border: 1px solid #000; font-weight: 600;">${r.srNo}</td>
              <td style="border: 1px solid #000; font-weight: 700;">${r.itemName}</td>
              <td style="border: 1px solid #000;">${r.mfg || '—'}</td>
              <td style="text-align: right; border: 1px solid #000; font-weight: 600; color: #4c1d95;">${fmt(r.openingBalance)}</td>
              <td style="text-align: right; border: 1px solid #000; font-weight: 600; color: #15803d;">${r.purchaseQty > 0 ? '+' + fmt(r.purchaseQty) : '—'}</td>
              <td style="text-align: right; border: 1px solid #000; font-weight: 600; color: #b91c1c;">${r.saleQty > 0 ? '-' + fmt(r.saleQty) : '—'}</td>
              <td style="text-align: right; border: 1px solid #000; font-weight: 800; color: #1e40af;">${fmt(r.closingBal)}</td>
            </tr>
          `).join('')}

          ${!p.isLastPage ? `
            <tr style="background: #f1f5f9; font-weight: 800;">
              <td colSpan="3" style="border: 2px solid #000; text-align: left; text-transform: uppercase;">CARRIED FORWARD TO PAGE ${p.pageNum + 1}</td>
              <td style="border: 2px solid #000; text-align: right; color: #4c1d95;">${fmt(p.carriedForward.opening)}</td>
              <td style="border: 2px solid #000; text-align: right; color: #15803d;">+${fmt(p.carriedForward.purchase)}</td>
              <td style="border: 2px solid #000; text-align: right; color: #b91c1c;">-${fmt(p.carriedForward.sale)}</td>
              <td style="border: 2px solid #000; text-align: right; color: #1e40af;">${fmt(p.carriedForward.closing)}</td>
            </tr>
          ` : ''}
        </tbody>

        ${p.isLastPage && totals ? `
          <tfoot>
            <tr style="background: #e2e8f0;">
              <td colSpan="3" style="text-align: left; text-transform: uppercase; font-weight: 900; border: 2px solid #000;">TOTAL REPORT SUMMARY</td>
              <td style="text-align: right; color: #4c1d95; font-weight: 900; border: 2px solid #000;">${fmt(totals.totalOpening)}</td>
              <td style="text-align: right; color: #15803d; font-weight: 900; border: 2px solid #000;">+${fmt(totals.totalPurchase)}</td>
              <td style="text-align: right; color: #b91c1c; font-weight: 900; border: 2px solid #000;">-${fmt(totals.totalSale)}</td>
              <td style="text-align: right; color: #1e40af; font-weight: 900; border: 2px solid #000;">${fmt(totals.totalClosing)}</td>
            </tr>
          </tfoot>
        ` : ''}
      </table>
    </div>
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Government Statutory Stock Register</title>
      <style>
        @page {
          size: A4 landscape;
          margin: 10mm 10mm 12mm 10mm;
        }
        body {
          font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 0;
          font-size: 11px;
        }
        .shop-box {
          border: 2px solid #0f172a;
          padding: 8px 12px;
          text-align: center;
          margin-bottom: 8px;
          background: #f8fafc;
        }
        .shop-name {
          font-size: 18px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #020617;
          margin: 0 0 3px 0;
        }
        .shop-sub {
          font-size: 11px;
          color: #334155;
          margin: 2px 0;
        }
        .shop-contacts {
          font-size: 11px;
          font-weight: 700;
          color: #1e293b;
          margin-top: 4px;
        }
        .shop-date {
          font-size: 11px;
          font-weight: 800;
          color: #0f172a;
          margin-top: 6px;
          border-top: 1px solid #cbd5e1;
          padding-top: 4px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 4px;
        }
        th {
          border: 1px solid #000;
          background: #cbd5e1;
          color: #0f172a;
          padding: 6px 6px;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        td {
          padding: 5px 6px;
          font-size: 10px;
        }
        tfoot tr {
          background: #f1f5f9;
        }
        tfoot td {
          font-weight: 900;
          font-size: 11px;
          border: 2px solid #000 !important;
          padding: 7px 6px;
        }
      </style>
    </head>
    <body>
      ${pagesHtml}
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A4',
    landscape: true,
    margin: { top: '10mm', bottom: '14mm', left: '10mm', right: '10mm' },
    displayHeaderFooter: true,
    headerTemplate: `<div></div>`,
    footerTemplate: `<div style="font-size: 8px; font-weight: 600; width: 100%; font-family: Helvetica, Arial, sans-serif; color: #334155; padding-left: 25px; padding-right: 25px; display: flex; justify-content: space-between; align-items: center;"><span>${shopInfo.universalPdfFooterText}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    printBackground: true
  }, { waitUntil: 'networkidle0', timeout: 30000 });

  return { pdfBuffer };
}

/**
 * Converts numeric amount to Indian Currency Words
 */
function convertNumberToWords(amount) {
  const num = Math.floor(Math.abs(Number(amount) || 0));
  if (num === 0) return 'Zero Rupees Only';

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertBelowThousand(n) {
    let str = '';
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      str += ones[n] + ' ';
    }
    return str.trim();
  }

  let crore = Math.floor(num / 10000000);
  let remainder = num % 10000000;
  let lakh = Math.floor(remainder / 100000);
  remainder %= 100000;
  let thousand = Math.floor(remainder / 1000);
  remainder %= 1000;

  let result = '';
  if (crore > 0) result += convertBelowThousand(crore) + ' Crore ';
  if (lakh > 0) result += convertBelowThousand(lakh) + ' Lakh ';
  if (thousand > 0) result += convertBelowThousand(thousand) + ' Thousand ';
  if (remainder > 0) result += convertBelowThousand(remainder) + ' ';

  const paise = Math.round((Math.abs(Number(amount) || 0) - num) * 100);
  let paiseStr = '';
  if (paise > 0) {
    paiseStr = ' and ' + convertBelowThousand(paise) + ' Paise';
  }

  return (result.trim() + paiseStr + ' Rupees Only').trim();
}

/**
 * Generates an official, high-definition branded Payment Receipt PDF
 */
async function generatePaymentReceiptPdf({
  partyName,
  phone,
  address,
  village,
  receiptNo,
  date,
  amount,
  paymentMode = 'Cash',
  refNo = '',
  refBillNo = '',
  refBillDate = '',
  refBillAmount = null,
  narration = '',
  instType = '',
  instNo = '',
  shortNarration = '',
  longNarration = '',
  previousBalance,
  closingBalance,
  passbookUrl
}) {
  const shopInfo = await getShopHeaderInfo();

  const formattedAmount = Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amountInWords = convertNumberToWords(amount);

  let qrCodeDataUrl = '';
  if (passbookUrl) {
    try {
      qrCodeDataUrl = await QRCode.toDataURL(passbookUrl, { margin: 1, width: 140 });
    } catch { }
  }

  const prevBalNum = previousBalance !== undefined && previousBalance !== null ? Number(previousBalance) : null;
  const closeBalNum = closingBalance !== undefined && closingBalance !== null ? Number(closingBalance) : null;

  const activeInstType = instType || paymentMode || 'Cash';
  const activeInstNo = instNo || refNo || '';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Payment Receipt - ${receiptNo || 'RCP'}</title>
      <style>
        @page {
          size: A5 landscape;
          margin: 6mm;
        }
        * {
          box-sizing: border-box;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        }
        body {
          margin: 0;
          padding: 0;
          color: #0f172a;
          background: #ffffff;
        }
        .receipt-card {
          border: 2px solid #059669;
          border-radius: 12px;
          padding: 14px 18px;
          background: #ffffff;
          position: relative;
        }
        .watermark {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-25deg);
          font-size: 55px;
          font-weight: 900;
          color: rgba(5, 150, 105, 0.04);
          pointer-events: none;
          text-transform: uppercase;
          letter-spacing: 6px;
          white-space: nowrap;
          z-index: 0;
        }
        .header-section {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid #e2e8f0;
          padding-bottom: 8px;
          position: relative;
          z-index: 1;
        }
        .shop-title {
          font-size: 17px;
          font-weight: 900;
          color: #065f46;
          text-transform: uppercase;
          margin: 0 0 2px 0;
          letter-spacing: 0.5px;
        }
        .shop-sub {
          font-size: 9.5px;
          color: #475569;
          line-height: 1.35;
        }
        .receipt-badge {
          background: linear-gradient(135deg, #059669 0%, #047857 100%);
          color: #ffffff;
          padding: 6px 14px;
          border-radius: 8px;
          text-align: center;
          box-shadow: 0 2px 6px rgba(5, 150, 105, 0.25);
        }
        .receipt-badge-title {
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 1px;
        }
        .receipt-badge-sub {
          font-size: 9px;
          opacity: 0.9;
        }
        .meta-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          margin: 10px 0;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 8px 12px;
          position: relative;
          z-index: 1;
        }
        .meta-col {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .meta-row {
          font-size: 10.5px;
          display: flex;
          gap: 6px;
        }
        .meta-label {
          color: #64748b;
          font-weight: 600;
          min-width: 85px;
        }
        .meta-val {
          color: #0f172a;
          font-weight: 800;
        }
        .amount-banner {
          background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
          border: 1.5px solid #10b981;
          border-radius: 8px;
          padding: 8px 14px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin: 10px 0;
          position: relative;
          z-index: 1;
        }
        .amount-text-label {
          font-size: 10.5px;
          font-weight: 700;
          color: #065f46;
        }
        .amount-words {
          font-size: 10px;
          color: #047857;
          font-style: italic;
          margin-top: 2px;
        }
        .amount-digit {
          font-size: 20px;
          font-weight: 900;
          color: #065f46;
          white-space: nowrap;
        }
        .statement-table {
          width: 100%;
          border-collapse: collapse;
          margin: 8px 0;
          font-size: 10px;
          position: relative;
          z-index: 1;
        }
        .statement-table th {
          background: #f1f5f9;
          color: #334155;
          font-weight: 700;
          text-align: left;
          padding: 6px 8px;
          border: 1px solid #cbd5e1;
        }
        .statement-table th.num-col {
          text-align: right;
          width: 125px;
        }
        .statement-table td {
          padding: 6px 8px;
          border: 1px solid #e2e8f0;
          color: #0f172a;
        }
        .statement-table td.num-col {
          text-align: right;
          font-weight: 700;
        }
        .footer-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          margin-top: 10px;
          padding-top: 8px;
          border-top: 1px dashed #cbd5e1;
          position: relative;
          z-index: 1;
        }
        .qr-block {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .qr-text {
          font-size: 8.5px;
          color: #64748b;
          line-height: 1.35;
          max-width: 160px;
        }
        .sign-block {
          text-align: center;
        }
        .sign-line {
          width: 140px;
          border-top: 1px solid #64748b;
          margin-bottom: 3px;
        }
        .sign-title {
          font-size: 9.5px;
          font-weight: 700;
          color: #334155;
        }
      </style>
    </head>
    <body>
      <div class="receipt-card">
        <div class="watermark">PAYMENT RECEIVED</div>

        ${buildUnifiedHeaderHtml(shopInfo, { compact: true, docTitle: 'PAYMENT RECEIPT', docSub: 'OFFICIAL ACKNOWLEDGEMENT' })}

        <div class="meta-grid">
          <div class="meta-col">
            <div class="meta-row">
              <span class="meta-label">Receipt No:</span>
              <span class="meta-val">${receiptNo || 'RCP-' + Date.now().toString().slice(-6)}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Receipt Date:</span>
              <span class="meta-val">${date || new Date().toLocaleDateString('en-IN')}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Payment Mode:</span>
              <span class="meta-val" style="color: #059669;">${activeInstType}${activeInstNo ? ` (${activeInstNo})` : ''}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Outstanding Bal:</span>
              <span class="meta-val" style="color: ${closeBalNum !== null && closeBalNum <= 0 ? '#059669' : '#b91c1c'}; font-weight: 800;">
                ${closeBalNum !== null ? `₹ ${closeBalNum <= 0 ? '0.00 (Fully Cleared)' : closeBalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
              </span>
            </div>
          </div>
          <div class="meta-col">
            <div class="meta-row">
              <span class="meta-label">Received From:</span>
              <span class="meta-val">${partyName || 'Valued Customer'}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Mobile No:</span>
              <span class="meta-val">${phone || '—'}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Address / Town:</span>
              <span class="meta-val">${village || address || 'Soundad'}</span>
            </div>
          </div>
        </div>

        <div class="amount-banner">
          <div>
            <div class="amount-text-label">Total Amount Received:</div>
            <div class="amount-words">₹ ${amountInWords}</div>
          </div>
          <div class="amount-digit">₹ ${formattedAmount}</div>
        </div>

        ${refBillNo ? `
          <div style="background: #f0fdf4; border: 1px dashed #10b981; border-radius: 6px; padding: 5px 10px; margin: 5px 0; display: flex; justify-content: space-between; align-items: center; font-size: 10px; position: relative; z-index: 1;">
            <div>
              <span style="font-weight: 700; color: #065f46;">🧾 Reference Bill / Invoice:</span>
              <span style="font-weight: 800; color: #0f172a; margin-left: 5px;">${refBillNo}</span>
              ${refBillDate ? `<span style="color: #64748b; margin-left: 8px;">(Date: <strong>${refBillDate}</strong>)</span>` : ''}
            </div>
            ${refBillAmount ? `
              <div>
                <span style="color: #64748b;">Adjusted Amount:</span>
                <span style="font-weight: 800; color: #065f46; margin-left: 4px;">₹ ${Number(refBillAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <table class="statement-table">
          <thead>
            <tr>
              <th>Settlement Particulars</th>
              <th class="num-col">Previous Due (₹)</th>
              <th class="num-col">Amount Received (₹)</th>
              <th class="num-col">Outstanding Balance (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Payment Received (${activeInstType})</strong>
                ${activeInstNo ? `<div style="font-size: 8.5px; color: #475569; margin-top: 1px;">Instrument / Ref No: <strong style="font-family: monospace;">${activeInstNo}</strong></div>` : ''}
                ${shortNarration ? `<div style="font-size: 8.5px; color: #0284c7; margin-top: 2px;"><strong>Note:</strong> ${shortNarration}</div>` : ''}
                ${longNarration ? `<div style="font-size: 8.5px; color: #334155; margin-top: 2px; white-space: pre-wrap;">${longNarration}</div>` : ''}
                ${(!shortNarration && !longNarration && narration) ? `<div style="font-size: 8.5px; color: #64748b; margin-top: 1px;">${narration}</div>` : ''}
              </td>
              <td class="num-col">
                ${prevBalNum !== null ? `₹ ${prevBalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
              </td>
              <td class="num-col" style="color: #059669;">
                ₹ ${formattedAmount}
              </td>
              <td class="num-col" style="color: ${closeBalNum !== null && closeBalNum <= 0 ? '#059669' : '#b91c1c'}; font-size: 11px; font-weight: 800;">
                ${closeBalNum !== null ? `₹ ${closeBalNum <= 0 ? '0.00' : closeBalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
              </td>
            </tr>
            <tr style="background: #f8fafc; font-size: 9.5px;">
              <td colspan="3" style="text-align: right; font-weight: 700; color: #475569;">
                Account Settlement Status:
              </td>
              <td class="num-col">
                ${closeBalNum !== null && closeBalNum <= 0
      ? '<span style="background: #dcfce7; color: #059669; padding: 2px 6px; border-radius: 4px; font-weight: 800;">Fully Cleared ✅</span>'
      : (closeBalNum !== null
        ? '<span style="background: #fee2e2; color: #b91c1c; padding: 2px 6px; border-radius: 4px; font-weight: 800;">Balance Pending</span>'
        : '<span style="color: #64748b;">Recorded</span>')}
              </td>
            </tr>
          </tbody>
        </table>

        <div class="footer-section">
          <div class="qr-block">
            ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" style="width: 50px; height: 50px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 2px;" />` : ''}
            <div class="qr-text">
              <strong>Digital Customer Passbook</strong><br/>
              Scan QR code to view account ledger, invoices, and payment receipts online.
            </div>
          </div>

          <div class="sign-block">
            <div style="font-size: 8.5px; color: #64748b; margin-bottom: 22px;">For <strong>${shopInfo.shopName}</strong></div>
            <div class="sign-line"></div>
            <div class="sign-title">Authorized Signatory</div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A5',
    landscape: true,
    margin: { top: '6mm', bottom: '6mm', left: '6mm', right: '6mm' },
    printBackground: true
  }, { waitUntil: 'networkidle0', timeout: 30000 });

  return { pdfBuffer };
}

/**
 * Generates an official, high-definition Supplier Payment Advice PDF (A5 Landscape)
 * Formatted with Shop info, GSTIN, Supplier Details, Bank/UTR references, and Ledger Reconciliation
 */
async function generateSupplierPaymentAdvicePdf({
  supplierName,
  phone = '',
  address = '',
  gstin = '',
  voucherNo = 'PMT',
  date,
  amount,
  paymentMode = 'Bank Transfer',
  bankName = '',
  refNo = '',
  refBillNo = '',
  refBillDate = '',
  refBillAmount = null,
  narration = '',
  previousBalance = null,
  closingBalance = null
}) {
  const shopInfo = await getShopHeaderInfo();
  const numAmount = parseFloat(String(amount || 0).replace(/,/g, '')) || 0;
  const formattedAmount = numAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amountInWords = convertNumberToWords(numAmount);
  const formattedDate = date || new Date().toLocaleDateString('en-IN');

  const prevBalNum = previousBalance !== null && previousBalance !== undefined && !isNaN(previousBalance)
    ? parseFloat(previousBalance)
    : null;
  const closeBalNum = closingBalance !== null && closingBalance !== undefined && !isNaN(closingBalance)
    ? parseFloat(closingBalance)
    : (prevBalNum !== null ? Math.max(0, prevBalNum - numAmount) : 0);

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Supplier Payment Advice - ${voucherNo}</title>
      <style>
        @page {
          size: A5 landscape;
          margin: 0;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          margin: 0;
          padding: 8mm;
          background: #ffffff;
          color: #0f172a;
        }
        .advice-card {
          border: 1.5px solid #2563eb;
          border-radius: 10px;
          padding: 12px 16px;
          position: relative;
          background: #ffffff;
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .watermark {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-18deg);
          font-size: 58px;
          font-weight: 900;
          color: rgba(37, 99, 235, 0.045);
          letter-spacing: 0.15em;
          text-transform: uppercase;
          pointer-events: none;
          z-index: 0;
          white-space: nowrap;
        }
        .header-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2px solid #2563eb;
          padding-bottom: 8px;
          position: relative;
          z-index: 1;
        }
        .shop-title {
          font-size: 18px;
          font-weight: 900;
          color: #1e3a8a;
          margin: 0 0 2px 0;
          text-transform: uppercase;
          letter-spacing: 0.02em;
        }
        .shop-sub {
          font-size: 9.5px;
          color: #475569;
          line-height: 1.35;
        }
        .advice-badge {
          background: #1e3a8a;
          color: #ffffff;
          padding: 5px 14px;
          border-radius: 6px;
          text-align: right;
          box-shadow: 0 2px 4px rgba(30, 58, 138, 0.2);
        }
        .advice-badge-title {
          font-size: 11.5px;
          font-weight: 800;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }
        .advice-badge-sub {
          font-size: 8.5px;
          color: #bfdbfe;
          font-weight: 600;
        }
        .meta-grid {
          display: grid;
          grid-template-columns: 1.2fr 1fr;
          gap: 12px;
          margin: 8px 0;
          font-size: 10.5px;
          position: relative;
          z-index: 1;
        }
        .meta-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          padding: 7px 10px;
        }
        .meta-title {
          font-size: 8.5px;
          font-weight: 800;
          color: #2563eb;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          margin-bottom: 4px;
          border-bottom: 1px solid #e2e8f0;
          padding-bottom: 2px;
        }
        .meta-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 2px;
        }
        .meta-label {
          color: #64748b;
          font-weight: 500;
        }
        .meta-value {
          font-weight: 700;
          color: #0f172a;
          text-align: right;
        }
        .amount-banner {
          background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
          border: 1.5px solid #2563eb;
          border-radius: 8px;
          padding: 7px 14px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin: 6px 0;
          position: relative;
          z-index: 1;
        }
        .amount-text-label {
          font-size: 10px;
          font-weight: 700;
          color: #1e3a8a;
        }
        .amount-words {
          font-size: 9.5px;
          color: #1d4ed8;
          font-style: italic;
          margin-top: 2px;
        }
        .amount-digit {
          font-size: 19px;
          font-weight: 900;
          color: #1e3a8a;
          white-space: nowrap;
        }
        .statement-table {
          width: 100%;
          border-collapse: collapse;
          margin: 6px 0;
          font-size: 10px;
          position: relative;
          z-index: 1;
        }
        .statement-table th {
          background: #f1f5f9;
          color: #334155;
          font-weight: 700;
          text-align: left;
          padding: 4px 8px;
          border: 1px solid #cbd5e1;
        }
        .statement-table td {
          padding: 4px 8px;
          border: 1px solid #e2e8f0;
          color: #0f172a;
        }
        .footer-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          margin-top: 6px;
          padding-top: 6px;
          border-top: 1px dashed #cbd5e1;
          position: relative;
          z-index: 1;
        }
        .notes-block {
          font-size: 8.5px;
          color: #64748b;
          line-height: 1.35;
          max-width: 320px;
        }
        .sign-block {
          text-align: center;
        }
        .sign-line {
          width: 130px;
          border-top: 1px solid #64748b;
          margin-bottom: 2px;
        }
        .sign-title {
          font-size: 9px;
          font-weight: 700;
          color: #334155;
        }
      </style>
    </head>
    <body>
      <div class="advice-card">
        <div class="watermark">PAYMENT SETTLED</div>

        ${buildUnifiedHeaderHtml(shopInfo, { compact: true, docTitle: 'PAYMENT ADVICE', docSub: 'SUPPLIER REMITTANCE' })}

        <div class="meta-grid">
          <div class="meta-box">
            <div class="meta-title">Supplier Information</div>
            <div class="meta-row">
              <span class="meta-label">Supplier Name / M/s:</span>
              <span class="meta-value">${supplierName || 'Valued Supplier'}</span>
            </div>
            ${address ? `
              <div class="meta-row">
                <span class="meta-label">Address:</span>
                <span class="meta-value">${address}</span>
              </div>
            ` : ''}
            ${gstin ? `
              <div class="meta-row">
                <span class="meta-label">GSTIN:</span>
                <span class="meta-value">${gstin}</span>
              </div>
            ` : ''}
            ${phone ? `
              <div class="meta-row">
                <span class="meta-label">Phone No:</span>
                <span class="meta-value">${phone}</span>
              </div>
            ` : ''}
          </div>

          <div class="meta-box">
            <div class="meta-title">Payment Particulars</div>
            <div class="meta-row">
              <span class="meta-label">Voucher / Advice No:</span>
              <span class="meta-value">${voucherNo}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Payment Date:</span>
              <span class="meta-value">${formattedDate}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Payment Mode:</span>
              <span class="meta-value">${paymentMode}</span>
            </div>
            ${refNo ? `
              <div class="meta-row">
                <span class="meta-label">UTR / Ref No:</span>
                <span class="meta-value">${refNo}</span>
              </div>
            ` : ''}
          </div>
        </div>

        <div class="amount-banner">
          <div>
            <div class="amount-text-label">Total Amount Paid / Disbursed:</div>
            <div class="amount-words">In Words: ${amountInWords}</div>
          </div>
          <div class="amount-digit">₹ ${formattedAmount}</div>
        </div>

        ${refBillNo ? `
          <div style="background: #eff6ff; border: 1px dashed #2563eb; border-radius: 6px; padding: 5px 10px; margin: 5px 0; display: flex; justify-content: space-between; align-items: center; font-size: 10px; position: relative; z-index: 1;">
            <div>
              <span style="font-weight: 700; color: #1e3a8a;">Reference Bill / Inward Invoice:</span>
              <span style="font-weight: 800; color: #0f172a; margin-left: 6px;">${refBillNo}</span>
              ${refBillDate ? `<span style="color: #64748b; margin-left: 8px;">(Date: <strong>${refBillDate}</strong>)</span>` : ''}
            </div>
            ${refBillAmount ? `
              <div>
                <span style="color: #64748b;">Adjusted Amount:</span>
                <span style="font-weight: 800; color: #1e3a8a; margin-left: 4px;">₹ ${Number(refBillAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <div class="footer-section">
          <div class="notes-block">
            <strong>Narration / Remarks:</strong> ${narration || 'Payment processed as per invoice settlement.'}<br/>
            <em>This is a computer-generated Payment Advice Slip issued by ${shopInfo.shopName}.</em>
          </div>

          <div class="sign-block">
            <div style="font-size: 8px; color: #64748b; margin-bottom: 18px;">For <strong>${shopInfo.shopName}</strong></div>
            <div class="sign-line"></div>
            <div class="sign-title">Authorized Signatory</div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A5',
    landscape: true,
    margin: { top: '6mm', bottom: '6mm', left: '6mm', right: '6mm' },
    printBackground: true
  }, { waitUntil: 'networkidle0', timeout: 30000 });

  return { pdfBuffer };
}

/**
 * Generates an official, high-definition WhatsApp-shareable PDF for ALL voucher types:
 * - Trading & Inventory: SALES, PURCHASE, SALES_RETURN, PURCHASE_RETURN
 * - Financial & Double-Entry: PAYMENT, RECEIPT, JOURNAL, CONTRA
 * Formatted in A5 Landscape for mobile readability and printing.
 */
async function generateVoucherPdf(voucherIdOrObj) {
  const shopInfo = await getShopHeaderInfo();

  let voucher = null;
  if (typeof voucherIdOrObj === 'object' && voucherIdOrObj !== null) {
    voucher = voucherIdOrObj;
  } else {
    const vId = parseInt(voucherIdOrObj, 10);
    if (!isNaN(vId)) {
      voucher = await prisma.voucher.findUnique({
        where: { id: vId },
        include: { items: true, posSettlement: true }
      });
    }
    if (!voucher && voucherIdOrObj) {
      voucher = await prisma.voucher.findFirst({
        where: { vchNo: String(voucherIdOrObj) },
        include: { items: true, posSettlement: true }
      });
    }
  }

  if (!voucher) throw new Error('Voucher not found for PDF generation');

  let accountMap = new Map();
  if (voucher.accountCode) {
    const acc = await prisma.account.findFirst({ where: { masterCode: voucher.accountCode } });
    if (acc) accountMap.set(acc.masterCode, acc);
  }
  if (voucher.accountCode2) {
    const acc2 = await prisma.account.findFirst({ where: { masterCode: voucher.accountCode2 } });
    if (acc2) accountMap.set(acc2.masterCode, acc2);
  }

  // Enrich items with Item Master
  const rawItems = voucher.items || [];
  const itemCodes = rawItems.map(i => i.itemCode).filter(Boolean);
  let itemMap = new Map();
  if (itemCodes.length > 0) {
    const dbItems = await prisma.item.findMany({ where: { itemCode: { in: itemCodes } } });
    itemMap = new Map(dbItems.map(i => [i.itemCode, i]));
  }

  const enrichedItems = rawItems.map(vi => {
    const itm = itemMap.get(vi.itemCode);
    const cleanName = itm ? itm.name : (vi.itemName || 'Item');
    return {
      ...vi,
      itemName: cleanName,
      name: cleanName,
      unit: itm ? (itm.unit || '') : (vi.unit || ''),
      manufacturer: itm ? (itm.mfgData || '') : '',
      hsnCode: itm ? (itm.hsnCode || '') : '',
      gstRate: itm ? (itm.taxCategory || '') : '',
      displayCode: itm ? (itm.mfgData || '') : ''
    };
  });

  const isFinancial = ['PAYMENT', 'RECEIPT', 'JOURNAL', 'CONTRA'].includes(voucher.type) ||
    (enrichedItems.length === 0 && ['CREDIT_NOTE', 'DEBIT_NOTE'].includes(voucher.type));

  const numTotal = parseFloat(String(voucher.totalAmt || 0).replace(/,/g, '')) || 0;
  const formattedTotal = numTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const totalInWords = convertNumberToWords(numTotal);
  const formattedDate = voucher.date ? new Date(voucher.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  // Digital Passbook QR Code
  let qrCodeDataUrl = '';
  try {
    const cleanPhone = String(voucher.mobileNo || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone) {
      const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
      const baseUrl = settings.busyPassbookBaseUrl || 'https://shubhamkrushikendra.com';
      const passbookUrl = `${baseUrl}/customer-passbook?phone=${cleanPhone}`;
      qrCodeDataUrl = await QRCode.toDataURL(passbookUrl, { margin: 1, width: 110 });
    }
  } catch { }

  // Theming
  const THEMES = {
    SALES: { title: 'TAX INVOICE / CASH BILL', color: '#059669', bg: '#ecfdf5', border: '#10b981', role: 'Billing Customer' },
    PURCHASE: { title: 'PURCHASE INVOICE BILL', color: '#1d4ed8', bg: '#eff6ff', border: '#3b82f6', role: 'Supplier / Vendor' },
    SALES_RETURN: { title: 'CREDIT NOTE (SALE RETURN)', color: '#dc2626', bg: '#fef2f2', border: '#ef4444', role: 'Customer' },
    PURCHASE_RETURN: { title: 'DEBIT NOTE (PURCHASE RETURN)', color: '#c2410c', bg: '#fff7ed', border: '#f97316', role: 'Supplier' },
    PAYMENT: { title: 'SUPPLIER PAYMENT ADVICE SLIP', color: '#b45309', bg: '#fffbeb', border: '#f59e0b', role: 'Paid To (Beneficiary)' },
    RECEIPT: { title: 'OFFICIAL RECEIPT VOUCHER', color: '#6d28d9', bg: '#f5f3ff', border: '#8b5cf6', role: 'Received From (Customer)' },
    JOURNAL: { title: 'JOURNAL ENTRY VOUCHER', color: '#0369a1', bg: '#f0f9ff', border: '#0ea5e9', role: 'Adjustment' },
    CONTRA: { title: 'CONTRA TRANSFER VOUCHER', color: '#7c3aed', bg: '#f5f3ff', border: '#a78bfa', role: 'Transfer' },
    CREDIT_NOTE: { title: 'CREDIT NOTE VOUCHER', color: '#0e7490', bg: '#ecfeff', border: '#06b6d4', role: 'Party' },
    DEBIT_NOTE: { title: 'DEBIT NOTE VOUCHER', color: '#be185d', bg: '#fdf2f8', border: '#ec4899', role: 'Party' }
  };

  const theme = THEMES[voucher.type] || { title: `${voucher.type || 'ACCOUNTING'} VOUCHER`, color: '#334155', bg: '#f8fafc', border: '#94a3b8', role: 'Party' };

  // Financial Double-Entry Setup
  const acc1 = accountMap.get(voucher.accountCode);
  const acc2 = accountMap.get(voucher.accountCode2);
  const isCashOrBank = (a) => {
    if (!a) return false;
    const code = String(a.masterCode || '');
    const grp = String(a.parentGrp || '').toLowerCase();
    const nm = String(a.name || '').toLowerCase();
    return code === '1' || grp.includes('cash') || grp.includes('bank') || nm.includes('cash') || nm.includes('bank') || nm.includes('paytm');
  };

  let drAccount = acc1;
  let crAccount = acc2;
  if (voucher.type === 'RECEIPT') {
    if (isCashOrBank(acc2) && !isCashOrBank(acc1)) {
      drAccount = acc2;
      crAccount = acc1;
    }
  } else if (voucher.type === 'PAYMENT') {
    if (isCashOrBank(acc1) && !isCashOrBank(acc2)) {
      crAccount = acc1;
      drAccount = acc2;
    }
  }

  const partyName = voucher.partyName || (isFinancial ? (voucher.type === 'PAYMENT' ? drAccount?.name : crAccount?.name) : null) || voucher.accountCode || 'Walk-in Customer';

  // Settlement breakdown for POS
  let posSettlementHtml = '';
  if (voucher.posSettlement) {
    const pos = voucher.posSettlement;
    const methods = [
      { label: 'Cash', val: pos.cashAmt },
      { label: 'Cheque / Bank', val: pos.chequeAmt },
      { label: 'UPI / Digital #1', val: pos.ccAmt1 },
      { label: 'UPI / Digital #2', val: pos.ccAmt2 },
      { label: 'UPI / Digital #3', val: pos.ccAmt3 }
    ].filter(m => (m.val || 0) > 0);

    const totalSettled = (pos.cashAmt || 0) + (pos.chequeAmt || 0) + (pos.ccAmt1 || 0) + (pos.ccAmt2 || 0) + (pos.ccAmt3 || 0);
    const unsettled = Math.max(0, numTotal - totalSettled);

    posSettlementHtml = `
      <div style="margin-top: 6px; padding: 4px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 8.5px; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <strong style="color: #059669;">Settlement:</strong> ${methods.map(m => `<span>${m.label}: <strong>₹${Number(m.val).toFixed(2)}</strong></span>`).join(' | ')}
        </div>
        <div>
          <span style="background: #dcfce7; color: #059669; padding: 1px 5px; border-radius: 4px; font-weight: 700;">Paid: ₹${totalSettled.toFixed(2)}</span>
          ${unsettled > 0 ? `<span style="background: #fee2e2; color: #b91c1c; padding: 1px 5px; border-radius: 4px; font-weight: 700; margin-left: 4px;">Due: ₹${unsettled.toFixed(2)}</span>` : '<span style="color: #059669; font-weight: 700; margin-left: 4px;">Fully Paid ✅</span>'}
        </div>
      </div>
    `;
  }

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <title>${theme.title} - ${voucher.vchNo || voucher.id}</title>
      <style>
        @page {
          size: A5 landscape;
          margin: 4mm;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #0f172a;
          font-size: 9px;
        }
        .voucher-card {
          border: 2px solid ${theme.color};
          border-radius: 10px;
          padding: 10px 14px;
          position: relative;
          background: #ffffff;
          min-height: 138mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .watermark {
          position: absolute;
          top: 52%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-18deg);
          font-size: 54px;
          font-weight: 900;
          color: rgba(0,0,0,0.035);
          letter-spacing: 0.12em;
          text-transform: uppercase;
          pointer-events: none;
          z-index: 0;
          white-space: nowrap;
        }
        .header-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2px solid ${theme.color};
          padding-bottom: 6px;
          position: relative;
          z-index: 1;
        }
        .shop-title {
          font-size: 17px;
          font-weight: 900;
          color: #0f172a;
          margin: 0 0 2px 0;
          text-transform: uppercase;
          letter-spacing: 0.02em;
        }
        .shop-sub {
          font-size: 8.5px;
          color: #475569;
          line-height: 1.35;
        }
        .badge-box {
          background: ${theme.color};
          color: #ffffff;
          padding: 5px 12px;
          border-radius: 6px;
          text-align: right;
          box-shadow: 0 2px 4px rgba(0,0,0,0.15);
        }
        .badge-title {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }
        .badge-sub {
          font-size: 8px;
          color: rgba(255,255,255,0.9);
          font-weight: 600;
        }
        .meta-grid {
          display: grid;
          grid-template-columns: 1.2fr 1fr;
          gap: 8px;
          margin: 6px 0;
          position: relative;
          z-index: 1;
        }
        .meta-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          padding: 6px 8px;
        }
        .meta-title {
          font-size: 8px;
          font-weight: 800;
          color: ${theme.color};
          text-transform: uppercase;
          letter-spacing: 0.04em;
          margin-bottom: 3px;
          border-bottom: 1px solid #e2e8f0;
          padding-bottom: 2px;
        }
        .meta-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 2px;
          font-size: 8.5px;
        }
        .meta-label {
          color: #64748b;
          font-weight: 500;
        }
        .meta-value {
          font-weight: 700;
          color: #0f172a;
          text-align: right;
        }
        .content-table {
          width: 100%;
          border-collapse: collapse;
          margin: 4px 0;
          font-size: 8.5px;
          position: relative;
          z-index: 1;
        }
        .content-table th {
          background: ${theme.bg};
          color: ${theme.color};
          font-weight: 700;
          text-align: left;
          padding: 4px 6px;
          border: 1px solid #cbd5e1;
          font-size: 8px;
          text-transform: uppercase;
        }
        .content-table td {
          padding: 4px 6px;
          border: 1px solid #e2e8f0;
          color: #0f172a;
        }
        .amount-banner {
          background: ${theme.bg};
          border: 1.5px solid ${theme.border};
          border-radius: 6px;
          padding: 5px 12px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin: 4px 0;
          position: relative;
          z-index: 1;
        }
        .amount-words {
          font-size: 8.5px;
          color: #475569;
          font-style: italic;
          margin-top: 1px;
        }
        .amount-digits {
          font-size: 16px;
          font-weight: 900;
          color: ${theme.color};
          white-space: nowrap;
        }
        .footer-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          border-top: 1px solid #cbd5e1;
          padding-top: 6px;
          margin-top: 4px;
          position: relative;
          z-index: 1;
        }
        .qr-block {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .qr-text {
          font-size: 7.5px;
          color: #64748b;
          line-height: 1.3;
          max-width: 180px;
        }
        .sign-block {
          text-align: center;
        }
        .sign-line {
          width: 130px;
          border-top: 1px solid #64748b;
          margin-bottom: 2px;
        }
        .sign-title {
          font-size: 8.5px;
          font-weight: 700;
          color: #334155;
        }
      </style>
    </head>
    <body>
      <div class="voucher-card">
        <div class="watermark">${theme.title}</div>

        <!-- Header -->
        ${buildUnifiedHeaderHtml(shopInfo, { compact: true, docTitle: theme.title, docSub: 'TAX INVOICE / VOUCHER' })}

        <!-- Meta Grid -->
        <div class="meta-grid">
          <!-- Left: Voucher Meta -->
          <div class="meta-box">
            <div class="meta-title">Voucher Particulars</div>
            <div class="meta-row">
              <span class="meta-label">Voucher / Bill No:</span>
              <span class="meta-value">${voucher.vchNo || `VCH-${voucher.id}`}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Transaction Date:</span>
              <span class="meta-value">${formattedDate}</span>
            </div>
            ${voucher.instType ? `
            <div class="meta-row">
              <span class="meta-label">Instrument Type:</span>
              <span class="meta-value" style="font-weight: 800; color: #0284c7;">${voucher.instType}</span>
            </div>
            ` : ''}
            ${voucher.instNo ? `
            <div class="meta-row">
              <span class="meta-label">Instrument / Ref No:</span>
              <span class="meta-value" style="font-weight: 800; font-family: monospace;">${voucher.instNo}</span>
            </div>
            ` : ''}
            <div class="meta-row">
              <span class="meta-label">State / Place of Supply:</span>
              <span class="meta-value">Maharashtra (27)</span>
            </div>
          </div>

          <!-- Right: Party Info -->
          <div class="meta-box">
            <div class="meta-title">${theme.role}</div>
            <div class="meta-row">
              <span class="meta-label">Party Name:</span>
              <span class="meta-value">${partyName}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Mobile No:</span>
              <span class="meta-value">${voucher.mobileNo || '—'}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">Town / Address:</span>
              <span class="meta-value">${voucher.address || '—'}</span>
            </div>
          </div>
        </div>

        <!-- Dynamic Body: Trading Table vs Financial Double-Entry -->
        ${!isFinancial ? `
          <!-- Trading Items Table -->
          <table class="content-table">
            <thead>
              <tr>
                <th style="width: 20px; text-align: center;">#</th>
                <th>Item & Manufacturer</th>
                <th style="width: 58px; text-align: center;">HSN Code</th>
                <th style="width: 72px;">Batch / Exp</th>
                <th style="width: 48px; text-align: center;">GST %</th>
                <th style="width: 55px; text-align: center;">Qty</th>
                <th style="width: 65px; text-align: right;">Rate (₹)</th>
                <th style="width: 75px; text-align: right;">Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${enrichedItems.length > 0 ? enrichedItems.map((itm, idx) => `
                <tr style="${idx % 2 === 1 ? 'background: #f8fafc;' : ''}">
                  <td style="text-align: center; color: #64748b; font-size: 8px;">${idx + 1}</td>
                  <td>
                    <strong style="color: #0f172a; font-size: 8.5px;">${itm.itemName}</strong>
                    ${itm.manufacturer ? `<div style="font-size: 7px; color: #0284c7; font-weight: 600; margin-top: 1px;">Mfg: ${itm.manufacturer}</div>` : ''}
                  </td>
                  <td style="text-align: center; font-size: 7.5px; color: #475569; font-weight: 600;">
                    ${itm.hsnCode || '—'}
                  </td>
                  <td style="font-size: 7px; color: #64748b;">
                    ${itm.batchNumber ? `<strong style="color: #1e293b;">${itm.batchNumber}</strong>` : '—'}
                    ${itm.expiryDate ? `<div style="color: #ef4444; font-size: 6.5px;">Exp: ${new Date(itm.expiryDate).toLocaleDateString('en-IN', { month: '2-digit', year: '2-digit' })}</div>` : ''}
                  </td>
                  <td style="text-align: center; font-size: 7.5px; font-weight: 700; color: #059669;">
                    ${itm.gstRate ? itm.gstRate.replace(/^GST\s*/i, '') : '—'}
                  </td>
                  <td style="text-align: center; font-weight: 700; font-size: 8px;">
                    ${Number(itm.qty || 0).toFixed(2)} <span style="font-size: 6.5px; color: #64748b;">${itm.unit || ''}</span>
                  </td>
                  <td style="text-align: right; font-size: 7.5px;">
                    ₹ ${(Number(itm.amount || 0) / (Number(itm.qty) || 1)).toFixed(2)}
                  </td>
                  <td style="text-align: right; font-weight: 800; color: #0f172a; font-size: 8.5px;">
                    ₹ ${Number(itm.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              `).join('') : `
                <tr><td colspan="8" style="text-align: center; color: #94a3b8; padding: 12px;">No line items</td></tr>
              `}
            </tbody>
          </table>
          ${posSettlementHtml}
          ${(voucher.shortNarration || voucher.longNarration) ? `
            <div style="margin-top: 4px; padding: 4px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 7.5px; line-height: 1.4;">
              ${voucher.shortNarration ? `<div><strong style="color: #64748b;">Short Narration:</strong> <span style="font-weight: 600; color: #0f172a;">${voucher.shortNarration}</span></div>` : ''}
              ${voucher.longNarration ? `<div><strong style="color: #64748b;">Long Narration:</strong> <span style="color: #0f172a;">${voucher.longNarration}</span></div>` : ''}
            </div>
          ` : ''}
        ` : `
          <!-- Financial Double-Entry Box -->
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin: 4px 0;">
            <div style="font-size: 8px; font-weight: 800; color: ${theme.color}; text-transform: uppercase; margin-bottom: 6px;">
              Double-Entry Accounting Flow
            </div>
            <div style="display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; font-size: 8.5px;">
              <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px;">
                <span style="font-size: 7px; font-weight: 800; color: #f59e0b; background: #fef3c7; padding: 1px 4px; border-radius: 3px;">Cr • Source</span>
                <div style="font-size: 10px; font-weight: 800; color: #0f172a; margin-top: 2px;">${crAccount?.name || voucher.accountCode2 || 'Source Account'}</div>
                <div style="font-size: 7.5px; color: #64748b;">Code: ${crAccount?.masterCode || voucher.accountCode2 || '—'}</div>
              </div>

              <div style="text-align: center; font-weight: 800; color: ${theme.color}; font-size: 11px;">
                ➔
              </div>

              <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px;">
                <span style="font-size: 7px; font-weight: 800; color: #10b981; background: #d1fae5; padding: 1px 4px; border-radius: 3px;">Dr • Destination</span>
                <div style="font-size: 10px; font-weight: 800; color: #0f172a; margin-top: 2px;">${drAccount?.name || voucher.accountCode || 'Destination Account'}</div>
                <div style="font-size: 7.5px; color: #64748b;">Code: ${drAccount?.masterCode || voucher.accountCode || '—'}</div>
              </div>
            </div>

            <table class="content-table" style="margin-top: 6px;">
              <thead>
                <tr>
                  <th>Particulars</th>
                  <th style="width: 100px; text-align: right;">Debit (₹)</th>
                  <th style="width: 100px; text-align: right;">Credit (₹)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>${drAccount?.name || 'Debit Account'}</strong> (Dr)</td>
                  <td style="text-align: right; font-weight: 800; color: #059669;">₹ ${formattedTotal}</td>
                  <td style="text-align: right; color: #94a3b8;">—</td>
                </tr>
                <tr>
                  <td><strong>${crAccount?.name || 'Credit Account'}</strong> (Cr)</td>
                  <td style="text-align: right; color: #94a3b8;">—</td>
                  <td style="text-align: right; font-weight: 800; color: #d97706;">₹ ${formattedTotal}</td>
                </tr>
              </tbody>
            </table>

            ${(voucher.instType || voucher.instNo) ? `
              <div style="margin-top: 6px; padding: 4px 8px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 4px; display: flex; justify-content: space-between; align-items: center; font-size: 8px;">
                <div>
                  <strong style="color: #15803d;">Payment Instrument:</strong>
                  <span style="font-weight: 800; color: #0f172a; margin-left: 4px;">${voucher.instType || 'Direct Transfer'}</span>
                  ${voucher.instNo ? `<span style="color: #475569; margin-left: 8px;">(Ref/Cheque No: <strong style="font-family: monospace; color: #0f172a;">${voucher.instNo}</strong>)</span>` : ''}
                </div>
                ${voucher.refBillNo ? `
                  <div>
                    <span style="color: #475569;">Ref Bill:</span>
                    <strong style="color: #0f172a;">${voucher.refBillNo}</strong>
                  </div>
                ` : ''}
              </div>
            ` : ''}

            ${(voucher.shortNarration || voucher.longNarration || voucher.partyName) ? `
              <div style="margin-top: 5px; padding: 5px 8px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 8px; line-height: 1.45;">
                ${voucher.shortNarration ? `
                  <div style="margin-bottom: 2px;">
                    <strong style="color: #475569; text-transform: uppercase; font-size: 7.5px;">Short Narration:</strong>
                    <span style="color: #0f172a; font-weight: 700; margin-left: 4px;">${voucher.shortNarration}</span>
                  </div>
                ` : ''}
                ${voucher.longNarration ? `
                  <div>
                    <strong style="color: #475569; text-transform: uppercase; font-size: 7.5px;">Long Narration:</strong>
                    <span style="color: #0f172a; margin-left: 4px;">${voucher.longNarration}</span>
                  </div>
                ` : ''}
                ${!voucher.shortNarration && !voucher.longNarration && voucher.partyName ? `
                  <div>
                    <strong style="color: #475569; text-transform: uppercase; font-size: 7.5px;">Remarks / Narration:</strong>
                    <span style="color: #0f172a; margin-left: 4px;">${voucher.partyName}</span>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>
        `}

        <!-- Amount Banner -->
        <div class="amount-banner">
          <div>
            <div style="font-weight: 700; color: ${theme.color}; font-size: 9.5px;">
              Total ${isFinancial ? 'Transaction Amount' : 'Billed Amount'}:
            </div>
            <div class="amount-words">₹ ${totalInWords}</div>
          </div>
          <div class="amount-digits">₹ ${formattedTotal}</div>
        </div>

        <!-- Footer -->
        <div class="footer-section">
          <div class="qr-block">
            ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" style="width: 44px; height: 44px; border: 1px solid #cbd5e1; border-radius: 4px; padding: 1px;" />` : ''}
            <div class="qr-text">
              <strong>Digital Customer Passbook</strong><br/>
              Scan QR code to access your live account statement, payment history & invoices online.
            </div>
          </div>

          <div class="sign-block">
            <div style="font-size: 8px; color: #64748b; margin-bottom: 20px;">For <strong>${shopInfo.shopName}</strong></div>
            <div class="sign-line"></div>
            <div class="sign-title">Authorized Signatory</div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const pdfBuffer = await browserPool.renderHtmlToPdf(html, {
    format: 'A5',
    landscape: true,
    margin: { top: '4mm', bottom: '4mm', left: '4mm', right: '4mm' },
    printBackground: true
  }, { waitUntil: 'networkidle0', timeout: 30000 });

  const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

  const cleanType = String(voucher.type || 'vch').toLowerCase();
  const cleanVchNo = String(voucher.vchNo || voucher.id || 'auto').replace(/[^a-zA-Z0-9]/g, '_');
  const tmpPath = path.join(uploadsDir, `voucher_${cleanType}_${cleanVchNo}_${Date.now()}.pdf`);

  try {
    fs.writeFileSync(tmpPath, pdfBuffer);
  } catch (writeErr) {
    console.warn('[Voucher PDF] Notice writing tmpPath:', writeErr.message);
  }

  return { pdfBuffer, pdfPath: tmpPath };
}

module.exports = {
  buildUnifiedHeaderHtml,
  getShopHeaderInfo,
  generateItemLedgerPdf,
  generateConsolidatedStockAlertPdf,
  calculateBalance,
  generatePartyLedgerPdf,
  generateGovernmentReportPdf,
  generatePaymentReceiptPdf,
  generateSupplierPaymentAdvicePdf,
  generateVoucherPdf,
  convertNumberToWords
};



