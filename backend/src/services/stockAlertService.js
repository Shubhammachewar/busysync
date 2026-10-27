const fs = require('fs');
const { generateItemLedgerPdf, generateConsolidatedStockAlertPdf, calculateBalance } = require('./pdfService');

const STOCK_ALERT_PRESETS = [
  {
    id: 'MARATHI_CONSOLIDATED',
    language: 'MARATHI',
    name: 'मराठी - दैनिक स्टॉक अहवाल सारांश (शिफारस)',
    template: `📢 *दैनिक स्टॉक अहवाल: {{ruleName}}*
📅 तारीख: {{date}}

📊 *स्टॉक स्थिती सारांश:*
• एकूण उत्पादने: {{totalItems}}
• सुरक्षित साठा: {{healthyCount}}
• कमी साठा (चेतावणी): {{lowStockCount}}
• संपलेला साठा (शून्य): {{outOfStockCount}}

⚠️ *कमी साठा असलेली उत्पादने (≤ {{stockThreshold}}):*
{{itemsSummaryTable}}

📎 सविस्तर स्टॉक लेजर अहवाल सोबत जोडला आहे.
_BusySync द्वारे स्वयंचलित पाठवले._`
  },
  {
    id: 'HINDI_CONSOLIDATED',
    language: 'HINDI',
    name: 'हिंदी - दैनिक स्टॉक सारांश',
    template: `📢 *दैनिक स्टॉक अलर्ट: {{ruleName}}*
📅 दिनांक: {{date}}

📊 *इन्व्हेंटरी स्टेटस:*
• कुल आइटम्स: {{totalItems}}
• सुरक्षित स्टॉक: {{healthyCount}}
• लो स्टॉक चेतावनी: {{lowStockCount}}
• आउट ऑफ स्टॉक: {{outOfStockCount}}

⚠️ *कम स्टॉक वाले मुख्य आइटम्स (≤ {{stockThreshold}}):*
{{itemsSummaryTable}}

📎 विस्तृत स्टॉक रिपोर्ट पीडीएफ संलग्न है।
_BusySync द्वारा स्वचालित भेजा गया._`
  },
  {
    id: 'ENGLISH_CONSOLIDATED',
    language: 'ENGLISH',
    name: 'English - Daily Stock Digest',
    template: `📢 *Stock Inventory Digest: {{ruleName}}*
📅 Date: {{date}}

📊 *Inventory Health Summary:*
• Monitored Items: {{totalItems}}
• In-Stock (Healthy): {{healthyCount}}
• Low Stock Warning: {{lowStockCount}}
• Out of Stock: {{outOfStockCount}}

⚠️ *Items Requiring Reorder (≤ {{stockThreshold}}):*
{{itemsSummaryTable}}

📎 Detailed consolidated audit PDF attached.
_Automated alert dispatched via BusySync._`
  },
  {
    id: 'CLEAN_ITEM_STOCK_FORMAT',
    language: 'CLEAN',
    name: '📋 Clean Format (Rule Name : Item = Stock)',
    template: `{{ruleName}} :\n\n{{itemsStockList}}`
  }
];

function buildDateFilter(rule) {
  const { dataDuration, dateFrom, dateTo } = rule;
  if (dataDuration === 'CUSTOM') {
    const filter = {};
    if (dateFrom) filter.gte = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      filter.lte = end;
    }
    return Object.keys(filter).length ? filter : undefined;
  }
  const now = new Date();
  if (dataDuration === 'TODAY') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { gte: start, lte: end };
  }
  if (dataDuration === 'YESTERDAY') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
    return { gte: start, lte: end };
  }
  if (dataDuration === 'LAST_7_DAYS') {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { gte: start, lte: now };
  }
  if (dataDuration === 'LAST_30_DAYS') {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { gte: start, lte: now };
  }
  if (dataDuration === 'THIS_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { gte: start, lte: now };
  }
  if (dataDuration === 'THIS_FY') {
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const start = new Date(startYear, 3, 1);
    return { gte: start, lte: now };
  }
  return undefined;
}

