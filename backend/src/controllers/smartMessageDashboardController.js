const smartMessageDashboardService = require('../services/smartMessageDashboardService');

class SmartMessageDashboardController {
  async getMessageStats(req, res) {
    try {
      const payload = await smartMessageDashboardService.getMessageStats();
      res.json(payload);
    } catch (error) {
      console.error("Error fetching message stats:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async getMessageLogs(req, res) {
    try {
      const payload = await smartMessageDashboardService.getMessageLogs();
      res.json(payload);
    } catch (error) {
      console.error("Error fetching message logs:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async clearMessageLogs(req, res) {
    try {
      const payload = await smartMessageDashboardService.clearMessageLogs();
      res.json(payload);
    } catch (error) {
      console.error("Error clearing message logs:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async deleteMessageLog(req, res) {
    try {
      const idParam = req.params?.id;
      if (!idParam || idParam === 'all' || idParam === 'clear') {
        const payload = await smartMessageDashboardService.clearMessageLogs();
        return res.json(payload);
      }
      const payload = await smartMessageDashboardService.deleteMessageLog(idParam);
      res.json(payload);
    } catch (error) {
      console.error("Error deleting message log:", error);
      if (error.message === 'Valid log ID is required') return res.status(400).json({ error: error.message });
      res.status(500).json({ error: error.message });
    }
  }

  async getMessageQueue(req, res) {
    try {
      const payload = await smartMessageDashboardService.getMessageQueue();
      res.json(payload);
    } catch (error) {
      console.error("Error fetching message queue:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async sendNow(req, res) {
    try {
      const payload = await smartMessageDashboardService.sendNow(req.params.id);
      res.json(payload);
    } catch (error) {
      console.error("Error sending queue message now:", error);
      if (error.message === 'Valid message ID is required') return res.status(400).json({ error: error.message });
      res.status(500).json({ error: error.message });
    }
  }

  async sendAll(req, res) {
    try {
      const payload = await smartMessageDashboardService.sendAll();
      res.json(payload);
    } catch (error) {
      console.error("Error sending all queue messages:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async clearMessageQueue(req, res) {
    try {
      const payload = await smartMessageDashboardService.clearMessageQueue();
      res.json(payload);
    } catch (error) {
      console.error("Error clearing pending message queue:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async deleteMessageQueueItem(req, res) {
    try {
      const idParam = req.params?.id;
      if (!idParam || idParam === 'all' || idParam === 'clear') {
        const payload = await smartMessageDashboardService.clearMessageQueue();
        return res.json(payload);
      }
      const payload = await smartMessageDashboardService.deleteMessageQueueItem(idParam);
      res.json(payload);
    } catch (error) {
      console.error("Error deleting queue message:", error);
      if (error.message === 'Valid message ID is required') return res.status(400).json({ error: error.message });
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new SmartMessageDashboardController();
