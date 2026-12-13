import api from './api.js';

function dataOf(response) {
  return response.data.data;
}

export async function getStudentDashboard(params = {}) {
  return dataOf(await api.get('/student/dashboard', { params }));
}

export async function getStudentProfile() {
  return dataOf(await api.get('/student/profile'));
}

export async function createStudentProfile(values) {
  return dataOf(await api.post('/student/profile', values));
}

export async function updateStudentProfile(values) {
  return dataOf(await api.patch('/student/profile', values));
}

export async function addEducation(values) {
  return dataOf(await api.post('/student/profile/education', values));
}

export async function updateEducation(id, values) {
  return dataOf(await api.patch(`/student/profile/education/${id}`, values));
}

export async function deleteEducation(id) {
  return dataOf(await api.delete(`/student/profile/education/${id}`));
}

export async function addSkill(values) {
  return dataOf(await api.post('/student/profile/skills', values));
}

export async function updateSkill(id, values) {
  return dataOf(await api.patch(`/student/profile/skills/${id}`, values));
}

export async function deleteSkill(id) {
  return dataOf(await api.delete(`/student/profile/skills/${id}`));
}

export async function addCertification(values) {
  return dataOf(await api.post('/student/profile/certifications', values));
}

export async function updateCertification(id, values) {
  return dataOf(await api.patch(`/student/profile/certifications/${id}`, values));
}

export async function deleteCertification(id) {
  return dataOf(await api.delete(`/student/profile/certifications/${id}`));
}

export async function listJobs(params = {}) {
  return dataOf(await api.get('/student/jobs', { params }));
}

export async function getJob(id) {
  return dataOf(await api.get(`/student/jobs/${id}`));
}

export async function listInternships(params = {}) {
  return dataOf(await api.get('/student/internships', { params }));
}

export async function getInternship(id) {
  return dataOf(await api.get(`/student/internships/${id}`));
}

export async function applyToJob(id, values = {}) {
  return dataOf(await api.post(`/student/jobs/${id}/applications`, values));
}

export async function applyToInternship(id, values = {}) {
  return dataOf(await api.post(`/student/internships/${id}/applications`, values));
}

export async function listApplications(params = {}) {
  return dataOf(await api.get('/student/applications', { params }));
}

export async function getApplication(id) {
  return dataOf(await api.get(`/student/applications/${id}`));
}

export async function listInterviews(params = {}) {
  return dataOf(await api.get('/student/interviews', { params }));
}

export async function getInterview(id) {
  return dataOf(await api.get(`/student/interviews/${id}`));
}

export async function listAnnouncements(params = {}) {
  return dataOf(await api.get('/student/announcements', { params }));
}

export async function listNotifications(params = {}) {
  return dataOf(await api.get('/student/notifications', { params }));
}

export async function getUnreadNotificationCount() {
  return dataOf(await api.get('/student/notifications/unread-count'));
}

export async function markNotificationRead(id) {
  return dataOf(await api.patch(`/student/notifications/${id}/read`));
}

export async function markAllNotificationsRead() {
  return dataOf(await api.patch('/student/notifications/read-all'));
}

export async function listResumes() {
  return dataOf(await api.get('/student/resumes'));
}

export async function uploadResume(file, values = {}) {
  const formData = new FormData();
  formData.append('file', file);
  if (values.title) formData.append('title', values.title);
  if (values.setAsPrimary !== undefined) formData.append('setAsPrimary', String(values.setAsPrimary));
  return dataOf(await api.post('/student/resumes', formData));
}

export async function replaceResumeFile(id, file, values = {}) {
  const formData = new FormData();
  formData.append('file', file);
  if (values.title) formData.append('title', values.title);
  return dataOf(await api.patch(`/student/resumes/${id}/file`, formData));
}

export async function updateResumeDetails(id, values) {
  return dataOf(await api.patch(`/student/resumes/${id}`, values));
}

export async function setPrimaryResume(id) {
  return dataOf(await api.post(`/student/resumes/${id}/primary`));
}

export async function retryResumeCleanup(id) {
  return dataOf(await api.post(`/student/resumes/${id}/cleanup`));
}

export async function deleteResume(id) {
  return dataOf(await api.delete(`/student/resumes/${id}`));
}

export async function downloadResume(id) {
  const response = await api.get(`/student/resumes/${id}/file`, {
    responseType: 'blob',
  });
  return response.data;
}
