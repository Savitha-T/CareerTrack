const {
  getAdminStudent: getAdminStudentService,
  listAdminStudents: listAdminStudentsService,
  updateAdminStudentStatus: updateAdminStudentStatusService,
} = require('../services/admin-student.service');

function withAdminStudentErrorHandling(handler) {
  return async function handleAdminStudentRequest(request, response, next) {
    try {
      return await handler(request, response, next);
    } catch (error) {
      if ([400, 404, 409, 503].includes(error.status)) {
        return response.status(error.status).json({
          success: false,
          message: error.message,
        });
      }
      return next(error);
    }
  };
}

const listAdminStudents = withAdminStudentErrorHandling(async (request, response) => {
  const data = await listAdminStudentsService(request.query);
  return response.status(200).json({ success: true, data });
});

const getAdminStudent = withAdminStudentErrorHandling(async (request, response) => {
  const data = await getAdminStudentService(request.params.studentId, request.query);
  if (!data) {
    return response.status(404).json({ success: false, message: 'Student not found.' });
  }
  return response.status(200).json({ success: true, data });
});

const updateAdminStudentStatus = withAdminStudentErrorHandling(async (request, response) => {
  const student = await updateAdminStudentStatusService(
    request.params.studentId,
    request.body.isActive,
  );
  if (!student) {
    return response.status(404).json({ success: false, message: 'Student not found.' });
  }
  return response.status(200).json({ success: true, data: { student } });
});

module.exports = {
  getAdminStudent,
  listAdminStudents,
  updateAdminStudentStatus,
};
