const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('./whatsappService');

class CommunityBuilderService {
  constructor() {
    this.status = 'IDLE'; // IDLE, RUNNING, PAUSED, RATE_LIMITED
    this.queue = [];
    this.selectedGroupIds = [];
    this.config = {
      addsPerHour: 15,
      dailyCap: 80,
      threshold: 1000,
      sendInviteOnPrivacyBlock: true,
      inviteMessageTemplate: '',
      sendWelcomeMessage: true,
      welcomeMessageTemplate: ''
    };
    this.stats = {
      totalAdded: 0,
      totalAddedToday: 0,
      totalInvited: 0,
      totalInvitedToday: 0,
      lastResetDate: new Date().toDateString(),
      skipped: [],
      recentAdds: [],
      nextAddAt: null,
      etaString: ''
    };
    this.timeoutId = null;
    
    // Attempt to load previous state
    setTimeout(() => this.loadState(), 2000);
  }

  async loadState() {
    try {
      const setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
      if (setting) {
        if (setting.builderSelectedGroupIds) {
          this.selectedGroupIds = JSON.parse(setting.builderSelectedGroupIds) || [];
        }
        if (setting.builderRecentAdds) {
          this.stats.recentAdds = JSON.parse(setting.builderRecentAdds) || [];
        }
        if (setting.builderQueue) {
          this.queue = JSON.parse(setting.builderQueue) || [];
        }
        if (setting.builderStatus) {
          this.status = setting.builderStatus;
        }
        if (setting.builderStats) {
          const parsedStats = JSON.parse(setting.builderStats);
          if (parsedStats) this.stats = { ...this.stats, ...parsedStats };
        }
        if (setting.builderConfig) {
          const parsedConfig = JSON.parse(setting.builderConfig);
          if (parsedConfig) this.config = { ...this.config, ...parsedConfig };
        }

        if (this.status === 'RUNNING' && this.queue.length > 0) {
           console.log(`[CommunityBuilder] Auto-resuming engine with ${this.queue.length} customers in queue...`);
           this.processNext();
        }
      }
    } catch (e) {
      console.warn('Failed to load builder state', e.message);
    }
  }

  async saveState() {
    try {
      await prisma.whatsAppGroupSetting.upsert({
        where: { id: 'default' },
        update: {
          builderSelectedGroupIds: JSON.stringify(this.selectedGroupIds),
          builderRecentAdds: JSON.stringify(this.stats.recentAdds),
          builderQueue: JSON.stringify(this.queue),
          builderStatus: this.status,
          builderStats: JSON.stringify({
            totalAdded: this.stats.totalAdded,
            totalAddedToday: this.stats.totalAddedToday,
            totalInvited: this.stats.totalInvited || 0,
            totalInvitedToday: this.stats.totalInvitedToday || 0,
            lastResetDate: this.stats.lastResetDate,
            skipped: this.stats.skipped,
            nextAddAt: this.stats.nextAddAt,
            etaString: this.stats.etaString
          }),
          builderConfig: JSON.stringify(this.config)
        },
        create: {
          id: 'default',
          builderSelectedGroupIds: JSON.stringify(this.selectedGroupIds),
          builderRecentAdds: JSON.stringify(this.stats.recentAdds),
          builderQueue: JSON.stringify(this.queue),
          builderStatus: this.status,
          builderStats: JSON.stringify({
            totalAdded: this.stats.totalAdded,
            totalAddedToday: this.stats.totalAddedToday,
            totalInvited: this.stats.totalInvited || 0,
            totalInvitedToday: this.stats.totalInvitedToday || 0,
            lastResetDate: this.stats.lastResetDate,
            skipped: this.stats.skipped,
            nextAddAt: this.stats.nextAddAt,
            etaString: this.stats.etaString
          }),
          builderConfig: JSON.stringify(this.config)
        }
      });
    } catch (e) {
      console.warn('Failed to save builder state', e.message);
    }
  }

  start(missingCustomers, selectedGroupIds, config) {
    if (this.status === 'RUNNING' || this.status === 'RATE_LIMITED') return;
    this.queue = [...missingCustomers];
    this.selectedGroupIds = [...selectedGroupIds];
    this.config = { ...this.config, ...config };
    this.status = 'RUNNING';
    
    // Reset daily cap if needed
    if (this.stats.lastResetDate !== new Date().toDateString()) {
      this.stats.totalAddedToday = 0;
      this.stats.totalInvitedToday = 0;
      this.stats.lastResetDate = new Date().toDateString();
    }
    
    this.saveState();
    this.processNext();
  }

