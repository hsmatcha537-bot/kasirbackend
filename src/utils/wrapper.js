module.exports = {
  response: (res, status, message, data = null, pagination = null) => {
    const result = {
      status,
      message,
      data,
    };
    if (pagination) {
      result.pagination = pagination;
    }
    return res.status(status).json(result);
  },
};
