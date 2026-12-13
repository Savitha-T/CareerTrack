const {
  getAdminDashboard,
  getStudentDashboard,
} = require('../services/dashboard.service');

function withDashboardErrorHandling(handler) {
  return async function handleDashboardRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if ([400, 503].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
        });
      }
      return next(error);
    }
  };
}

const getStudentDashboardHandler = withDashboardErrorHandling(
  async (req, res) => {
    const data = await getStudentDashboard(req.auth.id, req.query);
    return res.status(200).json({ success: true, data });
  },
);

const getAdminDashboardHandler = withDashboardErrorHandling(
  async (req, res) => {
    const data = await getAdminDashboard(req.query, req.dashboardDateRange);
    return res.status(200).json({ success: true, data });
  },
);

module.exports = {
  getAdminDashboardHandler,
  getStudentDashboardHandler,
};
