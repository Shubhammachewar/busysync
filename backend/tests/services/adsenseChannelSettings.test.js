const adsenseService = require('../../src/services/adsenseService');

describe('AdSense Channel Settings (PDF & Passbook permanently removed, WhatsApp supported)', () => {
  let originalMaster;
  let originalWhatsapp;

  beforeAll(async () => {
    originalMaster = await adsenseService.getSetting('adsense_master_enabled');
    originalWhatsapp = await adsenseService.getSetting('adsense_whatsapp_enabled');
  });

  afterAll(async () => {
    // Restore original settings
    if (originalMaster !== null) await adsenseService.setSetting('adsense_master_enabled', originalMaster);
    if (originalWhatsapp !== null) await adsenseService.setSetting('adsense_whatsapp_enabled', originalWhatsapp);
  });

  test('getActiveAd permanently returns null for pdf and passbook channels', async () => {
    await adsenseService.setSetting('adsense_master_enabled', 'true');
    await adsenseService.setSetting('adsense_whatsapp_enabled', 'true');

    const pdfAd = await adsenseService.getActiveAd(null, { channel: 'pdf' });
    const passbookAd = await adsenseService.getActiveAd(null, { channel: 'passbook' });
    const whatsappAd = await adsenseService.getActiveAd(null, { channel: 'whatsapp' });

    expect(pdfAd).toBeNull();
    expect(passbookAd).toBeNull();
    expect(whatsappAd).not.toBeNull();
  });

  test('disabling whatsapp channel returns null for whatsapp and pdf/passbook remain null', async () => {
    await adsenseService.setSetting('adsense_whatsapp_enabled', 'false');

    const pdfAd = await adsenseService.getActiveAd(null, { channel: 'pdf' });
    const passbookAd = await adsenseService.getActiveAd(null, { channel: 'passbook' });
    const whatsappAd = await adsenseService.getActiveAd(null, { channel: 'whatsapp' });

    expect(pdfAd).toBeNull();
    expect(passbookAd).toBeNull();
    expect(whatsappAd).toBeNull();
  });

  test('disabling master switch returns null for all channels', async () => {
    await adsenseService.setSetting('adsense_master_enabled', 'false');
    await adsenseService.setSetting('adsense_whatsapp_enabled', 'true');

    const pdfAd = await adsenseService.getActiveAd(null, { channel: 'pdf' });
    const passbookAd = await adsenseService.getActiveAd(null, { channel: 'passbook' });
    const whatsappAd = await adsenseService.getActiveAd(null, { channel: 'whatsapp' });
    const generalAd = await adsenseService.getActiveAd();

    expect(pdfAd).toBeNull();
    expect(passbookAd).toBeNull();
    expect(whatsappAd).toBeNull();
    expect(generalAd).toBeNull();
  });

  test('getChannelSettings returns pdf_enabled and passbook_enabled as permanently false', async () => {
    await adsenseService.setSetting('adsense_master_enabled', 'true');
    await adsenseService.setSetting('adsense_whatsapp_enabled', 'false');

    const channels = await adsenseService.getChannelSettings();
    expect(channels.master_enabled).toBe(true);
    expect(channels.whatsapp_enabled).toBe(false);
    expect(channels.pdf_enabled).toBe(false);
    expect(channels.passbook_enabled).toBe(false);
  });

  test('saveAd persists CTA/sponsor/targeting fields and tracks impressions & clicks', async () => {
    const testId = `ad_test_${Date.now()}`;
    const saved = await adsenseService.saveAd({
      id: testId,
      name: 'Test Monsoon Offer',
      image_data: 'data:image/png;base64,iVBORw0KGgo=',
      action_url: 'https://busysync.in/offer',
      action_phone: '9876543210',
      action_label: 'Book Now',
      sponsor_name: 'Test Sponsor',
      sponsor_rate_per_view: 2.5,
      company_id: 'COMP0001',
      target_group: 'Sundry Debtors',
      is_active: 0,
      in_queue: 0
    });

    expect(saved.action_url).toBe('https://busysync.in/offer');
    expect(saved.sponsor_name).toBe('Test Sponsor');
    expect(saved.company_id).toBe('COMP0001');
    expect(saved.target_group).toBe('Sundry Debtors');

    const impOk = await adsenseService.recordAdImpression(testId);
    expect(impOk).toBe(true);
    const clickedAd = await adsenseService.recordAdClick(testId);
    expect(clickedAd).not.toBeNull();
    expect(Number(clickedAd.impressions)).toBeGreaterThanOrEqual(1);
    expect(Number(clickedAd.clicks)).toBeGreaterThanOrEqual(1);

    const analytics = await adsenseService.getAdAnalytics('COMP0001');
    expect(analytics.totalImpressions).toBeGreaterThanOrEqual(1);
    expect(analytics.campaigns.some(c => c.id === testId)).toBe(true);

    await adsenseService.deleteAd(testId);
  });
});
