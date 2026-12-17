const { ZodError } = require('zod');

const errorHandler = (err, req, res, next) => {
  const method = req.method || 'GET';
  const url = req.originalUrl || req.url || '';
  console.error(`[Error Handler] ❌ ${method} ${url} - Error:`, err?.message || err);

  if (res.headersSent) {
    return next(err);
  }

  // 1. Zod Validation Errors
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Validation Error',
      details: err.errors
    });
  }

  // 2. Prisma Known Query Errors
  if (err.name === 'PrismaClientKnownRequestError') {
    return res.status(400).json({
      success: false,
      error: 'Database Query Error',
      code: err.code,
      message: err.message
    });
  }

  // 3. Prisma Schema Validation Errors (invalid fields/arguments)
  if (err.name === 'PrismaClientValidationError') {
    return res.status(400).json({
      success: false,
      error: 'Database Validation Error',
      message: 'Invalid database query parameters: ' + (err.message || '').split('\n').slice(-2).join(' ').trim()
    });
  }

  // 4. SQLite Concurrency / Busy Locks
  if (err.message && (err.message.includes('SQLITE_BUSY') || err.message.includes('database is locked'))) {
    return res.status(503).json({
      success: false,
      error: 'DatabaseBusy',
      message: 'Database is currently processing another sync transaction. Please retry in a moment.'
    });
  }

  // 5. File / Directory Missing Errors (e.g. Busy path not found on Client)
  if (err.code === 'ENOENT' || (err.message && err.message.includes('ENOENT'))) {
    return res.status(404).json({
      success: false,
      error: 'FileNotFound',
      message: 'The requested file or data directory was not found on the server: ' + (err.path || err.message)
    });
  }

  // 6. Default Server Error Fallback
  const statusCode = (typeof err.status === 'number' && err.status >= 400 && err.status < 600) ? err.status : 500;
  return res.status(statusCode).json({
    success: false,
    error: err.name || 'Internal Server Error',
    message: err.message || 'An unexpected server error occurred while processing the request.'
  });
};

module.exports = errorHandler;
