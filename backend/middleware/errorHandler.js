/**
 * MRT Gold - Centralized Express Error Handler
 * Standardizes API error responses and prevents server crashes.
 */
export function errorHandler(err, req, res, next) {
  const statusCode = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  // Only log unexpected server errors in development/debug mode
  if (process.env.NODE_ENV === 'development' || statusCode === 500) {
    if (process.env.DEBUG === 'true') {
      console.error(`[MRT Gold Error] ${req.method} ${req.originalUrl}:`, err);
    }
  }

  res.status(statusCode).json({
    error: message,
    status: statusCode,
    path: req.originalUrl,
    timestamp: new Date().toISOString()
  });
}

export default errorHandler;