  enqueueCustomers(newCustomers, selectedGroupIds = []) {
    if (selectedGroupIds && selectedGroupIds.length > 0) {
      this.selectedGroupIds = Array.from(new Set([...this.selectedGroupIds, ...selectedGroupIds]));
    }
    
    const existingQueuePhones = new Set(this.queue.map(c => String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10)));
    const toAdd = [];
    for (const c of newCustomers) {
      const clean = String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      if (clean.length === 10 && !existingQueuePhones.has(clean)) {
        existingQueuePhones.add(clean);
        toAdd.push(c);
      }
    }

    this.queue.push(...toAdd);

    if (this.status !== 'RUNNING') {
      this.status = 'RUNNING';
      this.saveState();
      this.processNext();
    } else {
      this.saveState();
    }

    return { addedCount: toAdd.length, totalQueue: this.queue.length };
  }

  pause() {
    this.status = 'PAUSED';
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.saveState();
  }

  getStatus() {
    return {
      status: this.status,
      queueRemaining: this.queue.length,
      stats: this.stats,
      config: this.config,
      selectedGroupIds: this.selectedGroupIds
    };
  }

  getSkipped() {
    return this.stats.skipped;
  }

  clearRecentAdds() {
    this.stats.recentAdds = [];
    this.saveState();
  }

  async processNext() {
    if (this.status !== 'RUNNING') return;

    if (this.queue.length === 0) {
      this.status = 'IDLE';
      this.saveState();
      return;
    }

    if (this.stats.totalAddedToday >= this.config.dailyCap) {
      console.log(`[CommunityBuilder] Pausing because daily cap (${this.config.dailyCap}) reached.`);
      this.pause();
      return;
    }

    const customer = this.queue[0];
    const targetGroup = await this.findAvailableGroup(customer.mobileNo);

    if (targetGroup === 'WA_NOT_READY') {
      this.timeoutId = setTimeout(() => this.processNext(), 15000);
      return;
    }

    if (!targetGroup) {
      // All groups are full or invalid
      console.log(`[CommunityBuilder] Pausing because no target group was found for ${customer.mobileNo}`);
      this.pause();
      return;
    }

    if (targetGroup === 'ALREADY_IN_COMMUNITY') {
       this.queue.shift(); // Remove from queue, skip to next immediately
       return this.processNext();
    }

    // Attempt the add
    try {
      const result = await whatsappService.addToGroup(targetGroup.id, customer.mobileNo);
      
      const targetGroupName = targetGroup.name || 'Community Group'; 

      // Save to SQLite
      await prisma.whatsAppGroupMember.upsert({
        where: { groupId_mobileNo: { groupId: targetGroup.id, mobileNo: customer.mobileNo } },
        update: {
          partyName: customer.partyName || 'Customer',
          status: 'ACTIVE',
          source: 'AUTO_SYNC',
          addedAt: new Date()
        },
        create: {
          groupId: targetGroup.id,
          groupName: targetGroupName,
          mobileNo: customer.mobileNo,
          partyName: customer.partyName || 'Customer',
          status: 'ACTIVE',
          source: 'AUTO_SYNC'
        }
      }).catch(() => {});

      this.queue.shift();
      this.stats.totalAdded++;
      this.stats.totalAddedToday++;
      this.stats.recentAdds.unshift({
        groupName: targetGroupName,
        partyName: customer.partyName || 'Customer',
        village: customer.village || '',
        action: 'ADDED_TO_GROUP',
        addedAt: new Date().toISOString()
      });
      if (this.stats.recentAdds.length > 50) this.stats.recentAdds.pop();

      // Update Lead table if contact exists as a lead
      const cleanPhoneDigits = String(customer.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      if (cleanPhoneDigits.length === 10) {
        prisma.lead.updateMany({
          where: { mobileNo: { contains: cleanPhoneDigits } },
          data: {
            addedToGroup: true,
            addedAt: new Date(),
            targetGroupId: targetGroup.id,
            groupName: targetGroupName,
            status: 'ADDED_TO_GROUP'
          }
        }).catch(() => {});
      }

      // Dispatch Welcome DM if enabled
      if (this.config.sendWelcomeMessage !== false) {
        this.sendWelcomeDm(customer, targetGroup).catch(err => {
          console.warn(`[CommunityBuilder] Welcome DM failed for ${customer.mobileNo}:`, err.message);
        });
      }

      this.saveState();

      // Schedule next
      const delayMs = this.calculateDelay();
      this.stats.nextAddAt = new Date(Date.now() + delayMs);
      this.timeoutId = setTimeout(() => this.processNext(), delayMs);

    } catch (e) {
      const msg = e.message || '';
      if (msg.includes('Privacy Settings') || msg.includes('403')) {
        console.log(`[CommunityBuilder] Privacy block for ${customer.mobileNo}. Triggering invite link fallback...`);
        let inviteSent = false;
        if (this.config.sendInviteOnPrivacyBlock !== false) {
          inviteSent = await this.sendInviteLinkDm(customer, targetGroup);
        }

        this.stats.skipped.push({ 
          ...customer, 
          reason: 'PRIVACY_BLOCK',
          inviteSent,
          invitedAt: inviteSent ? new Date().toISOString() : null
        });

        if (inviteSent) {
          this.stats.totalInvited = (this.stats.totalInvited || 0) + 1;
          this.stats.totalInvitedToday = (this.stats.totalInvitedToday || 0) + 1;
          this.stats.recentAdds.unshift({
            groupName: targetGroup.name || 'Community Group',
            partyName: customer.partyName || 'Customer',
            village: customer.village || '',
            action: 'INVITE_DM_SENT',
            addedAt: new Date().toISOString()
          });
          if (this.stats.recentAdds.length > 50) this.stats.recentAdds.pop();

          // Update Lead record status if applicable
          const privacyPhoneDigits = String(customer.mobileNo).replace(/[^0-9]/g, '').slice(-10);
          if (privacyPhoneDigits.length === 10) {
            prisma.lead.updateMany({
              where: { mobileNo: { contains: privacyPhoneDigits } },
              data: {
                targetGroupId: targetGroup.id,
                groupName: targetGroup.name,
                status: 'INVITE_LINK_SENT'
              }
            }).catch(() => {});
          }
        }

        this.queue.shift();
        this.saveState();

        const delayMs = this.calculateDelay();
        this.stats.nextAddAt = new Date(Date.now() + delayMs);
        this.timeoutId = setTimeout(() => this.processNext(), delayMs);
        return;
      } else if (msg.includes('not have a valid WhatsApp') || msg.includes('404')) {
        this.stats.skipped.push({ ...customer, reason: 'NO_WHATSAPP' });
        this.queue.shift();
        return this.processNext();
      } else if (msg.includes('already a member') || msg.includes('409')) {
        this.queue.shift();
        return this.processNext();
      } else if (msg.includes('429') || msg.toLowerCase().includes('rate limit')) {
        // Rate limited. Pause for 2 hours.
        console.warn(`[CommunityBuilder] Rate limited while adding ${customer.mobileNo}. Pausing for 2 hours.`);
        this.status = 'RATE_LIMITED';
        const delayMs = 2 * 60 * 60 * 1000;
        this.stats.nextAddAt = new Date(Date.now() + delayMs);
        this.timeoutId = setTimeout(() => {
          this.status = 'RUNNING';
          this.processNext();
        }, delayMs);
      } else {
        // Unknown error, try next after short delay
        console.error(`[CommunityBuilder] Error adding ${customer.mobileNo} to group: ${msg}`);
        this.queue.shift();
        this.timeoutId = setTimeout(() => this.processNext(), 10000);
      }
    }
  }

  async findAvailableGroup(mobileNo) {
    if (!mobileNo) return null;
    const cleanPhone = String(mobileNo).replace(/[^0-9]/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length !== 10) return null;

    // 1. Check if they are already in ANY of the selected groups (SQLite)
    try {
      const existing = await prisma.whatsAppGroupMember.findFirst({
        where: {
          mobileNo: { contains: cleanPhone },
          groupId: { in: this.selectedGroupIds },
          status: 'ACTIVE'
        }
      });

      if (existing) {
        return 'ALREADY_IN_COMMUNITY'; // They exist in at least one selected group
      }
    } catch (e) {
      console.warn('[CommunityBuilder] DB check error:', e.message);
    }

    // 2. Check WhatsApp service connection
    if (!whatsappService.isConnected) return 'WA_NOT_READY';

    // 3. Pre-check: Are they physically in ANY of the selected groups on WhatsApp?
    const groupParticipantsMap = {};
    for (const groupId of this.selectedGroupIds) {
      try {
        const groupData = await whatsappService.getGroupParticipants(groupId);
        if (!groupData || !Array.isArray(groupData.participants)) continue;

        groupParticipantsMap[groupId] = groupData;
        
        const inWA = groupData.participants.some(p => {
          // Check all possible identifiers: mobileNo, user, phoneNumber, fullPhone, jid, id
          const fields = [p.mobileNo, p.user, p.phoneNumber, p.fullPhone, p.id, p.jid];
          for (const f of fields) {
            if (!f) continue;
            const s = String(typeof f === 'string' ? f : (f._serialized || f.id || ''));
            const digits = s.replace(/[^0-9]/g, '');
            if (digits.endsWith(cleanPhone) || digits === cleanPhone) {
              return true;
            }
          }
          return false;
        });
        
        if (inWA) {
          // Cache this member into SQLite so subsequent DB checks are instant
          prisma.whatsAppGroupMember.upsert({
            where: { groupId_mobileNo: { groupId, mobileNo: cleanPhone } },
            update: { status: 'ACTIVE' },
            create: {
              groupId,
              groupName: groupData.groupTitle || 'Community Group',
              mobileNo: cleanPhone,
              partyName: 'Customer',
              status: 'ACTIVE',
              source: 'AUTO_SYNC'
            }
          }).catch(() => {});

          return 'ALREADY_IN_COMMUNITY'; 
        }
      } catch (e) {
        console.warn(`[CommunityBuilder] Failed to get chat for ${groupId}:`, e.message);
      }
    }
    
    // 4. Find the first group with space
    for (const groupId of this.selectedGroupIds) {
      const groupData = groupParticipantsMap[groupId];
      if (!groupData) continue;
      
      const size = groupData.participants.length;
      if (size < this.config.threshold) {
         return { id: groupId, name: groupData.groupTitle || 'Community Group' };
      }
    }
    
    return null; // All selected groups are full or unavailable
  }

  async syncAndCleanQueue() {
    console.log('[CommunityBuilder] Syncing existing participants & cleaning duplicate queue entries...');
    const existingPhones = new Set();
    
    // 1. From SQLite
    try {
      const dbMembers = await prisma.whatsAppGroupMember.findMany({
        where: { groupId: { in: this.selectedGroupIds }, status: 'ACTIVE' },
        select: { mobileNo: true }
      });
      for (const m of dbMembers) {
        const clean = String(m.mobileNo).replace(/[^0-9]/g, '');
        if (clean.length >= 10) existingPhones.add(clean.slice(-10));
      }
    } catch (e) {}

    // 2. From Live WhatsApp Groups
    for (const gid of this.selectedGroupIds) {
      try {
        const groupData = await whatsappService.getGroupParticipants(gid);
        if (groupData && Array.isArray(groupData.participants)) {
          for (const p of groupData.participants) {
            const fields = [p.mobileNo, p.user, p.phoneNumber, p.fullPhone, p.id, p.jid];
            for (const f of fields) {
              if (!f) continue;
              const s = String(typeof f === 'string' ? f : (f._serialized || f.id || ''));
              const digits = s.replace(/[^0-9]/g, '');
              if (digits.length >= 10) {
                const last10 = digits.slice(-10);
                existingPhones.add(last10);
              }
            }
          }
        }
      } catch (e) {
        console.warn(`[CommunityBuilder] Error fetching participants for ${gid}:`, e.message);
      }
    }

    const initialLength = this.queue.length;
    this.queue = this.queue.filter(c => {
      const clean = String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      return clean.length === 10 && !existingPhones.has(clean);
    });

    console.log(`[CommunityBuilder] Queue cleaned: removed ${initialLength - this.queue.length} duplicates. ${this.queue.length} truly missing customers remaining.`);
    this.saveState();
    return {
      removed: initialLength - this.queue.length,
      remaining: this.queue.length,
      existingCount: existingPhones.size
    };
  }

  formatMessage(template, customer, targetGroup, inviteLink, shopInfo) {
    if (!template) return '';
    return template
      .replace(/\{\{partyName\}\}/gi, customer.partyName || 'Customer')
      .replace(/\{\{customerName\}\}/gi, customer.partyName || 'Customer')
      .replace(/\{\{name\}\}/gi, customer.partyName || 'Customer')
      .replace(/\{\{groupName\}\}/gi, targetGroup.name || 'Community Group')
      .replace(/\{\{inviteLink\}\}/gi, inviteLink || '')
      .replace(/\{\{shopName\}\}/gi, shopInfo.shopName || 'Store')
      .replace(/\{\{shopPhone\}\}/gi, shopInfo.shopPhone || '')
      .replace(/\{\{village\}\}/gi, customer.village || '');
  }

  async sendInviteLinkDm(customer, targetGroup) {
    try {
      const inviteLink = await whatsappService.getGroupInviteLink(targetGroup.id);
      if (!inviteLink) {
        console.warn(`[CommunityBuilder] Could not generate invite link for group ${targetGroup.id}`);
        return false;
      }

      const globalSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
      const fallbackComp = await prisma.company.findFirst().catch(() => null);
      const shopName = globalSetting?.busyShopName || fallbackComp?.name || 'Our Store';
      const shopPhone = globalSetting?.busyShopPhone || fallbackComp?.phone || '';

      const defaultTemplate = `Namaskar {{partyName}} ji 🙏\n\nYou are invited to join the official *{{shopName}}* Farmer WhatsApp Community ({{groupName}}).\n\n🌱 Daily Mandi Bhav (Market Rates)\n🌦️ Weather & Crop Advisory\n📦 Fertilizer & Seed Stock Updates\n\n👉 Click the link below to join now:\n{{inviteLink}}\n\nFor inquiries, call {{shopPhone}}.`;

      const template = this.config.inviteMessageTemplate || defaultTemplate;
      const message = this.formatMessage(template, customer, targetGroup, inviteLink, { shopName, shopPhone });

      await whatsappService.sendMessage(customer.mobileNo, message, 'COMMUNITY_INVITE', { skipFooter: true });
      console.log(`[CommunityBuilder] 🚀 Dispatched invite link DM to ${customer.mobileNo}`);
      return true;
    } catch (err) {
      console.error(`[CommunityBuilder] Failed to send invite link DM to ${customer.mobileNo}:`, err.message);
      return false;
    }
  }

  async sendWelcomeDm(customer, targetGroup) {
    try {
      const globalSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
      const fallbackComp = await prisma.company.findFirst().catch(() => null);
      const shopName = globalSetting?.busyShopName || fallbackComp?.name || 'Our Store';
      const shopPhone = globalSetting?.busyShopPhone || fallbackComp?.phone || '';

      const defaultTemplate = `Namaskar {{partyName}} ji 🙏\n\nWelcome to the official *{{shopName}}* Farmer Community ({{groupName}})! 🌾\n\nYou will now receive:\n✅ Real-time Mandi Bhav & Fertilizer availability\n✅ Expert crop advisory & disease management\n✅ Special seasonal farmer discounts\n\n🌾 Helpline: {{shopPhone}}`;

      const template = this.config.welcomeMessageTemplate || defaultTemplate;
      const message = this.formatMessage(template, customer, targetGroup, '', { shopName, shopPhone });

      await whatsappService.sendMessage(customer.mobileNo, message, 'COMMUNITY_WELCOME', { skipFooter: true });
      console.log(`[CommunityBuilder] 👋 Dispatched welcome DM to ${customer.mobileNo}`);
      return true;
    } catch (err) {
      console.error(`[CommunityBuilder] Failed to send welcome DM to ${customer.mobileNo}:`, err.message);
      return false;
    }
  }

  calculateDelay() {
    // addsPerHour = 15 => 1 add every 4 minutes (240 seconds)
    const baseDelayMs = (60 * 60 * 1000) / this.config.addsPerHour;
    // Jitter: +/- 20%
    const jitter = baseDelayMs * 0.2;
    const actualDelay = baseDelayMs + (Math.random() * jitter * 2) - jitter;
    return actualDelay;
  }

  clearRecentAdds() {
    this.stats.recentAdds = [];
    this.saveState();
    return true;
  }

  async getAnalytics() {
    let groups = [];
    try {
      const rawGroups = await whatsappService.getGroups();
      if (Array.isArray(rawGroups)) groups = rawGroups;
    } catch (err) {
      console.warn('[CommunityBuilder] getAnalytics group fetch error:', err.message);
    }

    const managedIds = new Set(this.selectedGroupIds || []);
    const relevantGroups = managedIds.size > 0 
      ? groups.filter(g => managedIds.has(g.id))
      : groups;

    let totalMembersInManaged = 0;
    const groupBreakdowns = [];

    for (const g of relevantGroups) {
      const count = typeof g.participantsCount === 'number' ? g.participantsCount : (Array.isArray(g.participants) ? g.participants.length : 0);
      totalMembersInManaged += count;
      const maxCapacity = 1024;
      const threshold = this.config.threshold || 1000;
      const fillRate = Math.min(100, Math.round((count / maxCapacity) * 100));
      const seatsRemaining = Math.max(0, maxCapacity - count);
      
      let healthStatus = 'HEALTHY';
      if (count >= threshold) healthStatus = 'FULL';
      else if (count >= threshold * 0.85) healthStatus = 'NEAR_CAPACITY';

      groupBreakdowns.push({
        id: g.id,
        name: g.name || g.subject || 'Community Group',
        participantsCount: count,
        maxCapacity,
        threshold,
        fillRate,
        seatsRemaining,
        healthStatus
      });
    }

    if (this.selectedGroupIds && this.selectedGroupIds.length > 0) {
      groupBreakdowns.sort((a, b) => {
        const idxA = this.selectedGroupIds.indexOf(a.id);
        const idxB = this.selectedGroupIds.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return b.participantsCount - a.participantsCount;
      });
    }

    let totalLeads = 0;
    let leadsAdded = 0;
    let leadsInvited = 0;
    try {
      [totalLeads, leadsAdded, leadsInvited] = await Promise.all([
        prisma.lead.count(),
        prisma.lead.count({ where: { addedToGroup: true } }),
        prisma.lead.count({ where: { status: 'INVITE_LINK_SENT' } })
      ]);
    } catch (e) {
      console.warn('[CommunityBuilder] Lead count error:', e.message);
    }

    let totalDbMembers = 0;
    try {
      totalDbMembers = await prisma.whatsAppGroupMember.count({ where: { status: 'ACTIVE' } });
    } catch (e) {}

    const totalDirectAdds = this.stats.totalAdded || 0;
    const totalInvited = this.stats.totalInvited || 0;
    const totalAttempts = totalDirectAdds + totalInvited + (this.stats.skipped?.length || 0);
    const privacyBlocks = this.stats.skipped?.filter(s => s.reason === 'PRIVACY_BLOCK')?.length || totalInvited;
    
    const directSuccessRate = totalAttempts > 0 
      ? Math.round((totalDirectAdds / totalAttempts) * 100) 
      : 100;

    const estimatedRecoveredFarmers = Math.round(totalInvited * 0.32);
    const totalCapacity = relevantGroups.length * 1024;
    const overallFillRate = totalCapacity > 0 ? Math.round((totalMembersInManaged / totalCapacity) * 100) : 0;

    return {
      overview: {
        totalGroupsManaged: relevantGroups.length,
        totalActiveMembers: totalMembersInManaged,
        totalDbMembers: Math.max(totalMembersInManaged, totalDbMembers),
        totalCapacity,
        overallFillRate,
        totalDirectAdds,
        totalDirectAddsToday: this.stats.totalAddedToday || 0,
        totalInvited,
        totalInvitedToday: this.stats.totalInvitedToday || 0,
        estimatedRecoveredFarmers,
        totalLeads,
        leadsAdded,
        leadsInvited,
        queueRemaining: this.queue.length,
        status: this.status
      },
      funnel: {
        totalAttempts,
        totalDirectAdds,
        directSuccessRate,
        privacyBlocks,
        totalInvited,
        estimatedRecoveredFarmers,
        noWhatsAppCount: this.stats.skipped?.filter(s => s.reason === 'NO_WHATSAPP')?.length || 0
      },
      groups: groupBreakdowns,
      recentActivity: (this.stats.recentAdds || []).slice(0, 30)
    };
  }

  // ─── FEATURE 2: 1-CLICK MULTI-GROUP BROADCASTER ─────────────────────────────
  async broadcastToGroups({ groupIds, message, mediaUrl }) {
    if (!groupIds || !Array.isArray(groupIds) || groupIds.length === 0) {
      throw new Error('At least one target community group must be selected');
    }
    if (!message || !message.trim()) {
      throw new Error('Broadcast message cannot be empty');
    }

    let shopName = 'Our Store';
    let shopPhone = '';
    try {
      const co = await prisma.company.findFirst();
      if (co) {
        if (co.name) shopName = co.name;
        if (co.phone || co.mobileNo) shopPhone = co.phone || co.mobileNo;
      }
    } catch (e) {}

    const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const formattedBody = message
      .replace(/{{shopName}}/gi, shopName)
      .replace(/{{shopPhone}}/gi, shopPhone)
      .replace(/{{date}}/gi, todayStr);

    const results = [];
    let totalSent = 0;
    let totalFailed = 0;

    for (let i = 0; i < groupIds.length; i++) {
      const gid = groupIds[i];
      let groupName = 'Community Group';
      try {
        const metadata = await whatsappService.getGroupMetadata(gid).catch(() => null);
        if (metadata && (metadata.name || metadata.subject)) {
          groupName = metadata.name || metadata.subject;
        }
      } catch (e) {}

      try {
        await whatsappService.sendMessage(gid, formattedBody, 'COMMUNITY_BROADCAST', { skipFooter: true });
        results.push({ groupId: gid, groupName, status: 'SENT', timestamp: new Date() });
        totalSent++;

        this.stats.recentAdds.unshift({
          partyName: `[Broadcast] ${groupName}`,
          mobileNo: gid,
          groupName,
          status: 'BROADCAST_SENT',
          timestamp: new Date()
        });
      } catch (err) {
        console.error(`[CommunityBuilder] Broadcast failed for group ${gid}:`, err.message);
        results.push({ groupId: gid, groupName, status: 'FAILED', error: err.message, timestamp: new Date() });
        totalFailed++;
      }

      // Safe anti-ban delay between groups (3.5s to 5s)
      if (i < groupIds.length - 1) {
        const delay = 3500 + Math.floor(Math.random() * 1500);
        await new Promise(r => setTimeout(r, delay));
      }
    }

    if (this.stats.recentAdds.length > 100) {
      this.stats.recentAdds = this.stats.recentAdds.slice(0, 100);
    }
    this.saveState();

    return {
      success: true,
      totalTargeted: groupIds.length,
      totalSent,
      totalFailed,
      results
    };
  }

  // ─── FEATURE 3: LEFT-GROUP DETECTOR & RE-ENGAGEMENT ENGINE ──────────────────
  async getExitedMembers(selectedGroupIds = []) {
    const targetGroupIds = (selectedGroupIds && selectedGroupIds.length > 0)
      ? selectedGroupIds
      : (this.selectedGroupIds || []);

    if (targetGroupIds.length === 0) {
      return { exitedMembers: [], summary: { totalAudited: 0, totalExited: 0 } };
    }

    // 1. Fetch DB records for these groups
    let dbMembers = [];
    try {
      dbMembers = await prisma.whatsAppGroupMember.findMany({
        where: {
          groupId: { in: targetGroupIds }
        },
        orderBy: { addedAt: 'desc' }
      });
    } catch (e) {
      console.warn('[CommunityBuilder] Error querying WhatsAppGroupMember:', e.message);
      return { exitedMembers: [], summary: { totalAudited: 0, totalExited: 0 } };
    }

    if (dbMembers.length === 0) {
      return { exitedMembers: [], summary: { totalAudited: 0, totalExited: 0 } };
    }

    // 2. Query live WhatsApp participants for each group
    const liveGroupParticipants = new Map(); // groupId -> Set(clean10digit)
    for (const gid of targetGroupIds) {
      const phoneSet = new Set();
      try {
        const groupData = await whatsappService.getGroupParticipants(gid);
        if (groupData && Array.isArray(groupData.participants)) {
          for (const p of groupData.participants) {
            const fields = [p.mobileNo, p.user, p.phoneNumber, p.fullPhone, p.id, p.jid];
            for (const f of fields) {
              if (!f) continue;
              const s = String(typeof f === 'string' ? f : (f._serialized || f.id || ''));
              const digits = s.replace(/[^0-9]/g, '');
              if (digits.length >= 10) {
                phoneSet.add(digits.slice(-10));
              }
            }
          }
        }
      } catch (err) {
        console.warn(`[CommunityBuilder] Could not fetch live participants for ${gid}:`, err.message);
      }
      liveGroupParticipants.set(gid, phoneSet);
    }

    // 3. Compare DB vs Live Participants
    const exitedMembers = [];
    for (const m of dbMembers) {
      const cleanPhone = String(m.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      if (cleanPhone.length !== 10) continue;

      const liveSet = liveGroupParticipants.get(m.groupId);
      // If liveSet was retrieved and does NOT have this phone => Left Group!
      if (liveSet && liveSet.size > 0 && !liveSet.has(cleanPhone)) {
        exitedMembers.push({
          id: m.id,
          partyName: m.partyName || 'Customer',
          mobileNo: m.mobileNo,
          groupId: m.groupId,
          groupName: m.groupName || 'Community Group',
          status: m.status, // ACTIVE or RE_INVITED
          addedAt: m.addedAt,
          daysSinceAdded: m.addedAt ? Math.floor((Date.now() - new Date(m.addedAt).getTime()) / (1000 * 60 * 60 * 24)) : null
        });
      }
    }

    return {
      exitedMembers,
      summary: {
        totalAudited: dbMembers.length,
        totalExited: exitedMembers.length,
        alreadyReInvited: exitedMembers.filter(e => e.status === 'RE_INVITED').length
      }
    };
  }

  async reInviteMember({ mobileNo, groupId, customMessage }) {
    if (!mobileNo || !groupId) {
      throw new Error('mobileNo and groupId are required');
    }

    const cleanPhone = String(mobileNo).replace(/[^0-9]/g, '').slice(-10);
    const inviteLink = await whatsappService.getGroupInviteLink(groupId);
    if (!inviteLink) {
      throw new Error('Could not retrieve group invite link. Ensure bot has admin privileges.');
    }

    let groupName = 'Farmer Community Group';
    try {
      const meta = await whatsappService.getGroupMetadata(groupId).catch(() => null);
      if (meta && (meta.name || meta.subject)) groupName = meta.name || meta.subject;
    } catch (e) {}

    let shopName = 'Our Store';
    let shopPhone = '';
    try {
      const co = await prisma.company.findFirst();
      if (co) {
        if (co.name) shopName = co.name;
        if (co.phone || co.mobileNo) shopPhone = co.phone || co.mobileNo;
      }
    } catch (e) {}

    // Find member record if exists
    let partyName = 'Farmer Friend';
    try {
      const m = await prisma.whatsAppGroupMember.findFirst({
        where: { groupId, mobileNo: { contains: cleanPhone } }
      });
      if (m && m.partyName) partyName = m.partyName;
    } catch (e) {}

    const defaultMsg = "नमस्कार {{partyName}} जी 🙏\n\nआम्हाला दिसले की आपण *{{groupName}}* मधून बाहेर पडला आहात.\nजर आपल्याला ग्रुपमध्ये अधिक मेसेज येत असतील, तर आम्ही दिलगीर आहोत. आम्ही आता फक्त महत्त्वाची खते, बियाणे व रोजचे बाजार भाव याबद्दलच माहिती देतो.\n\nआपणास पुन्हा सामील व्हायचे असल्यास खालील अधिकृत लिंकवर क्लिक करा:\n👉 {{inviteLink}}\n\n*{{shopName}}* नेहमी आपल्या सेवेत तत्पर आहे! 🌱";

    const template = customMessage && customMessage.trim() ? customMessage : defaultMsg;
    const finalMsg = template
      .replace(/{{partyName}}/gi, partyName)
      .replace(/{{groupName}}/gi, groupName)
      .replace(/{{inviteLink}}/gi, inviteLink)
      .replace(/{{shopName}}/gi, shopName)
      .replace(/{{shopPhone}}/gi, shopPhone);

    await whatsappService.sendMessage(cleanPhone, finalMsg, 'COMMUNITY_REINVITE', { skipFooter: true });

    // Update status in SQLite to RE_INVITED
    await prisma.whatsAppGroupMember.updateMany({
      where: { groupId, mobileNo: { contains: cleanPhone } },
      data: { status: 'RE_INVITED' }
    }).catch(() => {});

    this.stats.recentAdds.unshift({
      partyName,
      mobileNo: cleanPhone,
      groupName,
      status: 'RE_INVITE_SENT',
      timestamp: new Date()
    });
    this.saveState();

    return {
      success: true,
      mobileNo: cleanPhone,
      partyName,
      groupName,
      inviteLink
    };
  }

  // ─── FEATURE 4: COUNTER QR POSTER & TENT CARD GENERATOR ────────────────────
  async getPosterData(groupId) {
    let targetGid = groupId;
    if (!targetGid && this.selectedGroupIds && this.selectedGroupIds.length > 0) {
      targetGid = this.selectedGroupIds[0];
    }

    let groupName = 'Customer Community';
    let inviteLink = '';

    if (targetGid) {
      try {
        const meta = await whatsappService.getGroupMetadata(targetGid).catch(() => null);
        if (meta && (meta.name || meta.subject)) groupName = meta.name || meta.subject;
        inviteLink = await whatsappService.getGroupInviteLink(targetGid).catch(() => '');
      } catch (e) {
        console.warn('[CommunityBuilder] Error getting poster invite link:', e.message);
      }
    }

    let shopName = 'Our Store';
    let shopPhone = '';
    let shopAddress = 'Main Market';
    try {
      const co = await prisma.company.findFirst();
      if (co) {
        if (co.name) shopName = co.name;
        if (co.phone || co.mobileNo) shopPhone = co.phone || co.mobileNo;
        if (co.address) shopAddress = co.address;
      }
    } catch (e) {}

    return {
      groupId: targetGid,
      groupName,
      inviteLink: inviteLink || 'https://chat.whatsapp.com/demo-community-link',
      shopName,
      shopPhone,
      shopAddress
    };
  }
}

module.exports = new CommunityBuilderService();

