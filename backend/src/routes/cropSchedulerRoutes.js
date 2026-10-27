const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const fs = require('fs');
const path = require('path');
const whatsappService = require('../services/whatsappService');

// GET all Crop Templates
router.get('/templates', async (req, res) => {
  try {
    const templates = await prisma.cropTemplate.findMany({
      include: {
        messages: {
          orderBy: { dayOffset: 'asc' }
        },
        _count: {
          select: { activeSchedules: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(templates);
  } catch (error) {
    console.error("Error fetching crop templates:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST upload media
router.post('/upload', async (req, res) => {
  try {
    const { filename, base64Data } = req.body;
    if (!filename || !base64Data) {
      return res.status(400).json({ error: "Filename and base64Data are required" });
    }

    const uploadDir = path.join(__dirname, '../../uploads/crop_media');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const uniqueName = `${Date.now()}_${filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const filePath = path.join(uploadDir, uniqueName);

    const base64Image = base64Data.split(';base64,').pop();
    fs.writeFileSync(filePath, base64Image, { encoding: 'base64' });

    res.json({ mediaUrl: filePath });
  } catch (error) {
    console.error("Error uploading media:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST a new Crop Template
router.post('/templates', async (req, res) => {
  try {
    const { name, triggerItemCodes, messages } = req.body;
    
    const template = await prisma.cropTemplate.create({
      data: {
        name,
        triggerItemCodes: triggerItemCodes || null,
        messages: {
          create: messages.map(msg => ({
            dayOffset: parseInt(msg.dayOffset),
            messageTemplate: msg.messageTemplate,
            mediaUrl: msg.mediaUrl || null
          }))
        }
      },
      include: { messages: true }
    });
    
    res.json(template);
  } catch (error) {
    console.error("Error creating crop template:", error);
    res.status(500).json({ error: error.message });
  }
});

// PUT update a Crop Template
router.put('/templates/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id) || !id) {
      return res.status(400).json({ error: 'Valid template ID is required' });
    }
    const { name, triggerItemCodes, messages } = req.body;
    
    // Using a transaction to delete old messages and insert new ones
    await prisma.$transaction(async (tx) => {
      await tx.cropTemplate.update({
        where: { id },
        data: { name, triggerItemCodes: triggerItemCodes || null }
      });
      
      await tx.cropTemplateMessage.deleteMany({
        where: { cropTemplateId: id }
      });
      
      if (messages && messages.length > 0) {
        await tx.cropTemplateMessage.createMany({
          data: messages.map(msg => ({
            cropTemplateId: id,
            dayOffset: parseInt(msg.dayOffset),
            messageTemplate: msg.messageTemplate,
            mediaUrl: msg.mediaUrl || null
          }))
        });
      }
    });
    
    const updatedTemplate = await prisma.cropTemplate.findUnique({
      where: { id },
      include: { messages: { orderBy: { dayOffset: 'asc' } } }
    });
    
    res.json(updatedTemplate);
  } catch (error) {
    console.error("Error updating crop template:", error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE a Crop Template
router.delete('/templates/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id) || !id) {
      return res.status(400).json({ error: 'Valid template ID is required' });
    }
    await prisma.cropTemplate.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting crop template:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET Active Crop Schedules
router.get('/active-schedules', async (req, res) => {
  try {
    const schedules = await prisma.activeCropSchedule.findMany({
      include: { cropTemplate: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json(schedules);
  } catch (error) {
    console.error("Error fetching active schedules:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST manually assign an Active Crop Schedule
router.post('/active-schedules', async (req, res) => {
  try {
    const { cropTemplateId, mobileNo, customerName, startDate } = req.body;
    
    if (!cropTemplateId || !mobileNo) {
      return res.status(400).json({ error: "cropTemplateId and mobileNo are required" });
    }
    
    // Check if the user is already active in this exact crop
    const existing = await prisma.activeCropSchedule.findFirst({
      where: {
        cropTemplateId: parseInt(cropTemplateId),
        mobileNo: mobileNo.trim(),
        status: 'ACTIVE'
      }
    });
    
    if (existing) {
      return res.status(400).json({ error: "Customer is already enrolled in this crop schedule." });
    }
    
    const schedule = await prisma.activeCropSchedule.create({
      data: {
        cropTemplateId: parseInt(cropTemplateId),
        mobileNo: mobileNo.trim(),
        customerName: customerName || null,
        startDate: startDate ? new Date(startDate) : new Date(),
        status: 'ACTIVE'
      },
      include: { cropTemplate: true }
    });
    
    res.json(schedule);
  } catch (error) {
    console.error("Error assigning crop schedule:", error);
    res.status(500).json({ error: error.message });
  }
});

// PUT update Active Crop Schedule Status (e.g. Cancel, Pause, Resume)
router.put('/active-schedules/:id/status', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { status } = req.body;
    
    let updateData = { status };
    if (status === 'PAUSED') updateData.pausedAt = new Date();
    else if (status === 'ACTIVE') updateData.pausedAt = null;

    const schedule = await prisma.activeCropSchedule.update({
      where: { id },
      data: updateData
    });
    
    res.json(schedule);
  } catch (error) {
    console.error("Error updating crop schedule status:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST shift schedule days
router.post('/active-schedules/:id/shift', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { days } = req.body; // +ve or -ve
    
    const schedule = await prisma.activeCropSchedule.findUnique({ where: { id } });
    if (!schedule) return res.status(404).json({ error: 'Not found' });
    
    const updated = await prisma.activeCropSchedule.update({
      where: { id },
      data: { shiftedDays: schedule.shiftedDays + parseInt(days) }
    });
    
    res.json(updated);
  } catch (error) {
    console.error("Error shifting crop schedule:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST test an active schedule
router.post('/active-schedules/:id/test', async (req, res) => {
  try {
    const { id } = req.params;
    const schedule = await prisma.activeCropSchedule.findUnique({
      where: { id: parseInt(id) },
      include: {
        cropTemplate: {
          include: { messages: { orderBy: { dayOffset: 'asc' } } }
        }
      }
    });

    if (!schedule) {
      return res.status(404).json({ error: "Schedule not found" });
    }

    if (!schedule.cropTemplate || !schedule.cropTemplate.messages.length) {
      return res.status(400).json({ error: "Template has no messages to send." });
    }

    // Pre-fetch town and purchaseItems if any message uses them
    let town = '';
    let purchaseItemsStr = '';
    
    const needsVariables = schedule.cropTemplate.messages.some(m => m.messageTemplate.includes('{{town}}') || m.messageTemplate.includes('{{purchaseItems}}'));
    
    if (needsVariables) {
       const account = await prisma.account.findFirst({ where: { mobileNo: schedule.mobileNo }});
       if (account && account.address) {
         const parts = account.address.split(',');
         town = parts[parts.length - 1].trim();
       }
       
       const startDate = new Date(schedule.startDate);
       const startDayOnly = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
       const nextDay = new Date(startDayOnly);
       nextDay.setDate(nextDay.getDate() + 1);

       const vouchers = await prisma.voucher.findMany({
         where: {
           mobileNo: schedule.mobileNo,
           date: { gte: startDayOnly, lt: nextDay }
         },
         include: { items: true }
       });

       const allItemCodes = [...new Set(vouchers.flatMap(v => v.items.map(i => i.itemCode)))];
       if (allItemCodes.length > 0) {
         const dbItems = await prisma.item.findMany({ where: { itemCode: { in: allItemCodes } } });
         const itemNameMap = {};
         dbItems.forEach(i => itemNameMap[i.itemCode] = i.name);
         
         const purchased = allItemCodes.map(c => itemNameMap[c] || c);
         purchaseItemsStr = purchased.join(', ');
       }
    }

    // Send all messages immediately as a test
    let sentCount = 0;
    for (const msg of schedule.cropTemplate.messages) {
      let text = msg.messageTemplate;
      text = text.replace(/{{customerName}}/g, schedule.customerName || 'Customer');
      text = text.replace(/{{cropName}}/g, schedule.cropTemplate.name);
      text = text.replace(/{{currentDay}}/g, msg.dayOffset.toString());
      text = text.replace(/{{town}}/g, town);
      text = text.replace(/{{purchaseItems}}/g, purchaseItemsStr);

      try {
        if (msg.mediaUrl) {
          const absolutePath = path.resolve(msg.mediaUrl);
          await whatsappService.sendMediaMessage(schedule.mobileNo, absolutePath, text);
        } else {
          await whatsappService.sendMessage(schedule.mobileNo, text);
        }
        sentCount++;
      } catch (err) {
        console.error(`Failed to send test message to ${schedule.mobileNo}:`, err);
      }
    }

    res.json({ success: true, message: `Sent ${sentCount} test messages successfully.` });
  } catch (error) {
    console.error("Error testing schedule:", error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE all active crop schedules
router.delete(['/active-schedules', '/active-schedules/all'], async (req, res) => {
  try {
    const deleted = await prisma.activeCropSchedule.deleteMany({});
    res.json({ success: true, count: deleted.count, message: 'All active crop schedules deleted' });
  } catch (error) {
    console.error("Error clearing active crop schedules:", error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE single active crop schedule
router.delete('/active-schedules/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid schedule ID' });
    }
    await prisma.activeCropSchedule.delete({ where: { id } });
    res.json({ success: true, message: 'Active crop schedule deleted successfully' });
  } catch (error) {
    console.error("Error deleting crop schedule:", error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
