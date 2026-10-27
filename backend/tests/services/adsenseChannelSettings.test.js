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
});
