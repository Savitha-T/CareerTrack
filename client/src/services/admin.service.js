import api from './api.js';

function dataOf(response) {
  return response.data.data;
}

export async function getAdminDashboard(params = {}) {
  return dataOf(await api.get('/admin/dashboard', { params }));
}

export async function listAdminOpportunities(kind, params = {}) {
  return dataOf(await api.get(`/admin/${kind}`, { params }));
}

export async function getAdminOpportunity(kind, id) {
  return dataOf(await api.get(`/admin/${kind}/${id}`));
}

export async function createOpportunity(kind, values) {
  return dataOf(await api.post(`/admin/${kind}`, { ...values, status: 'draft' }));
}

export async function updateOpportunity(kind, id, values) {
  return dataOf(await api.patch(`/admin/${kind}/${id}`, values));
}

export async function publishOpportunity(kind, id) {
  return dataOf(await api.post(`/admin/${kind}/${id}/publish`));
}

export async function unpublishOpportunity(kind, id) {
  return dataOf(await api.post(`/admin/${kind}/${id}/unpublish`));
}

export async function deleteOpportunity(kind, id) {
  return dataOf(await api.delete(`/admin/${kind}/${id}`));
}

export async function listAdminApplications(params = {}) {
  return dataOf(await api.get('/admin/applications', { params }));
}

export async function getAdminApplication(id) {
  return dataOf(await api.get(`/admin/applications/${id}`));
}

export async function updateApplicationStatus(id, values) {
  return dataOf(await api.patch(`/admin/applications/${id}/status`, values));
}

export async function bulkUpdateApplicationStatus(values) {
  return dataOf(await api.post('/admin/applications/bulk-status', values));
}

export async function listApplicationReviewNotes(id, params = {}) {
  return dataOf(await api.get(`/admin/applications/${id}/review-notes`, { params }));
}

export async function addApplicationReviewNote(id, values) {
  return dataOf(await api.post(`/admin/applications/${id}/review-notes`, values));
}

export async function listApplicationInterviews(id, params = {}) {
  return dataOf(await api.get(`/admin/applications/${id}/interviews`, { params }));
}

export async function scheduleInterview(applicationId, values) {
  return dataOf(await api.post(`/admin/applications/${applicationId}/interviews`, values));
}

export async function updateInterviewSchedule(id, values) {
  return dataOf(await api.patch(`/admin/interviews/${id}`, values));
}

export async function cancelInterview(id) {
  return dataOf(await api.post(`/admin/interviews/${id}/cancel`));
}

export async function recordInterviewResult(id, values) {
  return dataOf(await api.patch(`/admin/interviews/${id}/result`, values));
}

export async function listAdminAnnouncements(params = {}) {
  return dataOf(await api.get('/admin/announcements', { params }));
}

export async function getAdminAnnouncement(id) {
  return dataOf(await api.get(`/admin/announcements/${id}`));
}

export async function createAnnouncement(values) {
  return dataOf(await api.post('/admin/announcements', values));
}

export async function updateAnnouncement(id, values) {
  return dataOf(await api.patch(`/admin/announcements/${id}`, values));
}

export async function publishAnnouncement(id) {
  return dataOf(await api.post(`/admin/announcements/${id}/publish`));
}

export async function unpublishAnnouncement(id) {
  return dataOf(await api.post(`/admin/announcements/${id}/unpublish`));
}

export async function deleteAnnouncement(id) {
  return dataOf(await api.delete(`/admin/announcements/${id}`));
}

export async function listAdminStudents(params = {}) {
  return dataOf(await api.get('/admin/students', { params }));
}

export async function getAdminStudent(id, params = {}) {
  return dataOf(await api.get(`/admin/students/${id}`, { params }));
}

export async function updateAdminStudentStatus(id, isActive) {
  return dataOf(await api.patch(`/admin/students/${id}/status`, { isActive }));
}

export async function downloadAdminStudentResume(studentId, resumeId) {
  const response = await api.get(
    `/admin/students/${studentId}/resumes/${resumeId}/file`,
    { responseType: 'blob' },
  );
  return response.data;
}