async function getRuleStockItemsData(rule, prisma) {
  let targetItems = [];
  
  if (rule.selectedGroup && rule.selectedGroup.trim() !== '' && rule.selectedGroup !== 'ALL_GROUPS') {
    targetItems = await prisma.item.findMany({
      where: { parentGrp: rule.selectedGroup.trim() },
      orderBy: { name: 'asc' }
    });
  } else if (rule.items && rule.items.length > 0) {
    const codes = rule.items.map(i => i.itemCode);
    targetItems = await prisma.item.findMany({
      where: { itemCode: { in: codes } },
      orderBy: { name: 'asc' }
    });
  } else {
    targetItems = await prisma.item.findMany({
      orderBy: { name: 'asc' }
    });
  }

  const dateFilter = buildDateFilter(rule);
  const itemsData = [];
  const threshold = Number(rule.stockThreshold !== undefined ? rule.stockThreshold : 10);
  const condition = rule.triggerCondition || 'ALL';

  for (const item of targetItems) {
    const vItems = await prisma.voucherItem.findMany({
      where: { itemCode: item.itemCode },
      include: { voucher: true },
      orderBy: { voucher: { date: 'asc' } }
    });

    const balResult = calculateBalance(item, vItems, dateFilter);
    const closingBalance = Number(balResult.globalRunningBalance || 0);
    const totalInward = Number(balResult.totalPeriodIn || 0);
    const totalOutward = Number(balResult.totalPeriodOut || 0);
    const openingStock = Number(balResult.openingBalanceForPeriod || 0);

    // If completely inactive (0 transactions & 0 opening stock) and user didn't specifically monitor it, skip
    const isExplicitlyMonitored = (rule.items && rule.items.length > 0) || (rule.selectedGroup && rule.selectedGroup !== 'ALL_GROUPS');
    if (vItems.length === 0 && openingStock === 0 && !isExplicitlyMonitored) {
      continue;
    }

    const itemObj = {
      itemCode: item.itemCode,
      name: item.name,
      itemName: item.name,
      parentGrp: item.parentGrp || 'General',
      mfg: item.parentGrp || 'General',
      openingStock,
      totalInward,
      totalOutward,
      closingBalance,
      balance: closingBalance,
      unit: item.unit || 'PCS',
      rate: item.stockValue && closingBalance > 0 ? (item.stockValue / closingBalance) : 0,
      vItems
    };

    // Apply Trigger Condition
    let matches = true;
    if (condition === 'LOW_STOCK') {
      matches = closingBalance <= threshold;
    } else if (condition === 'OUT_OF_STOCK') {
      matches = closingBalance <= 0;
    } else if (condition === 'MOVEMENT_ONLY') {
      matches = totalInward > 0 || totalOutward > 0;
    }

    if (matches) {
      itemsData.push(itemObj);
    }
  }

  return { itemsData, dateFilter, threshold };
}

