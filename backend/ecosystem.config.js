module.exports = {
  apps: [
    {
      name: 'busysync-api',
      script: 'api-worker.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G'
    },
    {
      name: 'busysync-sync',
      script: 'sync-worker.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M'
    },
    {
      name: 'busysync-whatsapp',
      script: 'whatsapp-worker.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G'
    }
  ]
};
