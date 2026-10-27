const validateRequest = (schema) => {
  return (req, res, next) => {
    try {
      // Allow parsing of body, query, and params
      const parsedData = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      // Update the request with parsed/type-cast data
      req.body = parsedData.body;
      req.query = parsedData.query;
      req.params = parsedData.params;

      next();
    } catch (error) {
      next(error); // Passes the ZodError to the global errorHandler
    }
  };
};

module.exports = validateRequest;