async function executeStockAlertRule(rule, prisma, whatsappService) {
  const { itemsData, dateFilter, threshold } = await getRuleStockItemsData(rule, prisma);

  const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const dateFromStr = rule.dateFrom ? new Date(rule.dateFrom).toLocaleDateString('en-IN') : 'All Time';
  const dateToStr = rule.dateTo ? new Date(rule.dateTo).toLocaleDateString('en-IN') : todayStr;

  const recipients = (rule.whatsappNumber || '')
    .split(/[\s,]+/)
    .map(n => n.trim())
    .filter(n => n.length >= 8);

  const targetNumbers = recipients.length > 0 ? recipients : [rule.whatsappNumber];

  let totalItems = itemsData.length;
  let lowStockCount = itemsData.filter(i => i.closingBalance <= threshold && i.closingBalance > 0).length;
  let outOfStockCount = itemsData.filter(i => i.closingBalance <= 0).length;
  let healthyCount = itemsData.filter(i => i.closingBalance > threshold).length;

  const mode = rule.dispatchMode || 'CONSOLIDATED';
  const logsCreated = [];

  if (mode === 'CONSOLIDATED') {
    // Build itemsSummaryTable
    const lowOrOut = itemsData.filter(i => i.closingBalance <= threshold);
    let itemsSummaryTable = '';
    if (lowOrOut.length > 0) {
      itemsSummaryTable = lowOrOut.slice(0, 15).map(i => {
        const icon = i.closingBalance <= 0 ? '🚨' : '⚠️';
        return `${icon} *${i.name}*: ${i.closingBalance} ${i.unit || 'PCS'}`;
      }).join('\n');
      if (lowOrOut.length > 15) {
        itemsSummaryTable += `\n...आणि इतर ${lowOrOut.length - 15} उत्पादने पीडीएफ अहवालात`;
      }
    } else {
      itemsSummaryTable = '✅ सर्व उत्पादनांचा स्टॉक सुरक्षित आहे!';
    }

    // Build itemsStockList in clean format: ITEM NAME =\nCURRENT STOCK
    const itemsStockList = itemsData.map(i => {
      const unitStr = i.unit && i.unit !== 'N/A' && i.unit !== 'NONE' ? ` ${i.unit}` : '';
      return `${i.name} =\n${i.closingBalance}${unitStr}`;
    }).join('\n\n');

    let caption = rule.messageTemplate;
    if (!caption || caption.trim() === '') {
      caption = STOCK_ALERT_PRESETS[0].template;
    }

    caption = caption
      .replace(/{{ruleName}}/g, rule.name || 'Stock Alert')
      .replace(/{{date}}/g, todayStr)
      .replace(/{{dateFrom}}/g, dateFromStr)
      .replace(/{{dateTo}}/g, dateToStr)
      .replace(/{{totalItems}}/g, String(totalItems))
      .replace(/{{lowStockCount}}/g, String(lowStockCount))
      .replace(/{{outOfStockCount}}/g, String(outOfStockCount))
      .replace(/{{healthyCount}}/g, String(healthyCount))
      .replace(/{{stockThreshold}}/g, String(threshold))
      .replace(/{{itemsSummaryTable}}/g, itemsSummaryTable)
      .replace(/{{itemsStockList}}/g, itemsStockList)
      .replace(/{{itemsList}}/g, itemsData.map(i => i.name).slice(0, 10).join(', '));

    // Handle Option to disable Inventory Health Summary block
    if (rule.includeHealthSummary === false) {
      caption = caption.replace(/📊[^\n]*\n(?:[•\*\-][^\n]*\n*)+/gi, '');
      caption = caption.replace(/📊\s*\*?.*(?:Summary|सारांश|स्टेटस|Health).*?\*?\n*/gi, '');
      caption = caption.replace(/\n{3,}/g, '\n\n').trim();
    }

    let tmpPath = null;
    if (rule.attachPdf && itemsData.length > 0) {
      try {
        const pdfResult = await generateConsolidatedStockAlertPdf(rule, itemsData, dateFilter);
        tmpPath = pdfResult.pdfPath || pdfResult.tmpPath;
      } catch (pdfErr) {
        console.error('[StockAlert] Error generating consolidated PDF:', pdfErr.message);
      }
    }

    for (const phone of targetNumbers) {
      try {
        if (rule.attachPdf && tmpPath && fs.existsSync(tmpPath)) {
          if (typeof whatsappService.sendMediaMessage === 'function') {
            await whatsappService.sendMediaMessage(phone, tmpPath, caption);
          } else {
            await whatsappService.sendMedia(phone, tmpPath, caption, 'STOCK_ALERT');
          }
        } else {
          await whatsappService.sendMessage(phone, caption, 'STOCK_ALERT');
        }

        const log = await prisma.stockAlertLog.create({
          data: {
            stockAlertRuleId: rule.id,
            recipientPhone: phone,
            itemCount: totalItems,
            itemsSummary: `Consolidated Digest: ${totalItems} items (${lowStockCount} low, ${outOfStockCount} out of stock)`,
            status: 'SENT'
          }
        });
        logsCreated.push(log);
      } catch (sendErr) {
        console.error(`[StockAlert] Error sending consolidated to ${phone}:`, sendErr.message);
        const log = await prisma.stockAlertLog.create({
          data: {
            stockAlertRuleId: rule.id,
            recipientPhone: phone,
            itemCount: totalItems,
            itemsSummary: `Failed dispatch`,
            status: 'FAILED',
            errorMessage: sendErr.message
          }
        });
        logsCreated.push(log);
      }
    }

    if (tmpPath && fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch (_) {}
    }
  } else {
    // INDIVIDUAL MODE: Process each item separately
    for (const itemObj of itemsData) {
      let tmpPath = null;
      let balanceQuantity = itemObj.closingBalance;

      if (rule.attachPdf) {
        try {
          const itemDoc = await prisma.item.findUnique({ where: { itemCode: itemObj.itemCode } });
          const pdfRes = await generateItemLedgerPdf(itemDoc, itemObj.vItems, dateFilter);
          tmpPath = pdfRes.pdfPath || pdfRes.tmpPath;
          balanceQuantity = pdfRes.balanceQuantity;
        } catch (pdfErr) {
          console.error(`[StockAlert] Individual PDF err for ${itemObj.name}:`, pdfErr.message);
        }
      }

      let caption = rule.messageTemplate;
      if (!caption) {
        caption = `*Stock Alert: ${rule.name}*\nItem: {{itemName}}\nClosing Balance: {{balanceQuantity}}\n${rule.attachPdf ? 'See attached ledger.\n' : ''}Generated on: ${todayStr}`;
      }

      caption = caption
        .replace(/{{itemName}}/g, itemObj.name)
        .replace(/{{balanceQuantity}}/g, String(balanceQuantity))
        .replace(/{{ruleName}}/g, rule.name || 'Stock Alert')
        .replace(/{{date}}/g, todayStr)
        .replace(/{{dateFrom}}/g, dateFromStr)
        .replace(/{{dateTo}}/g, dateToStr)
        .replace(/{{totalItems}}/g, '1')
        .replace(/{{lowStockCount}}/g, balanceQuantity <= threshold ? '1' : '0')
        .replace(/{{stockThreshold}}/g, String(threshold))
        .replace(/{{itemsStockList}}/g, `${itemObj.name} =\n${balanceQuantity} ${itemObj.unit || ''}`.trim())
        .replace(/{{itemsList}}/g, itemObj.name);

      if (rule.includeHealthSummary === false) {
        caption = caption.replace(/📊[^\n]*\n(?:[•\*\-][^\n]*\n*)+/gi, '');
        caption = caption.replace(/📊\s*\*?.*(?:Summary|सारांश|स्टेटस|Health).*?\*?\n*/gi, '');
        caption = caption.replace(/\n{3,}/g, '\n\n').trim();
      }

      for (const phone of targetNumbers) {
        try {
          if (rule.attachPdf && tmpPath && fs.existsSync(tmpPath)) {
            if (typeof whatsappService.sendMediaMessage === 'function') {
              await whatsappService.sendMediaMessage(phone, tmpPath, caption);
            } else {
              await whatsappService.sendMedia(phone, tmpPath, caption, 'STOCK_ALERT');
            }
          } else {
            await whatsappService.sendMessage(phone, caption, 'STOCK_ALERT');
          }

          const log = await prisma.stockAlertLog.create({
            data: {
              stockAlertRuleId: rule.id,
              recipientPhone: phone,
              itemCount: 1,
              itemsSummary: `Individual item: ${itemObj.name} (Bal: ${balanceQuantity})`,
              status: 'SENT'
            }
          });
          logsCreated.push(log);
        } catch (sendErr) {
          console.error(`[StockAlert] Individual send failed for ${phone}:`, sendErr.message);
          const log = await prisma.stockAlertLog.create({
            data: {
              stockAlertRuleId: rule.id,
              recipientPhone: phone,
              itemCount: 1,
              itemsSummary: `Individual item: ${itemObj.name}`,
              status: 'FAILED',
              errorMessage: sendErr.message
            }
          });
          logsCreated.push(log);
        }
      }

      if (tmpPath && fs.existsSync(tmpPath)) {
        try { fs.unlinkSync(tmpPath); } catch (_) {}
      }
    }
  }

  try {
    await prisma.stockAlertRule.update({
      where: { id: rule.id },
      data: { lastSent: new Date() }
    });
  } catch (dbErr) {
    console.error('[StockAlert] Failed to update lastSent:', dbErr.message);
  }

  return { success: true, totalItems, logsCreated };
}

module.exports = {
  STOCK_ALERT_PRESETS,
  buildDateFilter,
  getRuleStockItemsData,
  executeStockAlertRule
};
