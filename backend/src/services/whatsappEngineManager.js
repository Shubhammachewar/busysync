const fs = require('fs');
const path = require('path');
const BaileysAdapter = require('./baileysAdapter');

const CONFIG_PATH = path.resolve(__dirname, '../../data/whatsapp_engine.json');

class WhatsAppEngineManager {
  constructor() {
    this.wwebjsService = null; // Lazy loaded to prevent auto-spawning Chrome unless active
    this.baileysAdapter = new BaileysAdapter();
    this.currentEngine = this.loadConfiguredEngine();
    this.initActiveEngine();
  }

  loadConfiguredEngine() {
    try {
      if (fs.existsSync(CONFIG_PATH)) {
        const data = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        if (data.engine === 'baileys' || data.engine === 'wwebjs') {
          return data.engine;
        }
      }
    } catch (_) {}
    // Default to Baileys pure socket engine (30MB RAM, zero Chrome locks)
    return process.env.WHATSAPP_ENGINE || 'baileys';
  }

  saveConfiguredEngine(engine) {
    try {
      const dir = path.dirname(CONFIG_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(CONFIG_PATH, JSON.stringify({ engine, updatedAt: new Date().toISOString() }, null, 2));
    } catch (err) {
      console.error('[WhatsAppEngineManager] Failed to persist engine preference:', err.message);
    }
  }

  getWwebjsService() {
    if (!this.wwebjsService) {
      this.wwebjsService = require('./whatsappService');
    }
    return this.wwebjsService;
  }

  initActiveEngine() {
    console.log(`[WhatsAppEngineManager] Initializing active engine: ${this.currentEngine.toUpperCase()}`);
    if (this.currentEngine === 'baileys') {
      this.baileysAdapter.initialize().catch(err => {
        console.error('[WhatsAppEngineManager] Failed to start Baileys:', err.message);
      });
    } else {
      // wwebjs is auto-initialized on require
      this.getWwebjsService();
    }
  }

  async switchEngine(targetEngine) {
    if (targetEngine !== 'baileys' && targetEngine !== 'wwebjs') {
      throw new Error(`Invalid engine: ${targetEngine}. Must be 'baileys' or 'wwebjs'.`);
    }

    if (this.currentEngine === targetEngine) {
      return { success: true, message: `Engine is already set to ${targetEngine}`, currentEngine: targetEngine };
    }

    console.log(`[WhatsAppEngineManager] Switching WhatsApp engine from ${this.currentEngine} to ${targetEngine}...`);

    // Teardown previous engine
    if (this.currentEngine === 'baileys') {
      await this.baileysAdapter.destroy();
    } else if (this.wwebjsService) {
      // Destroy puppeteer chrome instance
      await this.wwebjsService.destroyExistingClient().catch(() => {});
    }

    this.currentEngine = targetEngine;
    this.saveConfiguredEngine(targetEngine);

    // Boot new engine asynchronously
    if (targetEngine === 'baileys') {
      this.baileysAdapter.initialize().catch(e => console.error('[WhatsAppEngineManager] Baileys start error:', e.message));
    } else {
      const svc = this.getWwebjsService();
      svc.reconnect(false).catch(e => console.error('[WhatsAppEngineManager] Wwebjs reconnect error:', e.message));
    }

    return {
      success: true,
      message: `Successfully switched active WhatsApp engine to ${targetEngine}`,
      currentEngine: targetEngine
    };
  }

  getStatus() {
    if (this.currentEngine === 'baileys') {
      const status = this.baileysAdapter.getStatus();
      return {
        ...status,
        activeEngine: 'baileys',
        availableEngines: ['baileys', 'wwebjs']
      };
    } else {
      const svc = this.getWwebjsService();
      const status = svc.getStatus ? svc.getStatus() : { status: svc.status };
      return {
        ...status,
        activeEngine: 'wwebjs',
        availableEngines: ['baileys', 'wwebjs'],
        memoryOptimized: false
      };
    }
  }

  async requestPairingCode(phoneNumber) {
    if (this.currentEngine !== 'baileys') {
      throw new Error('Pairing code is only available when using the Baileys socket engine. Switch to Baileys to use Pairing Code.');
    }
    return await this.baileysAdapter.requestPairingCode(phoneNumber);
  }

  async sendMessage(phone, message, type = 'SYSTEM', options = {}) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.sendMessage(phone, message, options);
    } else {
      const svc = this.getWwebjsService();
      if (!svc || !svc.client) {
        return await this.baileysAdapter.sendMessage(phone, message, options);
      }
      return await svc.sendMessage(phone, message, type, options);
    }
  }

  async sendMediaMessage(phone, mediaPath, caption = '', type = 'SYSTEM', options = {}) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.sendMediaMessage(phone, mediaPath, caption, type, options);
    } else {
      const svc = this.getWwebjsService();
      if (!svc || !svc.client) {
        return await this.baileysAdapter.sendMediaMessage(phone, mediaPath, caption, type, options);
      }
      return await svc.sendMediaMessage(phone, mediaPath, caption, type, options);
    }
  }

  async getGroups() {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getGroups();
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getGroups === 'function') {
        return await svc.getGroups();
      }
      return [];
    }
  }

  async getChannels() {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getChannels();
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getChannels === 'function') {
        return await svc.getChannels();
      }
      return [];
    }
  }

  async getChats() {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getChats();
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getChats === 'function') {
        return await svc.getChats();
      }
      return [];
    }
  }

  async getGroupParticipants(groupId) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getGroupParticipants(groupId);
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getGroupParticipants === 'function') {
        return await svc.getGroupParticipants(groupId);
      }
      return { groupTitle: 'WhatsApp Group', participants: [] };
    }
  }

  async getMultiGroupParticipants(groupIds = []) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getMultiGroupParticipants(groupIds);
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getMultiGroupParticipants === 'function') {
        return await svc.getMultiGroupParticipants(groupIds);
      }
      return {
        selectedGroupsCount: 0,
        totalMemberships: 0,
        uniqueReach: 0,
        duplicateCount: 0,
        groups: [],
        participants: []
      };
    }
  }

  async addToGroup(groupId, mobileNo) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.addToGroup(groupId, mobileNo);
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.addToGroup === 'function') {
        return await svc.addToGroup(groupId, mobileNo);
      }
      throw new Error('WhatsApp service addToGroup not available');
    }
  }

  async removeParticipantFromGroup(groupId, mobileNo) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.removeParticipantFromGroup(groupId, mobileNo);
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.removeParticipantFromGroup === 'function') {
        return await svc.removeParticipantFromGroup(groupId, mobileNo);
      }
      throw new Error('WhatsApp service removeParticipantFromGroup not available');
    }
  }

  async getGroupInviteLink(groupId) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getGroupInviteLink(groupId);
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getGroupInviteLink === 'function') {
        return await svc.getGroupInviteLink(groupId);
      }
      return null;
    }
  }

  async getGroupMetadata(groupId) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.getGroupMetadata(groupId);
    } else {
      const svc = this.getWwebjsService();
      if (svc && typeof svc.getGroupMetadata === 'function') {
        return await svc.getGroupMetadata(groupId);
      }
      return null;
    }
  }

  async logout() {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.logout();
    } else {
      const svc = this.getWwebjsService();
      return await svc.logout();
    }
  }

  async reconnect(forceClean = false) {
    if (this.currentEngine === 'baileys') {
      return await this.baileysAdapter.reconnect(forceClean);
    } else {
      const svc = this.getWwebjsService();
      return await svc.reconnect(forceClean);
    }
  }
}

// Singleton instance
const engineManager = new WhatsAppEngineManager();
module.exports = engineManager;
