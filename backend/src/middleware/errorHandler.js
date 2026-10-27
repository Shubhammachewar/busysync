const { ZodError } = require('zod');

const errorHandler = (err, req, res, next) => {
  console.error('[Error Handler] Error caught:', err?.message || err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Validation Error',
      details: err.errors
    });
  }

  // Handle Prisma Database Errors
  if (err.name === 'PrismaClientKnownRequestError') {
    return res.status(400).json({
      success: false,
      error: 'Database Error',
      message: err.message
    });
  }

  // Default server error
  return res.status(err.status || 500).json({
    success: false,
    error: 'Internal Server Error',
    message: err.message
  });
};

module.exports = errorHandler;
